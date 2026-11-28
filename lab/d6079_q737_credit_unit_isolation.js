// -*- coding: utf-8 -*-
// d6079 · 问737 · 业务经理额度不分单位：各答本单位账，不跨账
//   用户令「所有金额对业务经理全部开放，不需要有限制」：自营各单位业务经理答自营账额度与已用；集采、本部业务经理各答本单位寄存账（有就给实数，没有就说「没有」），任何单位都不再拒答
//   隔离：集采业务经理只见集采账数、本部业务经理只见本部账数；二者都见不到自营额度 520、自营入库 777 吨和对方单位的数；库管、物采、客户仍拒
//   撤修反证：①额度判据按单位再卡一刀 ②寄存账不按本单位过滤（跨账） ③库管放开 → 各自必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6079_q737_credit_unit_isolation.js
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
const JC = '集采分公司', HQ = '物资贸易总部', TR = '贸易分公司', TODAY = '2026-10-30';
const item = (w, c) => ({ spec: 'Φ25×9000', weight: w, settled: true, costPrice: c, costAmount: w * c });
function seed(withConsign) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-10-02', spread: 103, items: [{ diameter: 25, category: '螺纹钢', mill: 3500 }] }];
  S.plans = [];
  S.orders = [{ _id: 'z-in', code: 'ZY-IN', mode: 'in', date: '2026-10-02', orgUnit: '公司领导', items: [item(777, 3397)] }];
  if (withConsign) S.orders.push(
    { _id: 'j-in', code: 'JC-IN', mode: 'in', date: '2026-10-03', orgUnit: JC, stockOwner: JC, items: [item(100, 3000)] },     // 集采本账入库 100 吨 × 3000 ＝ 30.000 万
    { _id: 'h-in', code: 'HQ-IN', mode: 'in', date: '2026-10-03', orgUnit: HQ, stockOwner: HQ, items: [item(200, 3100)] });    // 本部本账入库 200 吨 × 3100 ＝ 62.000 万
  S.millstock = [{ _id: 'CONFIG', fundBatches: [{ id: 'f1', date: '2026-10-05', amount: 5200000, kind: 'pay' }] }].concat(withConsign ? [{ _id: 'CONFIG#' + JC, fundLimit: 2000000 }, { _id: 'CONFIG#' + HQ, fundLimit: 3000000 }] : []);   // 问1298-03：寄存账各自的额度文档（集采 200 万、本部 300 万），没配就是 0   // 额度 520 万（专取不同于默认 520，防止默认值蒙混）
}
const me = (role, u, e) => Object.assign({ _openid: 'o-' + role + u, role, status: 'active', orgUnit: u, name: 't' }, e || {});
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const ask = async (w, a) => asst.answer(w, 'credit', a || {}, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message }));
const dump = o => JSON.stringify([o.text, o.table, o.data, o.cash]);
(async () => {
  // 1 集采业务经理：本账有记录给实数，不见自营和本部的数
  seed(true);
  let r = await ask(me('sales', JC));
  ok(!r.refused && /集采预付额度 200\.000/.test(r.text || '') && /已用 30\.000/.test(r.text || ''), '1 集采业务经理问额度：不拒答，给集采本账额度 200.000 万元、已用 30.000 万元（实得「' + String(r.text).slice(0, 50) + '」）');
  ok(!/520|5,?200,?000|777|3,?397|62\.000|3,?100/.test(dump(r)) && (!r.cash || r.cash.limit === 2000000), '1 集采业务经理的回答里没有自营额度 520、自营入库 777 吨、本部的 62.000 万');
  // 2 本部业务经理：只见本部账
  r = await ask(me('sales', HQ));
  ok(!r.refused && /本部预付额度 300\.000/.test(r.text || '') && /已用 62\.000/.test(r.text || ''), '2 本部业务经理问额度：不拒答，给本部本账额度 300.000 万元、已用 62.000 万元（实得「' + String(r.text).slice(0, 50) + '」）');
  ok(!/520|5,?200,?000|777|3,?397|30\.000|3,?000\b/.test(dump(r)) && (!r.cash || r.cash.limit === 3000000), '2 本部业务经理的回答里没有自营额度 520、自营入库、集采的 30.000 万');
  // 3 寄存账没记录：照实说没有，不拒答不编数
  seed(false);
  for (const u of [JC, HQ]) {
    r = await ask(me('sales', u));
    ok(!r.refused && /预付额度 0\.000 万元，已用 0\.000/.test(r.text || '') && !/无权限|看不了/.test(r.text || '') && !/520|777|3,?397/.test(dump(r)), '3 ' + u + '业务经理，本账还没记录：没配额度、没入库：额度 0、已用 0，不拒答、不拿自营额度冒充（实得「' + String(r.text).slice(0, 40) + '」）');
  }
  // 4 自营各单位业务经理：答自营账额度，不再按单位拒
  seed(true);
  for (const u of [TR, '公司领导', '仓储物流分公司', '建投物贸用户']) {
    r = await ask(me('sales', u));
    ok(!r.refused && /520/.test(dump(r)) && !/30\.000|62\.000/.test(dump(r)), '4 ' + u + '业务经理问额度：不拒答，给自营账额度 520 万元，且不带寄存账的数（实得「' + String(r.text).slice(0, 40) + '」）');
  }
  // 5 反证：其他岗位仍拒
  for (const role of ['keeper', 'purchase', 'customer']) {
    r = await ask(me(role, TR, { _openid: 'o-' + role }));
    ok(r.refused === true && !/520|万元/.test(dump(r)), '5 ' + role + ' 问额度仍拒答，不带数');
  }
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
  if (!isRevert) {
    const P = [
      ['① 自营账业务经理又按单位拒（缺单位／分公司拒答）', [{ file: 'cloudfunctions/ai/fundgate.js', from: "if (me.role === 'sales') return !OU.isConsignUnit(String(me.orgUnit || ''));", to: "if (me.role === 'sales') return OU.isFullUnit(String(me.orgUnit || '')) && !OU.isConsignUnit(String(me.orgUnit || '')) && String(me.orgUnit) === '贸易分公司';" }]],
      ['② 寄存账不按本单位过滤（跨账）', [{ file: 'cloudfunctions/ai/assistant.js', from: "used = core.fundUsed(od, pr, bk); bats = cashBatches(cfg, od, pr, bk);", to: "used = core.fundUsed(od, pr, ''); bats = cashBatches(cfg, od, pr, '');" }]],
      ['③ 寄存账业务经理又拒答', [{ file: 'cloudfunctions/ai/fundgate.js', from: "if (me.role === 'sales') return OU.isConsignUnit(String(me.orgUnit || ''));", to: "if (me.role === 'sales') return false;" }]],
      ['④ 库管也放开额度', [{ file: 'cloudfunctions/ai/fundgate.js', from: "  return fundSeeOk(me);\n}\nfunction creditConsignOk", to: "  return fundSeeOk(me) || me.role === 'keeper';\n}\nfunction creditConsignOk" }]]
    ];
    for (const [n, p] of P) {
      const x = BASE.patchProof(p, __filename);
      console.log((x.red ? '  ✅ ' : '  ❌ ') + '撤修反证' + n + '：本演练必须变红（' + x.fails + ' 条断言红）');
      if (!x.red) bad++;
    }
  }
  console.log(bad ? '❌ 总失败 ' + bad : '✅ 全部通过（含撤修反证）');
  process.exit(bad ? 1 : 0);
})();
