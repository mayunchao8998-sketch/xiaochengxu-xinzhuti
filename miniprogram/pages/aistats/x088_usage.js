// 2026-10-19 问088 L371：用量明细（按岗位／按页面）。只次数、成功次数、用量，不含任何内容；用量单位万 token，3 位小数
const tk = n => (Number(n || 0) / 10000).toFixed(3);
const cellsOf = r => [{ l: '次数（次）', v: String(r.calls || 0) }, { l: '成功（次）', v: String(r.ok || 0) }, { l: '用量（万 token）', v: tk(r.tokens) }];
function view(usage, mode) {
  const part = usage && (mode === 'page' ? usage.byPage : usage.byRole);
  if (!part || !Array.isArray(part.rows) || !part.rows.length) return null;
  return { groups: part.rows.concat([part.total]).map(r => ({ name: r.name, cells: cellsOf(r) })) };
}
module.exports = { view, tk };
