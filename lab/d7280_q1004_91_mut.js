// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7280 · 问1004-91 撤修反证：d7356 的 F／B／E 组（集采、本部领导试结出本家数）正跑全绿；
//   M1 撤 api 放行（只剩 fundSeeOk）→ api 的 F／B／E 变红；M2 撤 AI 放行（回到 unitBoss 直拒）→ AI 的 F 变红；M3 撤 api 本家取数（走自营过滤）→ 红。改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const FILES = { api: path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), ai: path.join(__dirname, '..', 'cloudfunctions', 'ai', 'finnum.js') };
const ORIG = {}; Object.keys(FILES).forEach(k => { ORIG[k] = fs.readFileSync(FILES[k], 'utf8'); });
const restore = () => { Object.keys(FILES).forEach(k => { try { fs.writeFileSync(FILES[k], ORIG[k]); } catch (e) {} }); };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7356_q1004_monthtrial_book_red.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = String(r.stdout || '') + String(r.stderr || ''); return { reds: o.split('\n').filter(l => /^\s*✗/.test(l)), out: o }; };
const mut = (k, from, to) => { if (ORIG[k].split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(FILES[k], ORIG[k].replace(from, to)); };
console.log('\n【d7280】-91 撤修反证（改 api、ai/finnum，跑完还原）');
const b = run(); ok(b.reds.length === 0 && /全部通过/.test(b.out), '正跑：d7356 全绿（' + b.reds.length + ' 红）');
mut('api', "if (!fundSeeOk(me) && !bkUnit) return fail(NOPE_MSG);", "if (!fundSeeOk(me)) return fail(NOPE_MSG);");
const m1 = run(); restore(); ok(m1.reds.some(l => /F 集采领导 api/.test(l)) && m1.reds.some(l => /E 三家各试/.test(l)), 'M1 撤 api 放行 → F、E 变红（' + m1.reds.length + ' 红）');
mut('ai', "if (H.unitBoss(me) && !bkUnit) return REFUSE();", "if (H.unitBoss(me)) return REFUSE();");
const m2 = run(); restore(); ok(m2.reds.some(l => /F AI 集采领导/.test(l)), 'M2 撤 AI 放行 → AI 的 F 变红（' + m2.reds.length + ' 红）');
mut('api', "allO.filter(function (o) { return String(o.stockOwner || '') === bkUnit; })", "allO.filter(selfOwned)");
const m3 = run(); restore(); ok(m3.reds.length > 0, 'M3 撤 api 本家取数（走自营过滤）→ 变红（' + m3.reds.length + ' 红）');
console.log('d7280' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
