// -*- coding: utf-8 -*-
// d3212 · 问088 L040：数字占位回填（开关 aiconfig/CONFIG.numSlot，默认关）。
// 开关关：文本、发给模型的系统提示与不接入时逐字节一致；开：占位符按工具结果回填吨三位、元两位千分位、万元三位并带出处；
// 找不到值整句删并补「这项没取到」。反证：不回填、不删句、不看开关、位数写错，对应断言变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const L = require('./lib_d313x');
if (process.env.MUT !== 'noflag') L.mutate({
  nofill: ['cloudfunctions/ai/numslot.js', 'return fmt(f.n, unit);', 'return m;'],
  leak: ['cloudfunctions/ai/numslot.js', 'if (!bad && ANY.test(q)) bad = true;', ''],
  nodel: ['cloudfunctions/ai/numslot.js', 'if (bad) { miss++; continue; }', 'if (bad) { miss++; }'],
  tonfmt: ['cloudfunctions/ai/numslot.js', "return n.toFixed(3) + ' ' + unit;", "return n.toFixed(2) + ' ' + unit;"],
  nosrc: ['cloudfunctions/ai/numslot.js', "if (srcs.length && kept.length) out +=", "if (false) out +="]
});
const { S, as, load } = require('./load');
const { seed } = require('./aieval/seed');
const llm = require('../cloudfunctions/ai/llm.js'), FAST = require('../cloudfunctions/ai/fastpath.js');
const NS = require('../cloudfunctions/ai/numslot.js');
L.ok(NS.fmt(8, '吨') === '8.000 吨' && NS.fmt(1234567.8, '元') === '1,234,567.80 元' && NS.fmt(6.612, '万元') === '6.612 万元', '1 位数：吨三位、元两位千分位、万元三位 ' + NS.fmt(8, '吨') + ' / ' + NS.fmt(1234567.8, '元') + ' / ' + NS.fmt(6.612, '万元'));
const OUTS = [{ tool: 'getStock', result: { table: [{ 规格: 'Φ25×9000', 在库吨: '8.000', 库龄天: 3 }, { 规格: '合计', 在库吨: '15.000' }] } }, { tool: 'getHolding', result: { table: [{ 规格: 'Φ25×9000', 压款万元: '2.560', 每天多花元: 3600 }] } }];
L.ok(/8\.000 吨/.test(NS.fill('在库 {{库存.Φ25×9000.吨}}。', OUTS)), '2 吨数按行键回填：' + NS.fill('在库 {{库存.Φ25×9000.吨}}。', OUTS));
L.ok(/2\.560 万元/.test(NS.fill('压款 {{压款.Φ25×9000.万元}}。', OUTS)) && /3,600\.00 元/.test(NS.fill('每天 {{压款.Φ25×9000.元}}。', OUTS)), '3 万元列、元列各取各的，元列不误取万元列：' + NS.fill('每天 {{压款.Φ25×9000.元}}。', OUTS));
const miss = NS.fill('甲在库 {{库存.Φ25×9000.吨}}。乙在库 {{库存.Φ99×9000.吨}}。', OUTS);
L.ok(/8\.000 吨/.test(miss) && !/Φ99|乙|\{\{/.test(miss) && /这项没取到/.test(miss), '4 找不到值：整句删并补「这项没取到」 ' + miss);
L.ok(/数据来源：getStock/.test(NS.fill('在库 {{库存.合计.吨}}。', OUTS)), '5 回填后带出处');
L.ok(NS.fill('没有占位符的话。', OUTS) === '没有占位符的话。' && NS.fill('', OUTS) === '', '6 无占位符原样返回');
L.ok(!/\{\{/.test(NS.fill('坏的 {{库存.Φ25×9000.吨 没闭合。', OUTS)), '7 残缺花括号也不外漏');
// 端到端：假模型先调 getStock，再按脚本回答
let SYS = '', STEP = 0, SAY = '';
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
  SYS = sys;
  const hasTool = p.messages.some(m => m.role === 'tool');
  const msg = hasTool ? { role: 'assistant', content: SAY }
    : { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getStock', arguments: '{}' } }] };
  return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
});
const UNW = process.env.MUT === 'noflag';
const real = load('cloudfunctions/ai/index.js', UNW ? { replace: [{ from: 'cfg.numSlot === true', to: 'true' }, { from: 'numSlot: c.numSlot === true', to: 'numSlot: true' }] } : undefined);
const ref = load('cloudfunctions/ai/index.js', { replace: [
  { from: "  if (ctx.numSlot) res.text = require('./numslot.js').fill(res.text, outs);", to: '' },
  { from: "(ctx.numSlot ? require('./numslot.js').HINT : '')", to: "''" }] });
(async () => {
  const ask = async (ai, flag, say, q) => { seed(S); FAST.clear(); as('o-bT'); SAY = say; SYS = ''; if (flag) S.aiconfig[0].numSlot = true; const r = await ai.main({ action: 'assistant', question: q || '各规格库存分别多少吨，写明来源', history: [] }); return { d: (r && r.data) || r || {}, sys: SYS }; };
  const Q = '各规格库存分别多少吨，写明来源';
  // 开关关：与不接入时逐字节一致（文本、系统提示）
  for (const say of ['库存 Φ25×9000 在库 8.000 吨。', '库存 {{库存.Φ25×9000.吨}}。']) {
    const a = await ask(real, false, say, Q), b = await ask(ref, false, say, Q);
    L.ok(a.d.text === b.d.text && a.sys === b.sys && a.sys.length > 0 && !/数字写法/.test(a.sys), '8 开关关逐字节一致（文本、系统提示）：' + JSON.stringify(a.d.text).slice(0, 40));
  }
  const on = await ask(real, true, '库存 {{库存.Φ20×12000.吨}}。');
  L.ok(/120\.000 吨/.test(String(on.d.text)) && !/\{\{/.test(String(on.d.text)) && /数字写法/.test(on.sys), '9 开关开：占位符回填成工具里的数，系统提示带占位写法 ' + JSON.stringify(on.d.text).slice(0, 60));
  const on2 = await ask(real, true, '甲规格在库 {{库存.Φ20×12000.吨}}。乙规格在库 {{库存.Φ99×9000.吨}}。');
  L.ok(/这项没取到/.test(String(on2.d.text)) && !/Φ99|\{\{/.test(String(on2.d.text)), '10 开关开、缺值：整句删并补「这项没取到」 ' + JSON.stringify(on2.d.text).slice(0, 60));
  const off2 = await ask(real, false, '甲规格在库 {{库存.Φ20×12000.吨}}。');
  L.ok(!/120\.000 吨/.test(String(off2.d.text)) || /\{\{/.test(String(off2.d.text)) || off2.d.verified !== undefined, '11 开关关：不做任何回填（占位符不被当数）' + JSON.stringify(off2.d.text).slice(0, 40));
  L.done(__filename, { nofill: 1, leak: 1, nodel: 1, tonfmt: 1, nosrc: 1, noflag: 1 });
})();
