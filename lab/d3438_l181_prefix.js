// -*- coding: utf-8 -*-
// d3438 · 问088 L181 前缀字节稳定：键序固定 + 前缀无易变值。（写好未跑）
// 反证：nosort 不排序、nodeep 只排一层、noflag 开关不看、nodate 检查器不认日期。
const L = require('./lib_d313x');
const PK = 'cloudfunctions/ai/prefixkey.js', LL = 'cloudfunctions/ai/llm.js';
const MUTS = {
  nosort: [PK, '.sort().forEach', '.forEach'],
  nodeep: [PK, 'o[k] = sortDeep(v[k]);', 'o[k] = v[k];'],
  noflag: [LL, "p.m23 && p.m23.prefix === true ? require", 'true ? require'],
  nodate: [PK, '/\\d{4}[-/年]\\d{1,2}[-/月]\\d{1,2}/, ', '']
};
L.mutate(MUTS);
process.env.NODE_PATH = require('path').join(__dirname, 'node_modules'); require('module').Module._initPaths();
require('./clock_after_launch');
const P = require('../cloudfunctions/ai/prefixkey.js');
const a = { type: 'function', function: { name: 't', parameters: { type: 'object', properties: { b: { type: 'string' }, a: { type: 'number' } }, required: ['b', 'a'] } } };
const b = { function: { parameters: { required: ['b', 'a'], properties: { a: { type: 'number' }, b: { type: 'string' } }, type: 'object' }, name: 't' }, type: 'function' };
L.ok(JSON.stringify(P.sortDeep(a)) === JSON.stringify(P.sortDeep(b)), '1 键序不同的同一工具定义，排序后字节相同');
L.ok(JSON.stringify(P.sortDeep(a)).indexOf('"properties":{"a"') > 0, '2 嵌套层也排序');
L.ok(JSON.stringify(P.sortDeep(a)).indexOf('"required":["b","a"]') > 0, '3 数组顺序不动');
L.ok(P.volatile('今天是 2026-10-23') && P.volatile('截至 09:30') && P.volatile('剩余 12 次') && !P.volatile('先款后货，不做应收'), '4 易变值检查器认日期、时钟、剩余次数');
L.ok(P.volatile('截至 2026-10-23') && P.volatile('截至 2026年10月23日') && !P.volatile('截至 月-日 时:分'), '4b 纯日期（不带「今天是」）也认，占位写法不误报');
const asst = require('../cloudfunctions/ai/assistant.js');
['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest'].forEach((r, i) => {
  const me = { role: r, name: '甲', company: '乙公司', orgUnit: '公司领导', _id: 'u' };
  const s1 = asst.agentSystem(me), s2 = asst.agentSystem(Object.assign({}, me, { name: '丙', company: '丁公司', orgUnit: '电商分公司' }));
  L.ok(!P.volatile(s1) && s1 === s2, (5 + i) + ' ' + r + ' system 前缀：无易变值，换人换单位字节不变');
});
L.ok(L.src(LL).indexOf("p.m23 && p.m23.prefix === true ? require('./prefixkey.js').sortDeep(") > 0, '11 只在开关开时排序');
L.done(__filename, MUTS);
