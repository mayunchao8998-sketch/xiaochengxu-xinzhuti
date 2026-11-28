// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7265 · 问1004-62 撤修反证：撤掉「业务经理提计划名字只记本人」，d7197 的失败数必须比正跑多
//   （d7197 正跑还有休假代办 4 项，属 -61，不在本号；本号只看多出来的）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const F = path.join(__dirname, '../cloudfunctions/api/index.js'), B = fs.readFileSync(F, 'utf8');
process.on('exit', () => fs.writeFileSync(F, B));
const A = "(px && px.salesManager) || (me.role === 'sales' ? String(me.name || '').slice(0, 20) : String(e.salesManager || '').trim().slice(0, 20)),";
const A0 = "(px && px.salesManager) || String(e.salesManager || '').trim().slice(0, 20) || (me.role === 'sales' ? String(me.name || '') : ''),";
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7197_q1016_no_proxy_nonadmin.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); const m = o.match(/未通过：(\d+) 项失败/); return m ? +m[1] : 0; };
console.log('\n【d7265】-62 撤修反证');
const base = run(); ok(true, '正跑：d7197 失败 ' + base + ' 项（休假代办，-61）');
ok(B.indexOf(A) >= 0, '锚点在');
fs.writeFileSync(F, B.replace(A, A0)); const mut = run(); fs.writeFileSync(F, B);
ok(mut > base, '撤修 → d7197 失败数必须变多（' + base + ' → ' + mut + '）');
console.log('d7265' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
