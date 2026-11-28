// 2026-10-19 问088 GH 组回答卡（纯函数）：只排版服务端 c88 给的数，不自己算。
//   L414 lvl 来源级别表＋点级别看明细（多一列取价时间）
//   L418 recap 离线回顾三格
'use strict';
const CLS = { cer: 1, blu: 1, gry: 1 };
function str(x) { return typeof x === 'string' ? x : ''; }
function shapeLvl(v) {
  if (!v || !Array.isArray(v.rows) || !v.rows.length) return null;
  const rows = v.rows.filter(r => r && str(r.lvl) && str(r.price) && CLS[r.cls]).slice(0, 8)
    .map((r, i) => ({ k: i, lvl: r.lvl, cls: r.cls, src: str(r.src), price: r.price, at: str(r.at) }));
  return rows.length ? { spec: str(v.spec), rows } : null;
}
function shape(c) {
  if (!c || typeof c !== 'object') return null;
  const o = { lvl: shapeLvl(c.lvl) };
  return o.lvl ? o : null;
}
// L418 离线回顾：只认服务端给的首句（以「回来先看：」收尾）和三格（标签带单位、值是整数串）
function recap(r) {
  if (!r || !Array.isArray(r.cells) || r.cells.length !== 3) return null;
  const cells = r.cells.filter(c => c && str(c.k) && /^\d+$/.test(str(c.v))).map(c => ({ k: c.k, v: c.v }));
  const text = str(r.text);
  return cells.length === 3 && /回来先看：$/.test(text) && text.length <= 24 ? { text, cells } : null;
}
// 点来源级别：抽屉标题「来源明细　规格」，行同表、多一列取价时间
function lvlSheet(c) {
  const v = c && c.lvl;
  if (!v) return null;
  return { title: '来源明细' + (v.spec ? '　' + v.spec : ''), rows: v.rows };
}
module.exports = { shape, shapeLvl, lvlSheet, recap };
