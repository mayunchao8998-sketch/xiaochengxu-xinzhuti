// d291 · 2026-09-24 云会话代码：第 6 批 D1 确认那一半（规格-客户存货 §1.1～1.4、审核 09-24 #249）
// 入库台账带批次（按车单号）和货位；出库确认时系统按此刻最早可用批次建议（照建议一个字不用填）；库管改批次（原因选填，没写挂「库管未写原因」、开「换批次」）；
// 标「批次不明」（不开差异、挂小签）；按批次分的吨数和实出对不上拒；某批次扣成负数照实记、开「批次超账面」；老台账没批次归「期初」排最前；客户看不到批次
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
if (!S.__newGate) S.__newGate = 'on';   // 2026-09-27 第 54 条（审核 09-26 ⑤）：桩没记录默认按关，本演练钉的是开闸行为，显式开（offrun 那一遍已写 'off' 的照关）
const api = load('cloudfunctions/api/index.js');
const ST12 = require('../miniprogram/utils/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', SP = 'Φ12×12';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const L = (batch, date, w, p, x) => Object.assign({ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: p || 30, weight: w, batch: batch, slot: batch ? 'A-0' + batch.slice(-1) : '', date: date }, x || {});
function seed(status, x, ledger) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper'), U('w', 'wenxi'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_ledger = ledger || [L('KH-RK-0918-1', '2026-09-18', 11.4), L('KH-RK-0922-2', '2026-09-22', 11.4)];
  S.customer_stock_jobs = [Object.assign({ _id: 'j1', code: 'KH-CK-T-1', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: status, exported: true, truck: '晋测·A0009',
    rows: [{ spec: SP, pieces: 32, weight: 12 }], actualRows: [{ spec: SP, pieces: 32, weight: 12 }], wenxiBills: [{ ver: 1, current: true, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], rows: [{ spec: SP, pieces: 32 }] }], logs: [], rev: 3 }, x || {})];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
}
const J = () => S.customer_stock_jobs[0];
const outRows = () => S.customer_stock_ledger.filter(x => x.jobId === 'j1');
const call = async (who, ev) => { as(who); return api.main(ev); };
const fl = () => ST12.flags('custstock', J()).map(x => x.label).join('、');

(async () => {
  console.log('\n【d291】D1 确认：建议最早批次、改批次、批次不明');

  console.log('\n一 · 入库台账带批次、货位');
  seed('keeper_confirm', { direction: 'in', code: 'KH-RK-T-1' }, []);
  let r = await call('o-k', { action: 'confirmCustStock', id: 'j1', zone: 'B-03' });
  const lin = S.customer_stock_ledger[0] || {};
  ok(r.ok && lin.batch === 'KH-RK-T-1' && lin.zone === 'B-03' && lin.batchSrc === 'actual', '入库确认：批次 = 这一车的按车单号，货位 = 确认时的库区，标「台账实际批次」');

  console.log('\n二 · 出库照建议确认（一个字不用填）');
  seed('keeper_confirm', { alloc: [{ spec: SP, batch: 'KH-RK-0922-2', weight: 12 }] });
  r = await call('o-k', { action: 'confirmCustStock', id: 'j1' });
  ok(r.ok && outRows().map(x => x.batch + ' ' + x.weight).join('、') === 'KH-RK-0918-1 11.4、KH-RK-0922-2 0.6', '扣最早可用批次：0918 批 11.4 + 0922 批 0.6（提交时的参考分配不作数）（' + outRows().map(x => x.batch + ' ' + x.weight).join('、') + '）');
  ok(outRows()[0].zone === 'A-01' && outRows()[1].zone === 'A-02' && !S.diff_cases.length && !J().batchChanged && !/库管未写原因|批次不明/.test(fl()), '逐批次逐货位记，不开差异、不挂小签');

  console.log('\n三 · 老台账没批次归「期初」、排最前');
  seed('keeper_confirm', null, [L('', '', 5, 10), L('KH-RK-0918-1', '2026-09-18', 11.4)]);
  r = await call('o-k', { action: 'confirmCustStock', id: 'j1' });
  ok(r.ok && outRows().map(x => x.batch + ' ' + x.weight).join('、') === '期初 5、KH-RK-0918-1 7', '先扣期初 5，再扣 0918 批 7（不拿老出库倒推实物批次）');

  console.log('\n四 · 库管改批次');
  seed('keeper_confirm');
  r = await call('o-k', { action: 'confirmCustStock', id: 'j1', batches: [{ spec: SP, batch: 'KH-RK-0922-2', slot: 'A-02', weight: 11 }] });
  ok(!r.ok && /对不上/.test(r.msg) && J().status === 'keeper_confirm' && !outRows().length, '按批次分的吨数（11）和实出（12）对不上：拒（' + r.msg + '）');
  r = await call('o-k', { action: 'confirmCustStock', id: 'j1', batches: [{ spec: SP, batch: 'KH-RK-0922-2', slot: 'A-02', weight: 11.4, pieces: 30 }, { spec: SP, batch: 'KH-RK-0918-1', slot: 'A-01', weight: 0.6, pieces: 2 }] });
  ok(r.ok && J().status === 'completed' && outRows().map(x => x.batch + ' ' + x.weight).join('、') === 'KH-RK-0922-2 11.4、KH-RK-0918-1 0.6', '不写原因也能按实取的确认（确认按钮任何时候都不置灰）');
  ok(J().batchChanged && J().batchNoReason && /库管未写原因/.test(fl()) && S.diff_cases.length === 1 && S.diff_cases[0].kind === '换批次' && /0918-1 11\.400/.test(S.diff_cases[0].sources.suggest), '和建议不同：挂「库管未写原因」，开一件「换批次」（建议、实取并排）');
  seed('keeper_confirm');
  r = await call('o-k', { action: 'confirmCustStock', id: 'j1', batchReason: '预分配批次压在下面取不出', batches: [{ spec: SP, batch: 'KH-RK-0922-2', slot: 'A-02', weight: 11.4, pieces: 30 }, { spec: SP, batch: 'KH-RK-0918-1', slot: 'A-01', weight: 0.6, pieces: 2 }] });
  ok(r.ok && !J().batchNoReason && J().batchReason === '预分配批次压在下面取不出' && S.diff_cases.length === 1 && S.diff_cases[0].note === '预分配批次压在下面取不出', '写了原因：不挂小签，差异照开（交人核），原因带上');

  console.log('\n五 · 批次不明');
  seed('keeper_confirm');
  r = await call('o-k', { action: 'confirmCustStock', id: 'j1', batchUnknown: true });
  ok(r.ok && outRows().length === 1 && outRows()[0].batch === '批次不明' && outRows()[0].weight === 12 && !S.diff_cases.length && /批次不明/.test(fl()), '认不出：照记车和吨数、批次写「批次不明」，不开差异，挂「批次不明」');
  as('o-g'); const bal = (await api.main({ action: 'custStockList' })).data.balance[SP];
  ok(bal.book === 10.8, '账面照样扣了（22.8 − 12 = 10.8）');

  as('o-k'); let td = (await api.main({ action: 'qTodo' })).data;
  const tItem = ((td && td.mine) || []).find(x => x.label === '批次不明待补认');
  // 2026-09-24 r88「(关)」：开关关着时新待办不下发，关着那面断言不出
  if (process.env.GATE === 'off') ok(!tItem, '开关关着：待办里不出批次不明（旧前端认不得）');
  else ok(tItem && tItem.n === 1, '库管待办：批次不明待补认 1');
  r = await call('o-k', { action: 'fixBatchUnknown', id: 'j1', batches: [{ spec: SP, batch: 'KH-RK-0918-1', weight: 11 }] });
  ok(!r.ok && /对不上/.test(r.msg), '补认吨数（11）和批次不明（12）对不上：拒');
  r = await call('o-k', { action: 'fixBatchUnknown', id: 'j1', batches: [{ spec: SP, batch: 'KH-RK-0918-1', slot: 'A-01', weight: 11.4, pieces: 30 }, { spec: SP, batch: 'KH-RK-0922-2', slot: 'A-02', weight: 0.6, pieces: 2 }] });
  const CS = require('../cloudfunctions/api/custstock.js');
  const bb = CS.batchBalance(S.customer_stock_ledger)[SP] || [];
  as('o-g'); const bal2 = (await api.main({ action: 'custStockList' })).data.balance[SP];
  ok(r.ok && r.data.rows === 4 && bb.length === 1 && bb[0].batch === 'KH-RK-0922-2' && bb[0].weight === 10.8 && bal2.book === 10.8 && !J().batchUnknown && !/批次不明/.test(fl()), '补认：成对记更正（冲回批次不明、扣补认的批次），0918 批扣完、0922 批剩 10.8，规格账面不变，小签撤');
  r = await call('o-k', { action: 'fixBatchUnknown', id: 'j1', batches: [{ spec: SP, batch: 'KH-RK-0918-1', weight: 12 }] });
  ok(!r.ok && S.customer_stock_ledger.filter(x => x.kind === 'batchFix').length === 4, '补认过的再点：拒，不多记');

  console.log('\n六 · 某批次扣成负数');
  seed('keeper_confirm');
  r = await call('o-k', { action: 'confirmCustStock', id: 'j1', batches: [{ spec: SP, batch: 'KH-RK-0922-2', slot: 'A-02', weight: 12, pieces: 32 }] });
  ok(r.ok && J().status === 'completed' && S.diff_cases.some(d => d.kind === '批次超账面' && d.sources.ledgerW === 11.4 && d.sources.outW === 12), '0922 批只有 11.4 却实取 12：照实入账，开「批次超账面」');
  // 2026-09-25 审核 5t 第 47 条：批次超账面的 spec 是「规格 + 批次」，原来找不到行被当盘螺、要吨数；现在按开的时候另存的真实规格找行，螺纹钢按件处置，台账记真规格
  const bo = S.diff_cases.find(d => d.kind === '批次超账面') || {};
  as('o-k'); const bv = await api.main({ action: 'qCustStockDoc', id: 'j1' });
  const bvd = ((bv.data && bv.data.job && bv.data.job.diffs) || []).find(d => d._id === bo._id) || {};
  ok(bo.realSpec === SP && bvd.coil === false && bvd.noAdj === false, '47-1 批次超账面另存真实规格；详情下发 coil 假、noAdj 假（页面按件问）（' + bo.realSpec + ' / ' + bvd.coil + ' / ' + bvd.noAdj + '）');
  r = await call('o-k', { action: 'resolveDiff', id: bo._id, result: '调整', reason: '核实少出一件', pieces: -1 });
  const bf = S.customer_stock_ledger.filter(x => x.kind === 'diffCase');
  ok(r.ok && bf.length === 1 && bf[0].spec === SP && bf[0].pieces === 1 && bf[0].weight === 0.375 && bf[0].direction === 'out', '★ 47-2 螺纹钢批次超账面按件调整 −1：能交，台账一条出 1 件 0.375 吨、规格是真的 ' + SP + '（' + (r.msg || JSON.stringify(bf.map(x => [x.spec, x.pieces, x.weight]))) + '）');

  console.log('\n七 · 客户看不到批次');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'j1' });
  const gs = JSON.stringify(r.data.job);
  ok(r.ok && !/batch|alloc|KH-RK-09/.test(gs), '客户详情：没有批次、预分配（' + (gs.match(/.{40}(batch|alloc|KH-RK-09).{40}/) || [gs.length])[0] + '）');
  as('o-g'); r = await api.main({ action: 'custStockList' });
  ok(!/"batch|alloc|KH-RK-09/.test(JSON.stringify(r.data.jobs)), '客户列表：没有批次');

  console.log(bad ? '\n❌ d291 有 ' + bad + ' 处不对' : '\n✅ d291 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
