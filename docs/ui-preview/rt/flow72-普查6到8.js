// 普查 ⑥ 流水 ⑦ 审批 ⑧ 详情页头部：当前 ｜ A ｜ B（设计 2026-09-23）。依赖镜像 listA/B、planapproveA/B、detailA/B。
const D1 = require('./data.js');
const F41 = require('./flow41-封账关闭.js');
const det = F41.keeper['detail#done'];
const cfg = { title: '普查 6–8 重做', intro: '<div class="x-intro"><h1>普查 ⑥ 流水 ⑦ 审批 ⑧ 详情页头部：当前 ｜ 方向 A ｜ 方向 B</h1><p>字段、绑定、流程不动，只换形；数据沿用视觉演练示意数据。</p></div>', rows: [] };
const P = [
  ['⑥ 流水页（A 账单式 ｜ B 时间线）', D1.boss.list, ['list', 'listA', 'listB'], 0, '流水'],
  ['⑦ 审批页（A 封面带 ｜ B 审批单）', D1.boss.planapprove, ['planapprove', 'planapproveA', 'planapproveB'], 0, '审批'],
  ['⑧ 详情页头部（A 单据封面 ｜ B 货运单证）', det, ['detail', 'detailA', 'detailB'], 0, '单据详情'],
];
P.forEach(([label, pg, names, sc, nav], i) => {
  const key = 's' + i; cfg[key] = { todo: 0 };
  const data = pg.data || pg;
  names.forEach(n => cfg[key][n] = { nav, back: nav === '单据详情', scroll: sc, data });
  cfg.rows.push([label, '', key, names.map((n, j) => [n, ['当前', '方向 A', '方向 B'][j]])]);
});
module.exports = cfg;
