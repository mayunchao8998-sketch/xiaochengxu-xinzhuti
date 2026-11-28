// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7287 · 问1004-100 撤修反证：d7363 正跑全绿；撤掉库管类、物采类提醒收件人分账 → d7363 变红。改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const FILES = { set: path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js') };
const ORIG = {}; Object.keys(FILES).forEach(k => { ORIG[k] = fs.readFileSync(FILES[k], 'utf8'); });
const restore = () => { Object.keys(FILES).forEach(k => { try { fs.writeFileSync(FILES[k], ORIG[k]); } catch (e) {} }); };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7363_q1004_39_send_points_red.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = String(r.stdout || '') + String(r.stderr || ''); return { reds: o.split('\n').filter(l => /^\s*✗/.test(l)), out: o }; };
const mut = (k, from, to) => { if (ORIG[k].split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(FILES[k], ORIG[k].replace(from, to)); };
console.log('\n【d7287】-100 撤修反证（改 api/index.js，跑完还原）');
const b = run(); ok(b.reds.length === 0, '正跑：d7363 全绿（' + b.reds.length + ' 条红）');
mut('set', "kind === 'custstock' ? await keeperAudienceFor({}) : await keeperAudienceFor(doc);", "await keeperAudience();");
const m1 = run(); restore(); ok(m1.reds.some(l => /odAudience\(keeper\)/.test(l)), 'M1 撤超时提醒库管分账 → d7363 变红（' + m1.reds.length + ' 条）');
mut('set', "if (doc) return await keeperAudienceFor(doc);", "if (false) return await keeperAudienceFor(doc);");
const m2 = run(); restore(); ok(m2.reds.some(l => /keeperAudience/.test(l)), 'M2 撤 keeperAudience 带单据分账 → d7363 变红（' + m2.reds.length + ' 条）');
mut('set', "return (await activeUsersOfRole('purchase')).filter(function (u) { const pu = String(u.orgUnit || ''); return OU.isConsignUnit(pu) ? pu === bu : !bu; });", "return await activeUsersOfRole('purchase');");
const m3 = run(); restore(); ok(m3.reds.some(l => /purchase/.test(l)), 'M3 撤物采待结算超时分账 → d7363 变红（' + m3.reds.length + ' 条）');
console.log('d7287' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
