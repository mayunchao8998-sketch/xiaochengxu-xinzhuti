// -*- coding: utf-8 -*-
// d7320 · 问1053-04：漏斗类问法（提计划到出库结算卡在哪）进固定流程——程序直取 getFunnel、模型单轮成文，省掉选工具那一轮（实测 8 秒被掐）。
//   点了别的时段（上周、去年）不预取，交回原流程让模型带日期。反证：D7320_OFF=1（撤掉 funnel 进固定流程）必须有断言变红。
const cp = require('child_process'), path = require('path');
const { ai, seed, as, fake } = require('./d2050_common');
if (process.env.D7320_OFF) { const f = path.join(__dirname, '..', 'cloudfunctions/ai/preroute.js'); const m = require(f); const old = m.pick; m.pick = (q, o) => { const r = old(q, o); return r && r.id === 'funnel' ? null : r; }; }
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d7320】漏斗问法固定流程' + (process.env.D7320_OFF ? '（撤修）' : ''));
  seed(() => {});
  as('o-bT');
  const run = async q => {
    const toolsN = []; fake([{ fn: p => { toolsN.push((p.tools || []).length); return { say: '漏斗已查好。' }; } }, { fn: p => { toolsN.push((p.tools || []).length); return { say: '漏斗已查好。' }; } }], {});
    const r = await ai.main({ action: 'assistant', question: q });
    return { steps: ((r.data && r.data.steps) || []).map(s => s.tool), toolsN };
  };
  const a = await run('近一个月提计划到出库结算的漏斗是什么样');
  ok(a.steps.indexOf('getFunnel') >= 0 && a.toolsN[0] === 0, 'a1 近一个月漏斗：程序取了 getFunnel 且模型首轮不带工具（steps＝' + a.steps + '；tools＝' + a.toolsN + '）');
  const b = await run('上周提计划到出库结算的漏斗是什么样');
  ok(!(b.toolsN[0] === 0 && b.steps.indexOf('getFunnel') >= 0), 'a2 点了上周：不程序直取（tools＝' + b.toolsN + '）');
  const c = await run('去年的漏斗是什么样');
  ok(!(c.toolsN[0] === 0 && c.steps.indexOf('getFunnel') >= 0), 'a3 点了去年：不程序直取（tools＝' + c.toolsN + '）');
  if (!process.env.D7320_OFF) {
    const o = cp.spawnSync(process.execPath, [__filename], { cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { D7320_OFF: '1' }), encoding: 'utf8', timeout: 120000 });
    const red = o.status === 1 && /❌/.test(o.stdout || '');
    ok(red, 'z 反证 撤修（funnel 退出固定流程）' + (red ? '红' : '没红（' + o.status + '）'));
    console.log(bad ? '❌ d7320 失败 ' + bad : '✅ d7320 全过');
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
