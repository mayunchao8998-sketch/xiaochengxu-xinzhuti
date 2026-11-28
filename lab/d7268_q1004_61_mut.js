// -*- coding: utf-8 -*-
'use strict';
// d7268 · 问1004-61 撤修反证：撤掉任一处修法，d7197 必须转红
//   M1 permtable 的 setAway 放回领导按单位｜M2 读代办时不再要求 byRole＝admin（旧的非运维代办记录又生效）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = path.join(__dirname, '../cloudfunctions/api/');
const F1 = R + 'permtable.js', F2 = R + 'index.js';
const B1 = fs.readFileSync(F1, 'utf8'), B2 = fs.readFileSync(F2, 'utf8');
const restore = () => { fs.writeFileSync(F1, B1); fs.writeFileSync(F2, B2); };
process.on('exit', restore);
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7197_q1016_no_proxy_nonadmin.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); const m = o.match(/未通过：(\d+) 项失败/); return m ? +m[1] : 0; };
console.log('\n【d7268】-61 撤修反证');
ok(run() === 0, '正跑：d7197 全绿');
const MUTS = [
  ['M1 领导又能设休假代办', F1, B1, "setAway: { admin: 'any', adminOnlyTargets:", "setAway: { admin: 'any', boss: 'unit', adminOnlyTargets:"],
  ['M2 存量非运维代办记录又生效', F2, B2, "return a.byRole === 'admin' || (!a.byRole && !!a.by && adm.indexOf(String(a.by)) >= 0);", "return true;"],
  ['M4 问1052-06 重名不拦：同名在职里有一个是运维就认', F2, B2, "return g.length > 0 && g.every(function (x) { return x.role === 'admin'; });", "return g.some(function (x) { return x.role === 'admin'; });"],
  ['M3 撤掉「按设置人判」：旧记录（无 byRole）一律不认', F2, B2, "|| (!a.byRole && !!a.by && adm.indexOf(String(a.by)) >= 0)", ""]
];
for (const [n, f, base, a, b] of MUTS) {
  if (base.indexOf(a) < 0) { ok(false, n + '：锚点没找到'); continue; }
  fs.writeFileSync(f, base.replace(a, b)); const m = run(); restore();
  ok(m > 0, n + ' → d7197 必须转红（' + m + ' 项失败）');
}
console.log('d7268' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
