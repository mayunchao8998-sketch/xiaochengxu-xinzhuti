// -*- coding: utf-8 -*-
// d5991 · 问677-集采② · 集采业务经理问进价（入库采购价）／入库批次：放行，只看集采本单位入库批次
//   口径：业务经理可看进价（入库采购价）；集采领导照贸易分公司领导（入库批次仍拒，不改）；库管不给价；三本账隔离不动
//   断言：①集采业务经理有批次、有成本价 3097、单号 JC-IN；②集采领导＝贸易分公司领导，同样被拒；③集采库管无价格列，物采照旧；
//         ④越单位反证：自营（ZY-IN／777 吨／3397）和本部（BB-IN／555 吨／3111）一个都没有，点名本部、全公司（unit 参数）也拿不到
//   反证：撤掉 tools2.js 的修法，本演练必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5991_q677_jc_inbound_cost.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', MY = '贸易分公司', TOP = '公司领导', TODAY = '2026-10-30';
const SP = 'Φ16×9000';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-10-02', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3200 }, { diameter: 25, category: '螺纹钢', mill: 3500 }] }];
  S.plans = [];
  S.orders = [
    { _id: 'z-in', code: 'ZY-IN', mode: 'in', date: '2026-10-02', orgUnit: TOP, items: [{ spec: 'Φ25×9000', weight: 777, settled: true, costPrice: 3397, costAmount: 777 * 3397 }] },
    { _id: 'b-in', code: 'BB-IN', mode: 'in', date: '2026-10-02', stockOwner: BU, orgUnit: BU, items: [{ spec: 'Φ32×9000', weight: 555, settled: true, costPrice: 3111, costAmount: 555 * 3111 }] },
    { _id: 'j-in', code: 'JC-IN', mode: 'in', date: '2026-10-02', stockOwner: JC, orgUnit: JC, items: [{ spec: SP, weight: 50, settled: true, costPrice: 3097, costAmount: 50 * 3097 }] }
  ];
}
const me = (role, u, e) => Object.assign({ _openid: 'o-' + role + u, role, status: 'active', orgUnit: u, name: 't' }, e || {});
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const ask = (w, a) => asst.answer(w, 'inboundBatches', a || {}, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message, table: [] }));
const dump = o => JSON.stringify([o.text, o.table, o.data]);
const LEAK = /ZY-IN|777|3,?397|Φ25|BB-IN|555|3,?111|Φ32/;
(async () => {
  seed();
  const js = me('sales', JC, { _openid: 'o-js' });
  for (const a of [{}, { spec: SP }, { spec: SP, n: 5 }, { q: '上批进价多少' }]) {
    const r = await ask(js, a);
    ok(!r.refused && /JC-IN/.test(dump(r)) && /3,?097/.test(dump(r)), '集采业务经理 ' + JSON.stringify(a) + '：有批次 JC-IN、进价 3097（实得「' + String(r.text).slice(0, 50) + '」）');
    ok(!LEAK.test(dump(r)), '集采业务经理 ' + JSON.stringify(a) + '：越单位反证，没有自营／本部独有串');
  }
  for (const u of [BU, '*', '自营', MY]) {
    const r = await ask(js, { unit: u, spec: SP });
    ok(!LEAK.test(dump(r)), '集采业务经理点名 unit=' + u + '：拿不到自营／本部批次和进价（实得「' + String(r.text).slice(0, 40) + '」）');
  }
  const rb = await ask(me('boss', JC)), rbm = await ask(me('boss', MY));
  ok(!rb.refused && /JC-IN/.test(dump(rb)) && !LEAK.test(dump(rb)), '问1093-01 集采领导：有自己账，给集采批次、不串别家（实得「' + String(rb.text).slice(0, 40) + '」）');
  ok(rbm.refused === true, '贸易分公司领导：自营无寄存账，仍拒（本项不扩，已报审核；实得「' + String(rbm.text).slice(0, 40) + '」）');
  const rk = await ask(me('keeper', JC), { spec: SP });
  ok(!rk.refused && /JC-IN/.test(dump(rk)) && !/成本价|3,?097/.test(dump(rk)), '集采库管：有批次、不给价格列（库管不看钱，不变）');
  const rp = await ask(me('purchase', JC), { spec: SP });
  ok(!rp.refused && /3,?097/.test(dump(rp)) && !LEAK.test(dump(rp)), '集采物采：照旧有批次有进价，无越单位');
  const bb = await ask(me('sales', BU, { _openid: 'o-bb' }), { spec: 'Φ32×9000' });
  ok(!bb.refused && !/JC-IN/.test(dump(bb)), '问1093-01 本部业务经理：有自己账，不拒、不串集采批次（实得「' + String(bb.text).slice(0, 40) + '」）');
  const my = await ask(me('sales', MY, { _openid: 'o-my' }), { spec: SP });
  ok(!my.refused && !LEAK.test(dump(my)) , '贸易分公司业务经理：行为不变（无集采、本部、自营独有串）');
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
  if (!isRevert) {
    const p = BASE.revertProof(['cloudfunctions/ai/tools2.js'], __filename);
    console.log((p.red ? '  ✅ ' : '  ❌ ') + '撤修反证：撤掉 tools2.js 修法后本演练变红（' + p.fails + ' 条断言红）');
    if (!p.red) bad++;
  }
  console.log(bad ? '❌ 总失败 ' + bad : '✅ 全部通过（含撤修反证）');
  process.exit(bad ? 1 : 0);
})();
