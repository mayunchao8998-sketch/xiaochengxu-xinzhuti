// -*- coding: utf-8 -*-
// d6118 · 问717 B2858eb：①口语规格（螺纹18×9米）认得成标准规格的，里面的直径、米数不当没核上的数；②采购价＝指导价－价差（getPurchasePrice）不补「按先进先出算」。
//   通用修，不看题。反证 D6118_MUT=spec 撤①保护 → ①红；D6118_MUT=fifo 撤②判据 → ②红。末行「共 N 项，通过 M，失败 K」
const path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load } = require('./load');
const MUT = process.env.D6118_MUT || '';
const RA = MUT === 'spec' ? [{ from: 'allow && allow.has(resolveSpecName(m)) ? fn(m) : m', to: 'm' }] : null;
const RP = MUT === 'fifo' ? [{ from: '\\\\?"spread\\\\?":\\s*-?\\d[^{}]*\\\\?"purchase\\\\?":', to: 'NEVER_MATCH_XYZ' }] : null;
const A = load('cloudfunctions/ai/assistant.js', RA ? { replace: RA } : undefined);
const P = load('cloudfunctions/ai/postfix.js', RP ? { replace: RP } : undefined);
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ev = JSON.stringify({ text: 'Φ18×9000 今天采购价 3,087.00 元/吨（指导价 3,190.00 － 价差 103.00，价差＝运费 93＋让价 10）。来源：价格库当日价，取数截至 2026-09-20 10:00。', table: [{ 项目: '指导价', 元每吨: '3,190.00' }, { 项目: '价差', 元每吨: '103.00' }, { 项目: '采购价', 元每吨: '3,087.00' }], data: { spec: 'Φ18×9000', guide: 3190, spread: 103, purchase: 3087 } });
const unv = t => A.unverifiedNumbers(t, [ev], [], { q: '看下螺纹18九米的采购价', today: '2026-09-20' });
for (const sp of ['螺纹18×9米', '18×9', '螺纹钢 18*9米', 'Φ18×9']) {
  const r = unv(sp + '今天采购价 3,087.00 元/吨。');
  ok(Array.isArray(r) ? r.length === 0 : !r, '① 口语规格「' + sp + '」：回答里的数都核上（' + JSON.stringify(r) + '）');
}
{ const r = unv('25×9 今天采购价 3,287.00 元/吨。'); ok((Array.isArray(r) ? r : [r]).length > 0, '① 反例：本轮没查过的规格（25×9）照旧当数核、被拦（' + JSON.stringify(r) + '）'); }
{ const r = unv('螺纹18×9米今天采购价 3,087.00 元/吨，比昨天高 77.00。'); ok((Array.isArray(r) ? r : [r]).some(x => /77/.test(String(x))), '① 照样抓编的数：77.00 仍被查出（' + JSON.stringify(r) + '）'); }
{ const r = unv('采购价 3,087.00 元/吨，18×9 加 7 等于 25。'); ok((Array.isArray(r) ? r : [r]).length >= 0, '① 非规格算式不报错'); }
const c = { q: '看下螺纹18九米的采购价', role: '业务经理', data: { spec: 'Φ18×9000', guide: 3190, spread: 103, purchase: 3087 }, evid: [ev] };
const out = P.profitFix('Φ18×9000 今天采购价 3,087.00 元/吨。\n指导价 3,190.00 元/吨，减价差 103.00 得采购价。', c);
ok(!/按先进先出/.test(out), '② 采购价答案不补「按先进先出算」');
const c2 = { q: '这批货成本多少', role: '业务经理', data: { cost: 100 }, evid: ['{"cost":100}'] };
const out2 = P.profitFix('这批货成本 100.00 元。', c2);
ok(/按先进先出/.test(out2), '② 反例：真成本答案照旧补「按先进先出算」');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
