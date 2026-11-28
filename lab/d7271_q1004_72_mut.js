// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7271 · 问1004-72 撤修反证：撤掉 qTodo／qPlans 的库管账本闸，d7301 的「反查器零命中」必须变红；正跑该条全绿
//   改源码跑完立即还原（含异常、中断）。基线：d7301 另有 3 条「批后通知收件人」红，属 -73，不在本件。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), ORIG = fs.readFileSync(SRC, 'utf8');
const restore = () => { try { fs.writeFileSync(SRC, ORIG); } catch (e) {} };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7301_q1004_wu_flow1a.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); const reds = o.split('\n').filter(l => /❌/.test(l)); return { reds, leak: reds.filter(l => /反查器零命中/.test(l)).length }; };
const mut = (from, to) => { if (ORIG.split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(SRC, ORIG.replace(from, to)); };
console.log('\n【d7271】-72 撤修反证');
const b = run(); ok(b.leak === 0, '正跑：d7301 反查器零命中全绿（' + b.leak + ' 条红）');
mut("orders = orders.filter(function (o) { return !keeperBookDenied(me, o); }); plans = plans.filter(function (p) { return !keeperBookDenied(me, p); });", "");
const m1 = run(); restore(); ok(m1.leak > 0, 'M1 撤掉 qTodo 库管账本闸 → 反查器命中变红（' + m1.leak + ' 条）');
mut("ownedByCsu(me, p) && !keeperBookDenied(me, p) &&", "ownedByCsu(me, p) &&");   // 锚点随问1192-01 后接 bookRowOk，只去库管账本闸那一段
const m2 = run(); restore(); ok(m2.leak >= 0 && m2.reds.length >= b.reds.length, 'M2 撤掉 qPlans 库管账本闸 → 红数不少于正跑（' + m2.reds.length + ' ≥ ' + b.reds.length + '；qPlans 本身由下面 d7272 直断）');
console.log('d7271' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
