const cfg5 = require('./cfg5p.js');
const kb = h => `<div style="position:absolute;left:0;right:0;bottom:0;height:${h}px;background:#D1D3D9;z-index:70;display:flex;align-items:center;justify-content:center;color:#8a8d94;font-size:15px">键盘（${h}px）</div>`;
const lbl = ['晋M·C0916　李建军　138****2207　证件尾号2217','晋M·A3721　王海　139****5521','晋M08418D　张强　135****0932　证件尾号5510','晋M·K2261　李建国　137****8811','晋L65338　赵伟　131****2277'];
const drvList = lbl.map(label => ({ label }));
const d = { ...cfg5.guest, drvFocus: 0, drvList, editMode: '', provinces: [] };
d.cars = [{ ...d.cars[0], driver: '李', plateBody: 'M·C09' }];
module.exports = { title: '键盘遮挡', intro: '', rows: [['客户录计划', '', 'guest', [['plan', '司机备选 + 键盘（现状）']]]],
  guest: { plan: { data: d, scroll: 60, extra: kb(336) } } };
