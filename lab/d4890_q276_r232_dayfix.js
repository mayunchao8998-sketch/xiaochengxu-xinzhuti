// -*- coding: utf-8 -*-
// d4890 · 问308 改制（原 dayFix／orderFix／priceFix 出口反查改写已删）：日期、价格的写法在工具侧统一，模型照抄；出口不再改模型原话。
//   ①出库工具逐车行日期是「M月D日」（带月）；②出口 sweep 不再把模型写的「17日」「11 单 30.000 吨」「3300」改写（改写交回工具侧与分诊层）
//   ③outfmt1031 不再导出 dayFix／orderFix／priceFix／rhythmLead（防回头加按题补丁）
// 反证：D4890_MUT=nomd 逐车行日期退回 ISO → ①红；D4890_MUT=rewrite 在 sweep 里加回一条按题改写 → ②红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const MUT = process.env.D4890_MUT || '';
const Module = require('module'), oc = Module.prototype._compile;
Module.prototype._compile = function (c, f) {
  if (MUT === 'nomd' && /cloudfunctions\/ai\/tools2\.js$/.test(f)) { if (c.indexOf("det.push(mdCN(o.date)") < 0) throw new Error('反证没打上'); c = c.replace("det.push(mdCN(o.date)", "det.push(String(o.date)"); }
  if (MUT === 'rewrite' && /cloudfunctions\/ai\/outfmt1031\.js$/.test(f)) { if (c.indexOf("d.text = dropDash(moneyText(d.text));") < 0) throw new Error('反证没打上'); c = c.replace("d.text = dropDash(moneyText(d.text));", "d.text = dropDash(moneyText(d.text)).replace(/(^|[（(、，])(\\d{1,2})日/g, '$19月$2日');"); }
  return oc.call(this, c, f);
};
const { ai, as, seed, fake } = require('./d2050_common');
const O = require('../cloudfunctions/ai/outfmt1031.js');
let N = 0, K = 0;
const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
(async () => {
  seed(S => { S.orders = [
    { _id: 'o1', code: 'CK-1', mode: 'out', voided: false, date: '2026-09-17', party: '甲家客户有限公司', truck: '晋A00001', settleStatus: 'settled', verified: true, items: [{ spec: 'Φ18×9000', weight: 30, pieces: 12, settled: true, price: 3300, amount: 99000 }], totalWeight: 30 },
    { _id: 'o2', code: 'CK-2', mode: 'out', voided: false, date: '2026-09-20', party: '甲家客户有限公司', truck: '晋A00002', settleStatus: 'settled', verified: true, items: [{ spec: 'Φ18×9000', weight: 12, pieces: 5, settled: true, price: 3300, amount: 39600 }], totalWeight: 12 }]; });
  as('o-bT');
  const rec = {};
  fake([{ call: 'getOutbound', args: {} }, { call: 'getOutbound', args: {} }, { say: '好的。' }], rec);
  await ai.main({ action: 'assistant', question: '这个月发了哪些货，列出明细', history: [] });
  const seen = rec.seen.join('\n');
  ok(/9月17日/.test(seen) && /9月20日/.test(seen) && !/\d{4}-09-17/.test(seen.replace(/"日期":"[^"]*"/g, '')), '①出库工具逐车行日期写「9月17日」（带月，模型照抄）');
  const f = x => O.sweep({ text: x, table: [] }, { result: { text: '9月17日 A 甲家 30.000 吨\n售价 3,300.00', table: [] } }).text;
  ok(f('甲家（17日30.000 吨、20日12.000 吨）') === '甲家（17日30.000 吨、20日12.000 吨）', '②出口不再替模型补月份');
  ok(f('甲家客户有限公司 42.000 吨（11 单 30.000 吨）') === '甲家客户有限公司 42.000 吨（11 单 30.000 吨）', '②出口不再按逐车行换「N 单」');
  ok(f('售价 3300 元') === '售价 3,300.00 元', '②带单位的元仍由通用金额格式统一（moneyText）');
  ok(['dayFix', 'orderFix', 'priceFix', 'rhythmLead'].every(k => O[k] === undefined), '③四个按题补丁已不在导出里');
  console.log('共 ' + N + ' 项，通过 ' + (N - K) + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
