// d2481 · 2026-10-17 问058-1／问058-4：已结算销售单被批准改单后：
//   规格、售价、吨数变了＝复位成未结算（重新结算重新过亏损闸），旧的 lossConfirm／lossPending 一并清；
//   只改业务日期＝结算和发票一律不动（事后只能记），用新日期重判亏损：亏损／估不出＝打 lossPending(kind=dateChange)、旧确认挪进日志，领导确认只记确认不重新结算；不亏只写日志。
// 撤修再红：D2481_REVERT=e4 关掉改日期重判、i5 关掉「不亏撤回待确认」（问058-5）、i8 关掉确认的事务内校验（问058-8），对应组必须红；改价、改规格组仍绿。
process.env.LAB_HOOKS = '1';   // 问058-16：钩子只在演练设了这个环境变量时才读
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const REVERT = process.env.D2481_REVERT || '';
const RV = {
  e4: { from: "if (order.saleSettleStatus === 'settled' && upd.saleSettleStatus !== 'none' && Object.prototype.hasOwnProperty.call(upd, 'date')", to: "if (false && Object.prototype.hasOwnProperty.call(upd, 'date')" },
  i5: { from: "if (order.lossPending) {   // 问058-5", to: "if (false) {   // 问058-5" },
  i8: { from: "new Date(q.at).getTime() === new Date(p.at).getTime() && ", to: "" }
};
const api = load('cloudfunctions/api/index.js', RV[REVERT] ? { replace: [RV[REVERT]] } : undefined);
const SPEC = 'Φ20×12000', SPEC2 = 'Φ25×12000';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const call = async (w, a) => { as(w); return api.main(Object.assign({ reqId: 'g2480-req-' + String(++rq).padStart(6, '0') }, a)); };
const U = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }];
const IN = (id, sp, date, w, pr) => ({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: sp, weight: w, settled: true, costPrice: pr }] });
const OUT = x => Object.assign({ _id: 'L', code: 'CK-L', mode: 'out', wxStatus: 'done', date: ago(2), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '物资贸易总部', channel: 'external', payStatus: 'unpaid', totalWeight: 10, totalPieces: 4, totalSale: 11000,
  items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000, lineId: 'l1' }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() }, x || {});
const seed = o => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = JSON.parse(JSON.stringify(U)); S.orders = o; S.plans = []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = []; S.config = [{ _id: 'subscribe' }]; };
const od = id => S.orders.find(o => o._id === id);
const item = x => Object.assign({ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, lineId: 'l1' }, x || {});
async function editAndApprove(changes) {
  let r = await call('o-s', { action: 'applyRequest', orderId: 'L', type: 'edit', reason: '客户要求改单据内容', changes });
  if (!r.ok) return { stage: 'apply', r };
  const diffs = (S.requests[0] || {}).diffs || [];
  r = await call('o-b', { action: 'reviewRequest', id: r.data.id, pass: true });
  return { stage: 'review', r, diffs };
}
const base = () => seed([IN('A', SPEC, ago(30), 40, 1000), IN('B', SPEC2, ago(30), 40, 5000), OUT()]);
(async () => {
  console.log('【d2481】改单后重新过亏损闸');
  base();
  let r = await call('o-s', { action: 'settleSale', id: 'L', price: 1100 });
  ok('e0', r.ok && od('L').saleSettleStatus === 'settled', '对照：盈利价 1100 结算成功');
  await (async () => {
    // 改规格（换成成本 5000 的规格，原价 1100 就是亏）
    base(); await call('o-s', { action: 'settleSale', id: 'L', price: 1100 });
    const x = await editAndApprove({ fields: {}, items: [item({ spec: SPEC2 })] });
    ok('e1', x.r.ok && od('L').items[0].spec === SPEC2 && od('L').saleSettleStatus === 'none', '改规格：批准后复位成未结算（修前仍挂已结算，亏损单绕过闸）');
    ok('e1b', (x.diffs || []).some(d => d.label === '销售结算'), '审批卡上带「销售结算：批准后复位」一条，领导看得见');
    r = await call('o-s', { action: 'settleSale', id: 'L', price: 1100 });
    ok('e1c', od('L').lossPending && od('L').saleSettleStatus !== 'settled', '复位后重新结算：新规格成本 5000/吨，1100 判亏，送领导确认');
  })();
  // 改日期组：A(1000) 早于 B(5000)；另一张出库 M 在 ago(20) 先吃掉 A。L 在 ago(30)（早于 M）吃 A＝盈利，改到 ago(10)（晚于 M）吃 B＝亏损
  const dbase = () => seed([IN('A', SPEC, ago(60), 10, 1000), IN('B', SPEC, ago(50), 10, 5000), OUT({ _id: 'M', code: 'CK-M', date: ago(20) }), OUT({ date: ago(30) })]);
  const settled = async () => { dbase(); await call('o-s', { action: 'settleSale', id: 'L', price: 1100 }); Object.assign(od('L'), { saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FP-001', saleInvoiceDate: ago(3) }); return JSON.parse(JSON.stringify(od('L'))); };
  const frozenSame = (a, b) => b.saleSettleStatus === 'settled' && b.saleSettleNo === a.saleSettleNo && b.saleSettlePrice === a.saleSettlePrice && b.saleInvoiceStatus === 'invoiced' && b.saleInvoiceNo === 'FP-001' && b.totalSale === a.totalSale;
  await (async () => {
    const a = await settled();
    ok('e2.0', a.saleSettleStatus === 'settled' && !a.lossPending, '对照：ago(30) 吃 A 成本 1000，1100 盈利，已结算');
    const x = await editAndApprove({ fields: { date: ago(10) } });
    const b = od('L');
    ok('e2', x.r.ok && b.date === ago(10) && frozenSame(a, b), '只改日期变亏损：结算状态、结算号、价、金额、发票状态号都不动');
    ok('e2a', !!b.lossPending && b.lossPending.kind === 'dateChange' && b.lossPending.reason === 'dateChange' && b.lossPending.unavail !== true && b.lossPending.bookFen < 0, '打上 lossPending（kind／reason＝dateChange，账面亏）');
    ok('e2b', (b.logs || []).some(l => /改日期后重判为亏损，待领导确认/.test(l.action || l.act || JSON.stringify(l))) && !(x.diffs || []).some(d => d.label === '销售结算'), '写了「改日期后重判为亏损，待领导确认」日志；审批卡不再说复位');
    as('o-b'); const q = await api.main({ action: 'qLossPending' });
    ok('e2c', q.ok && q.data.some(z => z.id === 'L' && z.kind === 'dateChange'), '进领导待确认列表');
    r = await call('o-b', { action: 'confirmLossSettle', id: 'L' });
    ok('e2d', !r.ok && !!od('L').lossPending, '领导不带账面盈亏不能确认');
    r = await call('o-b', { action: 'confirmLossSettle', id: 'L', back: true });
    ok('e2e', !r.ok && !!od('L').lossPending && od('L').saleSettleStatus === 'settled', '已结算的单不能退回（结算是事实）');
    const fen0 = b.lossPending.bookFen;
    const sn = JSON.stringify(od('L').items), tw = od('L').totalSale;
    r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: fen0 });
    const c = od('L');
    ok('e2f', r.ok && !c.lossPending && !!c.lossConfirm && c.lossConfirm.kind === 'dateChange' && frozenSame(a, c) && JSON.stringify(c.items) === sn && c.totalSale === tw, '领导确认：只记 lossConfirm，不重新结算、不动发票、行不动');
    r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: fen0 });
    ok('e2g', !r.ok, '确认过的不能再确认（不二次结算）');
  })();
  await (async () => {
    // 问058-5：先判亏打标，再改回判不亏 → 待确认撤回，队列为空
    const a = await settled();
    await editAndApprove({ fields: { date: ago(10) } });
    ok('e2i0', !!od('L').lossPending, '先改日期判亏：打上待确认');
    const x = await editAndApprove({ fields: { date: ago(35) } });
    const b = od('L');
    as('o-b'); const q = await api.main({ action: 'qLossPending' });
    ok('e2i', x.r.ok && !b.lossPending && frozenSame(a, b) && q.ok && !q.data.some(z => z.id === 'L') && JSON.stringify(b.logs).indexOf('改日期后重判不亏，撤回待确认') >= 0, '再改日期判不亏：lossPending 撤回、队列里没有、日志留痕、结算发票不动');
  })();
  await (async () => {
    // 问058-8：确认前插入一次改日期，待确认被换新 → 确认须失败
    const a = await settled();
    await editAndApprove({ fields: { date: ago(10) } });
    const fen0 = od('L').lossPending.bookFen, at0 = od('L').lossPending.at;
    await new Promise(r => setTimeout(r, 5));
    global.__d2481hook = async () => { global.__d2481hook = null; await editAndApprove({ fields: { date: ago(5) } }); };
    r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: fen0 });
    global.__d2481hook = null;
    const b = od('L');
    ok('e2j', !r.ok && /变了/.test(String(r.msg || '')) && !b.lossConfirm && !!b.lossPending && new Date(b.lossPending.at).getTime() !== new Date(at0).getTime(), '确认前插一次改日期：确认失败，不写 lossConfirm，待确认是新的那条');
    // 同一条待确认不被换：确认照常成
    r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: b.lossPending.bookFen });
    ok('e2k', r.ok && !od('L').lossPending && !!od('L').lossConfirm, '【反向】没插队：确认照常成功');
  })();
  await (async () => {
    // 旧确认挪进日志
    const a = await settled();
    od('L').lossConfirm = { by: '公司领导', at: new Date('2026-09-01T00:00:00Z'), code: 'CK-L', bookFen: -100, kind: 'self' };
    await editAndApprove({ fields: { date: ago(10) } });
    const b = od('L');
    ok('e2h', !b.lossConfirm && !!b.lossPending && JSON.stringify(b.logs).indexOf('旧亏损确认作废留痕') >= 0 && frozenSame(a, b), '原来有 lossConfirm：日期变了挪进日志留痕、清掉，重新待确认');
  })();
  await (async () => {
    // 只改日期仍盈利：只写日志
    const a = await settled();
    od('L').lossConfirm = { by: '公司领导', at: new Date('2026-09-01T00:00:00Z'), code: 'CK-L', bookFen: -100, kind: 'self' };
    const x = await editAndApprove({ fields: { date: ago(35) } });
    const b = od('L');
    ok('e3', x.r.ok && b.date === ago(35) && frozenSame(a, b) && !b.lossPending && JSON.stringify(b.logs).indexOf('改日期后重判账面盈亏') >= 0, '【反向】只改日期仍盈利：不打标，只写日志，结算发票不动');
    ok('e3b', !b.lossConfirm, '日期变了旧确认记照样挪进日志清掉（加严）');
  })();
  await (async () => {
    // 估不出：日期早于全部底货
    const a = await settled();
    const x = await editAndApprove({ fields: { date: ago(90) } });
    const b = od('L');
    // 2026-11-14 问1081-26：问820 借货补还——非盘螺出库早于全部入库，缺的部分由之后最早一批补还，成本不再「估不出」。
    //   手算：L 10 吨、售价 1100 → 收入 11000 元；改到 ago(90)，早于 A(ago(60)) 和 B(ago(50))，借货由最早后到批 A 补还，成本 10×1000 ＝ 10000 元；账面 11000−10000 ＝ +1000 元 ≥ 0，不亏 → 不打 lossPending（更不会 unavail），只写「改日期后重判账面盈亏」日志，结算发票不动
    ok('e3c', x.r.ok && b.date === ago(90) && frozenSame(a, b) && !b.lossPending && JSON.stringify(b.logs).indexOf('改日期后重判账面盈亏') >= 0 && JSON.stringify(b.logs).indexOf('待领导确认') < 0, '早于全部入库：借货由 A(1000) 补还，成本 10×1000=10000＜收入 11000，不亏：不打待确认，只写重判日志，结算发票不动');
    r = await call('o-b', { action: 'confirmLossSettle', id: 'L' });
    ok('e3d', !r.ok && /没有待确认/.test(String(r.msg || '')) && !od('L').lossPending && !od('L').lossConfirm && frozenSame(a, od('L')), '没有待确认可确认（e3c 已判不亏）：领导确认被拒、不写 lossConfirm、结算发票不动');
  })();
  await (async () => {
    // 反向：只改备注、日期原样带回：什么都不动
    const a = await settled();
    const x = await editAndApprove({ fields: { remark: '补一句备注' } });
    ok('e4', x.r.ok && frozenSame(a, od('L')) && !od('L').lossPending && od('L').remark === '补一句备注', '【反向】只改备注：不重判、不打标，已结算不动');
    const a2 = await settled();
    const y = await editAndApprove({ fields: { date: ago(30) }, items: [item()] });
    ok('e4b', y.r.ok && frozenSame(a2, od('L')) && !od('L').lossPending, '【反向】日期值没变（原样带回）、明细没变：不重判');
  })();
  await (async () => {
    // 原本就复位的：改售价
    base(); await call('o-s', { action: 'settleSale', id: 'L', price: 1100 });
    Object.assign(od('L'), { saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FP-001', saleInvoiceDate: ago(3) });
    const x = await editAndApprove({ fields: {}, items: [item({ salePrice: 900 })] });
    ok('e5', x.r.ok && od('L').saleSettleStatus === 'none' && od('L').saleInvoiceStatus === 'none', '改售价：照旧撤结算、撤发票（原行为不变）');
  })();
  await (async () => {
    // 问058-4：领导确认过的亏损单，改价复位后确认记清掉
    seed([IN('A', SPEC, ago(30), 40, 1000), OUT({ items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 500, saleAmount: 5000, lineId: 'l1' }], totalSale: 5000 })]);
    await call('o-s', { action: 'settleSale', id: 'L', price: 500 });
    const fen = od('L').lossPending && od('L').lossPending.bookFen;
    r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: fen });
    ok('e6', r.ok && od('L').saleSettleStatus === 'settled' && !!od('L').lossConfirm, '对照：亏损单领导确认后已结算，带 lossConfirm');
    const x = await editAndApprove({ fields: {}, items: [item({ salePrice: 1100 })] });
    ok('e6b', x.r.ok && od('L').saleSettleStatus === 'none' && !od('L').lossConfirm && !od('L').lossPending, '改价复位：旧的确认记 lossConfirm 一并清掉（修前残留）');
    r = await call('o-s', { action: 'settleSale', id: 'L', price: 100 });
    ok('e6c', od('L').lossPending && od('L').saleSettleStatus !== 'settled', '复位后改按 100 再结算：旧确认记不作放行，重新送领导确认');
  })();
  console.log(bad ? '\nd2481 ❌ ' + bad + ' 项不过' : '\nd2481 ✅ 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
