// -*- coding: utf-8 -*-
// d3266 · 问088 L389／L382／L394／L380／L375（云端）：详略三档、过程视图、快慢档位路由。
// 详略程序后处理；过程只给公司领导与运维；手选快答／多想改写路由，不选交回自动。反证：撤修后对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  nobrief: ['cloudfunctions/ai/detail.js', "if (detail === '简洁') {", 'if (false) {'],
  noteach: ['cloudfunctions/ai/detail.js', "if (names.length) lines.push(", 'if (false) lines.push('],
  anymode: ['cloudfunctions/ai/detail.js', "MODES.indexOf(e.mode) >= 0", 'true'],
  nodeny: ['cloudfunctions/ai/detail.js', 'filter(o => o && o.tool && !o.denied)', 'filter(o => o && o.tool)'],
  procall: ['cloudfunctions/ai/index.js', "['top', 'admin'].indexOf(tierOf(me, ctx.cfg || await aiCfg())) >= 0", 'true'],
  noroute: ['cloudfunctions/ai/index.js', "({ fast: 'fast', deep: 'slow' })[require('./detail.js').modeOf(e)] || ", ''],
  notier: ['cloudfunctions/ai/index.js', 'tier: tierOf(me, c), ', '']
});
const D = require('../cloudfunctions/ai/detail.js');
const TXT = '结论：在库 86.400 吨。\n\n明细：0905 批 40.200 吨。\n\n数据来源：库存';
L.ok(D.detailOf({ detail: '简洁' }) === '简洁' && D.detailOf({ detail: '乱写' }) === '' && D.detailOf({}) === '', '1 详略只认三档，其余当没选');
const b = D.apply(TXT, '简洁', {});
L.ok(/结论/.test(b) && !/明细/.test(b) && /数据来源：库存/.test(b), '2 简洁：留结论和出处，去掉明细 ' + JSON.stringify(b));
L.ok(D.apply(TXT, '正式', {}) === TXT, '3 正式：原样');
const t = D.apply(TXT, '讲解', { names: ['库存'], readAt: '09:40' });
L.ok(t.indexOf(TXT) === 0 && /按「库存」查的/.test(t) && /09:40/.test(t), '4 讲解：原文后补取数来源与时点 ' + JSON.stringify(t.slice(-60)));
L.ok(D.apply(TXT, '讲解', {}) === TXT, '5 讲解：没有真实调用记录就不编');
L.ok(D.modeOf({ mode: 'fast' }) === 'fast' && D.modeOf({ mode: 'deep' }) === 'deep' && D.modeOf({ deep: true }) === 'deep' && D.modeOf({ mode: 'auto' }) === '' && D.modeOf({ mode: 'x' }) === '', '6 档位只认快答、多想、深度开关，其余交回自动');
const outs = [{ tool: 'getStock', at: 1000 }, { tool: 'getStock', at: 3000 }, { tool: 'getPrices', denied: true, at: 3500 }, { tool: 'getHolding', at: 4000, prog: true }];
const p = D.procOf(outs, [{ model: 'hunyuan' }], 500);
L.ok(p && p.n === 3 && p.steps.map(s => s.tool).join() === 'getStock,getStock,getHolding' && p.model === 'hunyuan' && p.steps[2].model === '程序', '7 过程：被拒的不进，程序步标程序 ' + JSON.stringify(p && p.steps.map(s => s.tool)));
L.ok(p.steps[0].ms === 500 && p.steps[1].ms === 2000 && p.ms === 3500, '8 过程：用时取相邻记录间隔');
L.ok(D.procOf([], [], 1) === undefined, '9 无调用不给过程');
const ix = L.src('cloudfunctions/ai/index.js');
L.ok(/\['top', 'admin'\]\.indexOf\(tierOf\(me, (?:ctx\.cfg \|\| )?await aiCfg\(\)\)\) >= 0 \? require\('\.\/detail\.js'\)\.procOf/.test(ix), '10 过程只给公司领导与运维（业务岗位不下发）');
L.ok(/\(\{ fast: 'fast', deep: 'slow' \}\)\[require\('\.\/detail\.js'\)\.modeOf\(e\)\] \|\| /.test(ix), '11 手选档位改写路由，不选走自动');
L.ok(/tier: tierOf\(me, c\), limits:/.test(ix), '12 配置接口下发额度档，页面据此显示新控件');
L.done(__filename, { nobrief: 1, noteach: 1, anymode: 1, nodeny: 1, procall: 1, noroute: 1, notier: 1 });
