// d229 · 2026-09-24 F11 二次返修（隔离审查员 4 个漏洞 + 审核定夺；照 docs/演练断言-F11返修-20260924.md）
// ① error 默认不重跑，只有 REPLAY_OK 能重跑；查业务单出错算「不确定」
// ② 只认完成标记 doneReqId（写了一半不算完成）
// ③ pending 60 秒规则；「没有受理，请重新提交」→ 前端换新 ID（闻喜库内容不变也换）
// ④ 停用 / 被移除的账号查不到、不重放
// ⑤ reqResults 只存白名单字段；读类不进表；业务单不下发 reqId 三样；markPlanExported 中途出错不回 ok
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
const hasDone = (d, k) => !!d && ((Array.isArray(d.doneReqs) && d.doneReqs.indexOf(k) >= 0) || d.doneReqId === k);   // 2026-09-25 审核 5bb 58：完成标记改成 doneReqs 数组（老单 doneReqId 照认）
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
const RID = s => 'r' + require('crypto').createHash('sha1').update(String(s)).digest('hex').slice(0, 32);
const A = '山西甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, pieces: 1, price: 3500, salePrice: 3500, quotePrice: 3500 }];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('guest', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('gs', 'guest', { company: A, companyKey: A, companyRole: 'staff' }),
    U('boss', 'boss', { orgUnit: '公司领导' }), U('keeper', 'keeper'), U('admin', 'admin'), U('sA', 'sales', { orgUnit: '公司领导' })];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.reqResults = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: 'x', at: new Date() }] }];
  S.orders.push({ _id: 'IN0', code: 'RK-0', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 500, pieces: 250 }], totalWeight: 500, logs: [] });
  S.prices = [{ _id: 'PR', date: '2026-09-24', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.__crashAfterWrite = null; S.__throwOn = null;
}
const PLAN = (id, st) => ({ _id: id, _openid: 'o-sA', byRole: 'sales', salesOpenid: 'o-sA', salesManager: 'sA', orgUnit: '公司领导', customerName: A, schemeCode: 'SH-' + id, status: st,
  projectName: '项目', address: '闻喜', trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: '13811112222', rows: ROWS }], truckNo: '晋A12345', rows: ROWS, totalWeight: 1, date: '2026-09-24', createTime: new Date(), logs: [] });
const CS = { direction: 'in', truck: '晋A77777', driver: '老李', driverPhone: '13899990000', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }] };
const rec = k => S.reqResults.find(x => x._id === k) || {};
const age = (k, ms) => { rec(k).at = new Date(Date.now() - ms); rec(k).atMs = Date.now() - ms; };
const API = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
(async () => {
  console.log('\n【d229】F11 二次返修');
  console.log('\n① error 不重跑 / 白名单 / 不确定');
  seed();
  const K1 = RID('fund-1');
  S.__crashAfterWrite = { action: 'addFundBatch' };
  as('o-boss'); let r = await api.main({ action: 'addFundBatch', reqId: K1, date: '2026-09-24', amount: 500000 });
  const nb = () => (S.millstock[0].fundBatches || []).length;
  ok(!r.ok && r.unknown === true && nb() === 2 && rec(K1).code === 'error', '1-1 写成功、落结果前崩：前端收到结果未明；库里多 1 条；reqResults 记 error（' + rec(K1).code + '）');
  S.__crashAfterWrite = null;
  as('o-boss'); r = await api.main({ action: 'addFundBatch', reqId: K1, date: '2026-09-24', amount: 500000 });
  ok(!r.ok && r.unknown === true && nb() === 2, '★ 1-2 同键同内容再交：仍 2 条（不再加 50 万），回结果未明、不重跑（' + r.msg + '）');
  const RO = (API.match(/const REPLAY_OK = \[([^\]]*)\]/) || [])[1] || '';
  ok(RO && !/addFundBatch|settle|Settle|Fund|fund/.test(RO), '1-3 REPLAY_OK 不含钱的动作（' + RO + '）');
  S.__crashAfterWrite = { action: 'submitCustStock' };
  const K4 = RID('cs-crash');
  as('o-guest'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K4 }, CS));
  S.__crashAfterWrite = null;
  const nj = () => S.customer_stock_jobs.filter(j => j.truck === '晋A77777').length;
  ok(!r.ok && r.unknown && nj() === 1, '　submitCustStock 写完崩：1 张、结果未明');
  as('o-guest'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K4 }, CS));
  ok(r.ok && nj() === 1, '1-4 白名单动作同键再交：重跑，F2 查重回原单，仍 1 张（' + (r.ok ? (r.data && r.data.again ? '回原单' : '成功') : r.msg) + '）');
  const K5 = RID('cs-unsure');
  S.reqResults.push({ _id: K5, openid: 'o-guest', action: 'submitCustStock', digest: rec(K4).digest, code: 'pending', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000 });
  // 用同一份内容算的摘要：换个键，内容相同 → digest 相同
  S.__throwOn = { plans: 'database request timeout' };
  as('o-guest'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K5 }, CS));
  S.__throwOn = null;
  ok(!r.ok && r.unknown === true && rec(K5).code === 'pending', '★ 1-5 查业务单超时：「结果未明」（不确定），不回成功、不回失败、不重跑（' + r.msg + '）');
  as('o-admin'); r = await api.main({ action: 'qReqResult', id: K1 });
  ok(r.ok && r.data.found === false, '1-c 别人（运维）拿 K 查：found:false');

  console.log('\n② 只认完成标记');
  seed();
  S.plans = [PLAN('P1', 'pending')];
  const K21 = RID('review-crash');
  S.__crashAfterWrite = { action: 'reviewPlan' };
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, reqId: K21 });
  S.__crashAfterWrite = null;
  const p1 = S.plans[0];
  ok(!r.ok && r.unknown && p1.lastReqId === K21 && !hasDone(p1, K21), '2-1 批了、落结果前崩：计划 lastReqId=K、doneReqId 不是 K（' + p1.status + '）');
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, reqId: K21 });
  ok(!r.ok && !r.again, '★ 2-2 同键再交：不许回成功（' + r.msg + '）');
  S.plans.push(PLAN('P2', 'pending'));
  const K23 = RID('review-ok');
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P2', planId: 'P2', pass: true, reqId: K23 });
  const p2 = S.plans.find(p => p._id === 'P2');
  ok(r.ok && hasDone(p2, K23) && S.orders.some(o => o.planId === 'P2' && hasDone(o, K23)), '2-3 正常批准：计划、出库单都记 doneReqId');
  as('o-boss'); let r2 = await api.main({ action: 'reviewPlan', id: 'P2', planId: 'P2', pass: true, reqId: K23 });
  ok(r2.ok && r2.again, '　同键再交：回原结果（成功）');
  // 2-4 markPlanExported 中途出错
  const K24 = RID('export-mid');
  S.__throwOn = { orders: 'database request timeout' };
  as('o-keeper'); r = await api.main({ action: 'markPlanExported', id: 'P2', rows: [{ truck: '晋A12345', driver: '老王', driverPhone: '13811112222' }], reqId: K24 });
  S.__throwOn = null;
  // 2026-09-27 第 71 条（规格-71 §2 导出 actMarkPlanExported、审核 5fv ①）：读出库单在写之前，读失败当场回系统忙（rejected），不再走总 catch 的结果未明——断言改前「unknown + error」，改后「系统忙 + rejected」，不吞成「没有」、不写计划两条不变
  ok(!r.ok && r.msg === '暂时办不了，请稍后再试' && rec(K24).code === 'rejected' && !hasDone(p2, K24) && p2.exported !== true, '★ 2-4 / 5-4 markPlanExported 读出库单出错：还没写，回系统忙（不吞成「没有」接着写计划），reqResults 记 rejected（' + rec(K24).code + '）');
  as('o-keeper'); r = await api.main({ action: 'markPlanExported', id: 'P2', rows: [{ truck: '晋A12345', driver: '老王', driverPhone: '13811112222' }], reqId: K24 });
  ok(!r.ok, '　同键再交：不许回成功（' + r.msg + '）');   // 2026-09-27 71：同键回放的是那次系统忙（again），前端失败即丢编号、重交换新编号

  console.log('\n③ pending 60 秒');
  seed();
  S.plans = [PLAN('P3', 'pending')];
  const K31 = RID('pend-30');
  as('o-boss'); await api.main({ action: 'reviewPlan', id: 'P3', planId: 'P3', pass: true, reqId: K31 });
  const dg = rec(K31).digest;
  S.plans = [PLAN('P3', 'pending')]; S.orders = S.orders.filter(o => o.mode === 'in');
  Object.assign(rec(K31), { code: 'pending', data: undefined }); age(K31, 30000);
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P3', planId: 'P3', pass: true, reqId: K31 });
  ok(!r.ok && r.pending && S.plans[0].status === 'pending' && /稍候/.test(r.msg), '★ 3-1 pending 30 秒：「正在处理，请稍候」，不下结论、不重跑');
  age(K31, 61000);
  S.plans[0].doneReqId = K31;
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P3', planId: 'P3', pass: true, reqId: K31 });
  ok(r.ok && r.again && rec(K31).code === 'ok' && !S.orders.some(o => o.planId === 'P3'), '3-2 超 60 秒、业务单有 doneReqId=K：回原结果、补落 ok（不重跑）');
  S.plans = [PLAN('P3', 'pending')];
  Object.assign(rec(K31), { code: 'pending', done: false }); age(K31, 61000);   // 2026-09-24 F11 ⑦：当作那次没跑完，完成点 done 没落
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P3', planId: 'P3', pass: true, reqId: K31 });
  // 2026-09-24 F11 ⑧（Codex 第七八轮 + d276 ②）：没痕迹不等于没受理——reviewPlan 没有逐动作证明，回结果未明、不记 void、不重跑
  ok(!r.ok && r.unknown && !r.notAccepted && rec(K31).code !== 'void' && S.plans[0].status === 'pending' && !S.orders.some(o => o.planId === 'P3'), '★ 3-4 超 60 秒、没痕迹、没逐动作证明（reviewPlan）：结果未明，不回「没有受理」、不记 void，业务不动（' + r.msg + '）');
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P3', planId: 'P3', pass: true, reqId: K31 });
  ok(!r.ok && r.unknown && !r.notAccepted, '　再来同键：还是结果未明（' + r.msg + '）');
  const K33 = RID('pend-cs');
  as('o-guest'); await api.main(Object.assign({ action: 'submitCustStock', reqId: K33 }, CS));
  S.customer_stock_jobs = [];
  Object.assign(rec(K33), { code: 'pending', done: false }); age(K33, 61000);   // 2026-09-24 F11 ⑦：完成点没落
  as('o-guest'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K33 }, CS));
  ok(r.ok && rec(K33).code === 'ok' && S.customer_stock_jobs.length === 1, '[' + (r.msg || '') + rec(K33).code + '] 3-3 超 60 秒、没完成标记、白名单（submitCustStock）：重跑一次，落 ok');
  // 3-5 前端
  const WX_SAVE = Object.assign({}, global.wx); const sent = [];
  global.getApp = () => ({ globalData: {} }); global.getCurrentPages = () => [];
  Object.assign(global.wx, { getRandomValues: o => { const b = new Uint8Array(o.length); b[0] = sent.length; o.success({ randomValues: b.buffer }); },
    cloud: { callFunction: async o => { sent.push(o.data); return { result: { ok: false, notAccepted: true, msg: '没有受理，请重新提交' } }; } }, showModal() {}, reLaunch() {} });
  delete require.cache[require.resolve('../miniprogram/utils/api.js')];
  const AP = require('../miniprogram/utils/api.js');
  const s35 = await AP.submit('reviewPlan', { id: 'P3' });
  ok(s35.ok === false && !s35.unknown && s35.msg === '没有受理，请重新提交' && sent.filter(x => x.action === 'qReqResult').length === 0, '3-5 前端收到「没有受理」：明确未成功（照原话），不当结果未明、不去查');
  Object.keys(global.wx).forEach(k => { delete global.wx[k]; }); Object.assign(global.wx, WX_SAVE);
  // 3-6 闻喜库
  const wc = []; let first = true;
  const HW = { call: async (a, d) => { wc.push(Object.assign({ action: a }, d)); if (a === 'uploadWenxiBill') { if (first) { first = false; throw new Error('没有受理，请重新提交'); } return { mismatch: false }; } return { pending: [], done: [] }; },
    askNotice: async () => true, alert: (t, m) => wc.push({ alert: t, m: String((m && m.message) || m) }),
    newReqId: (() => { let n = 0; return async () => 'w' + String(++n).padStart(32, '0'); })() };
  const wp = mkPage('pages/wxtask/index.js', HW);
  wp.load = () => {}; wp.selectComponent = () => null;
  const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };
  wp.setData({ cur: { oid: 'O1', truck: '晋A1', code: 'SJTH-1', files: FILES, rows: [{ spec: 'Φ16', actText: '5' }] } });
  wp.submit(); await flush(); await flush();
  wp.submit(); await flush(); await flush();
  const up = wc.filter(x => x.action === 'uploadWenxiBill');
  ok(up.length === 2 && up[1].reqId !== up[0].reqId && wp.data.cur === null, '★ 3-6 闻喜库收到「没有受理」、照片件数一样没改再点：新 ID，交上去了');

  console.log('\n④ 被移除的账号');
  seed();
  const K41 = RID('staff-1');
  as('o-gs'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K41 }, CS));
  ok(r.ok, '　员工提交成功');
  S.users.find(u => u._openid === 'o-gs').status = 'removed';
  as('o-gs'); r = await api.main({ action: 'qReqResult', id: K41 });
  ok(!r.ok || r.data.found === false, '★ 4-1 被移除后查自己的键：查不到');
  as('o-gs'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K41 }, CS));
  ok(!r.ok && !r.again && S.customer_stock_jobs.length === 1, '4-2 被移除后同键重交：拒、不回原结果、不重放（' + r.msg + '）');
  S.users.push(U('gs2', 'guest', { company: A, companyKey: A, companyRole: 'staff' }));
  as('o-gs2'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K41 }, CS));
  ok(!r.ok && /冲突/.test(r.msg), '4-3 新身份拿同一个键：「提交编号冲突」');

  console.log('\n⑤ 其他');
  seed();
  const K51 = RID('keep-1');
  as('o-guest'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: K51 }, CS));
  const keys = Object.keys(rec(K51)).sort();
  const allowed = ['_id', 'openid', 'action', 'obj', 'digest', 'seenRev', 'code', 'at', 'atMs', 'bizId', 'data', 'orig', 'msg', 'done', 'doneCols', 'tomb', 'dv', 'aliasOf', 'renewedTo', 'byUid', 'byName', 'byRole'];   // 2026-09-27 U4：完成点落单时的操作者 ID、姓名、岗位（员工身份，不是客户内容）；2026-09-24 F11 ⑦⑨：完成点、碰过的集合名、墓碑标记（都不是内容）；2026-09-25 返修 38 / 39：摘要格式、别名链（编号，不是内容）
  const dataKeys = Object.keys(rec(K51).data || {});
  ok(keys.every(k => allowed.indexOf(k) >= 0) && dataKeys.every(k => ['_id', 'id', 'code', 'planId', 'orderId', 'jobId', 'schemeCode', 'again'].indexOf(k) >= 0)
    && JSON.stringify(rec(K51)).indexOf('13899990000') < 0, '★ 5-1 reqResults 只存白名单（' + keys.join(',') + ' ｜ data：' + dataKeys.join(',') + '），没有司机号码、没有整份返回');
  const K52 = RID('keep-fund');
  as('o-boss'); r = await api.main({ action: 'addFundBatch', reqId: K52, date: '2026-09-24', amount: 1000 });
  ok(r.ok && r.data.fundLimit && !('fundLimit' in (rec(K52).data || {})) && !('batch' in (rec(K52).data || {})), '　额度批次：返回里有额度和批次，reqResults 一样不存（' + Object.keys(rec(K52).data || {}).join(',') + '）');
  const n0 = S.reqResults.length;
  as('o-boss'); await api.main({ action: 'getConfig', reqId: RID('read-1') });
  as('o-keeper'); await api.main({ action: 'custStockList', reqId: RID('read-2') });   // 2026-09-24 第 1-2 批 F12（设计盯改）：exportCustStock 是写动作、已挪出 REQ_SKIP，读类例子换成 custStockList
  as('o-guest'); await api.main({ action: 'myPlans', reqId: RID('read-3') });
  ok(S.reqResults.length === n0, '5-2 读类（getConfig / custStockList / myPlans）带 reqId：不进表');
  S.plans = [Object.assign(PLAN('P5', 'pending'), { reqId: 'rX', lastReqId: 'rY', doneReqId: 'rZ' })];
  S.orders = [{ _id: 'O5', code: 'SJTH-5', mode: 'out', date: '2026-09-24', voided: false, salesOpenid: 'o-sA', orgUnit: '公司领导', items: ROWS, logs: [], reqId: 'rX', lastReqId: 'rY', doneReqId: 'rZ' }];
  S.customer_stock_jobs = [{ _id: 'cs_5', code: 'KC-5', direction: 'in', status: 'pending_approval', customerOpenid: 'o-guest', companyKey: A, company: A, truck: '晋A1', rows: [], logs: [], reqId: 'rX', lastReqId: 'rY', doneReqId: 'rZ', createTime: new Date() }];
  const outs = [];
  as('o-boss'); outs.push(await api.main({ action: 'qPlanDoc', id: 'P5' }));
  as('o-keeper'); outs.push(await api.main({ action: 'qOrderDoc', id: 'O5' }));
  as('o-guest'); outs.push(await api.main({ action: 'qCustStockDoc', id: 'cs_5' }));
  as('o-boss'); outs.push(await api.main({ action: 'qPlans', status: 'pending' }));
  as('o-guest'); outs.push(await api.main({ action: 'custStockList' }));
  const leak = outs.map(x => JSON.stringify(x.data || {})).filter(s => /"(reqId|lastReqId|doneReqId|reqTrail|doneReqs)"/.test(s));
  ok(outs.every(x => x.ok) && leak.length === 0, '★ 5-5 qPlanDoc / qOrderDoc / qCustStockDoc / qPlans / custStockList 都不下发 reqId 三样（' + outs.map(x => x.ok ? 'ok' : x.msg).join('｜') + '）');

  console.log('\n⑥ 三次返修 A：error + 明确查不到 → 没有受理（f11_err_none）');
  seed();
  S.plans = [PLAN('P6', 'pending')];
  const K61 = RID('err-none');
  as('o-boss'); await api.main({ action: 'reviewPlan', id: 'P6', planId: 'P6', pass: true, reqId: K61 });
  S.plans = [PLAN('P6', 'pending')]; S.orders = S.orders.filter(o => o.mode === 'in');
  Object.assign(rec(K61), { code: 'error', done: false });   // 2026-09-24 F11 ⑦：error 就不会有完成点
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P6', planId: 'P6', pass: true, reqId: K61 });
  // 2026-09-24 F11 ⑧：error 且没痕迹，但 reviewPlan 没逐动作证明 → 结果未明，不记 void、不重跑
  ok(!r.ok && r.unknown && !r.notAccepted && rec(K61).code !== 'void' && S.plans[0].status === 'pending', '★ error 且业务单上明确没痕迹、没逐动作证明：结果未明（不记 void），不重跑（' + r.msg + '）');
  S.__throwOn = { plans: 'database request timeout' }; Object.assign(rec(K61), { code: 'error', done: false });
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P6', planId: 'P6', pass: true, reqId: K61 });
  S.__throwOn = null;
  ok(!r.ok && r.unknown === true, '　查询本身超时：照旧「结果未明」');
  // 第二次提交（前端换新 ID）就能交上
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P6', planId: 'P6', pass: true, reqId: RID('err-none-2') });
  ok(r.ok && S.plans[0].status === 'approved', '　换新 ID 再交：交上了');

  console.log('\n⑦ 三次返修 B：晚到的写（f11_late）');
  seed();
  const realNow = Date.now; let off = 0; Date.now = () => realNow() + off;
  try {
    const K71 = RID('late-1'), BODY7 = { mode: 'in', stockOwner: '', truck: '晋A70001', date: '2026-09-24', party: '建龙', items: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 30, pieces: 15 }] };
    let release; S.__hold = { col: 'counters', p: new Promise(res => { release = res; }) };
    as('o-keeper'); const pA = api.main({ action: 'addOrder', order: BODY7, reqId: K71 });
    await flush();
    off = 61000;   // 卡了 61 秒
    as('o-keeper'); r = await api.main({ action: 'addOrder', order: BODY7, reqId: K71 });
    ok(!r.ok && r.unknown && !r.notAccepted, '　同键 61 秒后再来：没有痕迹也不回「没有受理」，结果未明（2026-09-24 F11 ⑧）（' + r.msg + '）');
    as('o-keeper'); r = await api.main({ action: 'addOrder', order: BODY7, reqId: RID('late-2') });
    ok(r.ok, '　换新 ID 交上：建了 1 张');
    release(); as('o-keeper'); const rA = await pA;
    const ins = S.orders.filter(o => o.truck === '晋A70001');
    ok(ins.length === 1 && !rA.ok && rec(K71).code !== 'ok' && rec(K71).done !== true, '★ 卡住的那次醒来：写库被拦（跑了 45 秒以上），最后只有 1 张；reqResults 不是 ok、没有完成点（' + ins.length + ' 张，' + rec(K71).code + '，' + (rA.msg || '').slice(0, 20) + '）');
  } finally { Date.now = realNow; }
  // 2026-09-27 74：F11 核心挪进 reqcore.js（api 正本），源码核两份一起读；停写时长改成工厂入参 lateMs
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/reqcore.js'), 'utf8');
  const CFG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/config.json'), 'utf8'));
  const PMS = Number((SRC.match(/const REQ_PENDING_MS = (\d+);/) || [])[1]), LMS = Number((SRC.match(/(?:const REQ_LATE_MS = |lateMs: )(\d+)/) || [])[1]);
  ok(PMS >= 2 * CFG.timeout * 1000 && PMS > LMS && LMS > CFG.timeout * 1000, 'B① pending 门槛 ' + PMS / 1000 + ' 秒 ≥ 超时 ' + CFG.timeout + ' 秒的 2 倍，且大于写库截止 ' + LMS / 1000 + ' 秒');
  ok(!/云函数超时 60 秒/.test(SRC), '　注释不再写「云函数超时 60 秒」');

  console.log('\n⑧ reqResults 30 天清理');
  seed();
  const D = 86400000, now8 = Date.now();
  S.reqResults = [{ _id: 'rOLD', atMs: now8 - 31 * D, code: 'ok' }, { _id: 'rOLD2', atMs: now8 - 40 * D, code: 'void' }, { _id: 'rNEW', atMs: now8 - 29 * D, code: 'ok' }];
  as(''); r = await api.main({ Type: 'Timer', nowMs: now8 });
  // 2026-09-24 F11 ⑨（Codex 第七八轮）：30 天前的不删、转墓碑（清掉回话内容，留结果码）——第 31 天的迟到重试不会重办
  ok(r.ok && r.data.reqSwept === 2 && S.reqResults.length === 3 && S.reqResults.filter(x => x.tomb === true).map(x => x._id).sort().join(',') === 'rOLD,rOLD2' && S.reqResults.find(x => x._id === 'rOLD').code === 'ok', '★ 定时器（同 overdueSweep 入口）把 30 天前的 2 条转墓碑（不删、结果码还在），29 天的不动（转了 ' + (r.data && r.data.reqSwept) + ' 条）');
  as(''); r = await api.main({ Type: 'Timer', nowMs: now8 });
  ok(r.ok && r.data.reqSwept === 0, '　再跑一次：已是墓碑的不重复处理（' + (r.data && r.data.reqSwept) + '）');
  delete S.reqResults; S.__missing = ['reqResults'];
  as(''); r = await api.main({ Type: 'Timer', nowMs: now8 });
  ok(r.ok, '　集合还没建：定时器照常跑完'); S.__missing = [];

  console.log('\n⑨ F11 ⑥ 五样逐项比对 / 审计 / 首次原始结果');
  seed();
  S.plans = [PLAN('P1', 'pending'), PLAN('P2', 'pending')];
  const K9 = RID('six-1');
  as('o-admin'); r = await api.main({ action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, reqId: K9 });
  ok(r.ok, '　运维批准 P1（键 K）');
  const audits = () => S.oplogs.filter(x => x.result === 'denied');
  const tries = [
    ['6-1 换动作', 'o-admin', { action: 'markPlanExported', id: 'P1', reqId: K9 }, '动作对不上', /冲突/],
    ['6-2 换对象', 'o-admin', { action: 'reviewPlan', id: 'P2', planId: 'P2', pass: true, reqId: K9 }, '对象对不上', /冲突/],
    ['6-3 换所见版本', 'o-admin', { action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, seenRev: 3, reqId: K9 }, '版本对不上', /冲突/],
    ['6-4 换内容', 'o-admin', { action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, note: '加一句 13811112222', reqId: K9 }, '内容对不上', /内容和上次不一样/],
    ['6-5 别人拿 K', 'o-boss', { action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, reqId: K9 }, '提交人对不上', /冲突/]];
  for (const [label, who, ev, why, re] of tries) {
    const n = audits().length;
    as(who); r = await api.main(ev);
    const a = audits()[audits().length - 1] || {};
    ok(!r.ok && re.test(r.msg) && audits().length === n + 1 && a.why === why, '★ ' + label + '：拒（' + r.msg + '），审计记 denied「' + a.why + '」');
  }
  const aj = JSON.stringify(audits());
  ok(audits().length === 5 && aj.indexOf('13811112222') < 0 && aj.indexOf('加一句') < 0, '6-6 审计里没有请求内容、号码');
  const R9 = rec(K9);
  ok(R9.openid === 'o-admin' && R9.action === 'reviewPlan' && R9.obj === 'P1' && R9.digest && ('seenRev' in R9), '6-7 五样分开记（提交人、动作、对象 P1、摘要、版本）');
  // 2026-09-24 返修 28：摘要加盐——墓碑里的摘要不等于事件的裸 sha256（拿常见手机号、证件号撞不出来）
  { const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/reqcore.js'), 'utf8');   // 2026-09-27 74：摘要挪进 reqcore.js
    ok(/return reqSalted\(stableJson\(o\)\)\.slice\(0, 40\);/.test(src) && /process\.env\.REQ_DIGEST_SALT/.test(src), '返修 28：内容摘要加盐（盐走云函数环境变量 REQ_DIGEST_SALT）'); }
  ok(R9.orig && R9.orig.no && R9.orig.stCode === 'keeper_export' && R9.orig.stLabel === '待库管导出' && R9.orig.nextRole === 'keeper' && R9.orig.qty === 1 && JSON.stringify(R9).indexOf('13811112222') < 0,
    '　原始结果：单号 ' + (R9.orig && R9.orig.no) + '、' + (R9.orig && R9.orig.stLabel) + '、下一岗位 ' + (R9.orig && R9.orig.nextRoleName) + '、数量；没有号码');
  as('o-keeper'); r = await api.main({ action: 'markPlanExported', id: 'P1', reqId: RID('six-next') });
  ok(r.ok && S.plans[0].exported === true, '　P1 往下走（库管导出）');
  as('o-admin'); r = await api.main({ action: 'qReqResult', id: K9 });
  ok(r.ok && r.data.orig && r.data.orig.stCode === 'keeper_export', '★ 6-8 qReqResult 回提交时的状态（待库管导出），不是现在的（' + (r.data.orig && r.data.orig.stLabel) + '）');
  as('o-admin'); r = await api.main({ action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, reqId: K9 });
  ok(r.ok && r.again && r.data.orig && r.data.orig.stCode === 'keeper_export', '　同键重交：回原结果带当时状态');
  // 6-9 / 6-10 结果没落、按完成标记找回
  Object.assign(rec(K9), { code: 'pending', orig: null }); age(K9, 61000);
  S.plans[0].doneReqId = K9;   // 前提「单上有完成标记」（导出那次把它换成了自己的键）
  const hk = (S.plans[0].stHist || []).some(h => h.reqId === K9);
  as('o-admin'); r = await api.main({ action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, reqId: K9 });
  ok(hk && r.ok && r.data.orig && r.data.orig.stCode === 'keeper_export' && r.data.orig.nextRole === 'keeper', '★ 6-9 结果没落、状态历史里有 K 那条：回当时的状态和下一岗位');
  Object.assign(rec(K9), { code: 'pending', orig: null }); age(K9, 61000);
  S.plans[0].stHist = (S.plans[0].stHist || []).filter(h => h.reqId !== K9); S.plans[0].doneReqId = K9;
  as('o-admin'); r = await api.main({ action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, reqId: K9 });
  ok(r.ok && r.data.orig && r.data.orig.stLabel === '已完成' && r.data.orig.note === '当时状态未记下' && !r.data.orig.stCode, '★ 6-10 状态历史里没有 K：单号 +「已完成」+「当时状态未记下」，不回现在的状态');

  const a5 = audits()[0] || {};
  ok(a5.reqId === K9 && !('changes' in a5) && !('note' in a5 && /1381111/.test(a5.note)), '③ 审计记了提交编号 reqId（只记编号，不记内容）');
  // ② 客户存货的原始结果按 rows 加吨数
  seed();
  const KQ = RID('cs-qty');
  as('o-guest'); r = await api.main(Object.assign({ action: 'submitCustStock', reqId: KQ }, CS));
  ok(r.ok && rec(KQ).orig && rec(KQ).orig.qty === 10 && rec(KQ).orig.no, '② 客户存货单没有 totalWeight：原始结果数量按 rows 加总（' + (rec(KQ).orig && rec(KQ).orig.qty) + ' 吨）');
  // ④ 对象带车牌：闻喜库同一单换车
  S.users.push(U('wx', 'wenxi'));
  const KW = RID('wx-truck');
  as('o-wx'); await api.main({ action: 'uploadWenxiBill', id: 'O-none', truck: '晋A11111', bill: ['cloud://b'], reqId: KW });
  // 2026-09-24 返修 28（审核 5e-28）：墓碑里只留单号，车牌换成加盐摘要（同一车同一串，照样认得出换车）
  ok(/^O-none\|t[0-9a-f]{16}$/.test(rec(KW).obj) && !/晋A/.test(JSON.stringify(rec(KW))), '④ 对象 = 单号 + 车牌摘要（记录里不留车牌原文）（' + rec(KW).obj + '）');
  const na = S.oplogs.filter(x => x.result === 'denied').length;
  as('o-wx'); r = await api.main({ action: 'uploadWenxiBill', id: 'O-none', truck: '晋A22222', bill: ['cloud://b'], reqId: KW });
  const aw = S.oplogs.filter(x => x.result === 'denied').pop() || {};
  ok(!r.ok && S.oplogs.filter(x => x.result === 'denied').length === na + 1 && aw.why === '对象对不上', '★ ④ 同键换车：审计写「对象对不上」（不是内容对不上）');

  const KW2 = RID('wx-truck-arr');
  as('o-wx'); await api.main({ action: 'uploadWenxiBill', id: 'O-none', truck: ['晋A11111', '晋A22222'], bill: ['cloud://b'], reqId: KW2 });
  const nb2 = S.oplogs.filter(x => x.result === 'denied').length;
  as('o-wx'); r = await api.main({ action: 'uploadWenxiBill', id: 'O-none', truck: ['晋A11111', '晋A33333'], bill: ['cloud://b'], reqId: KW2 });
  const aw2 = S.oplogs.filter(x => x.result === 'denied').pop() || {};
  ok(!r.ok && S.oplogs.filter(x => x.result === 'denied').length === nb2 + 1 && aw2.why === '对象对不上' && /^O-none\|t[0-9a-f]{16}$/.test(rec(KW2).obj) && !/晋A/.test(rec(KW2).obj), '★ ④ 车牌是数组（多车）换了一辆：也记「对象对不上」（' + rec(KW2).obj + '）');

  console.log('\n⑩ 收尾：reqEnd 写完成标记前也判 45 秒');
  seed();
  S.plans = [PLAN('P10', 'pending')];
  {
    const realNow = Date.now; let off = 0; Date.now = () => realNow() + off;
    try {
      const K10 = RID('late-end'); let rel;
      S.__hold = { col: 'plans', skip: 5, p: new Promise(res => { rel = res; }) };   // 放过前 5 次读（动作本身），卡在动作写完之后、reqEnd 写完成标记之前
      as('o-admin'); const p10 = api.main({ action: 'reviewPlan', id: 'P10', planId: 'P10', pass: true, reqId: K10 });
      await flush(); off = 46000; rel(); await p10;
      ok(S.plans[0].status !== 'pending' && !hasDone(S.plans[0], K10) && !S.orders.some(o => o.planId === 'P10' && hasDone(o, K10)), '★ 动作写完、reqEnd 已过 45 秒：不写完成标记 doneReqId');
    } finally { Date.now = realNow; S.__hold = null; }
  }

  console.log(bad ? ('\n❌ d229 有 ' + bad + ' 处不对') : '\n✅ d229 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
