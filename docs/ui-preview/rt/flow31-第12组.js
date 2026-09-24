// 第 12 组 · 「我的 → 设置」弹层（2026-09-20 代码已落地，mine/index.wxml:170 入口 + :216-230 弹层）
//   cd docs/ui-preview/rt && node render2.js ../20260920-第12组-设置弹层.html ./flow31-第12组.js
// 怎么打开的：页签页「我的」上的一行「设置」→ openSettings() → setOpen=true + _tabHide(true)。
//   所以三帧都是：页签页、栈深 1、无返回箭头、**页签条退场**。
const D2 = require('./data2.js');
const mineSales = D2.sales.mine.data;
const minePur   = D2.purchase.mine.data;

const ROLES = [
  { key: 'boss',     name: '领导',     on: false },
  { key: 'keeper',   name: '库管',     on: false },
  { key: 'purchase', name: '物采',     on: false },
  { key: 'sales',    name: '业务经理', on: true  },
  { key: 'guest',    name: '客户',     on: false },
  { key: 'wenxi',    name: '闻喜库',   on: false },
];
const host = (data, sheetScroll) => ({ nav: '我的', tabHide: true, scroll: 0,
  data: data, comp: { 'sheet': { show: true, title: '设置', hasFoot: false } },
  sheetScroll: sheetScroll || 0 });

module.exports = {
  title: '第 12 组 · 设置弹层',
  intro: '<div class="x-intro"><h1>第 12 组：「我的 → 设置」<b>半屏弹层</b></h1>'
    + '<p><b>怎么打开的</b>：页签页「我的」上那一行「设置」（<code>mine/index.wxml:170</code>）'
    + '→ <code>openSettings()</code> → 弹层升起 + <b>页签条退场</b>。<b>入口那一行不带 <code>›</code></b>'
    + '（开弹层不跳页），<b>弹层里真跳页的行才带 <code>›</code></b>——这两件在图上要分得出来。</p>'
    + '<p>验三件：① 四类分好没有（账号 / 条款 / 岗位 / 退出）；'
    + '② <b>「当前岗位」不能做成可点样</b>（它只是显示，没有 <code>›</code>、没有点按态）；'
    + '③ <b>「切换页签视图」只对运维出现</b>，普通角色一个字都不该看见。</p></div>',
  rows: [
    ['业务经理', '普通角色看到的', 'sales', [['mine', '① 业务经理：四类 + 退出登录']]],
    ['物采', '「当前岗位」这一行不出现（wx:if !isPurchaseView）', 'purchase', [['mine', '② 物采：少一行，不能留空档']]],
    ['运维', '多出「运维」分组', 'admin', [['mine', '③ 运维：多一组六个角色'], ['mine#b', '③之二 滑到底：退出登录']]],
  ],
  sales:    { todo: 3, mine: host(Object.assign({}, mineSales, { setOpen: true })) },
  purchase: { todo: 2, mine: host(Object.assign({}, minePur,   { setOpen: true })) },
  admin:    { todo: 0,
    mine:      host(Object.assign({}, mineSales, { setOpen: true, isAdmin: true, roles: ROLES })),
    'mine#b':  host(Object.assign({}, mineSales, { setOpen: true, isAdmin: true, roles: ROLES }), 400) },
};
