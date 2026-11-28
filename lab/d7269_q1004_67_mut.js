// -*- coding: utf-8 -*-
'use strict';
// d7269 · 问1004-67 撤修反证：占用不计（M4）、忽略闻喜库填数（M5）时，d7192 的新断言必须变红
const cp = require('child_process'), path = require('path');
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = (mut) => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7192_q1014_keeper_outbound.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1', D7192_MUT: mut ? String(mut) : '' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); return { o, n: (o.match(/❌/g) || []).length }; };
console.log('\n【d7269】-67 撤修反证');
const b = run(0); ok(b.n === 0, '正跑：d7192 全绿（' + b.n + ' 条红）');
const m4 = run(4); ok(m4.n > 0 && /批完|可用量/.test(m4.o.split('\n').filter(l => /❌/.test(l)).join('')), 'M4 占用不计 → 批完占用／可用量断言变红（' + m4.n + ' 条红）');
const m5 = run(5); ok(m5.n > 0 && /闻喜库填的数核减/.test(m5.o.split('\n').filter(l => /❌/.test(l)).join('')), 'M5 忽略闻喜填数 → 出库数＝填数断言变红（' + m5.n + ' 条红）');
console.log('d7269' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
