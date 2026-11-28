// d770 · 提交三态与防重逐类反例（2026-10-05 wsf；用户 10-05「本版优先保证……提交三态与防重……逐项交证据」；待用户定 §八-8③；Codex 0001 函第四节、0002 函 D-2）
// 真前端共用层（utils/api.js + utils/submitFlow.js + utils/user.js）接真云函数（lab/load.js 内存库），wx 桩带真手机存储；
// 「重启」= 清掉前端模块缓存、手机存储留着、重新取身份（同冷启动）。每类一个代表动作，各跑六种：
//   S1 响应丢了（服务端已办成）且查结果也断网 → 结果未明；网好了用原编号查到「办成」
//   S2 同一份内容再点 → 同一编号，服务端回原结果，只落一笔
//   S3 同一编号、内容不同 → 服务端拒（「内容和上次不一样」），不落第二笔
//   S4 上一次结果未明、这次改了内容 → 先提示；「先查上次」不发新的、交回原编号；「重新提交」换新编号
//   S5 结果未明后重启小程序（另：不重启过 31 分钟）→ 同一份内容复用原编号、只落一笔；重启后改内容同样先提示
//   S6 连点两下 / 两次同时发 → 只发一次、只落一笔
// 用法：node lab/d770_f11_bizkey_e2e.js [类名]；末行「d770 通过 N、失败 M」，有失败退出码 1。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const crypto = require('crypto');
const { load, S, as } = require('./load');
const srv = load('cloudfunctions/api/index.js');
const MP = path.join(__dirname, '..', 'miniprogram');
let pass = 0, bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) pass++; else bad++; };
const tick = () => new Promise(r => setTimeout(r, 5));

// ── wx 桩：真存储；callFunction 进真云函数；可注入「办成了但响应丢了」「查结果也断网」 ──
const store = {};
const F = { lose: '', qfail: false, who: '' };
const sent = [];
let modals = [], sheets = [], answer = null;
const NET = () => Object.assign(new Error('cloud.callFunction:fail request:fail timeout'), { errCode: -1 });
global.wx = {
  cloud: { init() {}, callFunction: async (o) => {
    const d = JSON.parse(JSON.stringify(o.data || {}));
    sent.push(d);
    if (d.action === 'qReqResult' && F.qfail) throw NET();
    as(F.who);
    const r = await srv.main(d);
    if (F.lose && d.action === F.lose) throw NET();
    return { result: r };
  } },
  getRandomValues: o => o.success({ randomValues: crypto.randomBytes(o.length) }),
  getStorageSync: k => (Object.prototype.hasOwnProperty.call(store, k) ? JSON.parse(store[k]) : ''),
  setStorageSync: (k, v) => { store[k] = JSON.stringify(v); },
  removeStorageSync: k => { delete store[k]; },
  getStorageInfoSync: () => ({ keys: Object.keys(store) }),
  showModal: o => { modals.push(o); if (answer !== null && o.success) setTimeout(() => o.success({ confirm: answer, cancel: !answer }), 0); },
  showActionSheet: o => { sheets.push(o); }, showToast() {}, showLoading() {}, hideLoading() {}, reLaunch() {},
  requestSubscribeMessage: o => o.success && o.success({}), getAccountInfoSync: () => ({ miniProgram: { appId: 'x' } })
};
global.getApp = () => ({ globalData: {} });
global.getCurrentPages = () => [];
let A, SF, US;
async function boot() {   // 冷启动：前端模块全部重载，手机存储不动
  Object.keys(require.cache).forEach(k => { if (k.indexOf(path.join(MP, 'utils')) === 0) delete require.cache[k]; });
  A = require(path.join(MP, 'utils/api.js'));
  SF = require(path.join(MP, 'utils/submitFlow.js'));
  US = require(path.join(MP, 'utils/user.js'));
  await US.fetchMe();
}
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'FAKE_o-' + id, name: 'FAKE_' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  ['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'oplogs', 'reqResults', 'reqVerify', 'bizIntents', 'audits', 'unit_stock_jobs', 'unit_stock_bal', 'unit_stock_ledger', 'unit_stock_fixes', 'unit_stock_diffs'].forEach(n => { S[n] = []; });
  S.users = [U('boss', 'boss', { orgUnit: '公司领导' }), U('sales', 'sales', { orgUnit: '贸易分公司' }), U('keeper', 'keeper', { orgUnit: '贸易分公司' }), U('admin', 'admin')];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: 'x', at: new Date() }] }];
}
const okRes = a => S.reqResults.filter(x => x.action === a && x.code === 'ok').length;
const mkOut = (over) => Object.assign({ _id: 'O1', _openid: 'FAKE_o-keeper', code: 'SJTH-202609-010', salesOpenid: 'FAKE_o-sales', salesManager: 'FAKE_sales',
  mode: 'out', channel: 'external', payStatus: 'paid', voided: false, date: '2026-10-03', party: 'FAKE_客户', truck: 'FAKE_TRUCK1',
  items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3300, saleAmount: 33000 }], totalWeight: 10, totalPieces: 4, totalSale: 33000,
  settleStatus: 'none', saleSettleStatus: 'none', saleInvoiceStatus: 'none', logs: [], createTime: new Date() }, over || {});
async function srvAs(who, ev) { as(who); return srv.main(Object.assign({ _fv: 2, reqId: 'r' + crypto.randomBytes(16).toString('hex') }, ev)); }

// ── 每类一个代表动作：who 谁点、seed 造数、body 原内容、body2 同一件事改了内容、landed 落了几笔 ──
const CATS = {
  提交: { action: 'addFundBatch', who: 'FAKE_o-boss', seed() {},
    pre: async () => { const x = await A.call('openIntent', { kind: 'fund' }); return { it: String((x && x.intentId) || '') }; },
    body: c => ({ date: '2026-10-04', amount: 500000, note: '', payRef: '', intentId: c.it }), body2: c => ({ date: '2026-10-04', amount: 600000, note: '', payRef: '', intentId: c.it }),
    landed: () => S.millstock[0].fundBatches.length - 1 },
  审批: { action: 'reviewUser', who: 'FAKE_o-boss', seed() { S.users.push(U('newbie', 'guest', { status: 'pending' })); },
    body: () => ({ id: 'u-newbie', pass: true, note: '' }), body2: () => ({ id: 'u-newbie', pass: false, note: 'FAKE_不批' }),
    landed: () => okRes('reviewUser') },
  撤回: { action: 'cancelRequest', who: 'FAKE_o-sales', seed: async () => { S.orders.push(mkOut()); const r = await srvAs('FAKE_o-sales', { action: 'applyRequest', orderId: 'O1', type: 'void', reason: 'FAKE_填错' }); if (!r.ok) throw new Error('造数 applyRequest：' + r.msg); },
    body: () => ({ id: S.requests[0]._id }), body2: null,
    landed: () => okRes('cancelRequest') },
  改单: { action: 'applyRequest', who: 'FAKE_o-sales', seed() { S.orders.push(mkOut()); },
    body: () => ({ orderId: 'O1', type: 'void', reason: 'FAKE_填错了' }), body2: () => ({ orderId: 'O1', type: 'void', reason: 'FAKE_车号不对' }),
    landed: () => S.requests.length },
  结算: { action: 'settleSale', who: 'FAKE_o-sales', seed() { S.orders.push(mkOut()); },
    body: () => ({ id: 'O1', prices: [{ spec: 'Φ16×9000', price: 3200 }] }), body2: () => ({ id: 'O1', prices: [{ spec: 'Φ16×9000', price: 3250 }] }),
    landed: () => okRes('settleSale') },
  开票: { action: 'markSaleInvoice', who: 'FAKE_o-sales', seed() { S.orders.push(mkOut()); },
    body: () => ({ id: 'O1', on: true, no: 'FAKE_INV1' }), body2: () => ({ id: 'O1', on: true, no: 'FAKE_INV2' }),
    landed: () => okRes('markSaleInvoice') },
  出入库: { action: 'addOrder', who: 'FAKE_o-keeper', seed() {},
    body: () => ({ order: { mode: 'in', stockOwner: '', date: '2026-10-04', party: 'FAKE_供方', truck: 'FAKE_TRUCK2', items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 10, pieces: 5 }] } }),
    body2: () => ({ order: { mode: 'in', stockOwner: '', date: '2026-10-04', party: 'FAKE_供方', truck: 'FAKE_TRUCK2', items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 12, pieces: 6 }] } }),
    landed: () => S.orders.filter(o => o.mode === 'in').length },
  寄存: { action: 'submitUnitIn', who: 'FAKE_o-sales', seed() {},
    body: () => ({ unit: '贸易分公司', date: '2026-10-04', truck: 'FAKE_TRUCK3', driver: 'FAKE_driver', driverPhone: '', rows: [{ spec: 'Φ16×9000', pieces: 2, weight: 1 }] }),
    body2: () => ({ unit: '贸易分公司', date: '2026-10-04', truck: 'FAKE_TRUCK3', driver: 'FAKE_driver', driverPhone: '', rows: [{ spec: 'Φ16×9000', pieces: 3, weight: 1.5 }] }),
    landed: () => S.unit_stock_jobs.length }
};
const sentOf = a => sent.filter(x => x.action === a);
async function fresh(C) {
  base(); Object.keys(store).forEach(k => delete store[k]);
  F.lose = ''; F.qfail = false; F.who = C.who; answer = null; modals = []; sheets = []; sent.length = 0;
  await C.seed(); await boot(); SF.clearFlow(); await US.fetchMe();
  return C.pre ? await C.pre() : {};
}
async function unknownOnce(C, c, body) {   // 服务端办成、响应丢、查结果也断网 → 结果未明
  F.lose = C.action; F.qfail = true;
  let e = null; await SF.submitFlow(C.action, body || C.body(c)).catch(x => { e = x; });
  F.lose = ''; F.qfail = false;
  return e;
}
async function runCat(name) {
  const C = CATS[name], a = C.action;
  console.log('\n【' + name + '】' + a);
  // S1
  let c = await fresh(C);
  const e1 = await unknownOnce(C, c);
  const R = e1 && e1.reqId;
  const q = R ? await A.queryReq(R).catch(() => null) : null;
  ok(!!(e1 && e1.unknown && R && C.landed() === 1 && q && q.found && q.code === 'ok'), name + ' S1 超时结果未明（不说失败）→ 网好了用原编号查到办成，只落 1 笔（落 ' + C.landed() + '）');
  // S2
  modals = [];
  let r2 = null, e2 = null; await SF.submitFlow(a, C.body(c)).then(x => { r2 = x; }, x => { e2 = x; });
  const s2 = sentOf(a).pop() || {};
  ok(!e2 && !!r2 && s2.reqId === R && C.landed() === 1, name + ' S2 同一份内容再点：同一编号、服务端回原结果（按成功走' + (modals.some(m => m.title === '已提交上') ? '，弹「已提交上」' : '，本动作回放不带提交时那一行') + '），仍只 1 笔' + (e2 ? '（' + e2.message + '）' : ''));
  // S3
  if (C.body2) {
    as(C.who); const r3 = await srv.main(Object.assign({ action: a, _fv: 2, reqId: R }, C.body2(c)));
    ok(!r3.ok && /内容和上次不一样/.test(r3.msg || '') && C.landed() === 1, name + ' S3 同一编号换内容：服务端拒「' + (r3.msg || '') + '」，不落第二笔');
  } else ok(true, name + ' S3 不适用：请求体只有单号，同一件事没有「换内容」');
  // S4
  if (C.body2) {
    c = await fresh(C);
    const e4 = await unknownOnce(C, c); const R4 = e4 && e4.reqId;
    const n0 = sentOf(a).length; modals = []; answer = false;
    let e4b = null; await SF.submitFlow(a, C.body2(c)).catch(x => { e4b = x; });
    const asked = modals.find(m => m.title === '上一次还没确认是否提交上');
    ok(!!(asked && e4b && e4b.unknown && e4b.reqId === R4 && sentOf(a).length === n0), name + ' S4a 上一次未明、改了内容：先提示；「先查上次」不发新的，交回原编号给三条出路');
    A.alert('', e4b); ok(sheets.length > 0 && sheets[sheets.length - 1].itemList[0] === '查看这张单现在的状态', name + ' S4b 「先查上次」接上共用三条出路');
    modals = []; answer = true;
    let r4 = null, e4c = null; await SF.submitFlow(a, C.body2(c)).then(x => { r4 = x; }, x => { e4c = x; });
    const s4 = sentOf(a).pop() || {};
    ok(!!(modals.some(m => m.title === '上一次还没确认是否提交上') && s4.reqId && s4.reqId !== R4), name + ' S4c 「重新提交」：换新编号发出（' + (e4c ? '服务端回：' + e4c.message : '已办') + '）');
    answer = null;
  } else ok(true, name + ' S4 不适用：请求体只有单号');
  // S5 重启
  c = await fresh(C);
  const e5 = await unknownOnce(C, c); const R5 = e5 && e5.reqId;
  await boot(); const c5 = C.pre ? await C.pre() : c; modals = [];
  let e5b = null; await SF.submitFlow(a, C.body(c5)).catch(x => { e5b = x; });
  const s5 = sentOf(a).pop() || {};
  ok(!!(R5 && s5.reqId === R5 && !e5b && C.landed() === 1), name + ' S5a 结果未明后重启小程序：同一份内容复用原编号、回原结果，只落 1 笔（落 ' + C.landed() + '）' + (e5b ? '（' + e5b.message + '）' : ''));
  if (C.body2) {
    c = await fresh(C);
    await unknownOnce(C, c);
    await boot(); const c6 = C.pre ? await C.pre() : c; modals = []; answer = false;
    const n1 = sentOf(a).length;
    let e5c = null; await SF.submitFlow(a, C.body2(c6)).catch(x => { e5c = x; });
    ok(!!(modals.some(m => m.title === '上一次还没确认是否提交上') && e5c && e5c.unknown && sentOf(a).length === n1), name + ' S5b 重启后改了内容：同样先提示、不直接发新的');
    answer = null;
  }
  c = await fresh(C);
  const e5d = await unknownOnce(C, c); const R5d = e5d && e5d.reqId;
  const real = Date.now; const t0 = real(); Date.now = () => t0 + 31 * 60 * 1000;
  try { await SF.submitFlow(a, C.body(c)).catch(() => {}); } finally { Date.now = real; }
  ok((sentOf(a).pop() || {}).reqId === R5d && C.landed() === 1, name + ' S5c 结果未明过 31 分钟（不重启）：仍用原编号，只落 1 笔');
  // S6
  c = await fresh(C);
  const n6 = sentOf(a).length;
  const p1 = SF.submitFlow(a, C.body(c)), p2 = SF.submitFlow(a, C.body(c));
  let done2 = false; p2.then(() => { done2 = true; }, () => { done2 = true; });
  await p1.catch(() => {}); await tick();
  ok(sentOf(a).length === n6 + 1 && C.landed() === 1 && !done2, name + ' S6 连点两下 / 同时两次：只发 1 次、只落 1 笔（发 ' + (sentOf(a).length - n6) + '）');
}
(async () => {
  const only = process.argv[2];
  for (const n of Object.keys(CATS)) if (!only || only === n) await runCat(n);
  console.log((bad ? '❌ ' : '✅ ') + 'd770 通过 ' + pass + '、失败 ' + bad);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
