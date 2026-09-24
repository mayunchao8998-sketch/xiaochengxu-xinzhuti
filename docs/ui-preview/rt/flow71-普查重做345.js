// 普查③④⑤ 重做：当前 vs 方向 A vs 方向 B（设计 2026-09-23）。依赖镜像 planA/planB、planexportA/planexportB、addA/addB。
const D1 = require('./data.js'), D2 = require('./data2.js');
const k = D1.keeper, g = D2.guest;
const cfg = { title: '普查③④⑤ 重做', intro: '<div class="x-intro"><h1>③④⑤ 重做：当前 ｜ 方向 A ｜ 方向 B</h1><p>字段、绑定、流程一个不动，只换形；数据沿用视觉演练示意数据。</p></div>', rows: [] };
const P = [
  ['③ 提计划 · 车辆信息（A 行驶证式 ｜ B 卡包车卡式）', g.plan, ['plan', 'planA', 'planB'], 0],
  ['④ 提货页卡片（A 登机牌式 ｜ B 订单卡式）', k.planexport, ['planexport', 'planexportA', 'planexportB'], 150],
  ['⑤ 入库页入口区（A 服务宫格 ｜ B 色块动作卡）', Object.assign({}, k.add.data || k.add, {}), ['add', 'addA', 'addB'], 0],
];
P.forEach(([label, pg, names, sc], i) => {
  const key = 'r' + i; cfg[key] = { todo: 0 };
  names.forEach(n => cfg[key][n] = Object.assign({}, pg.data ? pg : { data: pg }, { scroll: sc }));
  cfg.rows.push([label, '', key, names.map((n, j) => [n, ['当前', '方向 A', '方向 B'][j]])]);
});
module.exports = cfg;
