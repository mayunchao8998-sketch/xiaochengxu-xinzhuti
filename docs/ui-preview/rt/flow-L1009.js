// 2026-10-09 L：十二项落地渲染。cd docs/ui-preview/rt && node render2.js ../out-1009-L/L1009.html ./flow-L1009.js
const base = { gx: 0, gy: 0, ready: true, loading: false, error: '' };
const row = (id, party, truck, mode, w, extra) => Object.assign({ _id: id, party, truck, mode, sign: w < 0 ? '−' : mode === 'in' ? '+' : '−', weight: Math.abs(w).toFixed(3), specs: 'Φ25 HRB400E', pieces: 40, dateShort: '10-02', ctime: '10-02 09:12', salesManager: '', voided: false }, extra || {});
const x = { todo: 4 };
x['list#flow'] = { nav: '流水', data: Object.assign({}, base, { view: 'flow', flt: 'all', done: true, scopeTag: '', docOpen: false,
  days: [{ date: '2026-10-02', label: '10月2日', items: [
    row('a', '山西某某建设', '晋E12345', 'out', 6.2), row('b', '晋城某某商贸', '晋M06865', 'in', 9.8),
    row('c', '运城某某工程', '晋M·A3721', 'in', -2.5), row('d', '忻州某某', '晋H67890', 'out', 5.4, { voided: true })] }] }) };
x['list#docr'] = { nav: '流水', data: Object.assign({}, x['list#flow'].data, { docOpen: true }) };
x['list#ledger'] = { nav: '流水', data: Object.assign({}, base, { view: 'ledger', ym: '2026-10', ymLabel: '2026 年 10 月', lLoading: false, lError: '', sumIn: '19.600', sumOut: '11.600', sumEnd: '8.000', sumAmount: 0,
  ledger: [{ spec: 'Φ25 HRB400E', open: '0.000', inw: '19.600', outw: '11.600', end: '8.000' }] }) };
x['approve#todo'] = { nav: '审批', data: Object.assign({}, base, { tab: 'todo', total: 2, boss: true, plans: [{ _id: 'p1', schemeCode: 'RK-0918', customerName: '山西某某建设', w: '6.200', t: '10-02 09:12' }], rgItems: [{ id: 'r1', kind: 'plan', code: 'FA-0921', party: '晋城某某商贸', w: '9.800', from: '李会计' }], users: [], reqs: [], people: [], userHistory: [], planHistory: [], history: [] }) };
x['approve#done'] = { nav: '审批', data: Object.assign({}, base, { tab: 'done', total: 0, boss: true, plans: [], rgItems: [], users: [], reqs: [], people: [], userHistory: [],
  planHistory: [{ _id: 'h1', customerName: '山西某某建设', w: '5.400', code: 'TH-1001', t: '10-01', reviewBy: '王总', statusText: '已批准', ok: true }], history: [] }) };
x['approve#rs'] = { nav: '审批', data: Object.assign({}, x['approve#todo'].data, { rsOpen: true, rsUser: { name: 'FAKE_用户甲' }, rsTarget: { key: 'guest', name: '客户' }, rsCo: '', rsUnits: ['贸易分公司'], rsUnit: '', rsIdx: 0, rsErr: '请选择所属部门、科室或分公司' }) };
x['settle#diff'] = { nav: '对账', data: Object.assign({}, base, { isPurchase: true, stat: { diff: 1, total: 3 }, diffGroups: [{ key: 'g1', truck: '晋E12345', date: '09-28', project: '某某项目', area: '', rows: [{ sshort: 'Φ25', qty: '10.000', ourQty: '9.800', diffText: '−0.200' }] }], missGroups: [], okGroups: [], extraList: [], pre: null, saleTodo: [] }) };
x['invoice#a'] = { nav: '发票对账', data: Object.assign({}, base, { canWrite: true, fileName: 'invoice-0930.zip', head: { subject: '某某钢铁有限公司', period: '2026-09-01 ~ 2026-09-30', invCount: 12, pdfCount: 12, totalInc: '1,286,400.00' }, verdict: 'ok', checks: { rows: [] }, invoices: [{ no: 'JX-0930-0011', date: '09-12', tax: '8,120.40', inc: '62,465.40' }], rows: [] }) };
x['request#edit'] = { nav: '改单', data: Object.assign({}, base, { type: 'edit', f: {}, o: {}, isIn: false, sealedOnly: false, reason: '', channel: 'internal', payStatus: 'unpaid', sumDiffs: [{ label: '吨数', from: '6.2', to: '6.5' }], totalPieces: 40, totalWeight: '0.980' }) };
x['saleinvoice#err'] = { nav: '销项发票导入', data: Object.assign({}, base, { step: 'pick', canWrite: true, cur: {}, error: '识别失败，请换一张更清晰的发票' }) };
x['plan#sum'] = { nav: '提计划', data: Object.assign({}, base, { sumOpen: true, summary: { mgr: { name: '' }, project: '文水县城南片区改造', cars: 1 } }) };
x['report#mgr'] = { nav: 'report', data: Object.assign({}, base, { loading: false, kind: 'week', v: { managers: [
  { key: 'm1', name: '王建国', tons: '128.400', gross: '3.2万', cmp: '+0.4万', cmpCls: 'up', tap: true },
  { key: 'm2', name: '李长庆', tons: '96.050', gross: '2.1万', cmp: '−0.2万', cmpCls: 'dn', tap: false }] } }) };
x['plan#fr'] = { nav: '提计划', data: Object.assign({}, base, { freightNote: '运费另计 +30 元/吨 · 3,600 元', freightRate: '+30', freightAmt: '3,600', sumAll: '128,400' }) };
x['detail#cs'] = { nav: '详情', data: Object.assign({}, base, { o: { code: 'CK-1001' }, cs: { wLabel: '实收', rows: [{ spec: 'Φ25 HRB400E', w: '6.200', p: 40, ap: 38, aw: '5.900' }, { spec: '盘螺 Φ8', coil: true, w: '9.800', aw: '9.700' }] } }) };
const g = (t, l) => [t, l];
module.exports = { title: 'L1009 十二项落地渲染', intro: '', rows: [
  ['流水', '', 'x', [g('list#flow', '行/负吨'), g('list#docr', '按日导单'), g('list#ledger', '台账合计')]],
  ['审批', '', 'x', [g('approve#todo', '待办'), g('approve#done', '已处理'), g('approve#rs', '改为客户')]],
  ['其他', '', 'x', [g('settle#diff', 'settle'), g('invoice#a', 'invoice'), g('request#edit', 'request'), g('saleinvoice#err', 'saleinvoice'), g('plan#sum', 'plan'), g('plan#fr', '运费数格')]],
  ['数格行', '', 'x', [g('report#mgr', 'report谁卖的'), g('detail#cs', 'detail客户半屏')]],
], x };
