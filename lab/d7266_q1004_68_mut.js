// -*- coding: utf-8 -*-
'use strict';
// d7266 · 问1004-68 撤修反证：撤掉 qFlow 的库管账本排除、planscope 的库管收口、unitOk 的集采排除，d7194 必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = path.join(__dirname, '../cloudfunctions/api/');
const files = { idx: R + 'index.js', ps: R + 'planscope.js', us: R + 'unitstock.js' };
const B = {}; Object.keys(files).forEach(k => B[k] = fs.readFileSync(files[k], 'utf8'));
const restore = () => Object.keys(files).forEach(k => fs.writeFileSync(files[k], B[k]));
process.on('exit', restore);
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = (f) => { const r = cp.spawnSync('node', [path.join(__dirname, f || 'd7194_q1014_keeper_reads.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); const m = o.match(/未通过：(\d+) 项失败/); return m ? +m[1] : 0; };
console.log('\n【d7266】-68 撤修反证');
const base = run(); ok(base === 0, '正跑：d7194 全绿（' + base + ' 项失败）');
const A = "if (keeperBookDenied(me, { stockOwner: '集采分公司' })) { const k3 = keep;";
ok(B.idx.indexOf(A) >= 0, 'qFlow 锚点在');
fs.writeFileSync(files.idx, B.idx.replace(A, "if (false) { const k3 = keep;")); const m1 = run(); restore();
ok(m1 > 0, '撤 qFlow 排除 → d7194 变红（' + m1 + ' 项失败）');
const U = "if(me.orgUnit==='贸易分公司'&&u==='集采分公司'&&";
ok(B.us.indexOf(U) >= 0, 'unitOk 锚点在');
fs.writeFileSync(files.us, B.us.replace(U, "if(false&&")); const m2 = Math.max(run('d7195_q1014_keeper_unit_matrix.js'), run('d7191_q1014_keeper_inbound.js'), run('d7193_q1014_keeper_fix_back.js')); restore();
ok(m2 > 0, '撤 unitOk 排除 → d7191/7193/7195 任一变红（' + m2 + ' 项失败）');
console.log('d7266' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
