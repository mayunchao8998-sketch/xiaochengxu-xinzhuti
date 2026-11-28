// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7503m · 问1081-07 式7 撤修反证：撤掉周报取本账（bookSources）／导出取本账谓词／页面引擎在库层取价，d7503 必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = path.join(__dirname, '../cloudfunctions/');
const files = { wr: R + 'api/weeklyreport.js', ex: R + 'export/index.js', kp: R + 'api/kpi.js' };
const B = {}; Object.keys(files).forEach(k => B[k] = fs.readFileSync(files[k], 'utf8'));
const restore = () => Object.keys(files).forEach(k => fs.writeFileSync(files[k], B[k]));
process.on('exit', restore);
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7503_q1081_07_four_places_books.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 120000, maxBuffer: 1 << 26 }); return { rc: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const mut = (k, a, b, label) => { ok(B[k].indexOf(a) >= 0, label + ' 锚点在'); fs.writeFileSync(files[k], B[k].replace(a, b)); const m = run(); restore(); ok(m.rc !== 0 && /不过/.test(m.out), label + ' → d7503 变红（' + (m.out.match(/不过 /g) || []).length + ' 项不过）'); };
console.log('\n【d7503m】问1081-07 式7 撤修反证');
const base = run(); ok(base.rc === 0, '正跑：d7503 全绿');
mut('wr', "if (!unit || !OU.isConsignUnit(unit) || !sources) return sources;", "return sources;", 'M1 周报取本账（bookSources 不再取账）');
mut('ex', "return csOwner ? !!o && o.stockOwner === csOwner : !(o && o.stockOwner);", "return !!o;", 'M2 导出取本账谓词（不再按账取）');
mut('wr', "quantityMilli = sum(quantityMilli, sum(q, -ov)); positiveMilli = sum(positiveMilli, q);", "quantityMilli = sum(quantityMilli, q); positiveMilli = sum(positiveMilli, q + 1);", 'M3 周报在库吨（正库存多算 1 毫吨）');
console.log('d7503m' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
