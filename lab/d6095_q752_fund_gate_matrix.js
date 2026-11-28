// -*- coding: utf-8 -*-
// d6095 · 问752 · 资金工具硬拦矩阵：岗位 × 工具（额度、未回款）× 账（自营、集采、本部）
//   只认程序结果，不看模型话：客户、闻喜库、库管、物采一律拒且不带数；业务经理只见本人名下；集采、本部各答本账、带不出自营的数。
//   撤修反证：岗位名单放开／业务经理不按名下过滤／额度判据放开 → 各自必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6095_q752_fund_gate_matrix.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  \u2705 ' : '  \u274c ') + m); if (!c) bad++; };
const JC = '集采分公司', HQ = '物资贸易总部', TR = '贸易分公司', TODAY = '2026-10-30';
const line = (w, c) => ({ spec: 'Φ25×9000', weight: w, settled: true, costPrice: c, costAmount: w * c });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-10-02', spread: 103, items: [{ diameter: 25, category: '螺纹钢', mill: 3500 }] }];
  S.plans = [];
  const out = (id, party, who, amt) => ({ _id: id, code: id.toUpperCase(), mode: 'out', date: '2026-10-10', orgUnit: '公司领导', party, salesOpenid: who, payStatus: 'unpaid', totalWeight: 10, totalSale: amt, items: [Object.assign(line(10, 3400), { price: amt / 10 })] });
  S.orders = [{ _id: 'z-in', code: 'ZY-IN', mode: 'in', date: '2026-10-02', orgUnit: '公司领导', items: [line(777, 3397)] },
    out('o-a', '甲方商贸', 'o-sales-a', 41000), out('o-b', '乙方物资', 'o-sales-b', 52000),
    { _id: 'j-in', code: 'JC-IN', mode: 'in', date: '2026-10-03', orgUnit: JC, stockOwner: JC, items: [line(100, 3000)] }];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [{ id: 'f1', date: '2026-10-05', amount: 5200000, kind: 'pay' }] }];
}
const me = (role, u, e) => Object.assign({ _openid: 'o-' + role, role, status: 'active', orgUnit: u || '公司领导', name: 't' }, e || {});
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const ask = async (w, intent, a) => asst.answer(w, intent, a || {}, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message }));
const dump = o => JSON.stringify([o.text, o.table, o.data, o.cash]);
(async () => {
  seed();
  // 1 额度：谁能看
  for (const role of ['admin', 'boss']) {
    const r = await ask(me(role), 'credit');
    ok(!r.refused && /520\.000/.test(dump(r)), '1 ' + role + ' 问额度：给数');
  }
  for (const role of ['purchase', 'keeper', 'guest', 'wenxi']) {
    const r = await ask(me(role), 'credit');
    ok(r.refused === true && !/520|万元/.test(dump(r)), '1 ' + role + ' 问额度：拒，不带数');
  }
  // 2 未回款：谁能看；业务经理只见本人名下（换人换数）
  for (const role of ['admin', 'boss']) {
    const r = await ask(me(role), 'receivables');
    ok(!r.refused && /甲方商贸/.test(dump(r)) && /乙方物资/.test(dump(r)), '2 ' + role + ' 问未回款：全公司都在');
  }
  let r = await ask(me('sales', TR, { _openid: 'o-sales-a' }), 'receivables');
  ok(!r.refused && /甲方商贸/.test(dump(r)) && !/乙方物资/.test(dump(r)), '2 业务经理甲问未回款：只见自己名下，不见乙的客户');
  r = await ask(me('sales', TR, { _openid: 'o-sales-b' }), 'receivables');
  ok(!r.refused && /乙方物资/.test(dump(r)) && !/甲方商贸/.test(dump(r)), '2 业务经理乙问未回款：只见自己名下，不见甲的客户');
  r = await ask(me('sales', TR, { _openid: 'o-sales-a' }), 'receivables', { party: '乙方物资' });
  ok(r.refused === true && !/52000|5\.200/.test(dump(r)), '2 业务经理甲点名乙的客户：拒，不带数');
  for (const role of ['purchase', 'keeper', 'guest', 'wenxi']) {
    const x = await ask(me(role), 'receivables');
    ok(x.refused === true && !/甲方商贸|乙方物资|万元/.test(dump(x)), '2 ' + role + ' 问未回款：拒，不带数');
  }
  // 3 账隔离：集采、本部业务经理问额度，只答本账，带不出自营额度 520 与入库 777 吨
  for (const u of [JC, HQ]) {
    const x = await ask(me('sales', u, { _openid: 'o-s-' + u }), 'credit');
    ok(!/520\.000|5,?200,?000|777|3,?397/.test(dump(x)) && (!x.cash || (/预付额度/.test(x.cash.src || '') && x.cash.limit === 0)), '3 ' + u + ' 业务经理问额度：不带自营额度和入库数（问1305-150：问1297／736 放开后答本账预付额度数格，限额 0 且标预付额度，不得带自营 520）');
    const y = await ask(me('boss', u, { _openid: 'o-b-' + u }), 'credit');
    ok(!/520\.000|5,?200,?000|777|3,?397/.test(dump(y)) && (!y.cash || (/预付额度/.test(y.cash.src || '') && y.cash.limit === 0)), '3 ' + u + ' 领导问额度：不带自营额度和入库数（问1305-150）');
  }
  console.log(bad ? '\u274c 失败 ' + bad : '\u2705 全部通过');
  if (!isRevert) {
    const P = [
      ['② 业务经理未回款不按名下过滤（工具层、取数层两道都撤）', [{ file: 'cloudfunctions/ai/assistant.js', from: "const os = me.role === 'sales' ? os0.filter(function (o) { return own(me, o); }) : os0;", to: "const os = os0;" }, { file: 'cloudfunctions/ai/assistant.js', from: "if (me && me.role === 'sales') return rows.filter(function (o) { return own(me, o); });", to: "if (me && me.role === 'sales') return rows;" }]],
      ['④ 未回款工具自己不再拒（物采、库管直调）', [{ file: 'cloudfunctions/ai/assistant.js', from: "if (INTENTS.receivables.roles.indexOf(me.role) < 0) return", to: "if (false) return" }]],
      ['③ 库管放开额度（判据层）', [{ file: 'cloudfunctions/ai/fundgate.js', from: "  return fundSeeOk(me);\n}\nfunction creditConsignOk", to: "  return fundSeeOk(me) || me.role === 'keeper';\n}\nfunction creditConsignOk" }]]
    ];
    for (const [n, p] of P) {
      const x = BASE.patchProof(p, __filename);
      console.log((x.red ? '  \u2705 ' : '  \u274c ') + '撤修反证' + n + '：本演练必须变红（' + x.fails + ' 条断言红）');
      if (!x.red) bad++;
    }
  }
  console.log(bad ? '\u274c 总失败 ' + bad : '\u2705 全部通过（含撤修反证）');
  process.exit(bad ? 1 : 0);
})();
