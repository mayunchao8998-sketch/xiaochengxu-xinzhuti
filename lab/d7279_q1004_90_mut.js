// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7279 · 问1004-90 撤修反证：d7358 里「公司领导（非 bookAll）…不得混三本账」两条正跑绿；撤掉未开票、已开票两处的本账过滤 → 各自变红。
//   改源码跑完立即还原（含异常、中断）。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const FILES = { api: path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), exp: path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js') };
const ORIG = {}; Object.keys(FILES).forEach(k => { ORIG[k] = fs.readFileSync(FILES[k], 'utf8'); });
const restore = () => { Object.keys(FILES).forEach(k => { try { fs.writeFileSync(FILES[k], ORIG[k]); } catch (e) {} }); };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7358_q1004_invoice_book_red.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = String(r.stdout || '') + String(r.stderr || ''); return { reds: o.split('\n').filter(l => /^\s*✗/.test(l)), out: o }; };
const mut = (k, from, to) => { if (ORIG[k].split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(FILES[k], ORIG[k].replace(from, to)); };
console.log('\n【d7279】-90 撤修反证（改 api、export，跑完还原）');
const hit = r => r.reds.filter(l => /公司领导（非 bookAll）/.test(l));
const b = run(); ok(hit(b).length === 0, '正跑：d7358 里公司领导混账两条全绿（' + hit(b).length + ' 条红；整份另有 -92／-94 的红，不在本号）');
mut('api', "return !invBookHidden(me, o) && bookRowOk(me, o); });   // 问1004-90；问1192-01", "return bookRowOk(me, o); });   // 问1004-90；问1192-01");   // 锚点随问1192-01 带 bookRowOk，只撤 invBookHidden 一段
const m1 = run(); restore(); ok(hit(m1).some(l => /qSaleUninvoiced/.test(l)), 'M1 撤掉未开票本账过滤 → qSaleUninvoiced 混三本账变红（' + hit(m1).length + ' 条）');
mut('api', ": PT.readOk(me, 'qSaleInvoiceDone', o)) && !invBookHidden(me, o) && bookRowOk(me, o); })", ": PT.readOk(me, 'qSaleInvoiceDone', o)) && bookRowOk(me, o); })");
const m2 = run(); restore(); ok(hit(m2).some(l => /qSaleInvoiceDone/.test(l)), 'M2 撤掉已开票本账过滤 → qSaleInvoiceDone 混三本账变红（' + hit(m2).length + ' 条）');
console.log('d7279' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
