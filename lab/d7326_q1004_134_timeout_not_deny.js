// -*- coding: utf-8 -*-
// d7326 · 问1004-134（Ze02426「提了的计划卡在哪个环节」真调 5 次 2 次回「你的岗位没有这项权限」）：
//   分诊＝兜底层。模型 9 秒超时（取消）→ 程序兜底；兜底的 routeFor 取第一个命中类别（myPlans）而公司领导名下没有 getMyPlans → 返回空；
//   接着出口处 deniedRoute（只看首选工具）把超时的兜底话换成越权句。修法两处：①没说「我」的「卡在哪个环节」归漏斗类别（路由与选工具词表同口径）；
//   ②程序兜底作答的，同类别有对口工具在本岗位名下（deniedRouteFb 为空）就不是越权，不把超时说成没权限。真越权照旧拦。
//   反证 D7326_MUT=1：撤掉出口处的兜底豁免与 myPlans 的 skip → 必红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const fs = require('fs');
const MUT = process.env.D7326_MUT === '1';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const restore = [];
if (MUT) {   // 撤改：改写正本、退出即还原
  const ia = path.join(AI, 'index.js'), aa = path.join(AI, 'assistant.js');
  const i0 = fs.readFileSync(ia, 'utf8'), a0 = fs.readFileSync(aa, 'utf8');
  restore.push([ia, i0], [aa, a0]);
  const guard = " && !(/:fallback$/.test(String(ctx.routed || '')) && ctx.routed !== 'denied:fallback' && !asst.deniedRouteFb(q, allowed))";
  if (i0.indexOf(guard) < 0) throw new Error('找不到出口豁免');
  fs.writeFileSync(ia, i0.replace(guard, ''));
  fs.writeFileSync(aa, a0.replace(' skip: /^(?!.*我).*卡在哪个?环节/,', '').replace('/漏斗|卡在哪个?环节|', '/漏斗|'));
  const back = () => restore.forEach(([f, t]) => fs.writeFileSync(f, t));
  process.on('exit', back); process.on('SIGINT', () => { back(); process.exit(1); });
}
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const asst = require(path.join(AI, 'assistant.js'));
llm._setModel(async () => { throw new Error('取消'); });   // 与线上真调一致：模型一步都没返回就被取消
const ask = async (who, q) => { as(who); seed(S); const r = await ai.main({ action: 'assistant', question: q }); return r && r.data || {}; };
const DENY = /你的岗位没有这项权限/;
(async () => {
  const a = await ask('o-bT', '提了的计划卡在哪个环节');
  ok(a.intent === 'getFunnel' && /提计划/.test(a.text) && !DENY.test(a.text), '公司领导问「提了的计划卡在哪个环节」模型超时：程序按漏斗取数作答，不回越权句（intent=' + a.intent + '）');
  const b = await ask('o-bT', '我的计划到哪一步了');
  ok(!DENY.test(b.text), '公司领导名下没 getMyPlans、但有对口计划工具：模型超时也不回越权句（' + String(b.text).slice(0, 24) + '）');
  ok(asst.routeFor('提了的计划卡在哪个环节', ['getFunnel', 'getMyPlans'], [], { today: '2026-11-14' }).tool === 'getFunnel', 'routeFor：没说「我」的「卡在哪个环节」归漏斗，有 getMyPlans 的岗位也一样');
  ok(asst.routeFor('我的计划卡在哪个环节', ['getFunnel', 'getMyPlans'], [], { today: '2026-11-14' }).tool === 'getMyPlans', '说了「我的计划」的仍归我的计划');
  if (!MUT) {
    // 真越权不放宽：整类别没有对口工具的岗位，模型超时仍回拒答句
    const allowed = ['getStock', 'getArrivals'];
    ok(asst.deniedRouteFb('这个月毛利多少', allowed) !== null, '反证：没有对口工具的类别 deniedRouteFb 照旧判越权（出口豁免只放有对口工具的）');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K + (MUT ? '（反证）' : ''));
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
