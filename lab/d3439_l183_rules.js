// -*- coding: utf-8 -*-
// d3439 · 问088 L183 程序按问题类型选规则段（算法两条 8、8-1 挪出 system）。（写好未跑）
// 反证：noslim slim 仍把两条放进 system、noneed 任何问句都加载、noflag 开关不看、noprev 看不见上一轮用户句、nohook 入口不接。
const L = require('./lib_d313x');
const AS = 'cloudfunctions/ai/assistant.js', RU = 'cloudfunctions/ai/rules.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  noslim: [AS, '...(opts && opts.slim ? [] : calcRules(me)),', '...calcRules(me),'],
  noneed: [RU, "if (!on || !needed(q, history)) return '';", "if (!on) return '';"],
  noflag: [RU, "if (!on || !needed", "if (!needed"],
  noprev: [RU, 'NEED.test(prev)', 'false'],
  nohook: [IX, 'asst.agentSystem(me, { gv: ctx.gv, tc: ctx.tcv && ctx.tcv.c, slim: !!(ctx.m23 && ctx.m23.rules), dataOnly: ctx.dataOnly, helpFree: ctx.helpFree })', 'asst.agentSystem(me)']
};
L.mutate(MUTS);
process.env.NODE_PATH = require('path').join(__dirname, 'node_modules'); require('module').Module._initPaths();
require('./clock_after_launch');
const asst = require('../cloudfunctions/ai/assistant.js'), R = require('../cloudfunctions/ai/rules.js');
const boss = { role: 'boss', name: '甲', orgUnit: '公司领导', _id: 'u' }, guest = { role: 'guest', name: '客', _id: 'g' };
const full = asst.agentSystem(boss), slim = asst.agentSystem(boss, { slim: true });
L.ok(/8\. 算保本价或赔赚时/.test(full) && /8-1\. 撑几天/.test(full), '1 不瘦身：system 照旧含算法两条');
L.ok(!/8\. 算保本价或赔赚时/.test(slim) && !/8-1\. 撑几天/.test(slim) && slim.length < full.length, '2 瘦身：system 不含两条且更短 ' + (full.length - slim.length) + ' 字');
L.ok(asst.agentSystem(boss, undefined) === full && asst.agentSystem(boss, {}) === full, '3 不传选项与原来逐字一致');
L.ok(R.text(boss, '25 的螺纹赔还是赚', [], false) === '', '4 开关关：不出规则段');
const t = R.text(boss, '25 的螺纹保本价多少', [], true);
L.ok(/8\. 算保本价或赔赚时/.test(t) && /8-1\. 撑几天/.test(t), '5 开关开、问保本价：两条放到问句后面');
L.ok(R.text(boss, '今天出库几车', [], true) === '', '6 不沾边的问句：不加载');
L.ok(R.text(boss, '那 25 的呢', [{ role: 'user', content: '螺纹毛利多少' }], true) !== '', '7 追问沾上一轮的：加载');
L.ok(R.text(guest, '保本价多少', [], true) === '', '8 客户本来就没有这两条：不出');
const IXS = L.src(IX);
L.ok(IXS.indexOf('asst.agentSystem(me, { gv: ctx.gv, tc: ctx.tcv && ctx.tcv.c, slim: !!(ctx.m23 && ctx.m23.rules), dataOnly: ctx.dataOnly, helpFree: ctx.helpFree })') > 0, '9 入口按开关瘦身（后加 tc／dataOnly／helpFree 选项，slim 仍按开关）');
L.done(__filename, MUTS);
