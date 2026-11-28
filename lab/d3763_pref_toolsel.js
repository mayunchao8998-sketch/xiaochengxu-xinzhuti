// -*- coding: utf-8 -*-
// d3763 · 10-25 问088补 L315（Fable 裁）：问 AI 页「默认仓库」偏好接读取——toolsel.create 第五个参数 pref
// 钉住：五例（pref=mill＋泛问库存→getMillStock；own／缺省→getStock；pref=mill＋点明厂库→mill；pref 非法值当没传；getMillStock 不在本岗位工具里时 pref 被忽略）
//       接线：前端随问带 pref.stock、导出透传 fmt；服务端只认 own|mill 并传给 create
// 反证：撤掉 toolsel 的 millPref 分支、服务端的白名单、前端的 pref，各自必须变红
// 2026-10-26 全量回红修复：cloudfunctions/ai 下没有 node_modules，wx-server-sdk 走 lab/node_modules（照 d100 先例设 NODE_PATH）；判据一字未改
process.env.NODE_PATH = [require('path').join(__dirname, 'node_modules'), require('path').join(__dirname, 'vendor/node_modules')].join(require('path').delimiter);
require('module').Module._initPaths();
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TSF = 'cloudfunctions/ai/toolsel.js';
function mk(src) { const m = { exports: {} }; new Function('module', 'exports', 'require', '__dirname', src)(m, m.exports, p => require(p[0] === '.' ? path.join(ROOT, 'cloudfunctions/ai', p) : p), path.join(ROOT, 'cloudfunctions/ai')); return m.exports; }
const asst = require(path.join(ROOT, 'cloudfunctions/ai/assistant.js'));
function cases(TS) { try { return cases0(TS); } catch (e) { return [['撤修后直接报错（算变红）：' + String(e.message).slice(0, 60), false]]; } }
function cases0(TS) {
  const out = [], role = 'boss', all = asst.toolsFor(role);
  const vis = (q, pref, tools) => TS.create(role, tools || all, q, [], pref).view().map(t => t.name);
  const has = (a, n) => a.indexOf(n) >= 0;
  out.push(['1 pref=mill＋「螺纹25还剩几吨」→ 展开 getMillStock、getStock 挪回目录', (() => { const v = vis('螺纹25还剩几吨', { stock: 'mill' }); return has(v, 'getMillStock') && !has(v, 'getStock'); })()]);
  out.push(['2 pref=own／缺省／空 → 与原来一致（getStock 在、getMillStock 不展开）', ['own', '', undefined].every(s => { const v = vis('螺纹25还剩几吨', s === undefined ? undefined : { stock: s }); return has(v, 'getStock') && !has(v, 'getMillStock'); }) && JSON.stringify(vis('螺纹25还剩几吨', { stock: 'own' })) === JSON.stringify(vis('螺纹25还剩几吨'))]);
  out.push(['3 pref=mill＋「建龙厂库还有多少」→ mill（问句点明照旧）', (() => { const v = vis('建龙厂库还有多少', { stock: 'mill' }); return has(v, 'getMillStock'); })()]);
  out.push(['3b pref=own＋「建龙厂库还有多少」→ 仍按问句展开 mill', has(vis('建龙厂库还有多少', { stock: 'own' }), 'getMillStock')]);
  out.push(['3c pref=mill＋「建龙厂库库存还有多少」→ 问句点明了厂库，不换：展开与不带 pref 完全一样', JSON.stringify(vis('建龙厂库库存还有多少', { stock: 'mill' })) === JSON.stringify(vis('建龙厂库库存还有多少'))]);
  out.push(['4 pref=「../x」「太原一库」「MILL」→ 当没传', ['../x', '太原一库', 'MILL', 5, null, {}].every(s => JSON.stringify(vis('螺纹25还剩几吨', { stock: s })) === JSON.stringify(vis('螺纹25还剩几吨')))]);
  out.push(['5 getMillStock 不在本岗位工具里 → pref 被忽略', (() => { const t = all.filter(x => x.name !== 'getMillStock'); const v = vis('螺纹25还剩几吨', { stock: 'mill' }, t); return has(v, 'getStock') && !has(v, 'getMillStock'); })()]);
  out.push(['6 与库存无关的问句不受 pref 影响', JSON.stringify(vis('本周经营汇总', { stock: 'mill' })) === JSON.stringify(vis('本周经营汇总'))]);
  return out;
}
const TS0 = require(path.join(ROOT, TSF));
ok(asst.toolsFor('boss').some(t => t.name === 'getMillStock'), '前提：领导岗位有 getMillStock');
cases(TS0).forEach(c => ok(c[1], c[0]));
// 撤修反证
{ const s = rd(TSF), r = s.replace('if (millPref) {', 'if (false) {'); ok(r !== s, '反证锚点在'); const red = cases(mk(r)).filter(c => !c[1]).length; ok(red > 0, '撤掉 millPref 分支 → ' + red + ' 例变红'); }
{ const s = rd(TSF), r = s.replace("pref.stock === 'mill' &&", ''); ok(r !== s, '反证锚点在'); const red = cases(mk(r)).filter(c => !c[1]).length; ok(red > 0, '撤掉「只认 mill」 → ' + red + ' 例变红'); }
{ const s = rd(TSF), r = s.replace('&& !KW.getMillStock.test(text)', ''); ok(r !== s, '反证锚点在'); const red = cases(mk(r)).filter(c => !c[1]).length; ok(red > 0, '撤掉「问句点明优先」 → ' + red + ' 例变红'); }
{ const s = rd(TSF), r = s.replace('!!by.getMillStock &&', ''); ok(r !== s, '反证锚点在'); const red = cases(mk(r)).filter(c => !c[1]).length; ok(red > 0, '撤掉「本岗位有才用」 → ' + red + ' 例变红'); }
// 接线
const SV = rd('cloudfunctions/ai/index.js'), FE = rd('miniprogram/pages/aiask/index.js');
const wire = { srv: s => /create\(me\.role, toolsAll, q0, history, \{ stock: e && e\.pref && \(e\.pref\.stock === 'own' \|\| e\.pref\.stock === 'mill'\) \? e\.pref\.stock : '' \}(?:, ctx\.tcv && ctx\.tcv\.c)?\)/.test(s),
  fe: s => /req\.question\) req = Object\.assign\(\{\}, req, \{ pref: \{ stock: PREFL\.prefGet\('ask'\) \} \}\)/.test(s), fmt: s => /fmt: PREFL\.prefGet\('exp'\)/.test(s) };
ok(wire.srv(SV), '接线：服务端只认 own|mill 并传给 create');
ok(wire.fe(FE) && wire.fmt(FE), '接线：前端随问带 pref.stock，导出透传 fmt');
ok(!wire.srv(SV.replace("(e.pref.stock === 'own' || e.pref.stock === 'mill') ? e.pref.stock : ''", 'e.pref.stock')), '反证：服务端放开白名单 → 钉点变红');
ok(!wire.fe(FE.replace("pref: { stock: PREFL.prefGet('ask') }", 'x: 1')), '反证：前端不带 pref → 钉点变红');
console.log(bad ? 'd3763 有 ' + bad + ' 条红' : 'd3763 全部通过');
process.exit(bad ? 1 : 0);
