// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7278 · 问1004-83／-84 撤修反证：d7352 正跑全绿；撤掉车辆趟的库管账本闸 → vehicle 漏集采车牌变红；撤掉导出按账本分页 → 混页变红。
//   改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const FILES = { api: path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), exp: path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js') };
const ORIG = {}; Object.keys(FILES).forEach(k => { ORIG[k] = fs.readFileSync(FILES[k], 'utf8'); });
const restore = () => { Object.keys(FILES).forEach(k => { try { fs.writeFileSync(FILES[k], ORIG[k]); } catch (e) {} }); };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7352_q1004_listx_book_red.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = String(r.stdout || '') + String(r.stderr || ''); return { reds: o.split('\n').filter(l => /^\s*✗/.test(l)), out: o }; };
const mut = (k, from, to) => { if (ORIG[k].split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(FILES[k], ORIG[k].replace(from, to)); };
console.log('\n【d7278】-83／-84 撤修反证（改 api、export，跑完还原）');
const b = run(); ok(b.reds.length === 0 && /全部通过/.test(b.out), '正跑：d7352 全绿（' + b.reds.length + ' 条红）');
mut('api', "    if (keeperBookDenied(me, o)) return;   // 问1004-83", "    if (false) return;   // 问1004-83");
const m1 = run(); restore(); ok(m1.reds.some(l => /只得本家/.test(l)), 'M1 撤掉车辆趟库管账本闸 → 自营库管漏集采车牌变红（' + m1.reds.length + ' 条）');
mut('exp', "if (bks.length > 1) {", "if (false) {");
const m2 = run(); restore(); ok(m2.reds.filter(l => /任一页最多一本账/.test(l)).length >= 2, 'M2 撤掉导出按账本分页 → 杨晓锋档、公司领导混页变红（' + m2.reds.length + ' 条，混页应 ≥2）');
console.log('d7278' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
