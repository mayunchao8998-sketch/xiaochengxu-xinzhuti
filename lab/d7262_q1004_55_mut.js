// -*- coding: utf-8 -*-
'use strict';
// d7262 · 问1004-55 撤修反证：撤掉任一处修法，d7191（库管入库）必须转红
//   M1 撤 verifyOrder 账本闸｜M2 撤 unitstock 贸易库管不读集采闸
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const F1 = path.join(ROOT, 'cloudfunctions/api/index.js'), F2 = path.join(ROOT, 'cloudfunctions/api/unitstock.js');
const B1 = fs.readFileSync(F1, 'utf8'), B2 = fs.readFileSync(F2, 'utf8');
const restore = () => { fs.writeFileSync(F1, B1); fs.writeFileSync(F2, B2); };
process.on('exit', restore);
const MUTS = [
  ['M1 撤 verifyOrder 账本闸', F1, B1, "if (keeperBookDenied(me, order, true)) return fail(NOPE_MSG);   // 问1004-55", "// "],
  ['M2 撤 unitstock 贸易库管不读集采', F2, B2, "if(me.orgUnit==='贸易分公司'&&u==='集采分公司'&&!((me.unitStockSubmitUnits||[]).indexOf(u)>=0||(purpose!=='submit'&&(me.unitStockReadUnits||[]).indexOf(u)>=0)))return false;", ""],
  ['M3 账本闸不认寄存授权（keeperBookDenied，o-kg 集采格会被拒）', F1, B1, "&& !((me.unitStockSubmitUnits || []).indexOf(so) >= 0 || (!write && (me.unitStockReadUnits || []).indexOf(so) >= 0))", ""],
  ['M4 unitstock 不认寄存授权（o-kg 读集采单会被拒）', F2, B2, "&&!((me.unitStockSubmitUnits||[]).indexOf(u)>=0||(purpose!=='submit'&&(me.unitStockReadUnits||[]).indexOf(u)>=0))", ""],
  ['M5 写口闸也认「读」授权（读授权被放大成写权限，d7267 必须转红）', F1, B1, "(!write && (me.unitStockReadUnits || []).indexOf(so) >= 0)", "((me.unitStockReadUnits || []).indexOf(so) >= 0)", 'd7267_q1004_55_readonly_grant.js']
];
let pass = 0, failN = 0;
const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = (f) => { const r = cp.spawnSync('node', [path.join(__dirname, f || 'd7191_q1014_keeper_inbound.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); return (r.stdout || '') + (r.stderr || ''); };
console.log('\n【d7262】-55 撤修反证');
ok(/d7191 全部通过/.test(run()), '正跑：d7191 全部通过');
for (const [n, f, base, a, b, drill] of MUTS) {
  if (base.indexOf(a) < 0) { ok(false, n + '：锚点没找到'); continue; }
  fs.writeFileSync(f, base.replace(a, b)); const o = run(drill); restore();
  const tg = drill ? 'd7267' : 'd7191';
  ok(new RegExp(tg + ' 未通过').test(o), n + ' → ' + tg + ' 必须转红（' + ((o.match(new RegExp(tg + ' 未通过：\\d+ 项失败')) || ['未转红'])[0]) + '）');
}
console.log('d7262' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
