// -*- coding: utf-8 -*-
'use strict';
// d7400 问1052-05（审核裁，高）：服务端 api/index.js 问1014 闸——新建入库不带 stockOwner（undefined/null）一律拒；
// pages/add 与 pages/add-tool 自营入库原来传 undefined，被这道闸拒。修法只改前端：入库自营显式传 ''。
// 做法：把两页 stockOwner 那行表达式和服务端闸那行条件原样抽出来在沙箱里算（不是只比文字）。
// 反证：把前端改回 undefined → 自营入库被闸拒，本演练必须红；服务端闸本身一字不放宽（不带 stockOwner 仍拒）。只许加严。
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(R, f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };
const api = rd('cloudfunctions/api/index.js');
const gl = /\n\s*if \((mode === 'in' && !hold && \(o\.stockOwner === undefined \|\| o\.stockOwner === null\))\) return fail\(newFront\(e\) \? '请先选货主账本' : UPDATE_MSG\);/.exec(api);
ok(!!gl, '服务端问1014 闸原样在：入库不带 stockOwner（undefined/null）即拒');
const gateRejects = o => !!vm.runInNewContext(gl ? gl[1] : 'true', { mode: 'in', hold: false, o });
const lineOf = src => { const m = /\n\s*stockOwner: (\(d\.mode === 'in'[^\n]*?),\s*\/\/[^\n]*\n/.exec(src); return m ? m[1] : null; };
const owners = [{ name: '' }, { name: '集采分公司' }];
const evalOwner = (expr, mode, idx, outMode) => vm.runInNewContext('(' + expr + ')', { d: { mode, owners, ownerIdx: idx, outMode: outMode || 'none' } });   // 问1089-14：出库分段／文字态也带所选单位，none 态不带
function judge(src) {
  const ex = lineOf(src); if (!ex) return null;
  const self = { mode: 'in', stockOwner: evalOwner(ex, 'in', 0) }, unit = { mode: 'in', stockOwner: evalOwner(ex, 'in', 1) };
  return { ex, selfVal: self.stockOwner, selfPass: !gateRejects(self), unitVal: unit.stockOwner, unitPass: !gateRejects(unit), outVal: evalOwner(ex, 'out', 0), outSeg: evalOwner(ex, 'out', 1, 'seg') };
}
['miniprogram/pages/add/index.js', 'miniprogram/pages/add-tool/logic.js'].forEach(f => {
  const src = rd(f), j = judge(src);
  ok(!!j, f + '：抽到入库载荷 stockOwner 那行');
  if (!j) return;
  ok(j.selfVal === '' && j.selfPass, f + '：自营入库显式传 \'\'，能过问1014 闸（' + JSON.stringify(j.selfVal) + '）');
  ok(j.unitVal === '集采分公司' && j.unitPass, f + '：寄存单位入库照传单位名，能过闸');
  ok(j.outVal === undefined, f + '：出库 none 态不带 stockOwner（照旧）');
  ok(j.outSeg === '集采分公司', f + '：出库分段态带所选单位（问1089-14）');
  // 反证：改回 undefined → 自营入库被闸拒
  const mut = src.replace("d.owners[d.ownerIdx].name : '')", 'd.owners[d.ownerIdx].name : undefined)');
  const jm = mut !== src && judge(mut);
  ok(!!jm && jm.selfVal === undefined && !jm.selfPass, f + '：反证——改回 undefined，自营入库被闸拒 → 本演练会红');
});
// 服务端闸一字不放宽：不带 stockOwner、null 仍拒；'' 放行进自营
ok(gateRejects({}) && gateRejects({ stockOwner: null }), '服务端：不带 stockOwner、传 null 仍拒');
ok(!gateRejects({ stockOwner: '' }), '服务端：stockOwner 为 \'\' 走自营、能过闸');
const wo = /const wantOwner = String\(o\.stockOwner === undefined \|\| o\.stockOwner === null \? '' : o\.stockOwner\)\.trim\(\);/.test(api);
ok(wo, '服务端：\'\' 落 wantOwner 为空＝自营（原口径未变）');
// 手工录入（manualin-sheet）：自营落「贸易分公司」名，服务端三选一 MANUAL_OWNERS 不许空，故不改 ''
const mi = rd('miniprogram/pages/add-tool/sheets/manualin-sheet/mi.js');
ok(/stockOwner: f\.owner,/.test(mi) && /\{ label: '贸易分公司', owner: '贸易分公司' \}/.test(mi) && /const MANUAL_SELF = '贸易分公司';/.test(api), '手工录入：自营传「贸易分公司」，服务端 MANUAL_SELF 认它落自营（不是 \'\'，照旧）');
console.log(bad ? '❌ d7400 有 ' + bad + ' 处不对' : '✅ d7400 全过：自营入库显式传 \'\' 能过闸、不带 stockOwner 仍拒');
process.exit(bad ? 1 : 0);
