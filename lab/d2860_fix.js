// 问003 P 号核对（d2860）：七处做偏页的真实形态夹具（常规、长数据两档），渲染与静态演练共用
// 用法：require('./d2860_fix.js')(pg, longMode) 返回要覆盖到自动造数上的字段
module.exports = function (pg, L) {
  const N = L ? '某某钢铁贸易有限责任公司山西分公司太原仓储配送中心三号库管理处' : '山西某某建筑工程有限责任公司';
  const W = L ? '12,345.678' : '1,234.560', AMT = L ? '12,345,678.90' : '1,234,567.89', WAN = L ? '12,345.678' : '1,234.560';
  if (pg === 'add/index') return { modKey: '', isSalesView: false, segK: false, ivOpen: false, seOpen: false, arrOpen: false, ihOpen: false, lkOpen: false, canPlan: false, canInImport: false, canOutImport: false, showForm: true, mode: 'out', loading: false, bootErr: false, items: [
    { uid: 'u1', spec: '', specIndex: 0, pieces: '', weight: '', salePrice: '', heat: '' },
    { uid: 'u2', spec: '', specIndex: 0, pieces: '', weight: '', salePrice: '', heat: '' }],
    specNames: ['HRB400E Φ25 12m'], totalPieces: '0', totalWeight: '36.420', totalSale: 0, operator: '', ocr: {}, ocrCnt: {}, ocrSt: '', photos: [], recentParties: [], siOpen: false, fromSettle: false, keyboardHeight: 0, saving: false, errKey: '', tabOn: false };
  if (pg === 'report/index') return { loading: false, kind: 'week', lite: false, ldShow: false, sheet: false, badShow: false, calcShow: false, aiShow: false, siOpen: false, fxShow: false, nsShow: false, aiCards: [], badN: 0, todo: [
      { id: 't1', t: '压库超 30 天的批次', tag: '待定', cells: [{ k: '吨数', v: W }, { k: '占用资金（万元）', v: WAN }, { k: '库龄（天）', v: '41' }] },
      { id: 't2', t: '低于保本价的出库', tag: '', cells: [{ k: '单数', v: '3' }, { k: '亏损（元）', v: AMT }] }],
    v: { ok: true, stamps: { asOf: '截至 10-18 17:00', full: true }, con: { pre: '本周毛利比上周', cls: 'up', amt: '多 ' + AMT + ' 元', post: '，主因是均价上涨', note: '' },
      cards: [{ key: 'g', label: '毛利（元）', val: AMT, unit: '', cmp: '较上周 +3.2%', cmpCls: 'up' }, { key: 'w', label: '出库吨数', val: W, unit: '吨', cmp: '较上周 -1.0%', cmpCls: 'dn' }, { key: 'a', label: '均价（元/吨）', val: '3,820.00', unit: '', cmp: '', cmpCls: '' }, { key: 'r', label: '毛利率', val: '3.2', unit: '%', cmp: '', cmpCls: '' }],
      alerts: [], after: { v: AMT }, pending: W, noSplit: '',
      chg: { tag: '本周对上周', cells: [{ k: '毛利（元）', v: '+' + AMT }, { k: '出库（吨）', v: '+' + W }, { k: '均价（元/吨）', v: '+12.50' }] },
      factors: { sum: '三项', cells: [{ id: 'f1', k: '量', v: '+' + AMT, tap: true }, { id: 'f2', k: '价', v: '-' + AMT, tap: true }, { id: 'f3', k: '成本', v: '+12.00', tap: false }] } } };
  if (pg === 'plan/index') return { mode: '', ownerSheet: false, summaryShow: false, okDone: false, loading: false, error: false, plans: [
    { _id: 'a', schemeCode: 'JH-202610-001', dot: 'dg', meta: N, w: W, canChange: true },
    { _id: 'b', schemeCode: 'JH-202610-002', dot: 'da', meta: '待审批 10-17 09:30', w: '80.000', canChange: false }], inbox: [], cars: [], isSalesRole: false };
  if (pg === 'planapprove/index') return { seg: 'todo', segs: [{ k: 'todo', t: '待我办', n: 2 }, { k: 'done', t: '已完成', n: '' }], navH: 44, segH: 44, loading: false, error: false, todayOk: false, withdraws: [], done: [],
    list: [{ _id: 'a', schemeCode: 'JH-202610-001', unitTag: '', customerName: N, credit: true, w: W, amt: AMT, byName: '李四', t: '10-17 09:30', salesManager: '王五', canReview: true, canPass: true, sp2: [{ disp: 'HRB400E Φ25 12m', wText: '12.500', quoteText: '3,820.00' }], spMore: 2, pl: { has: true, neg: false, grossText: '12,345.60', rateText: '3.2%' } },
           { _id: 'b', schemeCode: 'JH-202610-002', customerName: '山西某某贸易', credit: false, w: '80.000', amt: '305,600.00', byName: '李四', t: '10-17 10:02', canReview: true, canPass: true, sp2: [], pl: { has: true, grossText: '2,480.00', rateText: '0.8%' } }] };
  if (pg === 'planexport/index') return { modKey: '', loading: false, error: false, isKeeper: true, isSales: false, lockedList: [], segK: false, locN: 0, capTons: 32,
    list: [{ _id: 'a', stage: { c: 'da', t: '待导提货单' }, schemeCode: 'JH-202610-001', customerName: N, w: W, salesManager: '王五', credit: false, payModeText: '先款后货', reviewBy: '赵六', rt: '10-17 11:20', rows: [{ disp: 'HRB400E Φ25 12m', grade: 'HRB400E', wText: '12.500', weightType: '理重', reachDate: '10-20' }], cars: [{ name: '第 1 车', chip: '1', loadW: '12.500', loadN: 1 }], code: 'TH-202610-001', saleCode: 'XS-202610-001', exported: false, orderId: 'a', multiCar: false, carTotal: 1 }] };
  if (pg === 'climit/index') return { loading: false, error: '', usageLoading: false, usageErr: '', over: false, availWan: WAN, totalWan: WAN, usedWan: WAN, pct: '12.5', pendWan: '', rOverWan: '', canSeeBatch: true, hasBatches: true, canEdit: false, pickFor: '', fbCf: null, fbCfShow: false, pickList: [], intentBar: null, fbOver: '', openingOnly: false, fbDir: '',
    batches: [{ id: 'b1', no: 3, date: '10-12', amountWan: WAN, done: false, remainWan: WAN, totWan: WAN, usedWan: WAN, adjK: '', note: '' }, { id: 'b0', no: 2, date: '09-30', amountWan: WAN, done: true, doneDate: '10-10', turnDays: 10, note: '' }], ledger: [{ type: 'out', label: '提货 JH-202610-001', date: '10-15', amountText: '−' + WAN, kind: '' }], ledgerShown: [{ type: 'out', label: '提货 JH-202610-001', date: '10-15', amountText: '−' + WAN, kind: '' }], ledgerMore: false };
  if (pg === 'dayin/index') return { loading: false, error: '', noPerm: false, date: '10-17', sumAmt: AMT, cars: 3, sumW: W, est: false, noPriceAny: false,
    orders: [{ id: 'a', mode: 'in', modeText: '入库', truck: '晋A12345', code: 'JH-202610-001', w: W, amt: AMT, partNo: false, items: [{ spec: 'HRB400E Φ25 12m', weight: W, unit: '3,820.00', settled: true, amt: AMT }] }] };
  if (pg === 'profit/index') return { loading: false, error: '', salesView: false, hasStock: true, price: '3820', specNames: ['HRB400E Φ25 12m'], si: 0, specText: 'HRB400E Φ25 12m', tons: '', tonsAuto: true, deliver: false, labels: ['太原'], ri: 0, region: '太原', quoteNote: '', one: true,
    one: { unit: '+103.00', tons: W, even: '3,717.00', net: L ? '123,456,789.00' : '3,820.00', rate: '2.70%', deliver: false, price: '3,820.00', fr: '93.00' }, cost: { nb: '2', span: '12 天', age: '6', avg: '3,717.00', fund: '12.00', even: '3,717.00' }, batches: [{ date: '10-12', code: 'RK-001', est: false, remain: W, age: 6, even: '3,717.00', has: true, neg: false, unit: '+103.00', total: AMT }], rows: [{ spec: 'a', name: 'HRB400E Φ25 12m', cur: true, neg: false, unit: '+103.00', bal: W, age: 6, even: '3,717.00', has: true, total: AMT }], lossN: 0, pendN: 0 };
  return {};
};
