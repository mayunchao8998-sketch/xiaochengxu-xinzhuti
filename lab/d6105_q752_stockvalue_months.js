// -*- coding: utf-8 -*-
// d6105 · 问752 · 数对说错层（核对层）两处误伤，真调 Z02c5c4、Z2a92a5：
//   ① 「压了多少钱的货／库存值多少钱」问的是库存货值，「多少钱」不是问单价；解题单不能把它当「价格」对象，否则调了库存工具反被判「价格没核上」冲掉正确答案。
//   ② 模型写「只 8、9 月出了货」：并列月份里前面的数也是月份，按月份核（资料里有 2026-08 就认），不再当无出处的数把整句首句撤掉。
//   不放宽：问单价照旧要价格工具；并列月份里有资料没有的月份照旧判错。撤修反证：撤回任一处本演练变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6105_q752_stockvalue_months.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const SOL = require(path.join(R, 'cloudfunctions/ai/solve239.js'));
const A = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TODAY = '2026-09-20';
const objs = q => SOL.solve(q, { today: TODAY })['对象'];
const outs = [{ tool: 'getHolding', args: { spec: 'Φ18×9000' }, result: { text: 'Φ18×9000 在库 83.750 吨，货值 25.609 万元。', table: [], data: {} } }];
const miss = q => { const r = SOL.check(SOL.solve(q, { today: TODAY }), outs, { getHolding: {} }); return (r && r.miss) || []; };
['Φ18×9000压了多少钱的货，放了多久了', '18*9库存值多少钱'].forEach(q => {
  ok(objs(q).indexOf('价格') < 0 && objs(q).indexOf('库存') >= 0, '货值问法对象是库存、不含价格：' + q + ' → ' + JSON.stringify(objs(q)));
  const m = miss(q); ok(m.length === 0, '只调库存工具不判缺项：' + q + (m.length ? ' → ' + JSON.stringify(m) : ''));
});
['Φ18×9000多少钱', 'Φ18×9000指导价多少钱', 'Φ18×9000报价多少'].forEach(q => ok(objs(q).indexOf('价格') >= 0, '问单价仍是价格对象（不放宽）：' + q));
ok(miss('Φ18×9000指导价多少钱').length > 0, '问指导价只给库存工具仍判没核上（不放宽）');
// ② 并列月份
const src = '2025-09 至 2026-09 Φ18×9000 月度出货：合计 96.250 吨，其中直发 0.000 吨。共 13 个月，有出货 2 个月，没出货 11 个月。 2026-08 30.000 2026-09 66.250';
const ub = t => A.unverifiedNumbers(t, [src], [], { noArith: true, q: 'Φ18×9000近一年每个月出了多少吨', today: TODAY, argTexts: ['{"from":"2025-09-20","to":"2026-09-20"}'] });
ok(ub('近一年 Φ18×9000 只 8、9 月出了货，其余 11 个月都是 0 吨，合计 96.25 吨。').length === 0, '「8、9 月」按月份核，资料有 2026-08、2026-09 → 不报');
ok(ub('近一年 Φ18×9000 只 7、9 月出了货。').length > 0, '并列月份里 7 月资料没有 → 照旧判错（不放宽）');
console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
if (!isRevert) {
  const x1 = BASE.patchProof([{ file: 'cloudfunctions/ai/solve239.js', from: "if (set.indexOf('价格') >= 0 && !/价格|报价|指导价|采购价|进价|挂牌/.test(t)", to: "if (false && !/价格|报价|指导价|采购价|进价|挂牌/.test(t)" }], __filename);
  console.log((x1.red ? '  ✅ ' : '  ❌ ') + '撤修反证①：撤回货值收窄必须变红（' + x1.fails + ' 条断言红）'); if (!x1.red) bad++;
  const x2 = BASE.patchProof([{ file: 'cloudfunctions/ai/assistant.js', from: "text = text.replace(/(\\d{1,2}(?:\\s*[、，,和及与]\\s*\\d{1,2})+)\\s*月(?!\\s*\\d)/g,", to: "text = text.replace(/(\\d{1,2}(?:\\s*[、，,和及与]\\s*\\d{1,2})+)\\s*月(?!\\s*\\d)(?<=NEVER)/g," }], __filename);
  console.log((x2.red ? '  ✅ ' : '  ❌ ') + '撤修反证②：撤回并列月份按月份核必须变红（' + x2.fails + ' 条断言红）'); if (!x2.red) bad++;
}
process.exit(bad ? 1 : 0);
