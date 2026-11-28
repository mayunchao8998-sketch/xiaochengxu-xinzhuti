// 问088 L426 预警历史命中：只给封存回测过的规则挂命中数（压库关注档，问034 封存 bt-029：样本 7，提前 4、晚 2、漏 1、误报 0）。
// 没有回测的规则（如 G16 利息超毛利）一律「—」，不编数。达标线＝封存样本数 7（样本不足线的不显示数）。
const SEALED = { press: { sample: 7, early: 4, late: 2, miss: 1, falseAlarm: 0 } };
const LINE = 7;
function hitOf(rule) {
  const h = SEALED[rule];
  if (!h || !(h.sample >= LINE) || h.early + h.late + h.miss + h.falseAlarm !== h.sample) return null;
  return { sample: h.sample, early: h.early, late: h.late, miss: h.miss, falseAlarm: h.falseAlarm };
}
module.exports = { hitOf, SEALED, LINE };
