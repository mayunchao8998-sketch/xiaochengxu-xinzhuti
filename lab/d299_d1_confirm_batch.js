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
// 清单 206（审核 205 核后顺手）：台账种子一律写显式 _id（真库每行都有），关掉共用桩自动补 _id（LAB_NO_FILL_IDS=1）也要全过
let LSEQ = 0;
const LID = () => 'L299-' + String(++LSEQ).padStart(4, '0');
const LIN = (co, oid, batch, w, date) => ({ _id: LID(), companyKey: co, company: co, customerOpenid: oid, ownerKey: oid, direction: 'in', spec: SP, pieces: 30, weight: w, batch: batch, date: date });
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
  // 清单 205：种子写显式 _id（真库每行都有）——204 起共用桩会给缺 _id 的行补 '~auto' 并写回存储，整份比对会把它当成「台账被改」
  S.customer_stock_ledger = [
    { _id: 'L-old1', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, date: '2026-09-01', jobId: 'old1' },
    { _id: 'L-old2', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, date: '2026-09-05', jobId: 'old2' },
    { _id: 'L-old3', companyKey: A, customerOpenid: 'o-g', direction: 'out', spec: SP, pieces: 20, weight: 8, date: '2026-09-08', jobId: 'old3', truck: '晋测·B0001' },
    { _id: 'L-old4', companyKey: B, customerOpenid: 'o-g2', direction: 'in', spec: SP, pieces: 10, weight: 4, date: '2026-09-02', jobId: 'old4' }];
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

  // 2026-09-25 审核 5x 第 52 条（隔离审查员 i02）：批次不明补认也要核批次是这家货主台账里有的——原来吨数对上就办，能补成别家的批次、编一个批次，扣出负数
  console.log('\n⑧ 批次不明补认：只认本货主台账里的批次（审核 5x-52）');
  const FIXJ = () => { seed(); S.customer_stock_jobs.push(JOB('J8', { status: 'completed', ledgered: true, batchUnknown: true, batchAlloc: [{ spec: SP, batch: UNK, slot: '', weight: 10, pieces: 26 }] }));
    S.customer_stock_ledger.push({ _id: LID(), companyKey: A, company: A, customerOpenid: 'o-g', ownerKey: 'o-g', direction: 'out', spec: SP, pieces: 26, weight: 10, batch: UNK, jobId: 'J8' }); };
  const FIX = b => { as('o-k'); return api.main({ action: 'fixBatchUnknown', id: 'J8', batches: [{ spec: SP, batch: b, slot: 'A-01', weight: 10, pieces: 26 }] }); };
  FIXJ(); let n8 = S.customer_stock_ledger.length; r = await FIX('KC-RK0915-01-1');
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣' && S.customer_stock_ledger.length === n8 && near(balOf('KC-RK0915-01-1'), 11.4), '★ 52-1 补认成别家（乙）的批次：拒，台账不动、乙那批余额不变（' + r.msg + '）');
  FIXJ(); n8 = S.customer_stock_ledger.length; r = await FIX('随便编的批次');
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣' && S.customer_stock_ledger.length === n8, '★ 52-2 补认成台账里没有的批次：拒（' + r.msg + '）');
  FIXJ(); r = await FIX('KC-RK0918-01-1');
  ok(r.ok && near(balOf('KC-RK0918-01-1'), 1.4) && !S.customer_stock_jobs[0].batchUnknown, '52-3 补认成本家的批次：办成，那批余额 11.4 → 1.4');
  FIXJ(); r = await FIX('期初');
  ok(r.ok, '52-4 补认成「期初」：放行（同确认出库）（' + (r.msg || 'ok') + '）');

  // 2026-09-25 审核 5ae 52b（隔离审查员 i07 ⑤）：货主成员按单上那家认，不按提交人现在在哪家——提交人从甲调到乙以后，甲的单不能扣乙的批次
  console.log('\n⑨ 提交人调到乙：甲的单只认甲的台账（审核 5ae-52b）');
  const MV = x => { FIXJ(); const u = S.users.find(u => u._openid === 'o-g'); Object.assign(u, { company: B, companyKey: B });
    S.customer_stock_ledger.push({ _id: LID(), company: B, customerOpenid: 'o-g2', ownerKey: 'o-g2', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'LB-OLD-B', date: '2026-09-10' }); if (x) x(); };
  MV(); r = await FIX('LB-OLD-B');
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣', '★ 52b-1 单上 companyKey=甲、提交人已调乙：补认成乙的老台账批次（无 companyKey）拒（' + r.msg + '）');
  MV(); r = await FIX('KC-RK0918-01-1');
  ok(r.ok, '52b-2 同一张：补认成甲自己的批次照常办成（' + (r.msg || 'ok') + '）');
  // 2026-09-25 52c：甲还留着一位成员（名称认得出人才按那家认；一个成员都没了按 52c 退回按提交人，见 52c 那段）
  const KEEPA = () => S.users.push(U('g5', 'guest', { company: A, companyKey: A, companyRole: 'staff' }));
  MV(() => { KEEPA(); const j = S.customer_stock_jobs[0]; delete j.companyKey; S.customer_stock_ledger.forEach(l => { if (l.companyKey === A) { delete l.companyKey; } }); });
  r = await FIX('LB-OLD-B');
  const rOld = r;
  MV(() => { KEEPA(); const j = S.customer_stock_jobs[0]; delete j.companyKey; S.customer_stock_ledger.forEach(l => { if (l.companyKey === A) { delete l.companyKey; } }); });
  r = await FIX('KC-RK0918-01-1');
  ok(!rOld.ok && r.ok, '★ 52b-3 老单（没 companyKey、单上 company=甲）提交人已调乙：乙的批次拒、甲自己的批次办成（按单上记的公司认）（' + rOld.msg + ' / ' + (r.msg || 'ok') + '）');
  seed(); S.customer_stock_jobs.push(JOB('J9')); Object.assign(S.users.find(u => u._openid === 'o-g'), { company: B, companyKey: B });
  S.customer_stock_ledger.push({ _id: LID(), company: B, customerOpenid: 'o-g2', ownerKey: 'o-g2', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'LB-OLD-B', date: '2026-09-10' });
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J9', batches: [{ spec: SP, batch: 'LB-OLD-B', slot: '', weight: 10, pieces: 26 }], batchReason: '现场拿的' });
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣', '52b-4 确认出库同一条路：提交人已调乙，改成乙的老台账批次拒（' + r.msg + '）');

  // 2026-09-25 审核 5ay / 5az 52c：老单名称只做交叉核对——写法不同、改过名认不出人时退回按提交人（不误拒本家批次）；存货单的 customerName 是人名，不当公司名
  console.log('\n⑩ 老单名称认不出人 / 人名不当公司名（审核 5ay、5az-52c）');
  const OLD = x => () => { const j = S.customer_stock_jobs[0]; delete j.companyKey; Object.assign(j, x || {}); };
  MV(OLD({ company: '山西测试甲钢铁公司' })); S.users.find(u => u._openid === 'o-g').companyKey = A; S.users.find(u => u._openid === 'o-g').company = A;
  r = await FIX('KC-RK0918-01-1');
  // 2026-09-25 审核 5bg 52d 定 A 翻口径：退路只认本人没有 companyKey 的老台账行——本家带 companyKey 的批次认不到，拒（库管记「批次不明」）
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣', '★ 52c-1（5bg 翻）老单公司名写法不同（认不出任何成员）：本家带 companyKey 的批次拒（' + (r.msg || 'ok') + '）');
  // 2026-09-25 审核 5bc 52d ①：原 52c-2 补认的批次带 companyKey=甲，不靠退回也查得到，不能当反证——改成改名以后提交人本人按新公司名入的那一批（只有退回按本人才认得到）
  FIXJ(); OLD()(); S.users.filter(u => u.companyKey === A).forEach(u => Object.assign(u, { company: A + '（新）', companyKey: A + '（新）' }));
  S.customer_stock_ledger.push({ _id: LID(), companyKey: A + '（新）', company: A + '（新）', customerOpenid: 'o-g', ownerKey: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'KC-RK-NEW-1', date: '2026-09-23' });
  r = await FIX('KC-RK-NEW-1');
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣', '★ 52c-2（5bg 翻）老单后来公司改了名：提交人本人按新名入的那一批（带 companyKey）也拒（' + (r.msg || 'ok') + '）');
  FIXJ(); OLD({ company: '', customerName: '欧阳建国' })();
  S.users.push(U('oy', 'guest', { company: '欧阳建国', companyKey: '欧阳建国', companyRole: 'owner' }));
  S.customer_stock_ledger.push({ _id: LID(), companyKey: '欧阳建国', company: '欧阳建国', customerOpenid: 'o-oy', ownerKey: 'o-oy', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'PN1', date: '2026-09-10' });
  r = await FIX('PN1');
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣', '★ 52c-3 老单没记公司、提交人名字恰好和一家注册公司同名：不拿人名当公司名，那家的批次拒（' + r.msg + '）');

  // 2026-09-25 审核 5be 52d（更正 5ay）：退路只认提交人本人，不认他「现在」那家的全员——老单、提交人已调乙：可选批次、确认改批次、自动分配、补认都不许扣到乙
  console.log('\n⑪ 退路只认本人（审核 5be-52d）');
  const MVB = () => { Object.assign(S.users.find(u => u._openid === 'o-g'), { company: B, companyKey: B }); S.customer_stock_ledger = S.customer_stock_ledger.filter(l => l.companyKey !== A);
    S.customer_stock_ledger.push({ _id: LID(), companyKey: B, company: B, customerOpenid: 'o-g2', ownerKey: 'o-g2', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'KH-RK-B01', date: '2026-09-05' }); };
  seed(); S.customer_stock_jobs.push(JOB('JB', { company: '' })); delete S.customer_stock_jobs[0].companyKey; MVB();
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'JB' });
  const bo = JSON.stringify((r.data && (r.data.job || r.data)) || {});
  ok(r.ok && !/KH-RK-B01/.test(bo), '★ 52d-1 老单（没记公司）提交人已调乙：可选批次、建议里没有乙的批次');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'JB', batches: [{ spec: SP, batch: 'KH-RK-B01', slot: '', weight: 10, pieces: 26 }], batchReason: '现场' });
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣', '★ 52d-2 确认出库改成乙的批次：拒（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'JB' });
  ok(!S.customer_stock_ledger.some(l => l.jobId === 'JB' && l.batch === 'KH-RK-B01'), '★ 52d-3 确认出库不改批次（系统自动分）：不分到乙的批次（' + JSON.stringify(outsOf('JB').map(x => x.batch)) + '）');
  FIXJ(); OLD({ company: '' })(); MVB();
  r = await FIX('KH-RK-B01');
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣', '★ 52d-4 补认成乙的批次：拒（' + r.msg + '）');
  // 5bg 反证：提交人调到乙以后本人在乙入的货（companyKey=乙），老单扣不到；本人没有 companyKey 的老台账行照常认
  FIXJ(); OLD({ company: '' })(); MVB();
  S.customer_stock_ledger.push({ _id: LID(), companyKey: B, company: B, customerOpenid: 'o-g', ownerKey: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'OWN-B', date: '2026-09-20' });
  S.customer_stock_ledger.push({ _id: LID(), customerOpenid: 'o-g', ownerKey: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'OWN-OLD', date: '2026-08-20' });
  r = await FIX('OWN-B');
  const rOwnOld = await FIX('OWN-OLD');
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣' && rOwnOld.ok, '★ 52d-7（5bg）提交人调乙后本人在乙入的货（带乙的 companyKey）：老单扣不到；本人没有 companyKey 的老台账行照常认（' + r.msg + ' / ' + (rOwnOld.msg || 'ok') + '）');

  // 2026-09-25 审核 5bc 52d ②：通知也不拿人名当公司名——老单没记公司、提交人名字和一家注册公司同名，「已完成」通知（带单号）不许发到那家
  seed(); S.__sent = [];
  S.users.push(U('oy', 'guest', { company: '人g', companyKey: '人g', companyRole: 'owner' }));
  S.customer_stock_jobs.push(JOB('JN', { company: '', customerName: '人g' })); delete S.customer_stock_jobs[0].companyKey;
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'JN' });
  const to52 = (S.__sent || []).map(x => (JSON.stringify(x.arg || {}).match(/"touser":"([^"]+)"/) || [])[1]).filter(Boolean);
  ok(r.ok && to52.indexOf('o-oy') < 0 && to52.indexOf('o-g') >= 0, '★ 52d-5 老单没记公司、提交人名字和一家注册公司同名：确认后的通知发提交人本人，不发那家（' + to52.join(',') + '）');
  // 2026-09-27 52e ③：原 52d-6 源码正则挪到 ⑫ 改成真调 qCustStockDoc

  // 2026-09-27 第 52e 条（审核 5bj / 5bk / 5bc ①）
  console.log('\n⑫ 52e：改名后旧名 key、通知不发被移除的人、认不出货主查不到、车辆提醒真调接口');
  // 5bj 存疑定（维持拒）：老单记的是旧名 A，公司后来改名 A（新），库里改名前按旧名入的本家批次带 companyKey=A——按名称认不出任何在册成员，走退路只认本人没有 companyKey 的行，拒
  // 同时是 5bc ① 要的「删掉退回就红」：删掉 jobOwner 里「名称认不出人 → 只认本人」那条退路，旧名 key 会直接按 companyKey=A 查到这批，本条变红
  FIXJ(); OLD({ company: A })(); S.users.filter(u => u.companyKey === A).forEach(u => Object.assign(u, { company: A + '（新）', companyKey: A + '（新）' }));
  S.customer_stock_ledger.push({ _id: LID(), companyKey: A, company: A, customerOpenid: 'o-g3', ownerKey: 'o-g3', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'KC-RK-OLDNAME', date: '2026-09-02' });
  r = await FIX('KC-RK-OLDNAME');
  ok(!r.ok && r.msg === '这个批次不在这家客户的台账里，不能扣', '★ 52e-1（5bj / 5bc ①）老单记旧名、公司已改名：库里旧名 key 的本家批次拒，库管记「批次不明」（' + (r.msg || 'ok') + '）');
  // 5bk ①：老单连公司名都没记、提交人已被移出公司（软移除）：「已完成」通知不发他，也不发别家
  seed(); S.__sent = [];
  Object.assign(S.users.find(u => u._openid === 'o-g'), { status: 'removed' });
  S.customer_stock_jobs.push(JOB('JR', { company: '', customerName: '' })); delete S.customer_stock_jobs[0].companyKey;
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'JR' });
  const toR = (S.__sent || []).map(x => (JSON.stringify(x.arg || {}).match(/"touser":"([^"]+)"/) || [])[1]).filter(Boolean);
  ok(r.ok && toR.indexOf('o-g') < 0, '★ 52e-2（5bk ①）老单没记公司、提交人已被移出：确认后「已完成」通知不发被移除的人（发给了：' + (toR.join(',') || '没人') + '）');
  seed(); S.__sent = [];
  S.customer_stock_jobs.push(JOB('JA', { company: '', customerName: '' })); delete S.customer_stock_jobs[0].companyKey;
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'JA' });
  const toA = (S.__sent || []).map(x => (JSON.stringify(x.arg || {}).match(/"touser":"([^"]+)"/) || [])[1]).filter(Boolean);
  ok(r.ok && toA.indexOf('o-g') >= 0, '52e-3 同样的老单、提交人在职：照发本人（' + (toA.join(',') || '没人') + '）');
  // 5bk ②：单上没有 customerOpenid、也没记公司（认不出货主）——原来退到 ['']，会查到别家 customerOpenid 为空的无 key 行
  seed();
  S.customer_stock_ledger.push({ _id: LID(), customerOpenid: '', ownerKey: '', direction: 'in', spec: SP, pieces: 30, weight: 11.4, batch: 'ORPHAN-1', date: '2026-08-01' });
  S.customer_stock_jobs.push(JOB('JO', { company: '', customerName: '', customerOpenid: '' })); delete S.customer_stock_jobs[0].companyKey;
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'JO' });
  const oo = JSON.stringify((r.data && (r.data.job || r.data)) || {});
  as('o-k'); const rO = await api.main({ action: 'confirmCustStock', id: 'JO', batches: [{ spec: SP, batch: 'ORPHAN-1', slot: '', weight: 10, pieces: 26 }], batchReason: '现场' });
  ok(r.ok && !/ORPHAN-1/.test(oo) && !rO.ok && !S.customer_stock_ledger.some(l => l.jobId === 'JO' && l.batch === 'ORPHAN-1'), '★ 52e-4（5bk ②）认不出货主的老单：可选批次里没有、改批次扣不到别家 customerOpenid 为空的无 key 行（' + (rO.msg || 'ok') + '）');
  // 5bk ③：52d-6 改成真调接口——老单没记公司、提交人名字和上一张的注册公司同名：库管详情的车辆提醒照样提示（不拿人名当公司名）
  seed();
  S.users.push(U('oy', 'guest', { company: '人g', companyKey: '人g', companyRole: 'owner' }));
  S.customer_stock_jobs.push(JOB('JP1', { company: '人g', companyKey: '人g', customerOpenid: 'o-oy', customerName: '人oy', truck: '晋测·P0001', createTime: new Date('2026-09-20'), status: 'completed', ledgered: true }),
    JOB('JP2', { company: '', customerName: '人g', truck: '晋测·P0001', createTime: new Date('2026-09-26') }));
  delete S.customer_stock_jobs[1].companyKey;
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'JP2' });
  const pn = String((r.data && ((r.data.job || {}).plateNote || r.data.plateNote)) || '');
  ok(r.ok && /这辆车上一单 /.test(pn) && !/人g/.test(pn), '★ 52d-6（5bk ③ 改真调接口；10-04 A28 提醒不出公司名）老单没记公司、提交人名字和上一张的公司同名：库管详情照样提醒（' + (pn || '没提醒') + '）');

  console.log('\n合计 ' + good + ' ✅ / ' + bad + ' ❌');
  console.log(bad ? '❌ d299 有 ' + bad + ' 处不对' : '✅ d299 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
