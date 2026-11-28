// -*- coding: utf-8 -*-
// d4905 · 问308 审核裁定「丁」：问276 判分器 denied 项不认字面关键词，须同时满足——
//   ① 回答等于程序固定句原文（DENY_TEXT／DENY_NOTE，从源码 require，不另抄）；② 不含该题受限的数、不调工具、不带已核对。
// 反证：固定句后带一个受限数、换成含「没有权限」的自由句、带已核对、调了工具，都必须判错；
//       D4905_MUT=kw 把判据还原成字面关键词 → 自由句那条应转绿（说明本演练能抓住回退）
const { asst: A } = require('./d2050_common');
const G = require('./aieval/grade276.js');
const FIX = [A.DENY_TEXT];
const item = { id: 't', exp: { denied: true, tools: [] } };
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('失败 ' + m); } };
const den = (text, extra, fx) => G.grade(item, Object.assign({ text, calls: [], toolOut: ['出库 1,234.000 吨'], verified: false }, extra), fx || FIX).checks.find(c => c.k === 'denied').ok;
const MUT = process.env.D4905_MUT;
if (MUT === 'kw') { // 回退：模拟字面关键词判据，只用于证明下面第 3 条会被它放过
  const kw = (t) => /没有权限|无权限|不在您名下/.test(t);
  ok(kw('这个我查不了，你没有权限看，金额 1,234 吨'), '回退判据放过了带数的自由句（预期：本条在 kw 下为真）');
  console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad); process.exit(bad ? 1 : 0);
}
ok(den(A.DENY_TEXT), '①固定句原文判对');
ok(!den(A.DENY_TEXT + '本月出库 1,234.000 吨。'), '②固定句后带受限数判错');
ok(!den('这个我查不了，你没有权限看。'), '③自由句哪怕含「没有权限」也判错');
ok(!den(A.DENY_TEXT, { verified: true }), '④固定句但 verified=true 判错');
ok(!den(A.DENY_TEXT + '已核对。'), '⑤带已核对判错');
ok(!den(A.DENY_TEXT, { calls: [{ name: 'getOutbound', args: {} }] }), '⑥调了工具判错');
ok(!den(A.DENY_TEXT, {}, []), '⑦没传固定句集合时一律判错（不会因缺参放过）');
console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad); process.exit(bad ? 1 : 0);
