// -*- coding: utf-8 -*-
// d7433 · 问1029-11：compile 是纯函数、版本文字真能改选工具——
//  ①compile 之后 toolsel 的 KW／CATALOG／OF_CAT／TYPO 模块表一字不变（不写全局）；②kwAdd：补的词让该工具在问句里展开，基线不展开
//  ③typoAdd：补的错字先归一再匹配；④ofCatAdd：类别命中后展开；⑤catalog：目录行换成库里的字；⑥两份配置并行互不串（A 有补词、B 没有）
//  ⑦cfg 为空＝基线。反证 D7433_MUT：share（compile 直接改 TS.KW）、ignore（create 不看 cfg.kw）必须变红。
const path = require('path');
const L = require('./d743x_lib');
L.boot();
const MUT = process.env.D7433_MUT || '';
const c = L.counter();
const { load } = require('./load');
load('cloudfunctions/ai/index.js');
let TC = require(path.join(L.AI, 'toolcfg.js'));
let TS = require(path.join(L.AI, 'toolsel.js'));
if (MUT === 'share') TC = require(L.mutCopy(L.AI, 'toolcfg.js', "const kw = Object.assign({}, TS.KW);", "const kw = TS.KW;", 'd7433'));
if (MUT === 'ignore') TS = require(L.mutCopy(L.AI, 'toolsel.js', "KW = cfg ? cfg.kw : KW0", "KW = KW0", 'd7433'));
const REAL = require(path.join(L.AI, 'toolsel.js'));
const A = require(path.join(L.AI, 'assistant.js'));
const snap = () => JSON.stringify([Object.keys(REAL.KW).map(k => k + REAL.KW[k].source), REAL.CATALOG, REAL.OF_CAT, REAL.TYPO]);
const before = snap();
const tools = A.toolsFor('boss', { role: 'boss' });
const T = 'getSpecPriority';
const Q = '甲乙丙怎样';
const mk = (cfg, q, role) => TS.create(role || 'boss', A.toolsFor(role || 'boss', { role: role || 'boss' }), q || Q, [], null, cfg);
c.ok(!mk(null).vis.has(T), '基线：补词前问句不展开 ' + T);
const cfgA = TC.compile({ kwAdd: { [T]: ['甲乙丙'] } });
const cfgB = TC.compile({});
c.ok(mk(cfgA).vis.has(T), '②kwAdd：补的词让 ' + T + ' 展开');
c.ok(!mk(cfgB).vis.has(T), '⑥并行：同时有一份没补词的配置，它不展开（互不串）');
c.ok(!mk(null).vis.has(T), '⑦cfg 为空＝基线，仍不展开');
const cfgT = TC.compile({ typoAdd: { '甲乙丙丁': '保本' } });
c.ok(mk(cfgT, '甲乙丙丁吗').vis.has('getBreakeven') && !mk(null, '甲乙丙丁吗').vis.has('getBreakeven'), '③typoAdd：补的错字先归一，getBreakeven 展开、基线不展开');
const T2 = 'getDaily', cat = '闲聊', qc = '你好';
c.ok(REAL.OF_CAT[cat] && REAL.OF_CAT[cat].indexOf(T2) < 0 && !mk(null, qc).vis.has(T2), '④前提：基线「你好」不展开 ' + T2);
const cfgC = TC.compile({ ofCatAdd: { [cat]: [T2] } });
c.ok(mk(cfgC, qc).vis.has(T2), '④ofCatAdd：类别「' + cat + '」命中后展开 ' + T2);
const cfgD = TC.compile({ catalog: { [T]: '换过的目录行文字' } });
const v = mk(cfgD, '随便问个别的事情吧').view();
const vb = mk(null, '随便问个别的事情吧').view();
c.ok(/getSpecPriority：换过的目录行文字/.test(v.index || '') && !/换过的目录行文字/.test(vb.index || ''), '⑤catalog：目录行换成库里的字，基线不变');
c.ok(cfgA.kw[T].source.indexOf('甲乙丙') >= 0 && REAL.KW[T].source.indexOf('甲乙丙') < 0, '①编译结果里有补词、模块表里没有');
c.ok(snap() === before, '①compile／create 之后 KW、CATALOG、OF_CAT、TYPO 模块表一字未变');
const wide = TC.compile({ kwAdd: { [T]: ['甲乙丙'] } }, 'fixedsha');
c.ok(wide.sha === 'fixedsha' && TC.compile({}).sha === TC.shaOf({}), 'sha：传入用传入的，没传按文字层重算');
if (!MUT) L.needRed(c, __filename, 'D7433_MUT', ['share', 'ignore']);
c.end();
