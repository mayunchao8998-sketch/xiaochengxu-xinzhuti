// 普查 ③–⑧ 定稿：当前 ｜ 定稿（不套卡 + 液态玻璃），外加降级帧（backdrop-filter 不生效）。设计 2026-09-23。
// 依赖镜像 planF/N、planexportF/N、addF/N、listF/N、planapproveF/N、detailF/N。
const D1 = require('./data.js'), D2 = require('./data2.js');
const F41 = require('./flow41-封账关闭.js');
const k = D1.keeper, g = D2.guest;
const det = F41.keeper['detail#done'];
const dd = x => (x.data || x);
const P = [
  ['③ 提计划 · 车辆信息（定稿：卡包车卡式）', 'plan', dd(g.plan), 0, '山晋国贸', false],
  ['④ 提货页卡片（定稿：订单卡式）', 'planexport', dd(k.planexport), 150, '山晋国贸', false],
  ['⑤ 入库页入口区（定稿：色块动作卡）', 'add', dd(k.add), 0, '山晋国贸', false],
  ['⑥ 流水页（定稿：账单式）', 'list', dd(D1.boss.list), 0, '流水', false],
  ['⑦ 审批页（定稿：封面带）', 'planapprove', dd(D1.boss.planapprove), 0, '审批', false],
  ['⑧ 详情页头部（定稿：单据封面）', 'detail', dd(det), 0, '单据详情', true],
];
const cfg = { title: '普查定稿 3–8', intro: '<div class="x-intro"><h1>普查 ③–⑧ 定稿：当前 ｜ 定稿</h1><p>用户选定 ③④⑤ B、⑥⑦⑧ A；按「不套卡 + 液态玻璃」改。字段、绑定、流程不动。</p></div>', rows: [] };
P.forEach(([label, pg, data, sc, nav, back], i) => {
  const key = 'f' + i; cfg[key] = { todo: 0 };
  [pg, pg + 'F'].forEach(n => cfg[key][n] = { nav, back, scroll: sc, data });
  cfg.rows.push([label, '', key, [[pg, '当前'], [pg + 'F', '定稿']]]);
});
const deg = { todo: 0 };
P.forEach(([label, pg, data, sc, nav, back]) => { deg[pg + 'F'] = { nav, back, scroll: sc, data }; deg[pg + 'N'] = { nav, back, scroll: sc, data }; });
cfg.dA = Object.assign({}, deg); cfg.dB = Object.assign({}, deg);
cfg.rows.push(['降级帧 ③④⑤：左 定稿（玻璃生效）｜ 右 降级（backdrop-filter 不生效，实色兜底）', '', 'dA', [['planF','③ 定稿'],['planN','③ 降级'],['planexportF','④ 定稿'],['planexportN','④ 降级'],['addF','⑤ 定稿'],['addN','⑤ 降级']]]);
cfg.rows.push(['降级帧 ⑥⑦⑧', '', 'dB', [['listF','⑥ 定稿'],['listN','⑥ 降级'],['planapproveF','⑦ 定稿'],['planapproveN','⑦ 降级'],['detailF','⑧ 定稿'],['detailN','⑧ 降级']]]);
module.exports = cfg;
