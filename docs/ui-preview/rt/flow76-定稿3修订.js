// 普查定稿 ③ 修订：车卡输入格改奶白底 + 深字，聚焦描边（用户 09-23）。定稿帧示「司机姓名」聚焦。
const D2 = require('./data2.js');
const d = D2.guest.plan.data || D2.guest.plan;
const cfg = { title: '普查定稿 ③ 修订', intro: '<div class="x-intro"><h1>③ 提计划 · 车辆信息：当前 ｜ 定稿（修订）</h1><p>用户：「这个要输入内容弄成其他色，容易混淆」。输入格改奶白底 + 深色字，标签仍是浅字在卡上；定稿帧里「司机姓名」为聚焦态（香槟描边）。</p></div>',
  rows: [['③ 提计划 · 车辆信息（定稿修订：输入格奶白底）', '', 'r', [['plan', '当前'], ['planF', '定稿（司机姓名聚焦）']]]],
  r: { todo: 0, plan: { nav: '山晋国贸', scroll: 0, data: d }, planF: { nav: '山晋国贸', scroll: 0, data: Object.assign({}, d, { drvFocus: 0, drvField: 'driver', drvList: [] }) } } };
module.exports = cfg;
