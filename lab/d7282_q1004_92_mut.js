// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7282 · 问1004-92 撤修反证：d7358 D 组「invcheck 分池标账本」正跑绿；撤掉分池（回到自营＋合并寄存）、撤差异单号 book 标记 → 各自变红。改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const FILES = { ivc: path.join(__dirname, '..', 'cloudfunctions', 'api', 'invcheck.js') };
const ORIG = {}; Object.keys(FILES).forEach(k => { ORIG[k] = fs.readFileSync(FILES[k], 'utf8'); });
const restore = () => { Object.keys(FILES).forEach(k => { try { fs.writeFileSync(FILES[k], ORIG[k]); } catch (e) {} }); };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7358_q1004_invoice_book_red.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = String(r.stdout || '') + String(r.stderr || ''); return { reds: o.split('\n').filter(l => /^\s*✗/.test(l)), out: o }; };
const mut = (k, from, to) => { if (ORIG[k].split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(FILES[k], ORIG[k].replace(from, to)); };
console.log('\n【d7282】-92 撤修反证（改 invcheck，跑完还原）');
const b = run(); ok(b.reds.length === 0, '正跑：d7358 全绿（' + b.reds.length + ' 条红）');
mut('ivc', "const POOLS = [{ key: 'self', name: '自营池', book: '自营', owner: '' }].concat(CONSIGN_UNITS.map(function (u, i) { return { key: 'consign' + (i + 1), name: u + '池', book: u, owner: u }; }));", "const POOLS = [{ key: 'self', name: '自营池', book: '自营', owner: '' }, { key: 'consign1', name: '寄存池', owner: CONSIGN_UNITS[0] }, { key: 'consign2', name: '寄存池2', owner: CONSIGN_UNITS[1] }];");
const m1 = run(); restore(); ok(m1.reds.some(l => /分池并标明账本/.test(l)), 'M1 撤池名标账本 → 「分池并标明账本」变红（' + m1.reds.length + ' 条）');
mut('ivc', "refs.push({ pool: P.key, book: P.book, code:", "refs.push({ pool: P.key, code:");
const m2 = run(); restore(); ok(m2.reds.some(l => /每条标明账本/.test(l)), 'M2 撤差异单号 book → 「每条标明账本」变红（' + m2.reds.length + ' 条）');
console.log('d7282' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
