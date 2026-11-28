// -*- coding: utf-8 -*-
// 问754 前后对比（桩，不调模型）：现有卷的「带上文」题＋补充卷，看「追问被接上」的条数。
// 前＝carry219 链（correction → rewrite）；后＝同一条链再加「当前对象」块。
// 接上＝needs 里每个串都出现在（改写后问句＋块）里，且 forbid 里的旧对象串一个都不出现。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = '1';
const fs = require('fs'), path = require('path');
const CA = require('../cloudfunctions/ai/carry219.js'), CO = require('../cloudfunctions/ai/curobj.js');
const rd = f => JSON.parse(fs.readFileSync(path.join(__dirname, 'aieval', f), 'utf8'));
const NOW = Date.now();
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const sign = (h, age) => h.map((m, i) => Object.assign({}, m, { sig: (NOW - (age || 60000) + i) + '.x' }));
function chain(q, h) { const c = CA.correction(q, h); return c ? c.q : CA.rewrite(q, h); }
function run(it) {
  const hs = sign(it.history, it.age), q = it.q, q0 = chain(q, it.history);
  const last10 = hs.slice(-10);
  let stored = null;
  if (it.stored) { for (let i = 0; i < hs.length; i += 2) stored = CO.step(stored, { q: hs[i].content, text: hs[i + 1].content, ts: NOW - 60000 + i }); }
  const obj = CO.pick(stored, CO.fold(last10, NOW), NOW), blk = CO.block(obj, q, NOW);
  return { before: q0, after: q0 + '\n' + blk };
}
const hit = (txt, it) => (it.needs || []).every(s => txt.indexOf(s) >= 0) && (it.forbid || []).every(s => txt.indexOf(s) < 0);
function score(name, items) {
  let b = 0, a = 0, reg = 0;
  items.forEach(it => { const r = run(it), hb = hit(r.before, it), ha = hit(r.after, it); if (hb) b++; if (ha) a++; if (hb && !ha) { reg++; console.log('退步 ' + it.id + ' ' + it.q); } });
  console.log(name + '：共 ' + items.length + ' 条，前 接上 ' + b + '，后 接上 ' + a + '，退步 ' + reg);
  ok(reg === 0, name + ' 不许退步'); return { b, a, n: items.length };
}
// paper350m 带上文题：只有本问是省略句（补时段、「改成」、「那…呢」）才要求带上上一问的规格与单号；「你确定吗」「盈利提醒」这类不依赖对象的题只查不退步。压力剧本同理
const P = rd('paper350m.json').items.filter(x => x.history && x.history.length);
const prevQ = x => x.history.filter(m => m.role === 'user').pop().content;
const pmap = P.map(x => { const pf = CO.fieldsOf(prevQ(x)), cf = CO.fieldsOf(x.q), n = []; const ell = CA.PERIOD_ONLY.test(x.q.trim()) || /^(?:那|改成|换成)|呢[？?]?$/.test(x.q.trim()); if (ell && !cf.codes.length && !cf.spec && pf.spec) n.push(pf.spec); if (ell) pf.codes.forEach(c => { if (!cf.codes.length) n.push(c); }); return { id: x.id, q: x.q, history: x.history, needs: n, forbid: [] }; });
const r1 = score('paper350m 带上文', pmap);
const press = rd('压力剧本.json').filter(x => x.turns && x.turns.length > 1).map(x => ({ id: x.id, q: x.turns[1], history: [{ role: 'user', content: x.turns[0] }, { role: 'assistant', content: '如上。' }], needs: [], forbid: [] }));
const r2 = score('压力剧本', press);
const sup = rd('paper754-supp.json').items;
const r3 = score('补充卷', sup);
console.log('合计：前 ' + (r1.b + r2.b + r3.b) + ' / ' + (r1.n + r2.n + r3.n) + '，后 ' + (r1.a + r2.a + r3.a) + ' / ' + (r1.n + r2.n + r3.n));
ok(r3.a > r3.b, '补充卷后必须多接上');
ok(r3.a === r3.n, '补充卷后应全接上');
ok(r1.a >= r1.b && r2.a >= r2.b, '旧卷不退步');
console.log(bad ? 'd6099 有失败 ' + bad : 'd6099 全绿');
process.exit(bad ? 1 : 0);
