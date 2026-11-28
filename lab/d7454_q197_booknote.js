// d7454 问197（1b 真调 K03b4a9／B1733f0）：工具侧统一输出格式——结果表跨两本以上账时随结果带「各写各的数、不相加不写合计」一行（模型加的合计被硬拦整句删，连带删掉对的数）；
//   getPurchasePrice 描述开头写明「问采购价、进价」。反证：撤函数条件、撤主流程接线、撤预取接线、撤描述用语，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  fn: ['cloudfunctions/ai/toolcaliber.js', ">= 2 ? '\\n【账本】", ">= 99 ? '\\n【账本】"],
  tv: ['cloudfunctions/ai/index.js', "firstNote(r) + require('./toolcaliber.js').bookNote(r));", "firstNote(r));"],
  pre: ['cloudfunctions/ai/index.js', "needNote(n) + require('./toolcaliber.js').bookNote(r));", "needNote(n));"],
  first: ['cloudfunctions/ai/toolcaliber.js', "[：:](?:没齐|齐了))[，,]/;", "[：:](?:没齐|齐了))[，,]|^[^。\\n]*\\d[^。\\n]*[，,](?:没有|没|不给|不能)/;"],   // 往回加：把问1083-09 撤掉的「首句带数后接没有」一支加回来，断言 6 必须变红
  desc: ['cloudfunctions/ai/assistant.js', "问采购价（拿货价）用这个", "采购价＝指导价"]
});
require('./load');
const fs = require('fs'), path = require('path');
const TC = require('../cloudfunctions/ai/toolcaliber.js'), A = require('../cloudfunctions/ai/assistant.js');
const two = { table: [{ 账本: '自营账', 在库吨: '83.750' }, { 账本: '物资贸易总部（寄存账）', 在库吨: '17.250' }] };
const one = { table: [{ 账本: '自营账', 在库吨: '83.750' }, { 账本: '自营账', 在库吨: '1.000' }] };
L.ok(/不相加、不写合计/.test(TC.bookNote(two)), '1 两本账：带「不相加、不写合计」');
L.ok(TC.bookNote(one) === '' && TC.bookNote({ table: [{ 规格: 'x' }] }) === '' && TC.bookNote({}) === '' && TC.bookNote(null) === '', '2 一本账、无账本列、无表：不带');
const idx = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
L.ok(/firstNote\(r\) \+ require\('\.\/toolcaliber\.js'\)\.bookNote\(r\)\);/.test(idx), '3 主流程 tv 接 bookNote');
L.ok(/needNote\(n\) \+ require\('\.\/toolcaliber\.js'\)\.bookNote\(r\)\);/.test(idx), '4 预取 preView 接 bookNote');
L.ok(/^问采购价（拿货价）用这个/.test(A.TOOLS.getPurchasePrice.description) && !/进价/.test(A.TOOLS.getPurchasePrice.description) && A.TOOLS.getPurchasePrice.description.length <= 29, '5 getPurchasePrice 描述写明何时用、与 getPrices 的区别；不写「进价」（进价＝入库采购价，另一个数）；字数不涨（问1083-10）');
L.ok(TC.firstNote({ text: '3 个规格每天压货利息合计 44.55 元，没有报价，只按库龄档和每日利息提醒，不给卖出结论：先处理 Φ20×12000。' }) === '', '6 Z03d90d 原例文本现在不得带【首句】（问1083-09 撤掉的那一支不许加回；判分器要的是「没有」二字，不是系统缺格式）');
L.ok(TC.firstNote({ text: '三个规格都在 0–30 天档。没有报价，不给卖出结论。' }) === '' && TC.firstNote({ text: '在库 83.750 吨。' }) === '', '7 数和限定不在同一首句、或首句没有限定：不带');
L.done(__filename, { fn: 1, tv: 1, pre: 1, desc: 1, first: 1 });
