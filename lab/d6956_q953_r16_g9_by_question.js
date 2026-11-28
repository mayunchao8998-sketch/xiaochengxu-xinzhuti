// -*- coding: utf-8 -*-
// d6956 问953 轮16（审核裁）：G9 原文不动；库存类只在问题涉及成本、货值、毛利、批次时才带 G9。
// 反证：D6956_MUT=always 恢复库存类恒带 G9 → 数量类断言变红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
let src = fs.readFileSync(path.join(AI, 'guide.js'), 'utf8');
const MUT = process.env.D6956_MUT || '';
if (MUT === 'always') src = src.replace("if (cs.indexOf('库存') >= 0 && COST_Q.test(String(q || ''))) want.add('G9');", "if (cs.indexOf('库存') >= 0) want.add('G9');");
const m = new module.constructor(path.join(AI, 'guide.js'), module); m.filename = path.join(AI, 'guide.js'); m.paths = module.constructor._nodeModulePaths(AI);
m._compile(src, path.join(AI, 'guide.js'));
const G = m.exports, has = q => G.deltaFor(q).indexOf('G9. ') >= 0;
let N = 0, K = 0; const ok = (c, t) => { N++; if (!c) K++; console.log((c ? '  ✅ ' : '  ❌ ') + t); };
['库存还有多少吨', '螺纹库存够撑几天', '现在在库多少吨'].forEach(q => ok(!has(q), '数量类不带 G9：' + q));
['库存货值多少', '库存的成本层是什么', '哪个批次的库存最老', '库存按先进先出值多少'].forEach(q => ok(has(q), '货值／成本／批次类照带 G9：' + q));
['这个月毛利多少', '压货利息多少', '赔了多少'].forEach(q => ok(has(q), '盈利类照旧带 G9：' + q));
ok(G.GUIDE_DELTA.indexOf('G9. 毛利按先进先出；成本层是账面的，不是实物批次；未来单不算在库。') >= 0, 'G9 原文一字未动');
ok(G.GUIDE_DELTA.split('\n').length === 10, '守则条数不变（标题＋G1～G9）');
ok(G.deltaFor('库存还有多少吨').length < G.deltaFor('库存货值多少').length, '数量类守则更短（只少不多）');
console.log('\n共 ' + N + ' 项，通过 ' + (N - K) + '，失败 ' + K); process.exit(K ? 1 : 0);
