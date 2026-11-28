// 示范与评测题的雷同比对（2026-10-16）。每条新增示范对每道题（heldout 必须不雷同，dev 同样检查）算两个相似度：
//   问题相似度：问题文本去标点空白后的汉字/数字二元组 Jaccard；
//   数据相似度：示范「工具返回」里所有数值（去掉口径块里的公司统一常数 103/93/10/0.45）与题的 data＋问题里所有数值的 Jaccard。
// 雷同判据：问题相似度 ≥ 0.6，或 问题相似度 ≥ 0.4 且数据相似度 ≥ 0.4，或 问题文本完全相同，或 数值集合 ≥ 4 个且完全重合。
//   node shots_dedup.js [--only-new]
'use strict';
const path = require('path');
const LIB = require(path.join(__dirname, '..', '..', '..', '..', 'cloudfunctions', 'ai', 'guide_shots.json'));
const dev = require('./cases.dev.json'), held = require('./cases.heldout.json'), held2 = require('./cases.heldout2.json');   // 10-17：heldout2 也进比对
const bi = s => { const t = String(s).replace(/[^一-龥\d]/g, ''); const o = new Set(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o; };
const jac = (a, b) => { let n = 0; a.forEach(x => b.has(x) && n++); const u = a.size + b.size - n; return u ? n / u : 0; };
const CONST = new Set(['103', '93', '10', '0.45', '2026']);
function nums(v, out = new Set(), skipKouJing = false) {
  if (v === null || v === undefined) return out;
  if (typeof v === 'number') { if (!CONST.has(String(v))) out.add(String(v)); }
  else if (typeof v === 'string') (v.match(/\d+(?:\.\d+)?/g) || []).forEach(x => !CONST.has(x) && out.add(x));
  else if (Array.isArray(v)) v.forEach(x => nums(x, out));
  else Object.keys(v).forEach(k => { if (k === '口径') return; nums(v[k], out); });
  return out;
}
const only = process.argv.includes('--only-new');
const rowsOf = (cases, tag) => cases.map(c => ({ tag, id: c.id, q: c.input.q, n: nums([c.input.data, c.input.q]), qb: bi(c.input.q) }));
const targets = rowsOf(held, 'heldout').concat(rowsOf(held2, 'heldout2'), rowsOf(dev, 'dev'));
let hit = 0, maxQ = { v: 0 }, maxD = { v: 0 };
LIB.forEach((e, i) => {
  if (only && i < 15) return;
  const qb = bi(e['问题']), n = nums([e['工具返回'], e['问题']]);
  targets.forEach(t => {
    const sq = jac(qb, t.qb), sd = jac(n, t.n);
    const same = e['问题'] === t.q || sq >= 0.6 || (sq >= 0.4 && sd >= 0.4) || (n.size >= 4 && n.size === t.n.size && [...n].every(x => t.n.has(x)));
    if (t.tag !== 'dev') { if (sq > maxQ.v) maxQ = { v: sq, i: i + 1, id: t.id }; if (sd > maxD.v) maxD = { v: sd, i: i + 1, id: t.id }; }
    if (same) { hit++; console.log('雷同 示范#' + (i + 1) + ' ↔ ' + t.tag + ' ' + t.id + ' 问题相似 ' + sq.toFixed(2) + ' 数据相似 ' + sd.toFixed(2)); }
  });
});
console.log((only ? '新增 30 条' : '全部 ' + LIB.length + ' 条') + ' × heldout ' + held.length + ' 题 + heldout2 ' + held2.length + ' 题 + dev ' + dev.length + ' 题：雷同 ' + hit + ' 处');
console.log('对 heldout＋heldout2 的最大问题相似度 ' + maxQ.v.toFixed(2) + '（示范#' + maxQ.i + ' ↔ ' + maxQ.id + '），最大数据相似度 ' + maxD.v.toFixed(2) + '（示范#' + maxD.i + ' ↔ ' + maxD.id + '）');
// 10-17：heldout3（第三套留出卷）单独再比一遍，上面的统计与退出码判据不变，此处只追加
const held3 = require('./cases.heldout3.json');
let hit3 = 0, maxQ3 = { v: 0 }, maxD3 = { v: 0 };
LIB.forEach((e, i) => {
  if (only && i < 15) return;
  const qb = bi(e['问题']), n = nums([e['工具返回'], e['问题']]);
  rowsOf(held3, 'heldout3').forEach(t => {
    const sq = jac(qb, t.qb), sd = jac(n, t.n);
    const same = e['问题'] === t.q || sq >= 0.6 || (sq >= 0.4 && sd >= 0.4) || (n.size >= 4 && n.size === t.n.size && [...n].every(x => t.n.has(x)));
    if (sq > maxQ3.v) maxQ3 = { v: sq, i: i + 1, id: t.id };
    if (sd > maxD3.v) maxD3 = { v: sd, i: i + 1, id: t.id };
    if (same) { hit3++; console.log('雷同 示范#' + (i + 1) + ' ↔ heldout3 ' + t.id + ' 问题相似 ' + sq.toFixed(2) + ' 数据相似 ' + sd.toFixed(2)); }
  });
});
console.log('heldout3 ' + held3.length + ' 题：雷同 ' + hit3 + ' 处；最大问题相似度 ' + maxQ3.v.toFixed(2) + '（示范#' + maxQ3.i + ' ↔ ' + maxQ3.id + '），最大数据相似度 ' + maxD3.v.toFixed(2) + '（示范#' + maxD3.i + ' ↔ ' + maxD3.id + '）');
process.exit(hit || hit3 ? 1 : 0);
