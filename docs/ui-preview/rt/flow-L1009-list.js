// 2026-10-09 L：十二项落地渲染。cd docs/ui-preview/rt && node render2.js ../out-1009-L/L1009.html ./flow-L1009.js
const base = { gx: 0, gy: 0, ready: true, loading: false, error: '' };
const row = (id, party, truck, mode, w, extra) => Object.assign({ _id: id, party, truck, mode, sign: w < 0 ? '−' : mode === 'in' ? '+' : '−', weight: Math.abs(w).toFixed(3), specs: 'Φ25 HRB400E', pieces: 40, dateShort: '10-02', ctime: '10-02 09:12', salesManager: '', voided: false }, extra || {});
const x = { todo: 4 };
x['list#flow'] = { nav: '流水', data: Object.assign({}, base, { view: 'flow', flt: 'all', done: true, scopeTag: '', docOpen: false,
  days: [{ date: '2026-10-02', label: '10月2日', items: [
    row('a', '山西某某建设', '晋E12345', 'out', 6.2, { dMoney: 'g', dInv: 'a' }), row('b', '晋城某某商贸', '晋M06865', 'in', 9.8, { dMoney: 'a', dInv: 'x' }),
    row('c', '运城某某工程', '晋M·A3721', 'in', -2.5, { dMoney: 'g', dInv: 'g', dDiff: true }), row('d', '忻州某某', '晋H67890', 'out', 5.4, { voided: true, dMoney: 'g', dInv: 'x' })] }] }) };
module.exports = { title: '流水默认态（恢复方章与状态标）', intro: '', rows: [['流水','','x',[['list#flow','默认态']]]], x };
