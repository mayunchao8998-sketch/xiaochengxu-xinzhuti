// 普查 ⑨ 结算 ⑩ 注册 ⑫ 空态 / 半屏：当前 ｜ A ｜ B（设计 2026-09-23）。依赖镜像 settleA/B、registerA/B、listEA/EB、mineA/B、components/sheeta|sheetb。
const D1 = require('./data.js'), D2 = require('./data2.js');
const F46 = require('./flow46-register首次.js'), F62 = require('./flow62-复核-我的页整合.js');
const settle = Object.assign({}, D2.purchase.settle.data);
settle.diffGroups = settle.diffGroups.map(g => Object.assign({}, g, { rows: g.rows.map(r => Object.assign({ diffText: r.diff + ' 吨' }, r)) }));
const reg = Object.assign({}, F46.keeper.register.data, { role: 'sales', name: '王磊' });
const empty = Object.assign({}, D1.boss.list.data || D1.boss.list, { list: [], days: [], loading: false });
const set = F62.xadmin['mine#set'];
const cfg = { title: '普查 9–12 重做', intro: '<div class="x-intro"><h1>普查 ⑨ 结算 ⑩ 注册 ⑫ 空态 / 半屏：当前 ｜ 方向 A ｜ 方向 B</h1><p>字段、绑定、流程不动，只换形；数据沿用视觉演练示意数据。</p></div>', rows: [] };
const P = [
  ['⑨ 结算页 · 物采（A 文件封面 + 比例条 ｜ B 文件行 + 四宫格）', ['settle', 'settleA', 'settleB'], n => ({ nav: '结算', scroll: 0, data: settle })],
  ['⑩ 首次注册（A 品牌带 + 职务宫格 ｜ B 工牌预览）', ['register', 'registerA', 'registerB'], n => ({ nav: '注册', back: false, scroll: 0, data: reg })],
  ['⑩ 首次注册 · 往下（字段区原样）', ['register', 'registerA', 'registerB'], n => ({ nav: '注册', back: false, scroll: 640, data: reg })],
  ['⑫ 空态（A 玻璃气泡 ｜ B 品牌图标块）', ['list', 'listEA', 'listEB'], n => ({ nav: '流水', scroll: 0, data: empty })],
  ['⑫ 半屏弹层壳（A iOS 27 玻璃 sheet ｜ B 品牌头带）', ['mine', 'mineA', 'mineB'], n => Object.assign({}, set)],
];
P.forEach(([label, names, mk], i) => {
  const key = 's' + i; cfg[key] = { todo: 0 };
  names.forEach(n => cfg[key][n] = mk(n));
  cfg.rows.push([label, '', key, names.map((n, j) => [n, ['当前', '方向 A', '方向 B'][j]])]);
});
module.exports = cfg;
