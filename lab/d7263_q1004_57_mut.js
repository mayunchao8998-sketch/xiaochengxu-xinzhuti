// -*- coding: utf-8 -*-
'use strict';
// d7263 · 问1004-57 撤修反证：撤掉 qOwnerStock 给库管按账补行，d7194 第六节「寄存货汇总按账出行」必须出红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const FU = path.join(__dirname, '../cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FU, 'utf8');
const restore = () => fs.writeFileSync(FU, BAK);
process.on('exit', restore);
const A = "if (bookCanOf(me) || me.role === 'keeper') BOOK_UNITS";
let pass = 0, failN = 0;
const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7194_q1014_keeper_reads.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); return (r.stdout || '') + (r.stderr || ''); };
const bad = o => o.split('\n').filter(l => /❌.*寄存货汇总按账出行/.test(l)).length;
console.log('\n【d7263】-57 撤修反证');
ok(BAK.indexOf(A) >= 0, '锚点在');
ok(bad(run()) === 0, '正跑：寄存货汇总按账出行 0 红');
fs.writeFileSync(FU, BAK.replace(A, "if (bookCanOf(me)) BOOK_UNITS")); const o = run(); restore();
ok(bad(o) >= 1, '撤掉后 → 出红（' + bad(o) + ' 条）');
console.log('d7263' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
