// -*- coding: utf-8 -*-
// d8007 · 问1091-16（问313-4 常问题走固定流程）：单工具固定问法（单规格在库／出库／出库明细、单号状态）、明细行少时，
//   程序把工具自己的话原样交出（routed 以 :direct 结尾），不再走成文那一轮模型；模型一次都不调。
//   1 「Φ32×12000 还有多少吨」：模型桩一调就抛——仍答出，取数只 getStock，text 来自工具（routed 以 :direct 结尾）
//   2 反证：带对比研判词（DEEP）的同类问法不走直出（模型被调到）
//   3 directOk 边界：1 个工具、≤8 行才行；9 行、2 个工具、非固定流程 id 都不行
// 撤修 D8007_MUT=nodirect（直出判定恒假）→ 1 红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
function hook(MUT, table) {
  if (!MUT) return;
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r); const m = table[MUT];
    if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
    if (String(f) !== path.join(AI, m[0]) || typeof t !== 'string') return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(m[1], m[2]);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + table[MUT][0]); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const fin = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); };
hook(process.env.D8007_MUT || '', { nodirect: ['preroute.js', "if (!prp || DIRECT_IDS.indexOf(prp.id) < 0", "if (true || !prp || DIRECT_IDS.indexOf(prp.id) < 0"] });
const H = require('./aieval/harness.js');
let LLM = 0;
const stub = async p => { LLM++; const e = new Error('模型调用超时（总预算用尽）'); e.code = 'LLM_BUDGET'; throw e; };
const run = async q => { LLM = 0; const r = await H.runOnce({ id: 'd8007', who: 'o-a', q, history: [], seed: [] }, stub); return r || {}; };
(async () => {
  const a = await run('Φ32×12000 还有多少吨');
  const at = String(a.text || (a.run && a.run.text) || '');
  ok(LLM === 0 && at.length > 0 && Array.isArray(a.flow) && a.flow.length === 1 && a.flow[0].tool === 'getStock', '1 固定问法直出：模型调用 ' + LLM + ' 次，取数只 getStock ← ' + at.slice(0, 40).replace(/\n/g, '/'));
  const b = await run('Φ32×12000 还有多少吨，对比上月怎么样');
  ok(LLM >= 1, '2 反证：带对比词不直出，模型被调到（' + LLM + ' 次）');
  const PR = require(path.join(AI, 'preroute.js'));
  const mk = n => ({ result: { text: 't', table: new Array(n).fill(['x']) } });
  const one = { id: 'specStock', calls: [{ tool: 'getStock' }] };
  ok(PR.directOk(one, [mk(8)]) && !PR.directOk(one, [mk(9)]), '3a 8 行可、9 行不可');
  ok(!PR.directOk({ id: 'specStock', calls: [{}, {}] }, [mk(1), mk(1)]) && !PR.directOk({ id: 'bizFlow', calls: [{}] }, [mk(1)]), '3b 两个工具、非固定流程 id 不可');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
