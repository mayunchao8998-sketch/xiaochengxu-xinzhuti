// -*- coding: utf-8 -*-
'use strict';
// d7264 · 问1004-59 撤修反证：把 ledOwnerQ 改回库管、运维看三家合计，d7194 第五节「台账同规格没有把三家合成一个数」必须出红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const FU = path.join(__dirname, '../cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FU, 'utf8');
const restore = () => fs.writeFileSync(FU, BAK);
process.on('exit', restore);
const A = "return _.or([{ stockOwner: _.exists(false) }, { stockOwner: _.in(['', null]) }]); }   // 问1004-59";
let pass = 0, failN = 0;
const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7194_q1014_keeper_reads.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); return (r.stdout || '') + (r.stderr || ''); };
const bad = o => o.split('\n').filter(l => /❌.*台账同规格没有把三家合成一个数/.test(l)).length;
console.log('\n【d7264】-59 撤修反证');
ok(BAK.indexOf(A) >= 0, '锚点在');
ok(bad(run()) === 0, '正跑：台账同规格没有把三家合成一个数 0 红');
fs.writeFileSync(FU, BAK.replace(A, "if (me && (me.role === 'keeper' || me.role === 'admin')) return { voided: _.neq(true) }; " + A)); const o = run(); restore();
ok(bad(o) >= 1, '撤掉后 → 出红（' + bad(o) + ' 条）');
console.log('d7264' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
