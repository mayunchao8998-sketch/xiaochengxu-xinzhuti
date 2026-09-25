// d299 · 第 6 批 D1：确认出库时的批次（云会话设计 09-24 草稿 docs/演练草稿-第5-8批/d277_d1_confirm_batch.js；2026-09-25 返修 32 抄进 lab，lab 里 d277 号已占，另起 d299）
// 抄进时按代码实际对齐（审核 5h 第 32 条）：①「库管未写原因」标记字段是 batchNoReason；②改成别家的批次必须真拒（不只是「或不扣别家」）；
//   ③ D1 期初按读时规则（老台账没批次的一律读成「期初」，§156 报过审核，不写迁移、不往台账加行）——④ 段按读时结果判：确认半屏带出的批次选项（qCustStockDoc.batchOptions）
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
const ST12 = require('../miniprogram/utils/state12.js');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; else good++; };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const SP = 'Φ12×12';
const UNK = '批次不明';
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
  console.log('\n【d299】D1 确认出库时的批次（设计草稿 d277，返修 32）');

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
  const j4 = S.customer_stock_jobs.find(j => j._id === 'J4') || {};
  ok(j4.batchNoReason === true, '没写原因的挂「库管未写原因」标记（batchNoReason；state12 小签「库管未写原因」）');
  ok(JSON.stringify(ST12.flags('custstock', j4, { role: 'keeper' })).indexOf('库管未写原因') >= 0, '统一状态小签里带「库管未写原因」（state12.flags）');
  seed();
  S.customer_stock_jobs.push(JOB('J5'));
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J5', batches: [{ spec: SP, batch: 'KC-RK0922-03-1', weight: 10 }], batchReason: '预分配批次压在下面取不出' });
  ok(r && r.ok && /压在下面取不出/.test(jtxt('J5')), '写了原因的照记原因');
  seed();
  S.customer_stock_jobs.push(JOB('J6'));
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J6', batches: [{ spec: SP, batch: 'KC-RK0915-01-1', weight: 10 }] });
  ok(!(r && r.ok) && outsOf('J6').length === 0 && S.customer_stock_jobs.find(j => j._id === 'J6').status === 'keeper_confirm' && near(balOf('KC-RK0915-01-1'), 11.4), '★ 改成别家的批次：真拒（' + ((r && r.msg) || 'ok') + '），台账一行没写、别家那批不动');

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

  console.log('\n④ 期初 = 每货主 × 规格一批（读时规则：老台账没批次的读成「期初」）');
  seed();
  // 老数据：没有批次字段的入库 / 出库
  S.customer_stock_ledger = [
    { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, date: '2026-09-01', jobId: 'old1' },
    { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, date: '2026-09-05', jobId: 'old2' },
    { companyKey: A, customerOpenid: 'o-g', direction: 'out', spec: SP, pieces: 20, weight: 8, date: '2026-09-08', jobId: 'old3', truck: '晋测·B0001' },
    { companyKey: B, customerOpenid: 'o-g2', direction: 'in', spec: SP, pieces: 10, weight: 4, date: '2026-09-02', jobId: 'old4' }];
  const before = JSON.stringify(S.customer_stock_ledger);
  S.customer_stock_jobs.push(JOB('J8'), JOB('J9', { customerOpenid: 'o-g2', customerName: B, company: B, companyKey: B, actualRows: [{ spec: SP, pieces: 5, weight: 2 }], rows: [{ spec: SP, pieces: 5, weight: 2 }] }));
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'J8' });
  const optA = ((r && r.ok && r.data && (r.data.job || r.data).batchOptions) || {})[SP] || [];
  ok(r && r.ok, '确认半屏读得出来（' + ((r && r.msg) || 'ok') + '）');
  ok(optA.length === 1 && optA[0].batch === '期初' && near(optA[0].weight, 14.8), '测试甲 Φ12 一批「期初」、吨 = 当前在库 14.8（11.4 + 11.4 − 8）（现在：' + JSON.stringify(optA.map(x => [x.batch, x.weight])) + '）');
  as('o-k'); const rB = await api.main({ action: 'qCustStockDoc', id: 'J9' });
  const optB = ((rB && rB.ok && rB.data && (rB.data.job || rB.data).batchOptions) || {})[SP] || [];
  ok(optB.length === 1 && optB[0].batch === '期初' && near(optB[0].weight, 4), '测试乙单独一批「期初」4 吨，不和测试甲合批（现在：' + JSON.stringify(optB.map(x => [x.batch, x.weight])) + '）');
  ok(optA.length > 0 && optA.every(l => !Object.keys(l).some(k => /cost|price|amount|均价|成本/i.test(k))), '期初不带成本（审核 09-24 云端更正：客户存货没有我方成本）');
  ok(JSON.stringify(S.customer_stock_ledger) === before, '★ 老流水原样：老出库没被倒推分进任何批次、老入库没被虚构成实际批次（读时规则，台账一个字不动）');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J8' });
  const o8 = outsOf('J8');
  ok(r && r.ok && o8.length === 1 && o8[0].batch === '期初' && near(o8[0].weight, 10), '照建议确认：从「期初」扣 10 吨');
  as('o-k'); const r3 = await api.main({ action: 'qCustStockDoc', id: 'J9' });
  const optB2 = ((r3 && r3.ok && r3.data && (r3.data.job || r3.data).batchOptions) || {})[SP] || [];
  ok(optB2.length === 1 && near(optB2[0].weight, 4), '再读一次不多生一批（幂等）、测试甲扣了不影响测试乙');

  console.log('\n合计 ' + good + ' ✅ / ' + bad + ' ❌');
  console.log(bad ? '❌ d299 有 ' + bad + ' 处不对' : '✅ d299 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
