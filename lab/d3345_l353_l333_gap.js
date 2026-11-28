// d3345 · 问088 L353 导入覆盖判定＋L333 导出预算两格＋L366 留痕状态卡。
// L353：只有未审批单据才可覆盖；已审批一律不覆盖、另列；覆盖日志留原值；页面有「将覆盖 N 行」半屏。
// L333：预算只对到货表算数，其余「—」；L366：详情页「已确认照出」状态卡。
// 反证：撤掉任一处（已审批放行、日志不留原值、服务端不重判、不另列、预算乱猜、状态卡去掉），本演练变红。
const L = require('./lib_d313x');
L.mutate({
  apprv: ['cloudfunctions/settle/x088_overwrite.js', "if (o.verified === true) return true;", "if (false) return true;"],
  settled: ['cloudfunctions/settle/x088_overwrite.js', "if (Array.isArray(o.items) && o.items.some(it => it && it.settled === true)) return true;", ""],
  keepOld: ['cloudfunctions/settle/x088_overwrite.js', "old: { items: JSON.parse(JSON.stringify(o.items || [])), totalWeight: o.totalWeight, totalPieces: o.totalPieces },", ""],
  listApproved: ['cloudfunctions/settle/x088_overwrite.js', "out.approved.push({ ticketNo: t, code: o.code || '' });", "out.fresh.push(t);"],
  frozen: ['cloudfunctions/settle/x088_overwrite.js', "  if (settleFrozen(o)) return true;", ""],   // 2026-10-24 口径审核：封账线
  retx: ['cloudfunctions/settle/index.js', "|| OVR.approvedOf(o)) throw { _skip: true };", ") throw { _skip: true };"],
  flag: ['cloudfunctions/settle/index.js', "if (event.overwrite === true) {\n      const cand", "if (false) {\n      const cand"],
  guess: ['cloudfunctions/ai/x088_budget.js', "if (kind !== 'arrival' ||", "if ("],
  card: ['miniprogram/pages/detail/index.wxml', 'wx:if="{{o.lossDone}}"', 'wx:if="{{false}}"'],
  sheet: ['miniprogram/pages/import/index.wxml', '<view class="sxh ovr-sheet" wx:if="{{ovrShow}}">', '<view class="sxh ovr-sheet" wx:if="{{false}}">']
});
const O = require('../cloudfunctions/settle/x088_overwrite.js');
const B = require('../cloudfunctions/ai/x088_budget.js');
const pend = { _id: 'a', code: 'RK-1', ticketNo: 'T1', totalWeight: 20, verified: false, settleStatus: 'none', payStatus: 'unpaid', items: [{ weight: 20, settled: false }] };
const appr = Object.assign({}, pend, { _id: 'b', code: 'RK-2', ticketNo: 'T2', verified: true });
const setl = Object.assign({}, pend, { _id: 'c', code: 'RK-3', ticketNo: 'T3', items: [{ weight: 20, settled: true }], logs: [{ act: '采购人工结算', t: '2026-10-08T09:00:00+08:00' }] });   // 2026-10-24：封账线后结的，只靠「已结算」一条拦（反证 settled 才有意义）
const ex = { T1: pend, T2: appr, T3: setl };
const rows = [{ ticketNo: 'T1', weight: 21.5 }, { ticketNo: 'T1', weight: 1 }, { ticketNo: 'T2', weight: 5 }, { ticketNo: 'T3', weight: 5 }, { ticketNo: 'T4', weight: 7 }];
(async () => {
  const c = O.classify(rows, ex);
  L.ok(c.overwrite.length === 1 && c.overwrite[0].ticketNo === 'T1' && c.overwrite[0].oldW === 20 && c.overwrite[0].newW === 22.5, '1 未审批的 T1 可覆盖，原 20.000 新 22.500（同车多行合并）');
  L.ok(c.approved.map(x => x.ticketNo).join() === 'T2,T3', '2 已审批（verified）与已结算的 T2／T3 不覆盖，另列');
  L.ok(c.fresh.join() === 'T4', '3 没有已有单的 T4 算新增');
  L.ok(O.approvedOf(Object.assign({}, pend, { lastEdit: { approvedBy: '马超' } })) === true && O.approvedOf(null) === true, '4 有领导批过的痕迹或查不到单：按已审批处理（不覆盖）');
  L.ok(O.approvedOf(Object.assign({}, pend, { mode: 'direct', saleSettleStatus: 'settled', createTime: '2026-09-01T08:00:00+08:00' })) === true, '4b 9-18 前销售已结的直发单（封账线内）：不覆盖');
  const lg = O.logEntry(pend, '物采', 'purchase', { totalWeight: 22.5 });
  L.ok(lg.act === '导入覆盖' && lg.old && lg.old.totalWeight === 20 && lg.old.items[0].weight === 20 && lg.old.items !== pend.items, '5 覆盖日志留原值（深拷贝，不是引用）');
  const sv = L.src('cloudfunctions/settle/index.js');
  L.ok(/event\.overwrite === true/.test(sv) && /OVR\.approvedOf\(o\)\) throw \{ _skip: true \}/.test(sv) && /ovr: cls\.overwrite\.length/.test(sv), '6 服务端：确认才覆盖、事务里重判、预览回覆盖／已审批车数');
  const wx = L.src('miniprogram/pages/import/index.wxml'), js = L.src('miniprogram/pages/import/index.js');
  L.ok(/<view class="sxh ovr-sheet" wx:if="\{\{ovrShow\}\}">\s*<view class="sxb" bindtap="onOvrCancel"[^>]*aria-label="关闭"><text class="zx"><\/text><\/view>\s*<view class="ovr-t sxt">将覆盖 \{\{ovrN\}\} 行/.test(wx) && /覆盖（行）/.test(wx) && /新增（行）/.test(wx) && /跳过（行）/.test(wx) && /原（吨）/.test(wx) && /已审批不覆盖（行）/.test(wx) && /确认覆盖 \{\{ovrN\}\} 行/.test(wx), '7 半屏：将覆盖 N 行、三格、原／新对照、已审批不覆盖另列、确认覆盖 N 行');
  L.ok(/已覆盖（行）/.test(wx) && /已新增（行）/.test(wx) && /已跳过（行）/.test(wx) && /oc\.ovr > 0/.test(js), '8 完成态三格；有可覆盖行才弹半屏');
  L.ok(/\.lite \.ovr-sheet/.test(L.src('miniprogram/pages/import/index.wxss')), '9 .lite 降级帧');
  // L333 预算
  const o1 = { items: [{}, {}], customer: '甲' }, o2 = { items: [], customer: '乙' };
  const n = B.count([o1, o2]);
  L.ok(n.rows === 3 && typeof n.custs === 'number', '10 预算：行数 ＝ 明细合计（空单按 1 行）');
  L.ok((await B.budget('flow', {}, '2026-10-15', { orders: async () => [o1] })).rows === null, '11 到货表以外算不出：回 null，卡上写「—」');
  L.ok(B.count(null).rows === null, '12 取数失败：null，不猜');
  // L366
  const dw = L.src('miniprogram/pages/detail/index.wxml');
  L.ok(/wx:if="\{\{o\.lossDone\}\}"/.test(dw) && !/noMoney/.test(dw) && /已确认照出/.test(dw) && /确认人/.test(dw), '13 L366 状态卡：确认后留痕、备注随单显示');
  L.done(__filename, { apprv: 1, settled: 1, frozen: 1, keepOld: 1, listApproved: 1, retx: 1, flag: 1, guess: 1, card: 1, sheet: 1 });
})().catch(e => { console.error(e); process.exit(2); });
