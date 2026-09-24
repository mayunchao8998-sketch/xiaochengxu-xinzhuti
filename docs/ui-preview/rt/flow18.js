// 落地后复核（2026-09-18 备好，等「小程序」改完一条命令出图）：
//   cd docs/ui-preview/rt && node render2.js ../20260919-落地复核.html ./flow18.js
// 五处，对应五份规格：settle 物采重排 / planexport 进 tabBar 后的页签条 / customer、myplan 缓存先画 / wxtask 锁定车卡的「申请重传」
const d  = require('./data.js');
const d2 = require('./data2.js');
const f11 = require('./flow11.js');   // wxtask 已传齐·已锁定 那一屏（mk(true)）

module.exports = {
  title: '落地后复核 · 五处',
  intro: '<div class="x-intro"><h1>落地后复核</h1><p>对应：settle 物采版面重排规格 / 闪屏嫌疑单（提货进 tabBar、缓存先画）/ 自主修改规格②（闻喜库申请重传）。图上核不到的（切换那一帧、tabBar 独立层）不在这里，由小程序在开发者工具验。</p></div>',
  rows: [
    ['物采 · 结算', '重排后：上传在顶、结果紧跟、已结算折 5 条', 'purchase', [['settle', '主动作在首屏']]],
    ['库管 · 提货', '进 tabBar.list 后：页签条位置/图标/选中态要和改前一致', 'keeper', [['planexport', '页签条对比']]],
    ['客户 · 现货 / 我的计划', '缓存先画后：切过去不空', 'guest', [['customer', '不空'], ['myplan', '不空']]],
    ['闻喜库 · 锁定车卡', '「申请重传 ›」在 donetag 右侧', 'wenxi', [['wxtask#b', '锁定态入口']]],
  ],
  purchase: d2.purchase,
  keeper:   d.keeper,
  guest:    d2.guest,
  wenxi:    f11.wenxi,
};
