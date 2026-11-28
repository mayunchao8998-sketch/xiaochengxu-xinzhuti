// -*- coding: utf-8 -*-
// d5994 · 问677-集采⑤／问1298-03 · 集采分公司、本部领导问额度：放行，只答本账（额度读 CONFIG#<单位>，已用按本账入库算；不套自营 480 万、不出合计），带不出自营和另一家的额度／已用数
//   问1298-03：原「寄存货不占预付额度、已用写死 0」两条固定文案已取代（问1201 去掉了该口径，三家各按本账占用）；断言只更严：额度、已用必须等于本账的数，别账的数一个都不许出现
//   旁证：本部领导、集采业务员／物采／库管仍拒（d5992 钉着）；fundSeeOk 本身不放集采（日报资金环等读自营账的地方不受影响）
//   越单位反证：config 额度 480 万、自营已用单 777 吨；集采领导的回答里不能有 480／777／自营已用数
//   反证：①撤掉 consignBossOk 分支（回到拒绝）→ 红；②分支改成读 config 额度（模拟带出自营额度）→ 红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5994_q677_jc_boss_credit.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
const FG = require(path.join(R, 'cloudfunctions/ai/fundgate.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', TOP = '公司领导', TR = '贸易分公司', TODAY = '2026-10-30';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-10-02', spread: 103, items: [{ diameter: 25, category: '螺纹钢', mill: 3500 }] }];
  S.plans = [];
  S.orders = [
    { _id: 'z-in', code: 'ZY-IN', mode: 'in', date: '2026-10-02', orgUnit: TOP, items: [{ spec: 'Φ25×9000', weight: 777, settled: true, costPrice: 3397, costAmount: 777 * 3397 }] },
    { _id: 'z-out', code: 'ZY-OUT', mode: 'out', date: '2026-10-05', orgUnit: TOP, party: '自营客户', items: [{ spec: 'Φ25×9000', weight: 100, salePrice: 3600 }] }
  ];
  S.config = [{ _id: 'cfg', fundLimit: 4800000 }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 4800000 }, { _id: 'CONFIG#' + JC, fundLimit: 2000000 }, { _id: 'CONFIG#' + BU, fundLimit: 3000000 }];   // 问1298-03：三本账各一份
  S.orders.push({ _id: 'jc-in', code: 'JC-IN', mode: 'in', date: '2026-10-03', stockOwner: JC, orgUnit: JC, items: [{ spec: 'Φ25×9000', weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] },
    { _id: 'bu-in', code: 'BU-IN', mode: 'in', date: '2026-10-03', stockOwner: BU, orgUnit: BU, items: [{ spec: 'Φ25×9000', weight: 20, settled: true, costPrice: 3100, costAmount: 62000 }] });   // 集采已用 3.000 万、本部 6.200 万
}
const me = (role, u, e) => Object.assign({ _openid: 'o-' + role + u, role, status: 'active', orgUnit: u, name: 't' }, e || {});
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const dump = o => JSON.stringify([o.text, o.table, o.data, o.cash]);
(async () => {
  seed();
  ok(FG.consignBossOk(me('boss', JC)) === true, '判据：集采领导 consignBossOk 为真');
  ok(FG.consignBossOk(me('boss', BU)) === true, '判据（问1297-06 A11）：本部领导 consignBossOk 为真，与集采同一套');
  ok([me('boss', TR), me('boss', TOP), me('sales', JC), me('purchase', JC), me('keeper', JC), me('boss', ''), me('admin', JC), null].every(m => FG.consignBossOk(m) === false), '判据：本部领导、自营／公司领导、集采非领导岗、空单位、运维、空人都不过');
  ok(FG.fundSeeOk(me('boss', JC)) === false, 'fundSeeOk 本身不放集采领导（日报资金环、api 同口径处不受影响）');
  const FOREIGN = /480|4,?800,?000|777|3,?397|263\.9|2,?639/;   // 自营的额度、已用
  for (const a of [{}, { amountWan: 50 }]) {
    const w = me('boss', JC);
    const r = await asst.answer(w, 'credit', a, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message }));
    ok(r.refused !== true && /集采预付额度 200\.000 万元，已用 3\.000 万元/.test(r.text || ''), '集采领导问额度 ' + JSON.stringify(a) + '：答集采本账额度 200 万、已用 3 万（实得「' + String(r.text).slice(0, 60) + '」）');
    ok(!FOREIGN.test(dump(r)) && !/300\.000|6\.200/.test(dump(r)), '越账：回答里没有自营额度 480／已用 263.9、没有本部的 300／6.2');
    ok(r.cash && r.cash.limit === 2000000 && r.cash.used === 30000, '数格取集采本账（额度 ' + (r.cash && r.cash.limit) + '、已用 ' + (r.cash && r.cash.used) + '）');
  }
  { const w = me('boss', BU);
    const r = await asst.answer(w, 'credit', {}, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message }));
    ok(r.refused !== true && /本部预付额度 300\.000 万元，已用 6\.200 万元/.test(r.text || '') && !FOREIGN.test(dump(r)) && !/集采|200\.000|3\.000/.test(dump(r)), '本部领导问额度（问1297-06 A11）：答本部本账 300 万、已用 6.2 万，带不出自营、集采的数（实得「' + String(r.text).slice(0, 60) + '」）'); }
  { const w = me('boss', JC); const jcDoc = S.millstock.splice(1, 1)[0];   // 集采没配过额度：0，不套自营期初 480 万
    const r = await asst.answer(w, 'credit', {}, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message }));
    ok(/集采预付额度 0\.000 万元/.test(r.text || '') && !FOREIGN.test(dump(r)), '集采没配过额度：额度 0，不套自营 480 万（实得「' + String(r.text).slice(0, 40) + '」）');
    S.millstock.splice(1, 0, jcDoc); }
  { const w = Object.assign(me('admin', ''), { _lv: BU });   // 运维点名本部：读本部本账
    const r = await asst.answer(w, 'credit', {}, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message }));
    ok(/本部预付额度 300\.000 万元，已用 6\.200 万元/.test(r.text || '') && !FOREIGN.test(dump(r)), '运维点名本部：读本部账（实得「' + String(r.text).slice(0, 40) + '」）'); }
  { const w = me('admin', '');   // 运维不点名＝自营，不被寄存账影响
    const r = await asst.answer(w, 'credit', {}, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message }));
    ok(/公司预付额度 480\.000 万元/.test(r.text || '') && !/200\.000|300\.000/.test(dump(r)), '运维默认＝自营额度 480，不出集采、本部的数（实得「' + String(r.text).slice(0, 40) + '」）'); }
  for (const role of ['sales', 'purchase', 'keeper']) {
    const w = me(role, JC);
    const r = await asst.answer(w, 'credit', {}, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message }));
    if (role === 'sales') ok(!r.refused && /集采预付额度 200\.000 万元，已用 3\.000 万元/.test(dump(r)) && !FOREIGN.test(dump(r)), '集采业务经理（问736／问737 不分单位）问额度：不拒答，答本账数，不带自营额度和库存');
    else ok(r.refused === true && !FOREIGN.test(dump(r)) && !/200\.000/.test(dump(r)), '集采' + role + ' 问额度：仍拒');
  }
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
  if (!isRevert) {
    const p1 = BASE.patchProof([{ file: 'cloudfunctions/ai/fundgate.js', from: "OU.isConsignUnit(String(me.orgUnit || ''));", to: "false;" }], __filename);
    console.log((p1.red ? '  ✅ ' : '  ❌ ') + '撤修反证①：撤掉集采领导放行后本演练变红（' + p1.fails + ' 条断言红）'); if (!p1.red) bad++;
    const p2 = BASE.patchProof([{ file: 'cloudfunctions/ai/assistant.js', from: "const cfg = await data.config(bk);", to: "const cfg = await data.config();" }], __filename);
    console.log((p2.red ? '  ✅ ' : '  ❌ ') + '越账反证②：额度改读自营 CONFIG（不按账）后本演练变红（' + p2.fails + ' 条断言红）'); if (!p2.red) bad++;
    const p3 = BASE.patchProof([{ file: 'cloudfunctions/ai/data.js', from: "cfg.fundLimit === undefined) return 0;", to: "cfg.fundLimit === undefined) return 4800000;" }], __filename);
    console.log((p3.red ? '  ✅ ' : '  ❌ ') + '没配额度反证③：寄存账没配额度改回套自营期初 480 万后本演练变红（' + p3.fails + ' 条断言红）'); if (!p3.red) bad++;
  }
  console.log(bad ? '❌ 总失败 ' + bad : '✅ 全部通过（含撤修反证）');
  process.exit(bad ? 1 : 0);
})();
