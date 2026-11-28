// 2026-10-23 问088 L422：结算对账页「三方差异」排版（磅单／入库单／结算单，吨）。服务端 qTriDiff 给毫吨整数，这里只排版、不另算差异；磅单读不到给 null，显示「—」。
function fx3(m) { return m === null || m === undefined ? '—' : (m / 1000).toFixed(3); }
function fx3s(m) { return (m < 0 ? '−' : '') + (Math.abs(m) / 1000).toFixed(3); }
function view(d) {
  if (!d || !d.cells || !Array.isArray(d.rows)) return null;
  const c = d.cells;
  const rows = d.rows.map(function (x) {
    return { key: x.key, code: x.code, spec: x.spec, logged: !!x.logged, bang: fx3(x.bang), ruku: fx3(x.ruku), jie: fx3(x.jie), odd: x.odd || '' };
  });
  if (!rows.length && !c.diff && !c.logged) return null;
  return { cells: [{ k: '已对（单）', v: String(c.ok) }, { k: '差异（单）', v: String(c.diff) }, { k: '待补（单）', v: String(c.todo) }, { k: '已记（单）', v: String(c.logged) }],
    rows: rows, pend: rows.filter(function (x) { return !x.logged; }).map(function (x) { return x.key; }) };
}
function sheetOf(d, key) {
  const x = ((d && d.rows) || []).filter(function (r) { return r.key === key; })[0];
  if (!x) return null;
  const diffs = [];
  if (x.bang !== null && x.bang !== undefined) diffs.push({ k: '磅单减结算（吨）', v: fx3s(x.bang - x.jie), am: x.bang !== x.jie });
  diffs.push({ k: '入库减结算（吨）', v: fx3s(x.ruku - x.jie), am: x.ruku !== x.jie });
  return { key: x.key, logged: !!x.logged, title: x.code + '　' + x.spec,
    three: [{ k: '磅单（吨）', v: fx3(x.bang), am: x.odd === 'bang' }, { k: '入库单（吨）', v: fx3(x.ruku), am: x.odd === 'ruku' }, { k: '结算单（吨）', v: fx3(x.jie), am: x.odd === 'jie' }], diffs: diffs };
}
module.exports = { view: view, sheetOf: sheetOf };
