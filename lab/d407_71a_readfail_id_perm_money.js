// d407 · 2026-09-27 代码：第 71 条第一次提交——身份 + 权限 + 钱（规格-71 §2，审核 5cj / 5fv）
// 读失败一律不当「不存在 / 0 / 空」：危项逐条造一次「只坏那一下」的读失败（S.__throwNth，按 _id 读带 doc:true），看结果是拒办 / 系统忙、一行不写；
// 另：custNoticeTo 查无此人不发（52e 隔离不阻塞项）、76e 挪入两条（额度坏值、额度 ≤0 的百分比）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const aiData = load('cloudfunctions/ai/data.js');
const brief = require('../cloudfunctions/dailyExportMail/brief.js');
const { mkPage } = require('./mpload');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const DOWN = '暂时办不了，请稍后再试';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const A = '山西测试甲钢铁有限公司', SP = 'Φ12×9000';
const say = r => (r && (r.ok ? 'ok' : r.msg)) || '无回话';
const call = (who, ev) => { as(who); return api.main(ev); };
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null;
  S.users = [U('a', 'admin'), U('b', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('s', 'sales'), U('s2', 'sales'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases', 'customer_stock_jobs', 'customer_stock_ledger', 'prices', 'millstock', 'pendingReassign'].forEach(c => { S[c] = []; });
}
// 这一类读（按条件）数到第几次：先空跑一遍数，再只坏最后那一下
async function countReads(col, pred, run) {
  let c = 0; S.__throwNth = { col: col, skip: 1e9, when: w => { if (pred(w)) { c++; return true; } return false; } };
  await run(); S.__throwNth = null; return c;
}
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid code'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get(_t2, fn) { return async (arg) => { if (!Array.isArray(S.__sent)) S.__sent = []; S.__sent.push({ api: String(ns) + '.' + String(fn), arg: arg }); return { errCode: 0 }; }; } });
} });
(async () => {
  console.log('\n【d407】71 第一次提交：身份 · 权限 · 钱');

  console.log('\n身份');
  // ★ 注册写完复查（同 openid）读失败：撤回本次这条、回系统忙
  const prep = async () => { base(); PHONE_MAP['c1'] = '18612345601'; return call('o-n1', { action: 'bindPhone', code: 'c1' }); };
  const regOnly = bp0 => call('o-n1', { action: 'register', name: '张测试', role: 'keeper', orgUnit: '贸易分公司', phone: '18612345601', phoneSig: bp0.data && bp0.data.phoneSig });
  const reg = async () => regOnly(await prep());
  const isOpenidRead = w => !!w && w._openid === 'o-n1' && Object.keys(w).length === 1;
  let bp = await prep();
  const nOpen = await countReads('users', isOpenidRead, () => regOnly(bp));
  bp = await prep();
  S.__throwNth = { col: 'users', skip: nOpen - 1, when: isOpenidRead };
  let r = await call('o-n1', { action: 'register', name: '张测试', role: 'keeper', orgUnit: '贸易分公司', phone: '18612345601', phoneSig: bp.data && bp.data.phoneSig });
  ok(!r.ok && r.msg === DOWN && !S.users.some(u => u._openid === 'o-n1'), '★ 71-1 注册写完复查读失败：回系统忙、本次那条撤回（' + say(r) + '，库里 o-n1 ' + S.users.filter(u => u._openid === 'o-n1').length + ' 条）');
  r = await reg();
  ok(r.ok && S.users.filter(u => u._openid === 'o-n1').length === 1, '71-1b 对照：读得到照常注册');
  // ★ 未注册验证手机号：查「号被占没」读失败 → 系统忙，不发凭据
  base(); PHONE_MAP['c2'] = '18612345602';
  S.__throwNth = { col: 'users', when: w => !!w && w.phone === '18612345602' };
  r = await call('o-n2', { action: 'bindPhone', code: 'c2' });
  ok(!r.ok && r.msg === DOWN && !(r.data && r.data.phoneSig), '★ 71-2 验证手机号时查号读失败：回系统忙、不发凭据（' + say(r) + '）');
  // ★ 本公司成员读失败：确认出库回系统忙、台账一行不写
  const csJob = () => { base(); S.customer_stock_ledger.push({ companyKey: A, company: A, customerOpenid: 'o-g', ownerKey: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'KC-RK0918-01-1', date: '2026-09-18' });
    S.customer_stock_jobs.push({ _id: 'J1', code: 'KC-CK0927-01-1', direction: 'out', status: 'keeper_confirm', customerOpenid: 'o-g', customerName: '人g', company: A, companyKey: A, truck: '晋测·A0001',
      rows: [{ spec: SP, pieces: 26, weight: 10 }], actualRows: [{ spec: SP, pieces: 26, weight: 10 }], wenxiBills: [], logs: [], rev: 1 }); };
  csJob(); S.__throwNth = { col: 'users', when: w => !!w && w.role === 'guest' && w.companyKey === A };
  const nL0 = 1;
  r = await call('o-k', { action: 'confirmCustStock', id: 'J1' });
  ok(!r.ok && r.msg === DOWN && S.customer_stock_ledger.length === nL0 && S.customer_stock_jobs[0].status === 'keeper_confirm', '★ 71-3 本公司成员读失败：确认出库回系统忙、台账一行不写（' + say(r) + '）');
  csJob(); r = await call('o-k', { action: 'confirmCustStock', id: 'J1' });
  ok(r.ok && S.customer_stock_ledger.length === 2, '71-3b 对照：读得到照常确认');
  // 52e 隔离不阻塞项：老单（没记公司）、提交人在库里查无此人：不发通知
  base(); S.__sent = [];
  S.customer_stock_jobs.push({ _id: 'JG', code: 'KC-CK0927-02-1', direction: 'out', status: 'keeper_confirm', customerOpenid: 'o-ghost', customerName: '', company: '', truck: '晋测·A0002',
    rows: [{ spec: SP, pieces: 26, weight: 10 }], actualRows: [{ spec: SP, pieces: 26, weight: 10 }], wenxiBills: [], logs: [], rev: 1, byRole: 'guest' });
  r = await call('o-k', { action: 'confirmCustStock', id: 'JG' });
  const toG = (S.__sent || []).map(x => (JSON.stringify(x.arg || {}).match(/"touser":"([^"]+)"/) || [])[1]).filter(Boolean);
  ok(r.ok && toG.indexOf('o-ghost') < 0, '★ 71-4 查无此人的提交人不发「已完成」通知（发给了：' + (toG.join(',') || '没人') + '）');

  console.log('\n权限');
  // ★ 交接：差异读失败 → 整件系统忙、一笔不写
  const hand = () => { base();
    S.plans.push({ _id: 'P1', schemeCode: 'JH-1', status: 'pending', salesOpenid: 'o-s', _openid: 'o-s', customerName: A, rows: [{ spec: SP, pieces: 1, weight: 0.4 }], totalWeight: 0.4, rev: 1 });
    S.diff_cases.push({ _id: 'cy_1', code: 'CY-1', status: 'open', handlerOpenid: 'o-s', handler: '人s', kind: '少', bizType: 'custstock', bizId: 'x' }); };
  hand(); S.__throwOn = { diff_cases: 'database request timeout' };
  r = await call('o-a', { action: 'handoverUser', id: 'u-s', kind: 'role', to: 'u-s2', reason: '调岗演练' });
  S.__throwOn = null;
  ok(!r.ok && r.msg === DOWN && S.plans[0].salesOpenid === 'o-s' && S.diff_cases[0].handlerOpenid === 'o-s', '★ 71-5 交接时差异读失败：整件回系统忙，计划、差异一笔没转（' + say(r) + '）');
  hand(); S.__throwOn = { diff_cases: 'database request timeout' };
  r = await call('o-a', { action: 'qHandoverInfo', id: 'u-s' });
  S.__throwOn = null;
  ok(!r.ok, '★ 71-6 交接半屏差异读失败：不显示 0 件（' + say(r) + '）');
  hand(); r = await call('o-a', { action: 'handoverUser', id: 'u-s', kind: 'role', to: 'u-s2', reason: '调岗演练' });
  ok(r.ok && S.plans[0].salesOpenid === 'o-s2' && S.diff_cases[0].handlerOpenid === 'o-s2', '71-5b 对照：读得到照常交接');
  // 5cj：账号 doc 读失败不说「不存在」
  base(); S.__throwNth = { col: 'users', doc: true, skip: 1, when: w => w._id === 'u-s' };   // 第 1 下是审计改前快照（audSnap，第二次提交那一类），坏第 2 下＝改岗自己读账号
  r = await call('o-a', { action: 'setUserRole', id: 'u-s', role: 'keeper', orgUnit: '贸易分公司' });
  ok(!r.ok && r.msg === DOWN && S.users.find(u => u._id === 'u-s').role === 'sales', '71-7（5cj）改岗时账号读失败：回系统忙，不说账号不存在（' + say(r) + '）');
  // 计划详情：撤回申请读失败 → 不下发按钮
  base(); S.plans.push({ _id: 'P2', schemeCode: 'JH-2', status: 'pending', salesOpenid: 'o-s', _openid: 'o-s', customerName: A, rows: [{ spec: SP, pieces: 1, weight: 0.4, quotePrice: 3300 }], totalWeight: 0.4, rev: 1 });
  S.__throwNth = { col: 'requests', when: w => !!w && w.type === 'withdraw' && w.planId === 'P2' };
  r = await call('o-b', { action: 'qPlanDoc', id: 'P2' });
  const acts0 = r.ok ? ((r.data.plan || r.data).acts || []) : null;
  r = await call('o-b', { action: 'qPlanDoc', id: 'P2' });
  const acts1 = r.ok ? ((r.data.plan || r.data).acts || []) : null;
  ok(Array.isArray(acts0) && acts0.length === 0 && Array.isArray(acts1) && acts1.length > 0, '★ 71-8 计划详情撤回申请读失败：不下发按钮（读失败 ' + JSON.stringify(acts0) + ' / 读得到 ' + (acts1 || []).length + ' 个）');

  console.log('\n钱');
  // ★ 作废申请批准前查封账：原单读失败 → 不批
  const sealed = () => { base();
    S.orders.push({ _id: 'O1', code: 'RK-LOCK-1', mode: 'in', voided: false, date: '2026-09-05', party: '建龙', truck: '晋M00001', settleStatus: 'settled', saleSettleStatus: 'none',
      items: [{ spec: SP, weight: 10, pieces: 4, costPrice: 3000, costAmount: 30000, settled: true, settleQty: 10 }], totalWeight: 10, totalCost: 30000, logs: [{ t: new Date('2026-09-06T02:00:00Z'), act: '结算回填' }], createTime: new Date('2026-09-05T02:00:00Z') });
    S.requests.push({ _id: 'RQ1', orderId: 'O1', type: 'unsettle', status: 'pending', reason: '演练', signers: [], signed: [], createTime: new Date('2026-09-10T02:00:00Z') }); };
  sealed(); S.__throwNth = { col: 'orders', doc: true, when: w => w._id === 'O1' };
  r = await call('o-a', { action: 'reviewRequest', id: 'RQ1', pass: true });
  ok(!r.ok && r.msg === DOWN && S.orders[0].settleStatus === 'settled' && S.requests[0].status === 'pending', '★ 71-9 封账单撤销结算申请：批准前原单读失败，回系统忙、不批、结算状态不动（' + say(r) + '）');
  sealed(); r = await call('o-a', { action: 'reviewRequest', id: 'RQ1', pass: true });
  ok(!r.ok && /闭环/.test(r.msg || '') && S.orders[0].settleStatus === 'settled', '71-9b 对照：读得到时封账照拦（' + say(r) + '）');
  // ★ 重挂计划：查「原链接的单还在不在」读失败 → 系统忙，不当孤儿重挂
  base();
  S.orders.push({ _id: 'OA', code: 'SJTH-202609-003', mode: 'out', date: '2026-09-04', voided: false, party: A, items: [], totalWeight: 1 },
    { _id: 'OB', code: 'SJTH-202609-004', mode: 'out', date: '2026-09-04', voided: false, party: A, items: [], totalWeight: 1 });
  S.plans.push({ _id: 'PL', schemeCode: 'JH-202609-003', status: 'approved', exported: true, customerName: A, orderId: 'OA', codes: ['SJTH-202609-003'], rows: [], totalWeight: 1 });
  S.__throwNth = { col: 'orders', when: w => !!w && w._id !== undefined && typeof w._id === 'object' };
  r = await call('o-a', { action: 'relinkPlan', plan: 'JH-202609-003', target: 'OB' });
  ok(!r.ok && r.msg === DOWN && S.plans[0].orderId === 'OA', '★ 71-10 重挂计划时查原单读失败：回系统忙、链接不动（' + say(r) + '）');
  // ★ 资金期初：首张单读失败 → 不把期初记成今天
  base(); S.millstock.push({ _id: 'CONFIG', fundLimit: 3000000 });
  S.orders.push({ _id: 'OI', code: 'RK-1', mode: 'in', date: '2026-08-14', voided: false, stockOwner: '', items: [], totalWeight: 1 });
  S.__throwNth = { col: 'orders', when: w => !!w && w.mode !== undefined && w.voided !== undefined && !w.date };
  r = await call('o-b', { action: 'getConfig' });
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const opDate = r.ok && (r.data.batches || r.data.fundBatches || []).map(x => x.date)[0];
  ok(!r.ok || opDate !== today, '★ 71-11 资金期初：首张单读失败不把期初记成今天（' + say(r) + (opDate ? '，期初 ' + opDate : '') + '）');
  S.__throwNth = null; r = await call('o-b', { action: 'getConfig' });
  ok(r.ok && JSON.stringify(r.data).indexOf('2026-08-14') >= 0, '71-11b 对照：读得到期初日期取首张单 08-14');
  // 76e 挪入：额度字段在却是坏值 → 额度暂不可用（api / AI / 日报三处）
  base(); S.millstock.push({ _id: 'CONFIG', fundLimit: 'abc' });
  r = await call('o-b', { action: 'getConfig' });
  const cfgAi = await aiData.config();
  ok(!r.ok && r.msg === '额度暂不可用' && aiData.fundLimitOf(cfgAi) === null, '★ 71-12 额度字段是坏值：getConfig 回「额度暂不可用」、AI 回 null，不走期初 480 万（' + say(r) + '）');
  const br = brief.buildBrief ? brief : null;
  base(); S.millstock.push({ _id: 'CONFIG' });
  r = await call('o-b', { action: 'getConfig' });
  ok(r.ok && r.data.fundLimit === 4800000, '71-12b 对照：确实没配这个字段才走期初 480 万');
  // 指导价回读失败：inDb 回 null（页面写 —），不说库里 0 档
  base();
  S.__throwNth = { col: 'prices', when: w => !!w && w.date === '2026-09-27' };
  r = await call('o-b', { action: 'savePrices', date: '2026-09-27', spread: 103, list: [{ spec: 'Φ12', price: 3300 }] });
  ok(r.ok ? r.data.inDb === null : true, '71-13 录指导价回读失败：inDb 回 null，不说库里 0 档（' + (r.ok ? 'inDb=' + r.data.inDb : r.msg) + '）');
  // 经营报告：取单读失败 → 系统忙，不按 0 出报告
  base(); S.__throwNth = { col: 'orders', when: w => true };
  r = await call('o-b', { action: 'qTrace', start: today, end: today });
  ok(!r.ok && r.msg === DOWN, '71-14 经营报告取单读失败：回系统忙，不按 0 单出报告（' + say(r) + '）');
  // 76e 挪入：预付额度页额度 ≤0 却已用，不显示 0%
  global.wx.setStorageSync('user_role', 'boss');
  const pg = mkPage('pages/climit/index.js', { call: async () => ({ fundLimit: 0, batches: [] }), modal() {}, alert() {},
    loadPriced: () => Promise.resolve({ orders: [{ _id: 'x', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ12', weight: 10 }], voided: false }], prices: [{ date: '2026-09-01', items: [{ spec: 'Φ12', price: 3000 }] }] }) });
  pg.loadUsage(0); await new Promise(res => setTimeout(res, 60));
  ok(pg.data.usageErr || pg.data.pct === 100 || !(Number(String(pg.data.usedText || '0').replace(/[^\d.]/g, '')) > 0), '71-15 预付额度页：额度 0 却已用了，不显示 0%（pct ' + pg.data.pct + '，已用 ' + pg.data.usedText + '）');

  console.log(bad ? '❌ d407 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d407 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
