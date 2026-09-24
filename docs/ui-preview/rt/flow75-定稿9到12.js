// 普查 ⑨⑩⑫ 定稿：当前 ｜ 定稿（不套卡 + 液态玻璃），外加降级帧。设计 2026-09-23。依赖镜像 settleF/N、registerF/N、listEF/EN、mineF/N、components/sheetf|sheetn。
const D1 = require('./data.js'), D2 = require('./data2.js');
const F46 = require('./flow46-register首次.js'), F62 = require('./flow62-复核-我的页整合.js');
const settle = Object.assign({}, D2.purchase.settle.data);
settle.diffGroups = settle.diffGroups.map(g => Object.assign({}, g, { rows: g.rows.map(r => Object.assign({ diffText: r.diff + ' 吨' }, r)) }));
const reg = Object.assign({}, F46.keeper.register.data, { role: 'sales', name: '王磊' });
const reg0 = Object.assign({}, F46.keeper.register.data);
const empty = Object.assign({}, D1.boss.list.data || D1.boss.list, { list: [], days: [], loading: false });
const set = F62.xadmin['mine#set'];
const P = [
  ['⑨ 结算页 · 物采（定稿：文件行 + 四宫格）', 'settle', 'settleF', 'settleN', () => ({ nav: '结算', scroll: 0, data: settle })],
  ['⑩ 首次注册 · 刚进来（定稿：工牌预览，一键验证在工牌上）', 'register', 'registerF', 'registerN', () => ({ nav: '注册', back: false, scroll: 0, data: reg0 })],
  ['⑩ 首次注册 · 选了职务、填了姓名', 'register', 'registerF', 'registerN', () => ({ nav: '注册', back: false, scroll: 0, data: reg })],
  ['⑫ 空态（定稿：品牌图标块）', 'list', 'listEF', 'listEN', () => ({ nav: '流水', scroll: 0, data: empty })],
  ['⑫ 半屏弹层壳（定稿：品牌头带）', 'mine', 'mineF', 'mineN', () => Object.assign({}, set)],
];
const cfg = { title: '普查定稿 9–12', intro: '<div class="x-intro"><h1>普查 ⑨⑩⑫ 定稿：当前 ｜ 定稿</h1><p>用户选定 ⑨⑩⑫ 全部 B；按「不套卡 + 液态玻璃」改。字段、绑定、流程不动。</p></div>', rows: [] };
P.forEach(([label, cur, fin, , mk], i) => {
  const key = 'h' + i; cfg[key] = { todo: 0 }; cfg[key][cur] = mk(); cfg[key][fin] = mk();
  cfg.rows.push([label, '', key, [[cur, '当前'], [fin, '定稿']]]);
});
const dg = { todo: 0 }; const fr = [];
[0, 2, 3, 4].forEach(i => { const [label, , fin, deg, mk] = P[i]; dg[fin] = mk(); dg[deg] = mk(); fr.push([fin, label.slice(0, 1) + ' 定稿'], [deg, label.slice(0, 1) + ' 降级']); });
cfg.dg = dg; cfg.rows.push(['降级帧 ⑨⑩⑫：定稿（玻璃生效）｜ 降级（backdrop-filter 不生效）', '', 'dg', fr]);
module.exports = cfg;
