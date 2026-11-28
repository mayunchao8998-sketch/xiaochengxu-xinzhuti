// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7283 · 问1004-93 撤修反证：d7357 里 qTrace「book=集采 不带本部与合计」正跑绿；撤掉 qTrace 按账过滤单（或计划）→ 变红。改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const FILES = { api: path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js') };
const ORIG = {}; Object.keys(FILES).forEach(k => { ORIG[k] = fs.readFileSync(FILES[k], 'utf8'); });
const restore = () => { Object.keys(FILES).forEach(k => { try { fs.writeFileSync(FILES[k], ORIG[k]); } catch (e) {} }); };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7357_q1004_board_read_book_red.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = String(r.stdout || '') + String(r.stderr || ''); return { reds: o.split('\n').filter(l => /^\s*✗/.test(l)), out: o }; };
const mut = (k, from, to) => { if (ORIG[k].split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(FILES[k], ORIG[k].replace(from, to)); };
console.log('\n【d7283】-93 撤修反证（改 api，跑完还原）');
const hit = r => r.reds.filter(l => /qTrace/.test(l));
const b = run(); ok(b.reds.length === 0, '正跑：d7357 全绿（' + b.reds.length + ' 条红）');
mut('api', ".filter(function (o) { return bkSel === null || String(o.stockOwner || '') === bkSel; })", "");
const m1 = run(); restore(); ok(hit(m1).length > 0, 'M1 撤 qTrace 按账过滤单 → qTrace 变红（' + hit(m1).length + ' 条）');
mut('api', "if (bkSel !== null) plans = plans.filter(", "if (false) plans = plans.filter(");
const m2 = run(); restore(); console.log('  ℹ M2 撤计划过滤：d7357 红 ' + m2.reds.length + ' 条（夹具里计划无哨兵则不会红，信息行）');
console.log('d7283' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
