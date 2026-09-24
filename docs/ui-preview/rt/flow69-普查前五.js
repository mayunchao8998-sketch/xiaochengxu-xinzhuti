// 普查「设计局限」前五处：当前 vs 放开（设计 2026-09-23）。依赖镜像里 stockX/customerX/planX/planexportX/addX（片段见 docs/ui-preview/20260923-普查前五-片段.txt）
const D1 = require('./data.js'), D2 = require('./data2.js');
const k = D1.keeper, g = D2.guest;
const cfg = { title: '普查 · 设计局限前五处：当前 vs 放开', intro: '<div class="x-intro"><h1>普查前五处：左 = 当前真代码，右 = 放开后</h1><p>数据为示意（沿用视觉演练数据）。</p></div>', rows: [] };
const P = [
  ['① 看板首屏（库管 / 领导 / 物采 / 业务经理 / 运维，天天看）', 'keeper', 'stock', 'stockX', k.stock, 0],
  ['② 客户现货首屏（客户，天天看）', 'guest', 'customer', 'customerX', g.customer, 0],
  ['③ 提计划 · 车辆信息（客户 / 业务经理，每单）', 'guest', 'plan', 'planX', g.plan, 0],
  ['④ 提货页卡片（库管，天天看）', 'keeper', 'planexport', 'planexportX', k.planexport, 0],
  ['⑤ 入库页入口区（库管 / 物采 / 业务经理 / 运维）', 'keeper', 'add', 'addX', k.add, 0],
];
P.forEach(([label, role, a, b, pg, sc], i) => {
  const key = 'p' + i;
  cfg[key] = { todo: 3, [a]: Object.assign({}, pg, { scroll: sc }), [b]: Object.assign({}, pg, { scroll: sc }) };
  cfg.rows.push([label, '左 当前 ｜ 右 放开', key, [[a, '当前'], [b, '放开']]]);
});
module.exports = cfg;
