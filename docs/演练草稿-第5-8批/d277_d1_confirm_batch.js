// d277 · 第 6 批 D1：确认出库时的批次（云会话设计 09-24 草稿，给代码抄进 lab/）
// 依据：规格-客户存货-按Codex框架补齐-20260923 §1.3 / §1.4、「审核 09-24 定（#249）· D1」三条；第5-8批-施工单 :204「演练待补」四项
//   ① 确认出库时系统建议「此前已确认入库、账上有余额的最早一批」（本货主、本规格），照建议确认的一个字不用填
//   ② 库管改成实取的批次：原因选填，不选也能确认；记改前 → 改后
//   ③ 标「批次不明」：照记车和吨数，批次写「批次不明」；不开 diffCase；进「批次不明清单」；不扣任何具体批次的余额
//   ④ 迁移 = 每货主 × 规格一批「期初」：吨 = 当前在库；老出库不被分进任何批次（不倒推、不虚构）
// 字段名 / 动作名按规格写（batch、批次不明、diffCases、MIG 动作），代码定了别的名字就改这里——只按行为判
// 草稿：D1 还没做（api 里没有 fifoAlloc / diffCase / 期初批次），现在跑会红——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; else good++; };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const SP = 'Φ12×12';
const UNK = '批次不明';
const MIG = { action: 'migCustBatchOpening' };   // TODO 迁移入口名字代码定（也可能是单独的 migrate 云函数，到时改这里）
const LIN = (co, oid, batch, w, date) => ({ companyKey: co, company: co, customerOpenid: oid, ownerKey: oid, direction: 'in', spec: SP, pieces: 30, weight: w, batch: batch, date: date });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('g2', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_ledger = [
    LIN(B, 'o-g2', 'KC-RK0915-01-1', 11.4, '2026-09-15'),     // 别家更早：不许建议到它
    LIN(A, 'o-g', 'KC-RK0918-01-1', 11.4, '2026-09-18'),      // 本家最早
    LIN(A, 'o-g', 'KC-RK0922-03-1', 11.4, '2026-09-22')];
  S.customer_stock_jobs = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diffCases = [];
}
const JOB = (id, x) => Object.assign({ _id: id, code: 'KC-CK0924-0' + id.slice(-1) + '-1', direction: 'out', status: 'keeper_confirm', customerOpenid: 'o-g', customerName: A, company: A, companyKey: A,
  truck: '晋测·A000' + id.slice(-1), actualRows: [{ spec: SP, pieces: 26, weight: 10 }], rows: [{ spec: SP, pieces: 26, weight: 10 }], wenxiBills: [], logs: [], rev: 1 }, x || {});
const outsOf = id => (S.customer_stock_ledger || []).filter(l => l.jobId === id && l.direction === 'out');
const balOf = batch => (S.customer_stock_ledger || []).filter(l => l.batch === batch).reduce((s, l) => s + (l.direction === 'out' ? -1 : 1) * Number(l.weight || 0), 0);
const diffN = () => Object.keys(S).filter(k => /diff/i.test(k)).reduce((n, k) => n + ((S[k] || []).length || 0), 0);
const jtxt = id => JSON.stringify(S.customer_stock_jobs.find(j => j._id === id) || {});

(async () => {
  console.log('\n【d277】D1 确认出库时的批次');

  console.log('\n① 照建议确认：最早可用批次，一个字不用填');
  seed();
  S.customer_stock_jobs.push(JOB('J1'));
  as('o-k'); let r = await api.main({ action: 'confirmCustStock', id: 'J1' });
  let o = outsOf('J1');
  ok(r && r.ok, '不传批次也能确认（' + ((r && r.msg) || 'ok') + '）');
  ok(o.length === 1 && o[0].batch === 'KC-RK0918-01-1' && near(o[0].weight, 10), '台账出库行记本家最早一批 KC-RK0918-01-1、10 吨（现在：' + JSON.stringify(o.map(x => [x.batch, x.weight])) + '）');
  ok(o.length > 0 && o.every(x => x.batch) && !o.some(x => x.batch === 'KC-RK0915-01-1'), '不跨客户：测试乙更早的那批不进建议');
  ok(o.length > 0 && o.every(x => x.truck === '晋测·A0001'), '每车记「车 — 批次 — 吨数」：出库行带车号');
  ok(near(balOf('KC-RK0918-01-1'), 1.4) && near(balOf('KC-RK0922-03-1'), 11.4), '只扣建议那一批：0918 剩 1.4、0922 不动 11.4');
  ok(o.length > 0 && o.every(x => x.batch) && diffN() === 0, '照建议确认不开 diffCase（前提：确实按批次扣了）');
  // 跨两批：出 15 吨 → 0918 11.4 + 0922 3.6
  seed();
  S.customer_stock_jobs.push(JOB('J2', { actualRows: [{ spec: SP, pieces: 39, weight: 15 }], rows: [{ spec: SP, pieces: 39, weight: 15 }] }));
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J2' });
  o = outsOf('J2');
  ok(r && r.ok && o.length === 2 && o.some(x => x.batch === 'KC-RK0918-01-1' && near(x.weight, 11.4)) && o.some(x => x.batch === 'KC-RK0922-03-1' && near(x.weight, 3.6)),
    '一车跨两批：0918 11.4 + 0922 3.6，逐批次各一行（现在：' + JSON.stringify(o.map(x => [x.batch, x.weight])) + '）');
  // 「此前已确认入库」：还在 keeper_confirm 的入库单不算可用批次
  seed();
  S.customer_stock_ledger = S.customer_stock_ledger.filter(l => l.batch !== 'KC-RK0918-01-1');
  S.customer_stock_jobs.push(JOB('J0', { direction: 'in', code: 'KC-RK0917-01-1', status: 'keeper_confirm' }), JOB('J3'));
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J3' });
  o = outsOf('J3');
  ok(r && r.ok && o.length === 1 && o[0].batch === 'KC-RK0922-03-1', '没确认的入库（KC-RK0917-01-1 还在等库管）不算可用批次：建议 0922（现在：' + JSON.stringify(o.map(x => x.batch)) + '）');

  console.log('\n② 库管改成实取的批次：原因选填');
  seed();
  S.customer_stock_jobs.push(JOB('J4'));
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J4', batches: [{ spec: SP, batch: 'KC-RK0922-03-1', weight: 10 }] });
  o = outsOf('J4');
  ok(r && r.ok, '改批次不写原因也能确认，按钮不置灰（' + ((r && r.msg) || 'ok') + '）');
  ok(o.length === 1 && o[0].batch === 'KC-RK0922-03-1', '按实取的 0922 扣（现在：' + JSON.stringify(o.map(x => x.batch)) + '）');
  ok(near(balOf('KC-RK0918-01-1'), 11.4) && near(balOf('KC-RK0922-03-1'), 1.4), '余额跟实取走：0918 不动、0922 剩 1.4');
  const t4 = jtxt('J4');
  ok(/KC-RK0918-01-1/.test(t4) && /KC-RK0922-03-1/.test(t4), '单上记改前 → 改后（建议 0918 → 实取 0922）');
  ok(/库管未写原因/.test(t4) || /reasonMissing|noReason|needReason/.test(t4), '没写原因的挂「库管未写原因 · 补写」标记（字段代码定）');
  seed();
  S.customer_stock_jobs.push(JOB('J5'));
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J5', batches: [{ spec: SP, batch: 'KC-RK0922-03-1', weight: 10 }], batchReason: '预分配批次压在下面取不出' });
  ok(r && r.ok && /压在下面取不出/.test(jtxt('J5')), '写了原因的照记原因');
  seed();
  S.customer_stock_jobs.push(JOB('J6'));
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J6', batches: [{ spec: SP, batch: 'KC-RK0915-01-1', weight: 10 }] });
  ok(!(r && r.ok) || (outsOf('J6').length > 0 && outsOf('J6').every(x => x.batch) && !outsOf('J6').some(x => x.batch === 'KC-RK0915-01-1')), '改成别家的批次：拒，或不扣别家（不许跨客户扣）');

  console.log('\n③ 批次不明');
  seed();
  S.customer_stock_jobs.push(JOB('J7'));
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J7', batches: [{ spec: SP, batch: UNK, weight: 10 }], batchUnknown: true });
  o = outsOf('J7');
  ok(r && r.ok, '标「批次不明」也能确认（' + ((r && r.msg) || 'ok') + '）');
  ok(o.length === 1 && o[0].batch === UNK && near(o[0].weight, 10) && o[0].truck === '晋测·A0007', '台账照记车和吨数，批次写「批次不明」（现在：' + JSON.stringify(o.map(x => [x.truck, x.batch, x.weight])) + '）');
  ok(o.length === 1 && o[0].batch === UNK && near(balOf('KC-RK0918-01-1'), 11.4) && near(balOf('KC-RK0922-03-1'), 11.4), '不扣任何具体批次的余额（等复核补认）');
  ok(o.length === 1 && o[0].batch === UNK && diffN() === 0, '★ 不开 diffCase（审核 #249 第 2 条；前提：批次不明已记上）（现在 ' + diffN() + ' 条）');
  as('o-k'); const lst = await api.main({ action: 'custStockList' });
  ok(/批次不明/.test(JSON.stringify((lst && lst.data) || {})) || /unknownBatch|batchUnknown/.test(JSON.stringify((lst && lst.data) || {})), '进「批次不明清单」：库管那边拿得到这一车（位置代码定，这里查 custStockList）');

  console.log('\n④ 迁移 = 每货主 × 规格一批「期初」');
  seed();
  // 老数据：没有批次字段的入库 / 出库
  S.customer_stock_ledger = [
    { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, date: '2026-09-01', jobId: 'old1' },
    { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, date: '2026-09-05', jobId: 'old2' },
    { companyKey: A, customerOpenid: 'o-g', direction: 'out', spec: SP, pieces: 20, weight: 8, date: '2026-09-08', jobId: 'old3', truck: '晋测·B0001' },
    { companyKey: B, customerOpenid: 'o-g2', direction: 'in', spec: SP, pieces: 10, weight: 4, date: '2026-09-02', jobId: 'old4' }];
  const before = JSON.stringify(S.customer_stock_ledger.filter(l => l.direction === 'out'));
  as('o-a'); r = await api.main(MIG);
  ok(r && r.ok, '迁移跑得起来（' + ((r && r.msg) || 'ok') + '）');
  const op = (S.customer_stock_ledger || []).filter(l => /期初|QC-/.test(String(l.batch || '')) || l.opening === true);
  const opA = op.filter(l => l.companyKey === A), opB = op.filter(l => l.companyKey === B);
  ok(opA.length === 1 && near(opA[0].weight, 14.8), '测试甲 Φ12 一批「期初」、吨 = 当前在库 14.8（11.4 + 11.4 − 8）（现在：' + JSON.stringify(opA.map(x => [x.batch, x.weight])) + '）');
  ok(opB.length === 1 && near(opB[0].weight, 4), '测试乙单独一批「期初」4 吨，不和测试甲合批');
  ok(op.length > 0 && op.every(l => !Object.keys(l).some(k => /cost|price|amount|均价|成本/i.test(k))), '期初不带成本（审核 09-24 云端更正：客户存货没有我方成本）');
  ok(r && r.ok && opA.length > 0 && JSON.stringify(S.customer_stock_ledger.filter(l => l.jobId === 'old3')) === JSON.stringify(JSON.parse(before)), '★ 老出库原样：没被倒推分进任何批次（不写 batch）');
  ok(r && r.ok && opA.length > 0 && !(S.customer_stock_ledger || []).some(l => /old1|old2/.test(l.jobId || '') && l.batch), '老入库不被虚构成实际批次');
  // 余额总数迁移前后一致（按货主 × 规格）
  const tot = co => (S.customer_stock_ledger || []).filter(l => l.companyKey === co && !(/期初|QC-/.test(String(l.batch || '')) || l.opening === true)).reduce((s, l) => s + (l.direction === 'out' ? -1 : 1) * Number(l.weight || 0), 0);
  ok(r && r.ok && opA.length > 0 && near(tot(A), 14.8) && near(tot(B), 4), '老流水本身不动（期初只是分批的起点，不是再入一次库——代码若用「期初行 + 结转行」之类别的做法，改这一条的判法）');
  as('o-a'); const r2 = await api.main(MIG);
  const op2 = (S.customer_stock_ledger || []).filter(l => /期初|QC-/.test(String(l.batch || '')) || l.opening === true);
  ok(r2 && r2.ok && op.length > 0 && op2.length === op.length, '迁移再跑一次不多生一批（幂等）');

  console.log('\n合计 ' + good + ' ✅ / ' + bad + ' ❌');
  console.log(bad ? '❌ d277 有 ' + bad + ' 处不对' : '✅ d277 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
