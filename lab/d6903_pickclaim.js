// -*- coding: utf-8 -*-
// d6903 · 问901 第 8.1 节：模型不下「可提货／可出库」结论（pickclaim.retract，纯函数）。REVERT=1 把撤回改成原样返回，应变红。
const path = require('path');
const PK = require(path.join(__dirname, '../cloudfunctions/ai/pickclaim.js'));
const R = process.env.REVERT ? (t) => ({ text: t, n: 0 }) : PK.retract;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
let r = R('额度看起来够，这单可以提货。今天指导价 3300 元/吨。', '这单能提货吗');
ok(r.n === 1 && !/可以提货/.test(r.text) && /3300/.test(r.text) && /不下结论/.test(r.text), '1 「可以提货」整句撤，其余句留，补一句不下结论');
r = R('预付额度不足，先补预付再提货。', '能提货吗'); ok(r.n === 0, '2 「先补预付再提货」是条件句，不撤');
r = R('这车不能提货，额度不够。', '能提货吗'); ok(r.n === 0, '3 否定句不撤');
r = R('可以出库。', '今天价格多少'); ok(r.n === 0, '4 问句不触及提货出库，不处理');
r = R('这单已放行，可出库 20 吨。', '这单能出库吗'); ok(r.n === 1, '5 「已放行、可出库」撤');
console.log('d6903：' + (bad ? '有红 ' + bad : '全绿')); process.exit(bad ? 1 : 0);
