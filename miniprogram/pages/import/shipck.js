// 问088 L429：导入前体检的页面视图（服务端 checkup 的数 → 数格＋明细行）。没有的项（异常值、单位混用）一律「—」，不编数。
function view(ck) {
  if (!ck || !Array.isArray(ck.miss) || !Array.isArray(ck.dup)) return null;
  const dupN = ck.dupFlag ? ck.dup.length : 0, missN = ck.missFlag ? ck.miss.length : 0;
  const rows = [];
  ck.dup.forEach(x => { if (ck.dupFlag) rows.push({ row: x.row, text: x.why, tag: '重复' }); });
  ck.miss.forEach(x => { if (ck.missFlag) rows.push({ row: x.row, text: x.why, tag: '缺字段' }); });
  rows.sort((a, b) => a.row - b.row);
  return {
    total: ck.total, bad: dupN + missN, pass: dupN + missN === 0, rows: rows,
    cells: [{ k: '重复行（行）', v: String(dupN) }, { k: '缺字段行（行）', v: String(missN) }, { k: '异常值（行）', v: '—' }, { k: '单位混用（行）', v: '—' }],
    dropRows: ck.dupFlag ? ck.dup.map(x => x.row) : []
  };
}
module.exports = { view };
