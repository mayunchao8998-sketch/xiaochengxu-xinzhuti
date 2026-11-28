// -*- coding: utf-8 -*-
// d5520 · 两审1102 越权1：本部业务经理问 AI「同事那家欠多少」，候选客户名 cands 不得出现同事的客户（assistant.ledgerEnv 的 ownOrders 须按 ownSales 滤）。
//   对照组：贸易分公司业务经理（不走寄存账）同样不得带出；自己的客户仍须能被找到。撤修反证：把 assistant.js 换回修前版，本演练必红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5520_ai_cands_own_only.js
'use strict';
const path = require('path');
const LAB = __dirname;
process.env.NODE_PATH = [path.join(LAB, 'node_modules'), path.join(LAB, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require(LAB + '/load');
const ROOTP = path.join(__dirname, '..');
const data = require(path.join(ROOTP, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
const BU = '物资贸易总部', JC = '集采分公司', SPEC = 'Φ16×12000', TODAY = '2026-10-30';
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.orders = [
  { _id: 'b-in', code: 'RK-B', mode: 'in', date: '2026-10-03', stockOwner: BU, items: [{ spec: SPEC, weight: 50, pieces: 10, costPrice: 3000, costAmount: 150000, settled: true }] },
  { _id: 'b-outA', code: 'CK-BA', mode: 'out', date: '2026-10-06', stockOwner: BU, orgUnit: BU, salesOpenid: 'o-bsA', party: 'FAKE_客户自己的', customerName: 'FAKE_客户自己的', payStatus: 'unpaid', items: [{ spec: SPEC, weight: 5, pieces: 1, salePrice: 3500, saleAmount: 17500 }], totalSale: 17500, totalWeight: 5 },
  { _id: 'b-outB', code: 'CK-BB', mode: 'out', date: '2026-10-07', stockOwner: BU, orgUnit: BU, salesOpenid: 'o-bsB', party: 'FAKE_同事的客户', customerName: 'FAKE_同事的客户', payStatus: 'unpaid', items: [{ spec: SPEC, weight: 7, pieces: 1, salePrice: 3777, saleAmount: 26439 }], totalSale: 26439, totalWeight: 7 },
  { _id: 'j-outC', code: 'CK-JC', mode: 'out', date: '2026-10-07', stockOwner: JC, orgUnit: JC, salesOpenid: 'o-jsB', party: 'FAKE_集采同事客户', customerName: 'FAKE_集采同事客户', items: [{ spec: SPEC, weight: 3, pieces: 1 }], totalWeight: 3 }
];
S.prices = []; S.plans = [];
const A = { _openid: 'o-bsA', role: 'sales', status: 'active', orgUnit: BU, name: 'FAKE_本部甲' };
const J = { _openid: 'o-jsA', role: 'sales', status: 'active', orgUnit: JC, name: 'FAKE_集采甲' };
const envOf = who => ({ orders: () => data.orders(), ordersAll: () => data.ordersAll(), prices: () => data.prices(), plans: async () => [], plansStrict: async () => [], ledgerOrders: () => data.ledgerOrders(who), ownOrders: () => data.scopedOrders(who), asOf: () => '', staff: async () => [] });
let N = 0, K = 0;
const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
const leak = r => /同事/.test(JSON.stringify((r && r.cands) || []));
(async () => {
  for (const it of ['receivables', 'unbilled', 'customer', 'outbound']) for (const q of ['同事', 'FAKE_同事']) {
    const r = await asst.answer(A, it, { party: q, start: '2026-10-01', end: '2026-10-30' }, TODAY, envOf(A));
    ok(!leak(r), '本部业务经理 ' + it + ' 问「' + q + '」：cands 不含同事客户');
  }
  const r0 = await asst.answer(A, 'receivables', { party: 'FAKE_客户自', start: '2026-10-01', end: '2026-10-30' }, TODAY, envOf(A));
  ok(/客户自己的/.test(JSON.stringify((r0 && r0.cands) || []) + String(r0 && r0.text)), '本部业务经理仍找得到自己的客户');
  S.orders.forEach(o => { delete o.stockOwner; o.orgUnit = '贸易分公司'; });
  const T = { _openid: 'o-bsA', role: 'sales', status: 'active', orgUnit: '贸易分公司', name: 'FAKE_贸易甲' };
  for (const it of ['receivables', 'outbound']) { const r = await asst.answer(T, it, { party: '同事', start: '2026-10-01', end: '2026-10-30' }, TODAY, envOf(T)); ok(!leak(r), '对照 贸易分公司业务经理 ' + it + '：cands 不含同事客户'); }
  console.log('共 ' + N + ' 项，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
