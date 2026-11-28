// -*- coding: utf-8 -*-
// d7999p · 问1299-05：压库、缺货（含解除、半屏）定时扫描三本账各算各推；回退成只算自营必须变红。运行时三家分账见 d7362。
const fs = require('fs');
const SRC = fs.readFileSync(__dirname + '/../cloudfunctions/api/index.js', 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const check = (t) => [
  ['05a 三本账清单与收件规则在', /const SWEEP_BOOKS = \[''/.test(t) && /function bookGetsSweep\(book, role, u\)/.test(t)],
  ['05b agedSweep 逐账过一遍', /for \(const book of SWEEP_BOOKS\) \{\s*const r = await agedSweepBook\(allOrd\.filter\(ownedBy\(book\)\)/.test(t)],
  ['05c 压库按本账出层并按本账收件', /stockLayers\(orders, prices, undefined, book\)/.test(t) && /if \(!bookGetsSweep\(book, role, u\)\) return;/.test(t)],
  ['05d 压库标题、去重号带账名', /aiRef: \(book \? book \+ '\|' : ''\) \+ AIW\.agedRef\(g\.key\)/.test(t)],
  ['05e oosSweep 逐账过一遍、缺口按本账在库算', /for \(const book of SWEEP_BOOKS\) \{[\s\S]{0,260}oosSweepBook\(\(pr\.data \|\| \[\]\)\.filter\(ownedBy\(book\)\)/.test(t) && /stockLeftBySpec\(book \|\| undefined\), livePlanReservedBySpec\(undefined, book \|\| undefined\)/.test(t)],
  ['05f 缺货物采按本账收', /bookGetsSweep\(book, 'purchase', u\)/.test(t) && !/!OU\.isConsignUnit\(String\(u\.orgUnit \|\| ''\)\); \}\);   \/\/ 问1004-19：缺口按自营库存算/.test(t)],
  ['05g 缺货号带账、解除扫描按账取', /AIW\.oosRef\(day, g\.key \+ \(book \? '#' \+ book : ''\)\)/.test(t) && /lrBook\[bk\]/.test(t)],
  ['05h 半屏（解除、信号）按账取并拦别账', /kb = oosKeyBook\(ref\.slice\(i \+ 1\)\)/.test(t) && /别账的信号号拿到也不给/.test(t)],
  ['05i 不再有只算自营的扫描', !/getAllOrders\(\{ voided: _\.neq\(true\) \}, 'date', 'asc'\)\)\.filter\(selfOwned\);\n  const prices/.test(t)],
];
console.log('\n【d7999p 问1299-05 定时扫描按账】');
check(SRC).forEach(x => ok(x[1], x[0]));
const muts = [
  ['压库退回只算自营', s => s.replace('allOrd.filter(ownedBy(book))', 'allOrd.filter(ownedBy(""))')],
  ['收件规则去掉', s => s.replace('if (!bookGetsSweep(book, role, u)) return;', '')],
  ['缺货缺口退回自营在库', s => s.replace('stockLeftBySpec(book || undefined)', 'stockLeftBySpec()')],
  ['缺货物采退回非集采', s => s.replace("bookGetsSweep(book, 'purchase', u)", "!OU.isConsignUnit(String(u.orgUnit || ''))")],
  ['去掉半屏越账拦', s => s.replace('别账的信号号拿到也不给', '')],
  ['去掉账名去重号', s => s.replace("(book ? book + '|' : '') + AIW.agedRef", 'AIW.agedRef')],
];
muts.forEach(m => { const t = m[1](SRC); const n = t === SRC ? -1 : check(t).filter(x => !x[1]).length; ok(n >= 1, '反证 ' + m[0] + '：变红 ' + n + ' 条'); });
console.log(bad ? '\n✗ d7999p 有失败 ' + bad : '\n✓ d7999p 全部通过');
process.exit(bad ? 1 : 0);
