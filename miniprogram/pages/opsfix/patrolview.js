// 2026-10-23 问088 L436：巡检页「制度偏离扫描」的纯视图计算（吨 3 位、元 2 位加千分位）
function fx3(m) { return (Number(m || 0) / 1000).toFixed(3); }
function yuan(fen) {
  const n = Math.round(Number(fen || 0)), neg = n < 0, a = Math.abs(n);
  const s = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + ('0' + (a % 100)).slice(-2);
  return (neg ? '-' : '') + s;
}
function md(d) { return /^\d{4}-(\d\d)-(\d\d)/.test(d || '') ? String(d).slice(5, 10) : String(d || ''); }
const LVT = { high: '高', mid: '中', low: '低' };
function view(a) {
  const c = (a && a.cells) || {}, rows = (a && a.rows) || [];
  return {
    top: [{ k: '待处理（项）', v: String(c.todo || 0) }, { k: '已处理（项）', v: String(c.done || 0) }],
    cells: [{ k: '高（项）', v: String(c.high || 0), cls: c.high > 0 ? 'rd' : '' }, { k: '中（项）', v: String(c.mid || 0), cls: c.mid > 0 ? 'am' : '' }, { k: '低（项）', v: String(c.low || 0), cls: '' }],
    days: (a && a.days) || 7,
    rows: rows.map(function (r) { return { key: r.key, title: r.title, sub: [r.code, r.party, md(r.date)].filter(Boolean).join('　'), level: r.level, lv: LVT[r.level] || '', state: r.state }; }),
    none: rows.length === 0
  };
}
function sheetOf(a, key) {
  const r = ((a && a.rows) || []).filter(function (x) { return x.key === key; })[0];
  if (!r) return null;
  return { key: r.key, title: r.title, rule: r.ruleName, act: [md(r.date) + (r.opTime ? ' ' + r.opTime : ''), '出库', r.party].filter(Boolean).join('　'), state: r.state,
    cells: [{ k: '出库（吨）', v: fx3(r.milli) }, { k: '已收款（元）', v: yuan(r.recvFen), am: r.rule === 'prepay' }, { k: '货款（元）', v: yuan(r.fen) }] };
}
module.exports = { view: view, sheetOf: sheetOf, fx3: fx3, yuan: yuan };
