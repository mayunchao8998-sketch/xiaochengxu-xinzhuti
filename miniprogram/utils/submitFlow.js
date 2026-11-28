// 2026-09-24 C2 批 F11 三态（演练断言-C2批 §七 F-1～F-9；施工单第四节 F11 一列 96 处共用这一个）
// 写动作一律 submitFlow(action, data) 代替 call(action, data)：用法和 call 一样（then 拿结果、catch 拿错），多管四件事——
//   ① 提交编号：同一个动作、同一份内容，结果未明时再点复用原编号（服务端按编号认出是同一次，不重复办）；
//      拿到明确结果（成功 / 明确没成 / 没有受理）就丢掉，下一次换新编号；内容改了自然是另一份，换新编号；
//   ② 连点：同一份还在路上，再点不发第二次（返回一个不落地的 Promise，页面的忙态由第一次收尾）；
//   ③ 结果未明：catch 拿到的 err.unknown === true、message「还没确认是否提交上」——api.alert 见到它自己换标题，不叫「提交失败」；
//   ④ 查到其实成功了（again）：弹「已提交上」+「提交时：单号 · 当时状态 · 等 下一岗位」，用服务端 orig（首次提交时拍下的），
//      不拿单子现在的状态顶（F-9）；然后照成功往下走。
// 2026-10-05 wsf（用户 10-05 本版五优先「提交三态与防重」；待用户定 §八-8③；Codex 0001 函第四节、0002 函 D-2）——补欠的三项，只对 BIZ 里登记过的动作：
//   ⑤ 逐动作业务键：BIZ 按动作登记「同一件事」怎么认（单号 / 月份+账册 / 日期 / 整个动作），内容摘要和服务端 reqDigest 同口径（去掉 reqId、_fv、renewOf、intentId，键排序）；
//   ⑥ 结果未明不过期、冷启动找回：结果未明的那一笔钉住原编号（不按 30 分钟过期），并按「本人+岗位+单位」记进手机存储（只记 动作 / 业务键 / 内容摘要 / 编号 / 时间，不记请求体）；
//      重开小程序后同一份内容再交，复用原编号，服务端按编号回原结果；拿到明确结果、退出 / 换身份（clearFlow）才清；29 天（服务端墓碑 30 天）后丢；
//   ⑦ 改内容提示：同一动作、同一业务键上一次还没确认，这次内容又不同——先弹一次，「先查上次」走共用的结果未明三条出路（原编号），「重新提交」才换新编号。
//   没登记的动作（闻喜库相关，冻结不动）照原样：只在内存、30 分钟过期、不提示。
const api = require('./api.js');
const TTL = 30 * 60 * 1000;
const UNK_KEEP = 29 * 86400000;
const UNK_KEY = 'f11_unk_';
const UNK_MAX = 50;
const kept = {};      // action|内容 → { id, at, unk?, b?, h?, ack? }：结果未明留着，等再点复用
const flying = {};    // action|内容 → true：在路上

// ⑤ 业务键登记：值是取业务键的字段（按顺序拼）；'*' = 整个动作算一件（新建 / 批量 / 文件类，最保守：同动作上一次没确认就先提示）
const OBJ = ['planId', 'id', 'orderId', 'jobId', 'oid', 'truck'];   // 同服务端 reqObj：单号 + 车
const BIZ = {
  // 审批 / 复核
  reviewRequest: OBJ, reviewPlan: OBJ, confirmLossSettle: OBJ, confirmPlan: OBJ, rejectCustomerPlan: OBJ, reviewInboundHold: OBJ, verifyOrder: OBJ,
  reviewUser: OBJ, reviewCompanyJoin: OBJ, reviewDiff: OBJ, reviewCustChange: OBJ, reviewCustStock: OBJ, reviewRetake: OBJ,
  // 撤回 / 取消
  cancelMyPlan: OBJ, applyPlanWithdraw: OBJ, cancelRequest: OBJ, requestCustCancel: OBJ, requestCustPause: OBJ, cancelCustStock: OBJ,
  pauseCancel: OBJ, unsettleSale: OBJ, unwaiveWb: OBJ, unsealTodo: OBJ, removeUser: OBJ, removeCompanyStaff: OBJ,
  // 改单 / 补记
  fillLockTrucks: OBJ, resubmitPlan: OBJ, updateMyPlan: OBJ, applyPlanChange: OBJ, applyRequest: OBJ, cannotFixSales: OBJ,
  savePlanTrucks: OBJ, markPlanExported: OBJ, waiveWb: OBJ, sealTodo: ['id', 'ids'], ackActualAlert: OBJ, resealOrder: OBJ,
  noteCustMismatch: OBJ, fixCustZone: OBJ, repairCustLedger: ['diffId'], resolveDiff: OBJ, pauseRevise: OBJ, pauseOnSite: OBJ,
  resumeOnSite: OBJ, stopNotice: OBJ, exportNoticeV2: OBJ, clearCustException: OBJ, resolveReconException: OBJ, relinkPlan: ['plan'],
  issuePickup: OBJ, fillPlanPrice: OBJ, confirmPlanPrice: OBJ, issueSaleBill: OBJ, keeperConfirmBill: OBJ, exportCustStock: OBJ, confirmCustStock: OBJ,
  applyCustChange: OBJ, requestCustChange: OBJ, markCustException: OBJ, returnForMore: OBJ, endRetake: OBJ, acceptGap: OBJ, reportDiff: ['id', 'spec'],
  // 结算 / 开票 / 账
  settleSale: OBJ, settleItem: ['id', 'idx'], markSaleInvoice: OBJ, markSaleInvoiceBatch: ['ids'], submitInvApply: ['ids'], delFundBatch: OBJ,
  savePrices: ['date'], deletePrices: ['date'], markBinder: ['ym', 'type'], unmarkBinder: ['ym', 'type'],
  // 人员
  setUserRole: OBJ, reassignOne: ['kind', 'id'], resetPwd: OBJ, handoverUser: OBJ, forceRetire: OBJ, setAway: OBJ,
  adminBindUser: OBJ, adminUnbindUser: OBJ, setCompany: '*',
  // 新建 / 批量 / 文件类：整个动作算一件
  addOrder: '*', submitPlan: '*', addFundBatch: '*', setFundLimit: '*', shipImport: '*', apply: '*', invoiceApply: '*', invoiceUnapply: '*',
  auditDupCode: '*', fixJH003: '*', applyProfile: '*', applyOrgProfile: '*', cancelJoin: '*', submitUnitIn: '*', submitUnitOut: '*',
  // 单位寄存详情页的写动作（终版合并补登：wsf 登记表与单位寄存详情两边各自加的，合到一起要登记）
  confirmUnitQty: OBJ, proposeUnitClose: OBJ, reviewUnitClose: OBJ, proposeUnitRetake: OBJ, reviewUnitRetake: OBJ,
  resolveUnitDiff: ['diffId'], reviewUnitDiff: ['diffId'],
  // 2026-10-17 外部单位寄存的写动作（不含绑账号：W08 先停）：名册新建/修改整个动作算一件，费率按单位，出账按单位+月，出账/到账/作废按账单号
  saveExtConsignor: '*', setExtFeeRate: ['id'], genExtFeeBill: ['consignorId', 'month'], issueExtFeeBill: OBJ, markExtFeePaid: OBJ, voidExtFeeBill: OBJ,
  // 10-10 S 路（审核追加 5）：单位寄存详情页其余写动作，补登业务键
  resubmitUnitIn: OBJ, resubmitUnitOut: OBJ, checkUnitIn: OBJ, returnUnitIn: OBJ, confirmUnitIn: OBJ, cancelUnitIn: OBJ,
  reviewUnitOut: OBJ, cancelUnitOut: OBJ, exportUnitOut: OBJ, confirmUnitOut: OBJ, proposeUnitFix: ['reqId', 'refId', 'type'], proposeUnitOpening: ['unit', 'spec'], reviewUnitFix: ['fixId'],
  // 2026-10-24 CX-15（Codex 最终审复核）：绑定外部账号按人（userId，绑 / 解绑同人算同一件）补登；
  // 出库单上传、saveMillStock 不登：在冻结名单内（见 d869 头注释），安全加固也不碰（CX-15 审核裁）
  bindExtUser: ['userId'],
  // 2026-10-25 W14：外部领导批准、驳回按计划号（同一张计划批准、驳回算同一件，互相挡）
  extApprovePlan: ['planId'], extRejectPlan: ['planId'],
  // 2026-10-24 CX-13：规则草稿按规则 key（同规则一件，不同规则不互挡）；interview.js 提交的字段是 key / vals / caliber / audience
  submitRuleDraft: ['key']
};
const NOT_CONTENT = { reqId: 1, _fv: 1, renewOf: 1, intentId: 1 };   // 同服务端 reqDigest：编号、意图 ID 不算内容

function stable(v) {
  if (v === undefined || typeof v === 'function') return undefined;
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(function (x) { const s = stable(x); return s === undefined ? 'null' : s; }).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(function (k) { return stable(v[k]) !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
}
function fnv(s, seed) { let x = seed >>> 0; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return ('0000000' + x.toString(16)).slice(-8); }
function digestOf(data) {
  const o = {}; Object.keys(data || {}).forEach(function (k) { if (!NOT_CONTENT[k]) o[k] = data[k]; });
  let s = ''; try { s = stable(o) || ''; } catch (e) { s = String(Date.now()); }
  return fnv(s, 2166136261) + fnv(s, 3735928559);
}
function bizOf(action, data) {
  const f = BIZ[action], d = data || {};
  if (f === '*') return '*';
  const part = function (v) { return Array.isArray(v) ? v.map(String).sort().join(',') : (v === undefined || v === null ? '' : String(v)); };
  return f.map(function (x) { return part(d[x]); }).join('|');
}
function keyOf(action, data) {
  if (BIZ[action]) return action + '|' + digestOf(data);
  let s = ''; try { s = JSON.stringify(data || {}); } catch (e) { s = String(Date.now()); } return action + '|' + s;
}
// ⑥ 手机存储：按「本人+岗位+单位」分键（同 aiTradeUnk）；认不出身份不存不取；读写一律 try/catch
function hash(s) { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0; return x.toString(36); }
function unkKey() {
  try { const me = require('./user.js').peekMe(), o = require('./draft.js').ownerOf(me); return o ? UNK_KEY + hash(o + '|' + String(me.role || '') + '|' + String(me.orgUnit || '')) : ''; } catch (e) { return ''; }
}
function unkRead() { const k = unkKey(); if (!k) return null; try { const o = wx.getStorageSync(k); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function unkWrite(o) {
  const k = unkKey(); if (!k) return;
  try {
    const ks = Object.keys(o); if (ks.length > UNK_MAX) ks.sort(function (a, b) { return o[a].at - o[b].at; }).slice(0, ks.length - UNK_MAX).forEach(function (x) { delete o[x]; });
    if (Object.keys(o).length) wx.setStorageSync(k, o); else wx.removeStorageSync(k);
  } catch (e) { /* 存不了：只是重启后找不回，本次照常 */ }
}
function unkSave(k) { const o = unkRead(), x = kept[k]; if (!o || !x || !x.unk) return; o[k] = { id: x.id, at: x.at, b: x.b, h: x.h, ack: !!x.ack }; unkWrite(o); }
function unkDrop(k) { const o = unkRead(); if (!o || !o[k]) return; delete o[k]; unkWrite(o); }
function unkLoad(now) {   // 冷启动：把本人存着的结果未明并回内存（内存里已有的不覆盖）
  const o = unkRead(); if (!o) return;
  let dirty = false;
  Object.keys(o).forEach(function (k) {
    const x = o[k];
    if (!x || !x.id || now - (Number(x.at) || 0) > UNK_KEEP) { delete o[k]; dirty = true; return; }
    if (!kept[k]) kept[k] = { id: x.id, at: Number(x.at) || now, unk: true, b: x.b, h: x.h, ack: !!x.ack };
  });
  if (dirty) unkWrite(o);
}
function origLine(o) {
  if (!o) return '';
  const st = o.stLabel || o.status || '', nx = o.nextRoleName || o.wait || '';
  return '提交时：' + [o.no, st, nx ? '等 ' + nx : ''].filter(Boolean).join('　');
}
// ⑦ 同一动作、同一业务键，上一次结果未明还没确认、这次内容不同 → 那一条
function pendingOther(action, b, h) {
  let hit = null;
  Object.keys(kept).forEach(function (x) { const e = kept[x]; if (e.unk && !e.ack && x.indexOf(action + '|') === 0 && e.b === b && e.h !== h && (!hit || e.at > hit.at)) hit = { k: x, id: e.id, at: e.at }; });
  return hit;
}
function askChanged(old) {
  return new Promise(function (resolve) {
    try {
      api.modal({ title: '上一次还没确认是否提交上', content: '这次内容和上一次不同', confirmText: '重新提交', cancelText: '先查上次',
        success: function (r) { resolve(!!(r && r.confirm)); }, fail: function () { resolve(false); } });
    } catch (e) { resolve(false); }
  });
}
function submitFlow(action, data) {
  const reg = !!BIZ[action];
  const k = keyOf(action, data);
  if (flying[k]) return new Promise(function () {});
  flying[k] = true;
  const now = Date.now();
  if (reg) unkLoad(now);
  Object.keys(kept).forEach(function (x) { if ((kept[x].unk ? now - kept[x].at > UNK_KEEP : now - kept[x].at > TTL)) delete kept[x]; });   // 结果未明的不按 30 分钟过期
  const b = reg ? bizOf(action, data) : '', h = reg ? k.slice(action.length + 1) : '';
  const has = kept[k] && kept[k].id;
  const other = reg && !has ? pendingOther(action, b, h) : null;
  const gate = other ? askChanged(other).then(function (go) {
    if (!go) { const e = new Error('还没确认是否提交上'); e.unknown = true; e.reqId = other.id; throw e; }   // 先查上次：交给共用的三条出路（原编号）
    if (kept[other.k]) { kept[other.k].ack = true; unkSave(other.k); }
  }) : Promise.resolve();
  return gate.then(function () { return has ? kept[k].id : api.newReqId(); }).then(function (id) {
    if (id) kept[k] = { id: id, at: has ? kept[k].at : now, unk: !!(has && kept[k].unk), b: b, h: h, ack: !!(has && kept[k].ack) };
    return api.submit(action, Object.assign({}, data || {}, id ? { reqId: id } : {}));
  }).then(function (res) {
    delete flying[k];
    if (res && res.ok) {
      delete kept[k]; if (reg) unkDrop(k);
      const d = res.data;
      if (data && data.__fn === 'settle' && d && d.auditMiss) { try { api.modal({ content: auditMissLine(action, d), showCancel: false }); } catch (e) {} }   // 2026-09-27 73
      const o = d && d.orig;
      if (o) {   // 2026-09-24 隔离复核：服务端按同一编号回放时外层 again 在 call_ 里丢了——认 data.orig（只在回放 / 查结果时才有）
        try { api.modal({ title: '已提交上', content: origLine(o), showCancel: false }); } catch (e) {}
        if (d && typeof d === 'object' && !d.code && o.no) d.code = o.no;
      }
      return d;
    }
    if (res && res.unknown) {
      if (kept[k]) { kept[k].unk = true; if (reg) unkSave(k); }   // 结果未明：钉住原编号，重发仍用它；⑥ 登记了业务键的再记进手机存储
      const e = new Error('还没确认是否提交上'); e.unknown = true; e.reqId = res.reqId || '';
      throw e;
    }
    delete kept[k]; if (reg) unkDrop(k);
    const fe = new Error((res && res.msg) || '操作失败');
    ['nearDup', 'similar', 'dup', 'hit', 'manual', 'act', 'manualId', 'manualBiz', 'verify', 'actName', 'needLossConfirm', 'lossChanged', 'loss'].forEach(function (x) { if (res && res[x] !== undefined) fe[x] = res[x]; });   // 2026-09-27 64；T5④ 带转人工出口；10-10 Pa 路（Codex 0003 二-5）：带上在等核实
    throw fe;
  }, function (err) { delete flying[k]; throw err; });
}
// 2026-09-27 第 74 条（规格-74 §4）：settle 的四个写动作（导入发货表、回填结算单、核销 / 撤销核销进项发票）走编号——
// 回 { result: settle 原样的平铺回话 }，页面照旧取字段；结果未明由共用层弹「还没确认是否提交上」三条出路，回 { result: { ok:false, unknown:true } }，页面见到就收尾不再弹
// 2026-09-27 第 73 条（规格-73 §2.2）：结果已成、留痕没写上（auditMiss）——三段式一句：本动作结果｜留痕没写上｜等运维补记
function auditMissLine(action, d) {
  const n = d && Array.isArray(d.list) ? d.list.length : 0;
  const head = { shipImport: n ? '已导入 ' + n + ' 车' : '已导入', apply: '已回填', invoiceApply: '已核销', invoiceUnapply: '已撤销核销', warehouseRecon: '对账已出' }[action] || '已办成';
  return head + '｜留痕没写上｜等运维补记';
}
function settleFlow(action, data) {
  data = Object.assign({}, data || {});
  if (typeof data.book !== 'string') { try { const cb = require('./curbook.js').get(); if (cb && cb !== 'self') data.book = cb; } catch (e) {} }   // 问1299-08：当前选的账随写动作带上（服务端只认运维、贸易两账的人，别人带了也不理）
  return submitFlow(action, Object.assign({}, data, { __fn: 'settle' })).then(function (d) {
    return { result: Object.assign({ ok: true }, d || {}) };
  }, function (err) {
    if (err && err.unknown) { try { wx.hideLoading(); } catch (e) {} api.alert('', err); return { result: { ok: false, unknown: true } }; }
    return { result: { ok: false, msg: String((err && err.message) || '操作失败') } };
  });
}
// 登出 / 换身份时清掉（编号服务端按人绑定，别人拿去也用不了；清掉只是不留垃圾）；手机存储里的结果未明整类键一并清
function clearFlow() {
  Object.keys(kept).forEach(function (x) { delete kept[x]; }); Object.keys(flying).forEach(function (x) { delete flying[x]; });
  let ks = []; try { ks = (wx.getStorageInfoSync().keys) || []; } catch (e) { ks = []; }
  ks.forEach(function (x) { if (String(x).indexOf(UNK_KEY) === 0) { try { wx.removeStorageSync(x); } catch (e) {} } });
}

module.exports = { auditMissLine: auditMissLine, submitFlow: submitFlow, settleFlow: settleFlow, clearFlow: clearFlow, origLine: origLine, BIZ: BIZ };
