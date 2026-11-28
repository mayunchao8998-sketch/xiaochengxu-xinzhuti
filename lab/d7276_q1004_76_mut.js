// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7276 · 问1004-76 撤修反证：撤掉改数批准后的应收重记，d7304 的「改数后：应收净额」必须变红
//   改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), ORIG = fs.readFileSync(SRC, 'utf8');
const restore = () => { try { fs.writeFileSync(SRC, ORIG); } catch (e) {} };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7304_q1004_wu_branches.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); const reds = o.split('\n').filter(l => /❌/.test(l)); return { reds }; };
const mut = (from, to) => { if (ORIG.split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(SRC, ORIG.replace(from, to)); };
console.log('\n【d7276】-76 撤修反证（改 index.js，跑完还原）');
const hit = r => r.reds.filter(l => /改数后：应收净额/.test(l)).length;
const b = run(); ok(hit(b) === 0, '正跑：d7304 改数后应收全绿（' + hit(b) + ' 条红）');
mut("    if (res && !res.settled && !res.baseChanged) await arSyncOrder(String(req.orderId || ''));", "    ;");
const m1 = run(); restore(); ok(hit(m1) >= 2, 'M1 撤掉改数后应收重记 → 改数后应收净额变红（' + hit(m1) + ' 条，应 ≥2）');
console.log('d7276' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
