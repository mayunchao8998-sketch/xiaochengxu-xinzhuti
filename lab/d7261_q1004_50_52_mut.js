// -*- coding: utf-8 -*-
'use strict';
// d7261 · 问1004-50／-51／-52 撤修反证：撤掉任一处修法，d7195（库管单位矩阵）必须转红
//   M1 撤共用库管豁免资料闸（-50）｜M2 撤库管手录入按账本闸放行（-51）｜M3 撤库管看板切账（-51）｜M4 撤库管读按账本闸（-52）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const FU = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FU, 'utf8');
const restore = () => fs.writeFileSync(FU, BAK);
process.on('exit', restore);
const MUTS = [
  ['M1 撤共用库管豁免资料闸', "|| sharedKeeper(u)) return false;", ") return false;"],
  ['M2 撤手录入账本闸放行', "|| (manualIn && me.role === 'keeper' && BOOK_UNITS.indexOf(wantOwner) >= 0 && !keeperBookDenied(me, { stockOwner: wantOwner }))) { inOwner = wantOwner; }", ") { inOwner = wantOwner; }"],
  ['M3 撤看板切账', "if (me.role === 'keeper') return keeperBookDenied(me, { stockOwner: b }) ? me : Object.assign({}, me, { orgUnit: b, _bookView: true, _realRole: me.role, _realOrgUnit: me.orgUnit });", ""],   // 问1305-160：切账视图加了真实角色／单位两字段（问1300-05），锚点跟上
  ['M4 撤库管读账本闸', "if (me.role === 'keeper') return !keeperBookDenied(me, { stockOwner: o });", "if (me.role === 'keeper') return true;"]
];
let pass = 0, failN = 0;
const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7195_q1014_keeper_unit_matrix.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); return (r.stdout || '') + (r.stderr || ''); };
console.log('\n【d7261】-50／-51／-52 撤修反证');
ok(/d7195 全部通过/.test(run()), '正跑：d7195 全部通过');
for (const [n, a, b] of MUTS) {
  if (BAK.indexOf(a) < 0) { ok(false, n + '：锚点没找到'); continue; }
  fs.writeFileSync(FU, BAK.replace(a, b)); const o = run(); restore();
  ok(/d7195 未通过/.test(o), n + ' → d7195 必须转红（' + ((o.match(/d7195 未通过：\d+ 项失败/) || ['未转红'])[0]) + '）');
}
const line = 'd7261' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项');
console.log(line); process.exitCode = failN ? 1 : 0;
