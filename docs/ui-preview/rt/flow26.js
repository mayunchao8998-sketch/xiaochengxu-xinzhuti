// 待办卡横滑改造预览（2026-09-19）：mine 页待办从 Wallet 竖叠堆改成 scroll-x 横排。
//   cd docs/ui-preview/rt && node render2.js ../20260919-待办横滑.html ./flow26.js
// 渲染器把 scroll-view 当 div、不还原原生横向滚动，但经典写法(父 nowrap + 卡 inline-flex 85%)在 div 里也横排，
// 所以「卡片横排、露出下一张边、卡内两行版面」能验；「纵向手势冒泡页面滚动/横滑惯性/点击不被滑动吞」只能开发者工具。
const base = { gx: 0, gy: 0 };
const mine = [
  { label: '待你确认提货计划', maxDays: 3, n: 2, weight: '81', hint: '马芸超 提交' },
  { label: '盖章出库单待上传', maxDays: 5, n: 4, weight: '156', hint: '' },
  { label: '改单申请待你批', maxDays: 2, n: 1, weight: '', hint: '晋L65338' },
];
const others = [
  { whoName: '王库管', label: '待上传凭证', maxDays: 4, n: 3, weight: '120' },
  { whoName: '李经理', label: '待客户确认', maxDays: 2, n: 1, weight: '40' },
];
const data = Object.assign({}, base, {
  pin: '', name: '张总', roleName: '领导', ustat: '销售总监',
  tdLoad: false, tdErr: false, tdMine: mine, tdOthers: others,
  tdTotal: 3, tdMaxDays: 5,
  isPurchaseView: false, profReq: null,
  canPrice: false, canQuote: false, canFund: false, canSfc: false, canSettle: false,
  canSaleBill: false, isBoss: true, isAdmin: false, todo: 0, todoUser: 0, todoReq: 0,
});
module.exports = {
  title: '待办卡横滑改造',
  intro: '<div class="x-intro"><h1>待办卡：竖叠堆 → 横滑</h1><p>根因：原 Wallet 卡堆用 wxs 的 catchtouchmove 拦手势，纵向滑被卡片吃掉、页面滚不动。改成原生 scroll-view scroll-x，卡宽 85% 露下一张边。<b>能验</b>：横排、露边、版面。<b>只能开发者工具验</b>：卡上纵向滑页面能滚、横滑惯性、滑动中不误触发点击。</p></div>',
  rows: [['mine', 'scroll-x 横排：我的 3 张 + 其他 2 张', 'boss', [['mine', '待办横滑']]]],
  boss: { todo: 0, mine: { nav: '我的', data } },
};
