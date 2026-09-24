// 2026-09-23 复核：看板快捷入口带（方案 B 修正稿）+ 0.6/D4 领导看板加「库存」入口
// 各角色标照 pages/stock/index.js:154-160 的精确等于写；priceReady/priceTabs/specCount 照 :651-653。
// 入口数：库管 1（库存）/ 领导 2（库存+周报）/ 物采 2（库存+进货价）/ 运维 3 或 2（看 priceReady）/ 业务经理 grid 不画
const D = require('./data.js');
const base = D.lib.stock(false);
const tabs = ['Φ12', 'Φ16', 'Φ20', 'Φ25', '盘螺Φ8'];
const flags = {
  keeper:   { bossOnly: false, isKeeperV: true,  isSalesV: false, canReport: false, priceReady: true },
  boss:     { bossOnly: true,  isKeeperV: false, isSalesV: false, canReport: true,  priceReady: true },
  purchase: { bossOnly: false, isKeeperV: false, isSalesV: false, canReport: false, priceReady: true, isPur: true },
  admin:    { bossOnly: false, isKeeperV: false, isSalesV: false, canReport: true,  priceReady: true },
  admin0:   { bossOnly: false, isKeeperV: false, isSalesV: false, canReport: true,  priceReady: false },
  sales:    { bossOnly: false, isKeeperV: false, isSalesV: true,  canReport: false, priceReady: true },
};
const SC = +(process.env.SC || 0);
const mk = (k, sc) => ({ nav: '看板', scroll: sc, data: Object.assign({}, base, flags[k], {
  specCount: base.specs.length, priceTabs: flags[k].priceReady ? tabs : [], priceIdx: 0, showPrice: false,
}) });
const cfg = {
  title: '复核 · 看板快捷入口带',
  intro: '<div class="x-intro"><h1>快捷入口带复核（2026-09-23）</h1><p>库管 1 入口 / 领导 2 / 物采 2 / 运维 3 / 运维无指导价 2 / 业务经理不画。每帧滚到入口带。</p></div>',
  rows: [],
};
const names = { keeper: '库管 · 1 入口', boss: '领导 · 2 入口（新增库存）', purchase: '物采 · 2 入口', admin: '运维 · 3 入口', admin0: '运维 · 无指导价 2 入口', sales: '业务经理 · grid 应不画' };
const S = JSON.parse(process.env.SCROLLS || '{}');
for (const k of Object.keys(flags)) {
  cfg.rows.push(['', '', 'x' + k, [['stock', names[k]]]]);
  cfg['x' + k] = { todo: 0, stock: mk(k, S[k] || SC) };
}
module.exports = cfg;
