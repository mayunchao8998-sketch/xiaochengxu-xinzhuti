// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7275 · 问1004-75 撤修反证：撤掉周报按账本取单（bookSources），d7303 的集采／本部领导周报在库必须变红
//   改源码跑完立即还原（含异常、中断）。基线：d7301 另有 3 条「批后通知收件人」红，属 -73，不在本件。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'cloudfunctions', 'api', 'weeklyreport.js'), ORIG = fs.readFileSync(SRC, 'utf8');
const restore = () => { try { fs.writeFileSync(SRC, ORIG); } catch (e) {} };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7303_q1004_wu_settle_ai.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); const reds = o.split('\n').filter(l => /❌/.test(l)); return { reds }; };
const mut = (from, to) => { if (ORIG.split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(SRC, ORIG.replace(from, to)); };
console.log('\n【d7275】-75 撤修反证（改 weeklyreport.js，跑完还原）');
const hit = r => r.reds.filter(l => /领导周报在库/.test(l)).length;
const b = run(); ok(hit(b) === 0, '正跑：d7303 领导周报在库全绿（' + hit(b) + ' 条红）');
mut("const unit = ouC, sources = bookSources(await d.loadSources(), unit);", "const unit = ouC, sources = await d.loadSources();");   // 问1081-34：锚点随源码改名（a.orgUnit→ouC）校正
const m1 = run(); restore(); ok(hit(m1) >= 2, 'M1 撤掉实时周按账本取单 → 集采、本部周报在库变红（' + hit(m1) + ' 条，应 ≥2）');
// 问1081-34 反例：已撤的电商分公司领导取周报必拒（还原后的源码），不读库、不出数
(async () => {
  const W = require(SRC); let reads = 0;
  const r = await W.serve({ role: 'boss', status: 'active', orgUnit: '电商分公司' }, { period: { kind: 'month' } }, { today: '2026-10-20', readSnapshot: async () => { reads++; return null; }, loadSources: async () => { reads++; throw new Error('should_not_read'); } });
  ok(r && r.code === 'NO_PERMISSION' && !r.summary && reads === 0, '反例：已撤的电商分公司领导取周报 NO_PERMISSION、不读库不出数');
  console.log('d7275' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
})().catch(e => { console.log("反例异常 " + (e && e.stack)); process.exitCode = 1; });
