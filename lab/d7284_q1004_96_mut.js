// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7284 · 问1004-96 撤修反证：d7361 正跑全绿；撤掉 settle 导入对外部全称的内部名单校验 → 点名授权人关着仍落单，d7361 变红。改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const FILES = { set: path.join(__dirname, '..', 'cloudfunctions', 'settle', 'index.js') };
const ORIG = {}; Object.keys(FILES).forEach(k => { ORIG[k] = fs.readFileSync(FILES[k], 'utf8'); });
const restore = () => { Object.keys(FILES).forEach(k => { try { fs.writeFileSync(FILES[k], ORIG[k]); } catch (e) {} }); };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7361_q1004_extconsign_closed_red.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = String(r.stdout || '') + String(r.stderr || ''); return { reds: o.split('\n').filter(l => /^\s*✗/.test(l)), out: o }; };
const mut = (k, from, to) => { if (ORIG[k].split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(FILES[k], ORIG[k].replace(from, to)); };
console.log('\n【d7284】-96 撤修反证（改 settle，跑完还原）');
const b = run(); ok(b.reds.length === 0, '正跑：d7361 全绿（' + b.reds.length + ' 条红）');
mut('set', " || require('./orgunits.js').ORG_UNITS.indexOf(wantOwner) < 0 ||", " ||");   // 11-13 问1029-01 返修后源码多了 ORG_CANCELLED 一段，锚点跟着改，撤的仍是「外部全称要在内部名单里」这一处
const m1 = run(); restore(); ok(m1.reds.length > 0 && m1.reds.some(l => /shipImport|导入|落单|D /.test(l)), 'M1 撤外部全称内部名单校验 → d7361 变红（' + m1.reds.length + ' 条）');
console.log('d7284' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
