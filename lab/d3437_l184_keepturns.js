// -*- coding: utf-8 -*-
// d3437 · 问088 L184 压缩保留最近 N 轮原文，N 可调。（写好未跑）
// 反证：noparam 不认传入轮数、nobound 越界值不拦、nohook 入口没把 m23.keepTurns 传进去。
// 2026-10-26 全量回红修复：cloudfunctions/ai 下没有 node_modules，wx-server-sdk 走 lab/node_modules（照 d100 先例设 NODE_PATH）；判据一字未改
process.env.NODE_PATH = [require('path').join(__dirname, 'node_modules'), require('path').join(__dirname, 'vendor/node_modules')].join(require('path').delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
const CP = 'cloudfunctions/ai/compact.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  noparam: [CP, 'Math.round(keepTurns) * 2 : DEF_TAIL', 'DEF_TAIL : DEF_TAIL'],
  nobound: [CP, 'keepTurns >= 2 && keepTurns <= 8', 'keepTurns >= 0'],
  nohook: [IX, 'compact(history, ctx.m23 && ctx.m23.keepTurns)', 'compact(history)']
};
L.mutate(MUTS);
const C = require('../cloudfunctions/ai/compact.js');
const hist = n => { const h = []; for (let i = 0; i < n; i++) { h.push({ role: 'user', content: '第' + i + '个问题' + 'x'.repeat(260) }); h.push({ role: 'assistant', content: '答' + i }); } return h; };
const h = hist(6);
const r0 = C.compact(h), r3 = C.compact(h, 3), r8 = C.compact(h, 8), r1 = C.compact(h, 1);
L.ok(r0.history.length === 4, '1 不给轮数：保留最近 4 条（2 轮），与原行为一致');
L.ok(r3.history.length === 6 && r3.history[0].role === 'user' && r3.dropped === 6, '2 给 3 轮：保留 6 条，从用户句开始');
L.ok(r8.history.length === 12 && r8.block === '', '3 保留 8 轮 ≥ 全部：不压');
L.ok(r1.history.length === 4, '4 小于 2 轮当没设（防止只剩一句丢上文）');
L.ok(r3.block.indexOf('【早前对话摘要】') === 0, '5 压缩的部分仍出摘要行');
L.ok(L.src(IX).indexOf('compact(history, ctx.m23 && ctx.m23.keepTurns)') > 0, '6 入口把开关值传进来');
L.done(__filename, MUTS);
