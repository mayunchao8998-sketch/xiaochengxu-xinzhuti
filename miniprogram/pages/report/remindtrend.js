// 2026-10-16 G22/G23/G27/G28/G29 周报五节的显示格。数全部来自 ai 云函数 qRemindTrend（封存周报快照）；这里只整理成格子，不算钱、不补数。
// 一节读不到（status 不是 ok）整节不出，绝不写 0；命中提醒才出「!」那一条，没命中只出数格。
// 问160-续：元两位小数加千分位（云端有 grossFen 用分，旧回包只有整元就补两位零）
function yuan2(y) { const t = Math.abs(y).toFixed(2), p = t.split('.'); return (y < 0 && /[1-9]/.test(t) ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + p[1]; }
function sec(id, title, s, cells, rows) {
  if (!s || s.status !== 'ok') return null;
  return { id: id, title: title, cells: cells, rows: rows || [], alert: s.alert || s.block || null };
}
function view(r) {
  if (!r || r.status !== 'ok') return null;
  const S = r.sections || {}, out = [];
  const a = S.g22;
  if (a && a.status === 'ok' && a.rows.length) out.push(sec('g22', '压价排行', a, [{ k: '客户（家）', v: String(a.rows.length) }, { k: '成交（笔）', v: String(a.trades) }, { k: '最大差（元/吨）', v: String(a.maxGapYuan) }],
    a.rows.map(x => ({ k: x.name, v: '-' + x.gapYuan, n: x.trades + ' 笔' }))));
  const b = S.g23;
  if (b && b.status === 'ok' && b.rows.length) out.push(sec('g23', '客户毛利', b, b.rows.map(x => ({ k: x.name, v: yuan2(Number.isFinite(x.grossFen) ? x.grossFen / 100 : x.grossYuan) })), []));
  const c = S.g27;
  if (c && c.status === 'ok') out.push(sec('g27', '毛利率', c, c.cells, []));
  const d = S.g28;
  if (d && d.status === 'ok') out.push(sec('g28', '进销（吨）', d, d.cells, []));
  const e = S.g29;
  if (e && e.status === 'ok') out.push(sec('g29', '改单作废', e, e.cells, []));
  const secs = out.filter(Boolean);
  return secs.length ? { asOf: r.asOfText || '', secs: secs } : null;
}
module.exports = { view };
