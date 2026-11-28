// -*- coding: utf-8 -*-
// d3434 · 问088 L169 长对话中途重压三条硬规则 + 共用开关 m23。（写好未跑）
// 反证：noflag 开关不看（关也加）、noturn 轮数门槛去掉、nonorm 开关归一化让任意值为开、nohook 入口没接 ctx.m23。
const L = require('./lib_d313x');
const LR = 'cloudfunctions/ai/longrem.js', M = 'cloudfunctions/ai/m23.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  noflag: [LR, 'return on && n >= RULE_TURNS', 'return n >= RULE_TURNS'],
  noturn: [LR, 'on && n >= RULE_TURNS', 'on && n >= 0'],
  nonorm: [M, 'r[k] = o[k] === true;', 'r[k] = !!o[k];'],
  nohook: [IX, 'longTalk(history, ctx.m23)', 'longTalk(history)']
};
L.mutate(MUTS);
const R = require('../cloudfunctions/ai/longrem.js'), M23 = require('../cloudfunctions/ai/m23.js');
const hist = n => { const h = []; for (let i = 0; i < n; i++) { h.push({ role: 'user', content: '问' + i }); h.push({ role: 'assistant', content: '答' + i }); } return h; };
L.ok(R.text(hist(2), true) === '', '1 不满 3 轮不提醒');
L.ok(R.text(hist(3), false) === R.BASE && R.text(hist(6), false) === R.BASE, '2 开关关：与原长对话提醒一字不差');
L.ok(R.text(hist(4), true) === R.BASE, '3 开关开、不满 5 轮：仍是原提醒');
const t = R.text(hist(5), true);
L.ok(t.indexOf(R.BASE) === 0 && /不自己算/.test(t) && /不替人拍板/.test(t) && /先款后货/.test(t), '4 开关开、满 5 轮：补三条硬规则 ' + t.length + ' 字');
L.ok(R.RULES.length <= 70, '5 补的三条极短（不新增守则长度）' + R.RULES.length);
const n0 = M23.normalize(undefined), n1 = M23.normalize({ remind: 'yes', clearTools: true, keepTurns: 99 }), n2 = M23.normalize({ keepTurns: 3 });
L.ok(M23.KEYS.every(k => n0[k] === false) && n0.keepTurns === 0, '6 整体不设：全关');
L.ok(n1.remind === false && n1.clearTools === true && n1.keepTurns === 0 && n2.keepTurns === 3, '7 只认严格 true；保留轮数越界当没设');
L.ok(L.src(IX).indexOf('longTalk(history, ctx.m23)') > 0 && L.src(IX).indexOf('ctx.m23 = cfg.m23') > 0, '8 入口接了 ctx.m23');
L.done(__filename, MUTS);
