// -*- coding: utf-8 -*-
// 问261-3 直达链接：回答正文里本人有权看的计划号、出库单号可点，越权号纯文字。
//  帧一「有权限的号可点」：计划号、出库单号都进 links，端上分段带 l／lk／li，点击走 route.open 到对应详情，.dlk 青瓷字细下划线字重不变；
//  帧二「越权的号纯文字」：不在本人可见表里的号、模型编的号、批次号、闻喜库岗位、客户岗的出库单号一律不链；
//  服务端闸：index.js 回答出口必须按 doclinks 核（岗位、单位可见表＋本轮工具结果）才下发 links。
//  必红反证：① doclinks 的可见性核对撤掉（越权号也链）→ 帧二必红；② index.js 的服务端出口接线撤掉 → 服务端闸断言必红；③ 端上给越权号强行加 link → 帧二必红。
//  跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4917_q261_3_doclinks.js
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const R = p => path.join(__dirname, '..', p);
function loadSrc(file, src) { const m = new Module(file, null); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file)); m._compile(src, file); return m.exports; }
const DL0 = fs.readFileSync(R('cloudfunctions/ai/doclinks.js'), 'utf8'), IDX0 = fs.readFileSync(R('cloudfunctions/ai/index.js'), 'utf8');
const AT = fs.readFileSync(R('miniprogram/pages/aiask/aiText.js'), 'utf8'), PG = fs.readFileSync(R('miniprogram/pages/aiask/index.js'), 'utf8');
const WX = fs.readFileSync(R('miniprogram/pages/aiask/index.wxml'), 'utf8'), WS = fs.readFileSync(R('miniprogram/pages/aiask/index.wxss'), 'utf8');
const aiText = loadSrc(R('miniprogram/pages/aiask/aiText.js'), AT);

const TEXT = '计划 JH-1012-05，出库单 SJTH-202610-012，另有 SJTH-202610-099 和 SJTH-202610-777。';
const OUTS = [{ tool: 'getDocStatus', result: { text: 'JH-1012-05 SJTH-202610-012 SJTH-202610-099' } }];   // 777 是模型编的：工具结果里没有
const ORD = [{ _id: 'o12', mode: 'out', ticketNo: 'SJTH-202610-012', code: 'XS-1' }];                       // 099 本人无权：不在可见表
const PLN = [{ _id: 'p5', schemeCode: 'JH-1012-05' }];

// 一轮全部检查：返回红的条目名（空＝全绿）。DL、IDX 可换成被拆掉的版本做反证；link 可在端上强行加链
function check(DL, IDX, forceLink) {
  const bad = [];
  const ok = (k, c) => { if (!c) bad.push(k); };
  const L = DL.build({ me: { role: 'sales' }, text: TEXT, outs: OUTS, orders: ORD, plans: PLN });
  const codes = L.map(x => x.code).sort().join('|');
  // 帧一：有权限的号可点
  ok('帧一 计划号与出库单号都进 links', codes === 'JH-1012-05|SJTH-202610-012');
  ok('帧一 kind 与 id 对页', L.some(x => x.code === 'JH-1012-05' && x.kind === 'plan' && x.id === 'p5') && L.some(x => x.code === 'SJTH-202610-012' && x.kind === 'order' && x.id === 'o12'));
  const lks = forceLink ? L.concat([{ code: 'SJTH-202610-099', kind: 'order', id: 'o99' }]) : L;
  const segs = [].concat.apply([], aiText.parse(TEXT, { links: lks }).blocks.map(b => b.segs));
  const lk = segs.filter(g => g.l).map(g => g.l).sort().join('|');
  ok('帧一 端上分段只有两处可点', !forceLink ? lk === 'JH-1012-05|SJTH-202610-012' : lk === 'JH-1012-05|SJTH-202610-012');
  ok('帧一 点击走 route.open 带 kind 与 id', /goDoc\(e\)[\s\S]{0,260}route\.js'\)\.open\(\{ bizType: ds\.k === 'plan' \? 'plan' : 'order', bizId: ds\.i, from: 'aiask'/.test(PG));
  ok('帧一 wxml 五处正文（对话气泡、文稿面板、结论句、段落、分节）都接 goDoc', (WX.match(/goDoc/g) || []).length >= 5 && /dlk/.test(WX));
  ok('帧一 样式青瓷细下划线不改字重', /\.dlk\{[^}]*#1F5A5C[^}]*underline[^}]*\}/.test(WS) && !/\.dlk\{[^}]*font-weight/.test(WS));
  ok('帧一 .lite 降级帧同样青瓷', /\.lite \.dlk/.test(WS));
  // 帧二：越权的号纯文字
  ok('帧二 无权的 099 不进 links', !L.some(x => x.code === 'SJTH-202610-099'));
  ok('帧二 编造的 777 不进 links', !L.some(x => x.code === 'SJTH-202610-777'));
  ok('帧二 099 在端上是纯文字', !segs.some(g => g.l === 'SJTH-202610-099'));
  ok('帧二 777 在端上是纯文字', !segs.some(g => g.l === 'SJTH-202610-777'));
  ok('帧二 文字原样不丢', segs.map(g => g.s).join('') === TEXT);
  const G = DL.build({ me: { role: 'guest' }, text: TEXT, outs: OUTS, orders: ORD, plans: PLN });
  ok('帧二 客户岗：自己的计划可点、出库单号纯文字', G.length === 1 && G[0].kind === 'plan');
  ok('帧二 闻喜库不出任何链接', DL.build({ me: { role: 'wenxi' }, text: TEXT, outs: OUTS, orders: ORD, plans: PLN }).length === 0);
  ok('帧二 入库单号不链', DL.build({ me: { role: 'sales' }, text: 'SJTH-202610-012', outs: OUTS, orders: [{ _id: 'o1', mode: 'in', ticketNo: 'SJTH-202610-012' }], plans: [] }).length === 0);
  ok('帧二 工具被拒的结果不当出处', DL.build({ me: { role: 'sales' }, text: TEXT, outs: [{ denied: true, result: { text: TEXT } }], orders: ORD, plans: PLN }).length === 0);
  // 服务端闸：回答出口按 doclinks 核、再下发
  ok('服务端闸 出口按可见表核', /require\('\.\/doclinks\.js'\)\.build\(\{ me, text, outs, orders: await asst\.ownOrdersOf\(env, me\), plans: asst\.minePlans\(/.test(IDX));
  ok('服务端闸 docLinks 随回答下发', /docLinks: dlinks,/.test(IDX));
  return bad;
}

let f = 0, n = 0;
const show = (k, c, w) => { n++; if (!c) { f++; console.log('❌ ' + k + (w ? '  ' + w : '')); } };
const base = check(loadSrc(R('cloudfunctions/ai/doclinks.js'), DL0), IDX0, false);
show('本体全绿', base.length === 0, base.join('；'));
// 反证①：可见性核对撤掉（orders 不再按可见表筛，工具结果里有的号都链）
const m1 = DL0.replace("(o.orders || []).forEach(d => { if (!d || d.mode === 'in') return; add('order', d.ticketNo, d._id); add('order', d.code, d._id); });",
  "(String(o.text||'').match(/SJTH-\\d{6}-\\d{3}/g) || []).forEach(c => add('order', c, 'x' + c));");
show('反证① 改动落得进去', m1 !== DL0);
const r1 = check(loadSrc(R('cloudfunctions/ai/doclinks.js'), m1), IDX0, false);
show('反证① 越权号变可点 → 必红', r1.some(x => /帧二|帧一/.test(x)), r1.join('；'));
// 反证②：服务端出口接线撤掉
const m2 = IDX0.replace("docLinks: dlinks,", "");
show('反证② 改动落得进去', m2 !== IDX0);
const r2 = check(loadSrc(R('cloudfunctions/ai/doclinks.js'), DL0), m2, false);
show('反证② 服务端闸撤掉 → 必红', r2.some(x => /服务端闸/.test(x)), r2.join('；'));
// 反证③：端上给越权号强行加链
const r3 = check(loadSrc(R('cloudfunctions/ai/doclinks.js'), DL0), IDX0, true);
show('反证③ 越权号强行可点 → 必红', r3.some(x => /帧二/.test(x)) || r3.some(x => /帧一/.test(x)), r3.join('；'));
console.log('共 ' + n + ' 项，通过 ' + (n - f) + '，失败 ' + f);
process.exit(f ? 1 : 0);
