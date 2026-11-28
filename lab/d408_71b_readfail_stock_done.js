// d408 · 2026-09-27 代码：第 71 条第二次提交——库存 + 完成点（规格-71 §2，审核 5cj / 5fv）
// 危项逐条造一次「只坏那一下」的读失败，看结果是系统忙、一行不写、不关件、不当没受理；
// 5fv ③：状态快照上次没记上，下次读单现算补上（stHeal）；审计改后快照读失败记「没读出来」
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const DOWN = '暂时办不了，请稍后再试';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const A = '山西测试甲钢铁有限公司', SP = 'Φ12×9000';
const RID = s => 'r' + require('crypto').createHash('md5').update(String(s)).digest('hex');
const say = r => (r && (r.ok ? 'ok' : r.msg)) || '无回话';
const call = (who, ev) => { as(who); return api.main(ev); };
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null; S.__newGate = 'on';
  S.users = [U('a', 'admin'), U('b', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('s', 'sales'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'reqVerify', 'diff_cases', 'customer_stock_jobs', 'customer_stock_ledger', 'prices', 'millstock', 'custApplies'].forEach(c => { S[c] = []; });
}
const planWithOrder = () => {
  base();
  S.orders.push({ _id: 'O1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-20', voided: false, party: A, salesOpenid: 'o-s', planId: 'P1', items: [{ spec: SP, weight: 10, pieces: 26 }], totalWeight: 10, saleSettleStatus: 'none', exported: false, logs: [], rev: 1 });
  S.plans.push({ _id: 'P1', schemeCode: 'JH-202609-001', status: 'approved', orderId: 'O1', orderIds: ['O1'], salesOpenid: 'o-s', _openid: 'o-s', customerName: A, planDate: '2026-09-20',
    rows: [{ cat: '螺纹钢', spec: SP, pieces: 26, weight: 10, quotePrice: 3300 }], totalWeight: 10, rev: 2, logs: [], stCode: 'approved_wait_export' });
};
(async () => {
  console.log('\n【d408】71 第二次提交：库存 · 完成点');

  console.log('\n库存');
  planWithOrder(); S.__throwNth = { col: 'orders', doc: true, when: w => w._id === 'O1' };
  let r = await call('o-s', { action: 'applyPlanWithdraw', planId: 'P1', reason: '客户不要了' });
  ok(!r.ok && r.msg === DOWN && !S.requests.length, '★ 71b-1 撤回计划：名下出库单读失败回系统忙、不建申请（原来当没这张，漏算在途单）（' + say(r) + '）');
  planWithOrder(); S.__throwNth = { col: 'orders', doc: true, when: w => w._id === 'O1' };
  r = await call('o-s', { action: 'applyPlanChange', planId: 'P1', type: 'edit', reason: '改吨数', changes: { rows: [{ cat: '螺纹钢', spec: SP, pieces: 20, weight: 8, quotePrice: 3300 }] } });
  ok(!r.ok && r.msg === DOWN && !S.requests.length, '★ 71b-2 改计划：名下出库单读失败回系统忙、不建申请（' + say(r) + '）');
  planWithOrder(); S.__throwNth = { col: 'orders', when: w => !!w && w._id !== undefined && typeof w._id === 'object' };
  r = await call('o-s', { action: 'applyPlanChange', planId: 'P1', type: 'edit', reason: '加吨数', changes: { rows: [{ cat: '螺纹钢', spec: SP, pieces: 30, weight: 12, quotePrice: 3300 }] } });
  ok(!r.ok && r.msg === DOWN && !S.requests.length, '★ 71b-3 改计划：已出读失败回系统忙（原来当已出 0、按计划行算，库存闸算大）（' + say(r) + '）');
  // 旧前端（开关关着的老路）3 分钟查重读失败：不当没重复
  base(); S.__newGate = 'off';
  S.__throwNth = { col: 'plans', when: w => !!w && w._openid === 'o-s' && w.totalWeight !== undefined };
  r = await call('o-s', { action: 'submitPlan', _fv: undefined, customerName: A, salesManager: '人s', projectName: '项目', address: '山西省运城市', planDate: '2026-09-27',
    mode: 'direct', rows: [{ cat: '螺纹钢', spec: SP, pieces: 2, weight: 5.194, quotePrice: 3300 }] });
  ok(!r.ok && r.msg === DOWN && !S.plans.length, '★ 71b-4 旧前端提计划：3 分钟查重读失败回系统忙、不建计划（' + say(r) + '）');
  // 客户提存货出库：本公司台账读失败 → 系统忙、不建单
  base(); S.customer_stock_ledger.push({ companyKey: A, company: A, customerOpenid: 'o-g', ownerKey: 'o-g', direction: 'in', spec: SP, pieces: 10, weight: 25.97, batch: 'KC-1', date: '2026-09-18' });
  S.__throwNth = { col: 'customer_stock_ledger', skip: 1, when: w => true };   // 第 1 下是可用余额（原来就失败关闭），坏第 2 下＝预分配取台账
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋测A0002', driver: '老王', driverPhone: '13800000000', rows: [{ spec: SP, pieces: 1, weight: 2.597 }] });
  ok(!r.ok && r.msg === DOWN && !S.customer_stock_jobs.length, '★ 71b-5 客户提存货出库：本公司台账读失败不建单（原来当空，预分配全「批次不明」）（' + say(r) + '）');
  // 库管详情：本单差异读失败 → diffErr、不下发处置
  base(); S.customer_stock_jobs.push({ _id: 'J1', code: 'KC-CK-1', direction: 'out', status: 'completed', ledgered: true, customerOpenid: 'o-g', company: A, companyKey: A, truck: '晋测A0003', rows: [{ spec: SP, pieces: 10, weight: 3.8 }], actualRows: [{ spec: SP, pieces: 10, weight: 3.8 }], wenxiBills: [], logs: [], rev: 1 });
  S.diff_cases.push({ _id: 'cy_1', code: 'CY-1', bizType: 'custstock', bizId: 'J1', kind: '少', spec: SP, status: 'open' });
  S.__throwNth = { col: 'diff_cases', when: w => !!w && w.bizId === 'J1' };
  r = await call('o-k', { action: 'qCustStockDoc', id: 'J1' });
  const jd = r.ok && (r.data.job || r.data);
  ok(!!jd && jd.diffErr === true && !(jd.diffs || []).some(d => d.canResolve), '★ 71b-6 库管看客户存货单：差异读失败带 diffErr、不下发处置按钮（原来当没有差异）');

  console.log('\n完成点');
  const K = RID('71b-verify');
  const vcase = () => { base(); S.reqResults.push({ _id: K, openid: 'o-b', action: 'addFundBatch', obj: '', digest: 'x', seenRev: null, code: 'error', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 }); };
  vcase(); as('o-b'); await api.main({ action: 'reqVerifyOpen', id: K });
  S.__throwNth = { col: 'reqResults', when: w => !!w && w._id === K && Object.keys(w).length === 1 };
  r = await call('o-a', { action: 'reqVerifyDecide', caseId: 'rv_' + K, verdict: 'void', why: '确无' });
  const vc = (S.reqVerify || []).find(x => x._id === 'rv_' + K) || {};
  ok(!r.ok && r.msg === DOWN && vc.status === 'open', '★ 71b-7 运维判结果未明件：原请求读失败回系统忙、件照开着（原来当已不在核实中，自动关件）（' + say(r) + '，件 ' + vc.status + '）');
  vcase();
  S.__throwNth = { col: 'reqResults', when: w => !!w && w._id === K && w.openid === 'o-b' };
  as('o-b'); r = await api.main({ action: 'qReqResult', id: K });
  ok(!(r.ok && r.data && r.data.found === false), '★ 71b-8 查这一次结果：读失败不回「没这次」（前端按结果未明走三条出路）（' + say(r) + '）');
  // 客户存货入库：领导批一张申请，兄弟车读失败 → 系统忙、本车也不过
  base();
  const IN = (id, truck) => ({ _id: id, code: 'KC-RK-' + id, applyCode: 'AP-1', direction: 'in', status: 'pending_approval', customerOpenid: 'o-g', company: A, companyKey: A, truck: truck, rows: [{ spec: SP, pieces: 10, weight: 3.8 }], actualRows: [], wenxiBills: [], logs: [], rev: 1 });
  S.customer_stock_jobs.push(IN('JA', '晋测A0004'), IN('JB', '晋测A0005'));
  S.__throwNth = { col: 'customer_stock_jobs', when: w => !!w && w.applyCode === 'AP-1' };
  r = await call('o-b', { action: 'reviewCustStock', id: 'JA', pass: true });
  ok(!r.ok && r.msg === DOWN && S.customer_stock_jobs.every(j => j.status === 'pending_approval'), '★ 71b-9 批客户存货入库：同申请兄弟车读失败回系统忙、一车不过（原来本车过了、兄弟车当没有）（' + say(r) + '）');
  // 5cj 抽样：写动作读单失败不说不存在
  planWithOrder(); S.plans[0].status = 'customer_submitted'; S.plans[0]._openid = 'o-g'; S.plans[0].companyKey = A;
  S.__throwNth = { col: 'plans', doc: true, when: w => w._id === 'P1' };
  r = await call('o-g', { action: 'cancelMyPlan', id: 'P1', planId: 'P1' });
  ok(!r.ok && r.msg === DOWN && S.plans[0].status === 'customer_submitted', '71b-10（5cj）客户撤自己的计划：读计划失败回系统忙、不说不存在（' + say(r) + '）');

  console.log('\n状态快照读单现算补、审计「没读出来」（审核 5fv ③）');
  // 审核 5ew：现算只读不写——状态行按此刻现算，快照里上一步的时刻 / 人 / 原因不拿来当这一步的；库里一个字不改
  planWithOrder(); S.plans[0].status = 'pending'; Object.assign(S.plans[0], { stCode: 'to_submit', stAt: new Date('2026-09-01T00:00:00Z'), stBy: '人s', stByRole: 'sales', stReason: '上一步的原因' });   // 上次状态没记上：库里停在旧的
  const snapSt = () => JSON.stringify(Object.keys(S.plans[0]).filter(k => k !== 'stUser' && k !== 'stUserName').sort().map(k => [k, S.plans[0][k]]));   // 接手落人（C7 1.1，原有）不算
  const before = snapSt();
  r = await call('o-b', { action: 'qPlanDoc', id: 'P1' });
  const st = r.ok && r.data.plan.st;
  ok(!!st && st.code === 'pending_approval' && st.approx === true && st.prev === 'to_submit' && new Date(st.enteredAt).getTime() !== new Date('2026-09-01T00:00:00Z').getTime() && st.changedBy === '' && !/上一步的原因/.test(st.reason || ''),
    '★ 71b-11 快照停在旧状态：读单现算补上——状态行按现算（' + (st && st.code) + '），上一步的时刻 / 人 / 原因不当这一步的（估时 approx）');
  ok(snapSt() === before, '★ 71b-11b 现算只读不写：读单后状态快照一个字没改（接手落人是原有的，不算；审核 5ew）');
  base(); S.oplogs = [];
  S.__throwNth = { col: 'users', doc: true, skip: 2, when: w => w._id === 'u-s' };   // 改前快照、改岗读账号都照常，坏第 3 下＝改后快照
  r = await call('o-a', { action: 'setUserRole', id: 'u-s', role: 'keeper', orgUnit: '贸易分公司' });
  const au = (S.oplogs || []).filter(l => l.action === 'setUserRole' && l.result === 'ok').pop() || {};
  ok(r.ok && au.after === '没读出来', '★ 71b-12 运维改岗：审计改后快照读失败记「没读出来」（原来当空文档，记一堆假改动）（after=' + JSON.stringify(au.after) + '）');

  console.log(bad ? '❌ d408 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d408 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
