'use strict';
// -*- coding: utf-8 -*-
// d7998c · 问1297-01 A9：用价对账（qBoot recon:1）集采、本部同山晋同一套，按所选账收窄、别账层＝0
//   反证：D7998C_MUT=0 把 recon:0 强置加回去→集采、本部拿不到 recon 必红；D7998C_MUT=1 撤集采、本部领导放行→必红（别账收窄由 stockLayers 的 bookOfMe 与 ownBook 双层把关，单撤一层不红，故不设单层反证；断言别账层＝0 照留）
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7998c_q1297_01_a9_recon_open.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');
const MUTS = [
  ['M0 强置 recon:0', "  // 问1297-01 A9：用价对账三家同一套", "  if (consignUnitOf(me)) { e = Object.assign({}, e, { recon: 0 }); }\n  // 问1297-01 A9：用价对账三家同一套"],
  ['M1 撤集采本部领导放行（回到只认 fundSeeOk）', "(fundSeeOk(me) || (me.role === 'boss' && !!consignUnitOf(me)))) {", "fundSeeOk(me)) {"]
];
const MI = process.env.D7998C_MUT === undefined ? -1 : Number(process.env.D7998C_MUT);
const rep = MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [];
const api = L.load('cloudfunctions/api/index.js', { replace: rep });
const SPEC = 'Φ16×12000', JC = '集采分公司', BB = '物资贸易总部';
const W = { S: 100, J: 200, B: 300 };
const tonsOf = r => ((r && r.recon && r.recon.rows) || []).reduce((a, x) => a + (Number(x.tons) || 0), 0);
(async () => {
  console.log('\n【d7998c】问1297-01 A9 用价对账三家同一套' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  seed(function (X) {
    X.orders = [];
    let i = 0;
    for (const u of [{ key: 'BB', unit: BB }, { key: 'JC', unit: JC }, { key: 'SJ', unit: C.IC }]) {
      const oid = 'FAKE_' + u.key + 'b';
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (80 + i++), role: u.key === 'SJ' ? 'admin' : 'boss', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: u.unit });
      C.ROLE_OF[oid] = u.key === 'SJ' ? 'admin' : 'boss'; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    for (const [k, owner] of [['S', ''], ['J', JC], ['B', BB]]) X.orders.push({ _id: 'IN-' + k, code: 'RK-' + k, mode: 'in', date: '2026-09-01', voided: false, verified: true, settleStatus: 'settled', stockOwner: owner, truck: 'FAKE_车' + k,
      items: [{ spec: SPEC, grade: 'HRB400E', weight: W[k], pieces: 100, settled: true, costPrice: 3000, costAmount: W[k] * 3000 }], totalWeight: W[k], totalCost: W[k] * 3000 });
  });
  const boot = async who => { as(who); return api.main({ action: 'qBoot', start: '', end: '', today: '2026-10-20', recon: 1 }); };
  for (const [who, nm, w] of [['FAKE_JCb', '集采', W.J], ['FAKE_BBb', '本部', W.B], ['FAKE_SJb', '山晋', W.S]]) {
    const r = await boot(who), d = r && r.data;
    ok(r && r.ok === true && d && d.recon && Array.isArray(d.recon.rows), nm + ' 领导 qBoot recon:1 回 recon（实际 ' + (d && d.recon ? '有' : '无') + '）');
    ok(d && d.recon && Math.abs(tonsOf(d) - w) < 0.001, nm + ' 用价对账只含本账 ' + w + ' 吨、别账层＝0（实际 ' + (d ? tonsOf(d) : '-') + '）');
  }
  C.finish('d7998c');
})().catch(e => { console.error(e); process.exit(2); });
