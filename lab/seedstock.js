// 演练用：一张"万吨全规格"入库单，喂给库存闸（下计划即锁库存那道）用。
// 旧演练建于库存闸之前、seed 时 S.orders=[]，一提计划就被"当前无库存"拦；补上它即可。
const { S } = require('./load');
const SPECS = ['Φ6×9000','Φ6×12000','Φ8×9000','Φ8×12000','Φ10×9000','Φ10×12000','Φ12×9000','Φ12×12000','Φ14×9000','Φ14×12000','Φ16×9000','Φ16×12000','Φ18×9000','Φ18×12000','Φ20×9000','Φ20×12000','Φ22×9000','Φ22×12000','Φ25×9000','Φ25×12000','Φ28×9000','Φ28×12000','Φ32×9000','Φ32×12000','Φ36×9000','Φ36×12000','Φ40×9000','Φ40×12000','盘螺Φ6','盘螺Φ8','盘螺Φ10','高线Φ6','高线Φ8'];
function order() {
  return {
    _id: 'SEED-IN', code: 'RK20260101-99', mode: 'in', date: '2026-01-01',
    voided: false, settleStatus: 'none', party: '山西建龙实业', truck: '晋SEED01',
    items: SPECS.map(function (sp) { return { spec: sp, grade: 'HRB400E', pieces: 99999, weight: 99999 }; }),
    totalWeight: 99999 * SPECS.length, logs: []
  };
}
// 把 seed 入库确保进 S.orders（.find 型演练用；已存在就不重复加）
function inject() {
  if (!Array.isArray(S.orders)) S.orders = [];
  if (!S.orders.some(function (o) { return o && o._id === 'SEED-IN'; })) S.orders.unshift(order());
}
module.exports = { order: order, inject: inject, SPECS: SPECS };
