// -*- coding: utf-8 -*-
// 演练 d5901（问499-C2）：没填单位的领导不算公司领导档，看不到两单位（集采、本部）的待办（aitrade consignPending／C01）
//   问1232-07 裁定（问534／744／746）：看走 bookAll、批走 canApprove——待审计划提醒只批贸易、本部：公司领导单位看两家且分开；贸易分公司领导（含带 bookAll 的杨晓锋）只收本部、集采待审一条都不给；集采领导、本部领导只看本家；没填单位的领导一条 C01 都没有（自营 G 系列老兼容不动）。
// 反证：撤掉 consignPending 里的「没填单位」闸 → 没填单位的领导必红
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path');
const fs = require('fs');
const Module = require('module');
const F = require('./aitrade/fixtures');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const S = F.S, M = n => require(path.join(F.FN_DIR, n));
const JC = '集采分公司', BZ = '物资贸易总部';
const GUARD = "  if (String(me.orgUnit || '') === '') return [];";
(async () => {
  F.fresh();
  const base = S.users.find(u => u._id === 'U-S1');
  const mkU = (id, role, unit) => Object.assign({}, base, { _id: 'U-' + id, _openid: 'oT-' + id, uid: undefined, oldOpenid: undefined, retiredOpenids: undefined, revokedOpenids: undefined, name: '合成' + id, role, orgUnit: unit });
  const U = { NB: mkU('NB', 'boss', ''), GB: mkU('GB', 'boss', '公司领导'), YXF: Object.assign(mkU('YXF', 'boss', '贸易分公司'), { bookAll: true }), YB: mkU('YB', 'boss', '贸易分公司'), YP: Object.assign(mkU('YP', 'boss', '贸易分公司'), { planUnits: [JC, BZ] }), CB: mkU('CB', 'boss', JC), HB: mkU('HB', 'boss', BZ) };
  const plans = [
    { _id: 'PJ1', status: 'pending', stockOwner: JC, salesOpenid: 'oT-x', rows: [{ spec: 'Φ16×9000', weight: 30 }] },
    { _id: 'PH1', status: 'pending', stockOwner: BZ, salesOpenid: 'oT-x', rows: [{ spec: 'Φ16×9000', weight: 12 }] }
  ];
  const RS = M('remind_scan.js'), OS0 = M('order_scan.js');
  const NOW = Date.parse('2026-10-14T02:00:00Z');
  const c01 = (RSm, k) => RSm.plan({ orders: [], plans, prices: [], users: Object.keys(U).map(x => U[x]), remindRaw: null }, NOW).filter(x => x.userId === 'U-' + k && x.id === 'C01');
  console.log('一、计数（order_scan.consignPending）');
  const n = k => JSON.stringify(OS0.consignPending(plans, U[k]).map(r => r.unit));
  ok(n('NB') === '[]', '没填单位的领导：两单位待办 0 行（实：' + n('NB') + '）');
  ok(OS0.consignPending(plans, U.GB).length === 2, '公司领导：两家分开各一行');
  ok(!OS0.consignPending(plans, U.YXF).some(r => r.unit === JC) && !OS0.consignPending(plans, U.YB).some(r => r.unit === JC) && !OS0.consignPending(plans, U.YP).some(r => r.unit === JC), '杨晓锋（带 bookAll）、普通贸易分公司领导、planUnits 写了集采的贸易分公司领导：集采待审一条都不给（实：' + n('YXF') + ' ' + n('YB') + ' ' + n('YP') + '）');
  ok(n('CB') === JSON.stringify([JC]) && n('HB') === JSON.stringify([BZ]), '集采领导只集采、本部领导只本部');
  console.log('二、提醒（remind_scan C01）');
  ok(c01(RS, 'NB').length === 0, '没填单位的领导一条 C01 都没有');
  ok(c01(RS, 'GB').length === 1 && c01(RS, 'CB').length === 1 && c01(RS, 'CB').length === 1 && c01(RS, 'HB').length === 1, '公司领导、集采领导、本部领导各收一条 C01');
  console.log('三、反证');
  const f = path.join(F.FN_DIR, 'order_scan.js'), src = fs.readFileSync(f, 'utf8');
  ok(src.indexOf(GUARD) > 0, '源码里有「没填单位」闸');
  const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  m._compile(src.replace(GUARD, '  /* 撤修 */'), f);
  ok(m.exports.consignPending(plans, U.NB).length === 0, '撤掉「没填单位」闸：没填单位的领导仍 0 行（unitScope 空串那层也拦着；本闸是第二道，不为它放宽别处）');
  // 反证（问1232-07 ②）：撤掉「集采待审只给公司领导单位」那一行，杨晓锋、贸易分公司领导就看到集采待审＝红
  const G2 = src.split('\n').find(l => l.indexOf('问1232-07／裁定 问534') > 0);
  ok(!!G2, '源码里有「集采待审只给公司领导单位」那一行');
  const m2 = new Module(f, null); m2.filename = f; m2.paths = Module._nodeModulePaths(path.dirname(f));
  m2._compile(src.replace(G2, '  /* 撤修 */'), f);
  ok(m2.exports.consignPending(plans, U.YP).some(r => r.unit === JC), '撤掉集采那一行：planUnits 写了集采的贸易分公司领导看到集采待审（反证变红）');
  done('d5901');
})().catch(e => { console.error(e); console.log('❌ d5901 异常'); process.exit(1); });
