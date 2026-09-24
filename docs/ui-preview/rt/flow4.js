const b1 = require('./data.js');
const bat = (x) => Object.assign({ id: 'b' + x.no, note: '', byName: '王经理' }, x);
const batches = [
  bat({ no: 1, date: '08-14', amountText: '4,800,000.00', usedText: '4,800,000.00', remainText: '0.00', amountWan: '480.000', usedWan: '480.000', remainWan: '0.000', pct: 100, done: true, doneDate: '09-08', turnDays: 25, cur: false }),
  bat({ no: 2, date: '09-10', note: '电汇 9-10', amountText: '1,300,000.00', usedText: '723,579.65', remainText: '576,420.35', amountWan: '130.000', usedWan: '72.358', remainWan: '57.642', pct: 55.7, done: false, cur: true }),
];
const L = [['use', '入库提货', '09-17', 'RK20260917-02', '山西建龙实业有限公司', '−113,480.00', '576,420.35'], ['use', '直发提货', '09-16', 'ZF20260916-01', '运城中铁建设', '−97,315.20', '689,900.35'], ['offset', '冲销回冲', '09-12', '', '退回多付运费', '−20,000.00', '787,215.55'], ['add', '预付打款', '09-10', '', '电汇 9-10', '+1,300,000.00', '807,215.55']]
  .map(([type, label, date, code, note, amountText, afterText]) => ({ type, add: type === 'add', label, date, code, note, amountText, afterText }));
const base = { gx: 0, gy: 0, loading: false, error: '', usageLoading: false, canEdit: true, canSeeBatch: true, hasBatches: true, byBatch: true, openingOnly: false,
  availWan: '57.642', totalWan: '610.000', usedWan: '552.358', pct: 90.5, over: false, batchCount: 2, availText: '576,420.35', byName: '', updText: '',
  batches, fbOver: '', ledger: L.concat(L, L), ledgerShown: L, ledgerMore: true, ledgerOpen: false,
  fbDir: 'add', fbAmount: '1000000', fbDate: '2026-09-17', fbNote: '', fbPreview: '增加 1,000,000.00 元（约 100.000 万）', fbAfterWan: '710.000', fbSaving: false };
const sub = { ...base, fbDir: 'sub', fbAmount: '20000', fbPreview: '冲减 20,000.00 元（约 2.000 万）', fbAfterWan: '608.000' };
const first = { ...base, openingOnly: true, fbAmount: '', fbPreview: '—', fbAfterWan: '' };
const keeper = { ...base, canEdit: false };
const sales = { ...base, canEdit: false, canSeeBatch: false, hasBatches: false, batchCount: 0, ledger: [] };
const over = { ...sales, availWan: '-12.360', availText: '-123,600.00', pct: 102.0, over: true };
const nav = 'x';
module.exports = { title: 'climit 复核', intro: '', rows: [
  ['领导', '', 'boss', [['climit', '领导（可删）'], ['climit#f', '首次记账前'], ['climit#s', '冲减'], ['stock', '看板 fbcard']]],
  ['其他', '', 'keeper', [['climit', '库管'], ['climit#sa', '业务经理'], ['climit#o', '超额']]]],
  boss: { climit: { data: base, nav: '预付额度' }, 'climit#f': { data: first, nav: '预付额度', scroll: 700 }, 'climit#s': { data: sub, nav: '预付额度', scroll: 1300 },
    stock: { ...b1.boss.stock, data: { ...b1.boss.stock.data, fbReady: true, fbRemain: '57.642', fbTotal: '610.000', fbOver: '', fbList: [{ id: 1, no: 1, date: '08-14', done: true, pct: 100, amount: '480.000', doneDate: '09-08', turnDays: 25 }, { id: 2, no: 2, date: '09-10', done: false, pct: 55.7, amount: '130.000', used: '72.358', remain: '57.642' }] }, scroll: 1500 } },
  keeper: { climit: { data: keeper, nav: '预付额度' }, 'climit#sa': { data: sales, nav: '预付额度' }, 'climit#o': { data: over, nav: '预付额度' } },
};
