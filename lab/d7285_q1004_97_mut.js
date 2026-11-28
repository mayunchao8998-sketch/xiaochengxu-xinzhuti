// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7285 · 问1004-97 撤修反证：d7360 除 C(-98) 外应全绿；撤掉 reportUnitDiff／proposeUnitOpening 的「提」授权校验 → 只读授权库管仍能写，E4／E3 变红。改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const FILES = { us: path.join(__dirname, '..', 'cloudfunctions', 'api', 'unitstock.js') };
const ORIG = {}; Object.keys(FILES).forEach(k => { ORIG[k] = fs.readFileSync(FILES[k], 'utf8'); });
const restore = () => { Object.keys(FILES).forEach(k => { try { fs.writeFileSync(FILES[k], ORIG[k]); } catch (e) {} }); };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7360_q1004_unitstock_red.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = String(r.stdout || '') + String(r.stderr || ''); return { reds: o.split('\n').filter(l => /^\s*✗/.test(l)), out: o }; };
const mut = (k, from, to) => { if (ORIG[k].split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(FILES[k], ORIG[k].replace(from, to)); };
console.log('\n【d7285】-97 撤修反证（改 unitstock，跑完还原）');
const b = run(); const bE = b.reds.filter(l => /E\d/.test(l)); ok(bE.length === 0, '正跑：d7360 的 E 组全绿（' + bE.length + ' 条红；C 属 -98）');
mut('us', "scopeJob(me,j,'submit');text(e.reqId,200,1);const key=specKey", "scopeJob(me,j);text(e.reqId,200,1);const key=specKey");
const m1 = run(); restore(); ok(m1.reds.some(l => /E4|差异|reportUnitDiff/.test(l)), 'M1 撤 reportUnitDiff 的「提」授权 → d7360 变红（' + m1.reds.length + ' 条）');
mut('us', "if(!unitOk(me,unit,'submit'))fail(NOPE);spec=text", "if(!unitOk(me,unit))fail(NOPE);spec=text");
const m2 = run(); restore(); ok(m2.reds.some(l => /E3|期初|proposeUnitOpening/.test(l)), 'M2 撤 proposeUnitOpening 的「提」授权 → d7360 变红（' + m2.reds.length + ' 条）');
console.log('d7285' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
