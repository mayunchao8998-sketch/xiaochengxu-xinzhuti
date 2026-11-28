// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7277 · 问1004-77/-78 撤修反证：撤掉亏损闸对集采／本部单的放行（M1）、撤掉本单位领导的确认权（M2），d7305 的亏损分支必须变红
//   改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), ORIG = fs.readFileSync(SRC, 'utf8');
const restore = () => { try { fs.writeFileSync(SRC, ORIG); } catch (e) {} };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7305_q1004_wu_coil_scale_loss.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); const reds = o.split('\n').filter(l => /❌/.test(l)); return { reds }; };
const mut = (from, to) => { if (ORIG.split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(SRC, ORIG.replace(from, to)); };
console.log('\n【d7277】-77/-78 撤修反证（改 index.js，跑完还原）');
const hitA = r => r.reds.filter(l => /集采·亏损|本部·亏损/.test(l)).length, hitB = r => r.reds.filter(l => /自营·亏损/.test(l)).length;
const b = run(); ok(b.reds.length === 0, '正跑：d7305 全绿（' + b.reds.length + ' 条红）');
mut("  if (order.stockOwner && !OU.isConsignUnit(String(order.stockOwner))) return null;", "  if (order.stockOwner) return null;");
const m1 = run(); restore(); ok(hitA(m1) >= 6, 'M1 集采／本部单又不进亏损闸 → 集采·本部亏损①②③变红（' + hitA(m1) + ' 条，应 ≥6）');
mut("return !!sc && sc !== OD.EMPTY_SCOPE && (sc === '贸易分公司' || OU.isConsignUnit(sc)); }", "return false; }");
const m2 = run(); restore(); ok(hitB(m2) >= 2, 'M2 本单位领导不能确认／退回 → 自营·亏损①③变红（' + hitB(m2) + ' 条，应 ≥2）');
console.log('d7277' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
