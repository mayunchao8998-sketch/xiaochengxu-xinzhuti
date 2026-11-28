// -*- coding: utf-8 -*-
// d4888 · 问308 改制（原问276 L033 节奏专线已删）：入库批次工具给「通用的到货间隔统计」，快慢不由工具替某一种问法下结论。
//   ①到货日 ≥3 个时工具文本带「到货间隔：最近一批 M月D日 到货，距今 N 天；最近两批相隔 X 天，此前 k 个间隔平均 Y 天」（数由程序算）
//   ②工具文本和回答里没有「节奏偏慢／偏快／差不多」这类工具下的结论句（不为一种问法造专线）
//   ③到货日不足 3 个时不出这一行；④与问法无关：问「上批进价多少」同样带这一行（通用，不按问法触发）
// 反证：D4888_MUT=nogap 去掉统计行 → ①④红；D4888_MUT=verdict 工具又带结论词 → ②红；D4888_MUT=raw 价格回到裸写 → ⑤红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const MUT = process.env.D4888_MUT || '';
if (MUT === 'raw') process.env.AI_FMT239_OFF = '1';   // 源码自带的出口格式化总开关：关掉＝价格回到裸写
const Module = require('module'), oc = Module.prototype._compile;
Module.prototype._compile = function (content, fn) {
  if (MUT === 'nogap' && /cloudfunctions\/ai\/tools2\.js$/.test(fn)) content = content.replace("if (ds.length >= 3) {", "if (false) {");
  // 问448／问770 后「成本加权均价」文字已撤，成本价列的 2 位千分位改由出口格式化 fmt239.fixTable 统一做；raw＝关掉这一层，价格回到裸写（接替原锚点）
  if (MUT === 'raw' && /cloudfunctions\/ai\/outfmt1031\.js$/.test(fn)) content = content.replace('let n = F.fixTable(rows);', 'let n = 0;');
  if (MUT === 'verdict' && /cloudfunctions\/ai\/tools2\.js$/.test(fn)) content = content.replace("gapText = '到货间隔：", "gapText = '进货节奏偏慢：");
  return oc.call(this, content, fn);
};
const { ai, as, seed, fake } = require('./d2050_common');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const day = n => { const t = new Date(Date.UTC(2026, 8, 20) - n * 86400000); return t.toISOString().slice(0, 10); };   // 今天 2026-09-20 往前 n 天
const IN = (id, ago) => ({ _id: id, code: 'RK-' + id, mode: 'in', voided: false, date: day(ago), party: '山西建龙实业', truck: '晋M0000' + id.slice(-1), settleStatus: 'settled', verified: true,
  items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, settled: true, costPrice: 3000, costAmount: 90000 }], totalWeight: 30 });
async function ask(agos, q, outs, who) {
  seed(S => { if (outs === 'aieval') return require('./aieval/seed.js').seed(S); S.orders = agos.map((a, i) => IN('r' + i, a)).concat((outs || []).map((a, i) => Object.assign(IN('o' + i, a), { mode: 'out', code: 'CK-' + i }))); }); as(who || 'o-bT');
  const rec = {};
  fake([{ call: 'getInboundBatches', args: {} }, { call: 'getInboundBatches', args: {} }, { say: '好的。' }], rec);
  
  const r = await ai.main({ action: 'assistant', question: q, history: [] });
  return rec.seen.join('\n');
}
const first = t => (t.split(/[。！？!?\n]/).map(s => s.trim()).filter(Boolean)[0]) || '';
// ⑥ 用评测桩那套座位（lab/aieval/run276.js --model stub --only L033）：桩把工具原话照抄成回答，带「节奏／偏慢」会命中研判触发词
(async () => {
  let t = await ask([12, 20, 27, 34, 41], '进货节奏是不是慢了');
  ok(/到货间隔：最近一批 9月\d+日 到货，距今 12 天；最近两批相隔 8 天，此前 3 个间隔平均 7 天/.test(t), '①到货 5 批→带到货间隔统计行（' + (t.match(/到货间隔[^。]*。/) || [''])[0] + '）');
  ok(!/节奏(偏慢|偏快)|和平时差不多/.test(t), '②没有工具下的快慢结论句');
  ok(/"成本价（元\/吨）":"3,000\.00"/.test(t) && !/"成本价（元\/吨）":"3000/.test(t) && !/加权均价/.test(t), '⑤工具侧元写 2 位加千分位（表里成本价列；问770 起成本类均价全撤，文字里不得再出加权均价）');
  t = await ask([5, 12], '进货节奏是不是慢了');
  ok(!/到货间隔/.test(t), '③到货日不足 3 个不出统计行');
  t = await ask([12, 20, 27, 34, 41], '上批进价多少');
  ok(/到货间隔/.test(t), '④不是问节奏的问法同样带（通用，不按问法触发）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
