// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7273 · 问1004-73 撤修反证：撤掉批后／传齐后推库管的矩阵过滤，d7301 的「批准后通知收件人」必须变红；正跑该条全绿
//   改源码跑完立即还原（含异常、中断）。基线：d7301 另有 3 条「批后通知收件人」红，属 -73，不在本件。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), ORIG = fs.readFileSync(SRC, 'utf8');
const restore = () => { try { fs.writeFileSync(SRC, ORIG); } catch (e) {} };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7301_q1004_wu_flow1a.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); const reds = o.split('\n').filter(l => /❌/.test(l)); return { reds, leak: reds.filter(l => /反查器零命中/.test(l)).length }; };
const mut = (from, to) => { if (ORIG.split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(SRC, ORIG.replace(from, to)); };
console.log('\n【d7273】-73 撤修反证');
const notif = r => r.reds.filter(l => /通知收件人/.test(l)).length;
const b = run(); ok(notif(b) === 0, '正跑：d7301 通知收件人全绿（' + notif(b) + ' 条红）');
mut("(await keeperAudienceFor(plan)).forEach(function (u) { add(u.openid); });", "(await keeperAudience()).forEach(function (u) { add(u.openid); });");
const m1 = run(); restore(); ok(notif(m1) >= 3, 'M1 批后推库管改回全体库管 → 通知收件人变红（' + notif(m1) + ' 条，应 ≥3：三本各一）');
console.log('d7273' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
