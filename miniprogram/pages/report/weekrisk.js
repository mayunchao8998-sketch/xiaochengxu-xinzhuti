// 2026-10-16 G05/G09：周报「亏损风险」「盈亏注意点」两块的显示格。数全部来自 ai 云函数 qLossRisk（只读封存周报快照）；这里只排版，不算数、不补数。
// 读不到、快照没带 risk（旧快照、补封）时 view() 给 null，页面整块不出，绝不写 0。
const grp = n => String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const sgn = n => (n < 0 ? '−' : (n > 0 ? '+' : '')) + grp(n);
// 问1093-09：浮亏元两位千分位（云端带分就用分，旧快照回包只有整元就乘 100）
const fen2 = x => { const f = Number.isSafeInteger(x.floatFen) ? x.floatFen : x.floatYuan * 100; return (f < 0 ? '−' : (f > 0 ? '+' : '')) + (Math.abs(f) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
const num = v => typeof v === 'number' && isFinite(v);
const CASE = { 0: '现在卖', 30: '压 30 天', 60: '压 60 天' };

function testCells(t) {
  if (!t || t.status !== 'ok' || !Array.isArray(t.cases)) return null;
  return t.cases.map(c => ({ k: CASE[c.days] || ('压 ' + c.days + ' 天'), v: sgn(c.pnl), c: c.pnl < 0 ? 'dn' : (c.pnl > 0 ? 'up' : '') }));
}
// r ＝ qLossRisk 回包 data；返回 null 表示整块不出
function view(r) {
  if (!r || r.status !== 'ok') return null;
  const rows = (r.rows || []).map((x, i) => {
    const cells = testCells(x.test);
    return { k: x.spec, rank: x.rank, spec: x.spec, tons: x.tons.toFixed(3), band: x.band, floatYuan: fen2(x), open: i === 0,
      range: x.range && x.range.low > 0 && x.range.high > 0 ? x.range.low + '～' + x.range.high + ' 元/吨' : '', tt: num(x.testTons) ? x.testTons.toFixed(3) : '', cells, hasTest: !!cells, src: r.markBasis ? '估算，非成交报价' : '' };
  });
  const items = (r.items || []).map(i => ({ k: i.code, title: i.title, sub: i.sub, how: i.how, source: i.source, open: false,
    cells: (function () { const a = (i.code === 'lossRisk' ? testCells(i.test) || [] : []).concat((i.cells || []).map(c => ({ k: c.k, v: c.v, c: c.c || '' }))); return a.length ? a : null; })() }));
  const sp = r.spread && r.spread.cells && r.spread.cells.length ? { title: r.spread.title, cells: r.spread.cells, strip: r.spread.strip ? [Object.assign({ id: 'g12' }, r.spread.strip)] : null } : null;
  const m = /^(.*?)\s*[（(]([^）)]*)[）)]\s*$/.exec(r.asOfText || '');
  return { asOf: r.asOfText || '', asOfD: m ? m[1] : (r.asOfText || ''), asOfTag: m ? m[2] : '', sp, rows, items, nRows: rows.length, nItems: items.length };
}
module.exports = { view, testCells };
