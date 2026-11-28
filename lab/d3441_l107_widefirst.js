// -*- coding: utf-8 -*-
// d3441 · 问088 L107 先宽后窄。（写好未跑）
// 反证：noopen 不看是否开放问题、nowide 看过全貌也拦、noonce 每次都拦、nohook 入口不接、noflag 开关不看。
const L = require('./lib_d313x');
const WF = 'cloudfunctions/ai/widefirst.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  noopen: [WF, '|| !OPEN_RE.test(String(q || \'\'))', ''],
  nowide: [WF, 'if (w.seen || w.asked', 'if (w.asked'],
  noonce: [WF, 'w.asked = true;', ''],
  nohook: [IX, "require('./widefirst.js').check(q0, name, args, ctx)", 'null'],
  noflag: [IX, 'ctx.m23 && ctx.m23.wide === true && !progDepth', '!progDepth']
};
L.mutate(MUTS);
const W = require('../cloudfunctions/ai/widefirst.js');
const Q = '这周哪里不对', S = () => ({});
let s = S();
const r1 = W.check(Q, 'getHolding', { spec: '螺纹25' }, s);
L.ok(r1 && r1.retry === true && /先不带规格/.test(r1.note), '1 开放问题一上来就点规格：拦下，让它先看全貌');
L.ok(W.check(Q, 'getHolding', { spec: '螺纹25' }, s) === null, '2 同一问只拦一次');
s = S();
L.ok(W.check(Q, 'getDaily', {}, s) === null && W.check(Q, 'getHolding', { spec: '螺纹25' }, s) === null, '3 先看过全貌再点规格：放行');
s = S();
L.ok(W.check('螺纹25 在库多少', 'getStock', { spec: '螺纹25' }, s) === null, '4 问句本身点了规格、不是开放问题：放行');
s = S();
L.ok(W.check(Q, 'getStock', {}, s) === null && s.wide.seen === true, '5 不带规格的库存本身就是看全貌');
s = S();
L.ok(W.check(Q, 'getCustomer', { party: '甲' }, s) === null, '6 不在窄工具表里的不管');
L.ok(W.check(Q, 'getHolding', { spec: '甲' }, null) === null, '7 没有状态对象时不动作');
const ix = L.src(IX);
L.ok(ix.indexOf("require('./widefirst.js').check(q0, name, args, ctx)") > 0 && ix.indexOf('ctx.m23 && ctx.m23.wide === true && !progDepth') > 0, '8 入口只在开关开、且不是程序自查时接');
L.done(__filename, MUTS);
