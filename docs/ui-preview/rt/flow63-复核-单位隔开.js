// 复核 1.7 呈现（规格-按单位隔开后的呈现 §六 + 改动清单 §41）：分公司领导 vs 公司领导 / 运维。真代码 wxml/wxss。
//   cd docs/ui-preview/rt && node render2.js ../20260923-复核-单位隔开.html ./flow63-复核-单位隔开.js
// scopeTag 不手填：用真 utils/orgunits.js 的 scopeTag(me) 求值（= stock/list/planapprove/report 的 onLoad 那一行）。
// 计划卡 unitTag 照 api qPlans :4316 的式子（u.length > 8 ? unitShort(u) : u）。
// report 的页标题是 wx.setNavigationBarTitle 设的，渲染器不跑 js —— nav 按 report/index.js:94 的式子拼。
const path = require('path');
const MP = path.join(__dirname, '../../../miniprogram');
const OU = require(path.join(MP, 'utils/orgunits.js'));
const D1 = require('./data.js');
const L = D1.lib;
const F2 = require('./flow2.js');
const { planapprove } = (() => { const d = require('./data.js'); return { planapprove: d.boss.planapprove.data }; })();

const ME = {
  br:   { role: 'boss', orgUnit: '电商分公司' },
  long: { role: 'boss', orgUnit: '山西建投智慧物联科技有限公司' },
  top:  { role: 'boss', orgUnit: '公司领导' },
  old:  { role: 'boss', orgUnit: '' },
  adm:  { role: 'admin', orgUnit: '' },
};
const tag = k => OU.scopeTag(ME[k]);
const unitTag = u => (!u || u === OU.TOP_UNIT) ? '' : (u.length > 8 ? OU.unitShort(u) : u);

const stock = k => Object.assign({}, L.stock(true), { bossOnly: ME[k].role === 'boss', isKeeperV: false, isSalesV: false, isPur: false,
  scopeTag: tag(k), pendCount: 5 });
const P0 = planapprove.list[0];
const plans = [
  Object.assign({}, P0, { _id: 'a1', unitTag: unitTag('电商分公司') }),
  Object.assign({}, P0, { _id: 'a2', schemeCode: 'FA-0917-05', customerName: '绛县城投', credit: false, unitTag: unitTag('集采中心合规管理科'), noUnitBoss: true }),
  Object.assign({}, P0, { _id: 'a3', schemeCode: 'FA-0917-06', customerName: '临汾路桥集团', credit: false, unitTag: unitTag('') }),
];
const pa = (k, list) => Object.assign({}, planapprove, { withdraws: [], ready: true, error: '', scopeTag: tag(k), list, done: list.length ? planapprove.done : [] });
const listD = (k, empty) => Object.assign({}, L.list, { scopeTag: tag(k), flt: 'all' }, empty ? { list: [], days: [] } : {});
const rep = k => ({ nav: tag(k) ? '经营报告 · ' + tag(k) : '经营报告', back: true, data: F2.boss.report.data });

const boss = { todo: 1 };
const rows = [];
function grp(title, sub, frames) { rows.push([title, sub, 'boss', frames]); }
boss['stock#br'] = { nav: '看板', scroll: 800, data: stock('br') };
boss['stock#br2'] = { nav: '看板', scroll: 1750, data: stock('br') };
boss['stock#long'] = { nav: '看板', scroll: 800, data: stock('long') };
boss['stock#top'] = { nav: '看板', scroll: 800, data: stock('top') };
boss['stock#top2'] = { nav: '看板', scroll: 1750, data: stock('top') };
boss['stock#adm'] = { nav: '看板', scroll: 800, data: stock('adm') };
grp('看板 stock', '分公司（电商）/ 超长名 / 公司领导 / 运维', [['stock#br', '分公司领导 · 利润标单位、周转标全公司'], ['stock#br2', '分公司领导 · 月进出 + 未结算药丸'], ['stock#long', '智慧物联（全称 14 字→简称）'], ['stock#top', '公司领导 · 无标'], ['stock#top2', '公司领导 · 月进出 + 药丸'], ['stock#adm', '运维 · 无标']]);

boss['planapprove#br0'] = { nav: '审批', data: pa('br', []) };
boss['planapprove#top'] = { nav: '审批', scroll: 0, data: pa('top', plans) };
boss['planapprove#top2'] = { nav: '审批', scroll: 1300, data: pa('top', plans) };
boss['planapprove#top0'] = { nav: '审批', data: pa('top', []) };
grp('审批 planapprove', '分公司空态 / 公司领导卡上单位小标 + 回落行', [['planapprove#br0', '分公司领导 · 空态'], ['planapprove#top', '公司领导 · 卡①电商 卡②集采合规(回落)'], ['planapprove#top2', '公司领导 · 滑下 卡③无单位'], ['planapprove#top0', '公司领导 · 空态']]);

boss['list#br'] = { nav: '流水', data: listD('br') };
boss['list#br0'] = { nav: '流水', data: listD('br', true) };
boss['list#long0'] = { nav: '流水', data: listD('long', true) };
boss['list#top'] = { nav: '流水', data: listD('top') };
boss['list#top0'] = { nav: '流水', data: listD('top', true) };
grp('流水 list', '', [['list#br', '分公司领导 · 有单'], ['list#br0', '分公司领导 · 空态'], ['list#long0', '智慧物联 · 空态'], ['list#top', '公司领导 · 有单'], ['list#top0', '公司领导 · 空态']]);

boss['report#br'] = rep('br');
boss['report#long'] = rep('long');
boss['report#top'] = rep('top');
boss['report#old'] = rep('old');
grp('经营报告 report', '导航栏标题按 report/index.js:94 拼（渲染器不跑 setNavigationBarTitle）', [['report#br', '电商分公司'], ['report#long', '智慧物联'], ['report#top', '公司领导'], ['report#old', '老领导没填单位']]);

module.exports = { title: '复核 · 按单位隔开后的呈现（真代码）',
  intro: '<div class="x-intro"><h1>复核 1.7 呈现：分公司领导 vs 公司领导 / 运维</h1><p>scopeTag 由真 utils/orgunits.js 求值：'
    + Object.keys(ME).map(k => k + '=' + JSON.stringify(tag(k))).join('，') + '</p></div>',
  rows, boss };
