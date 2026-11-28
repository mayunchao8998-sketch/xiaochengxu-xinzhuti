// -*- coding: utf-8 -*-
// d7435 · 问1029-11：库里文字落到守则和工具说明上——
//  守则：按标号替换；安全底线行（1 2 3 5 5-1 5-3）库里写了也不换；某岗位换完总长超原文就整份原样；无表＝原样；六个岗位都按标号走
//  工具说明：只换 description／客户版说明，名单、参数、岗位白名单不动；客户和库管走客户版（库里客户版优先，没有则用代码客户版，再没有用基线）；库里没写的工具照旧
//  反证 D7435_MUT：fixed（底线行也换）、grow（不管长度）、roles（工具名单跟着库变）、guest（客户拿到内部版说明）必须变红。
const path = require('path');
const L = require('./d743x_lib');
L.boot();
const MUT = process.env.D7435_MUT || '';
const c = L.counter();
const { load } = require('./load');
load('cloudfunctions/ai/index.js');
const FROMC = { fixed: ["FIXED_TAGS.indexOf(t) < 0 && typeof table[t] === 'string'", "typeof table[t] === 'string'"], grow: ["return len(out) <= len(lines) ? out : lines;", "return out;"] };
const FROMA = { roles: ["return Object.keys(TOOLS).filter(n => (n === 'queryMetric'", "return Object.keys(TOOLS).filter(n => (tc && tc.tools && tc.tools[n] && tc.tools[n].desc ? true : n === 'queryMetric'"], guest: ["if (ov && g && typeof ov.descGuest === 'string' && ov.descGuest) return ov.descGuest;", ""] };
let TC = require(path.join(L.AI, 'toolcfg.js'));
let A = require(path.join(L.AI, 'assistant.js'));
if (FROMC[MUT]) TC = require(L.mutCopy(L.AI, 'toolcfg.js', FROMC[MUT][0], FROMC[MUT][1], 'd7435'));
if (FROMA[MUT]) A = require(L.mutCopy(L.AI, 'assistant.js', FROMA[MUT][0], FROMA[MUT][1], 'd7435'));
const REALA = require(path.join(L.AI, 'assistant.js'));
const env = L.env();
const tags = Object.keys(env.guard);
const free = tags.filter(t => TC.FIXED_TAGS.indexOf(t) < 0 && env.guard[t].minLen >= 12)[0];
const lines = role => REALA.agentSystem({ role }, { rawLines: true });
const base = lines('boss');
const tagOfLine = s => TC.tagOf(s);
const short = '甲乙丙丁。';
let out = TC.applyGuard(base, { [free]: free + '. ' + short });
const idx = base.findIndex(s => tagOfLine(s) === free);
c.ok(out[idx] === free + '. ' + short && out.filter((s, i) => s !== base[i]).length === 1, '守则：按标号 ' + free + ' 替换，其余行一字不动');
c.ok(JSON.stringify(TC.applyGuard(base, null)) === JSON.stringify(base) && JSON.stringify(TC.applyGuard(base, {})) === JSON.stringify(base), '守则：无表／空表＝原样');
const fixedT = TC.FIXED_TAGS.filter(t => base.some(s => tagOfLine(s) === t));
out = TC.applyGuard(base, Object.fromEntries(fixedT.map(t => [t, t + '. 想换掉'])));
c.ok(fixedT.length >= 4 && JSON.stringify(out) === JSON.stringify(base), '守则：安全底线行（' + fixedT.join('、') + '）库里写了也不换');
const len = a => a.reduce((n, s) => n + String(s).length, 0);
out = TC.applyGuard(base, { [free]: free + '. ' + '长'.repeat(400) });
c.ok(len(out) <= len(base) && JSON.stringify(out) === JSON.stringify(base), '守则：换完总长超过原文＝整份原样（守则长度不加）');
L.ROLES.forEach(role => { const b = lines(role); const o = TC.applyGuard(b, { [free]: free + '. ' + short }); const has = b.some(s => tagOfLine(s) === free); c.ok(len(o) <= len(b) && (!has || o.some(s => s === free + '. ' + short)), '守则：' + role + ' 岗位' + (has ? '带该标号，已替换' : '没有该标号，原样')); });
const names = role => A.toolsFor(role, { role }).map(t => t.name).join();
const T = 'getStock', G = 'getPriceHistory';
const NG = REALA.TOOLS && Object.keys(REALA.TOOLS).find(n => REALA.toolsFor('guest', { role: 'guest' }).every(t => t.name !== n) && REALA.toolsFor('boss', { role: 'boss' }).some(t => t.name === n));
const tc = TC.compile({ tools: { [T]: { desc: '库里的内部版说明', descGuest: '库里的客户版说明' }, [G]: { desc: '只改内部版' }, [NG]: { desc: '客户本不该有' } } });
const pick = (role, n, cfg) => A.toolsFor(role, { role }, cfg).find(t => t.name === n);
const bossBase = pick('boss', T, null), bossNew = pick('boss', T, tc.tools && tc);
c.ok(bossNew && bossNew.description === '库里的内部版说明' && JSON.stringify(bossNew.parameters) === JSON.stringify(bossBase.parameters), '工具：领导拿到库里的内部版说明，参数结构不变');
L.ROLES.forEach(role => { c.ok(names(role) === A.toolsFor(role, { role }, tc).map(t => t.name).join(), '工具：' + role + ' 岗位的工具名单带不带库配置都一样'); });
const gNew = pick('guest', T, tc);
c.ok(!gNew || gNew.description === '库里的客户版说明', '工具：客户岗位拿到库里的客户版说明' + (gNew ? '' : '（客户岗位无此工具，跳过）'));
const gG = pick('guest', G, tc);
c.ok(!gG || gG.description === REALA.GUEST_DESC[G], '工具：库里只写了内部版时，客户仍用代码里的客户版（不外泄内部版）');
const other = REALA.toolsFor('boss', { role: 'boss' }).filter(t => [T, G, NG].indexOf(t.name) < 0);
const otherNew = A.toolsFor('boss', { role: 'boss' }, tc).filter(t => [T, G, NG].indexOf(t.name) < 0);
c.ok(JSON.stringify(other) === JSON.stringify(otherNew), '工具：库里没写的工具一字不动');
if (!MUT) L.needRed(c, __filename, 'D7435_MUT', Object.keys(FROMC).concat(Object.keys(FROMA)));
c.end();
