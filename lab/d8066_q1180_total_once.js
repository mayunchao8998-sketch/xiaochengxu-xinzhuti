// -*- coding: utf-8 -*-
// d8066 · 问1180 ③：合计数只出现一次——正文一句里有总吨数，表里只放分组／逐车的数，不再重复一格合计（大数字格与正文同一个数重复）。
// 判：总数问／按规格／按客户／明细四种看法，总吨数在「正文＋表」里恰出现一次；表里没有「合计／总计」行。
// 反证：MUT=dup 让分组表末尾多塞一行合计 → 红。
const path = require('path');
const { load } = require('./load');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const T = '2026-11-21';
const specs = ['Φ16×9000', 'Φ20×9000', 'Φ25×9000'], custs = ['甲客户', '乙客户', '丙客户'];
const orders = [];
for (let i = 0; i < 12; i++) orders.push({ _id: 'o' + i, mode: 'out', code: 'CK-' + i, date: '2026-11-' + String(10 + (i % 9)).padStart(2, '0'), party: custs[i % 3], customerName: custs[i % 3], salesOpenid: 'o-s' + (i % 2), truck: '晋A' + (10000 + i), payStatus: 'paid', totalSale: 4000 * 10, totalWeight: 10, items: [{ spec: specs[i % 3], weight: 10, salePrice: 4000, saleAmount: 40000 }] });
const boss = { role: 'boss', _openid: 'u1', name: '总经理', orgUnit: '公司领导' };
const mkEnv = () => ({ orders: async () => orders, ownOrders: async () => orders, prices: async () => [], plans: async () => [], asOf: () => undefined });
const ov = require('../cloudfunctions/ai/outview.js');
const cnt = (s, t) => String(s).split(t).length - 1;
async function suite(mut) {
  const rep = mut === 'dup' ? [{ from: 'table: gRows || rows', to: "table: gRows ? gRows.concat([{ 规格: '合计', 吨: t3(w) }]) : rows" }] : undefined;
  const T2 = load('cloudfunctions/ai/tools2.js', rep ? { replace: rep } : undefined);
  const TG = require('../cloudfunctions/ai/tblgate.js');
  for (const q of ['本月出库多少吨', '本月出库按规格看', '本月出库按客户看', '本月出库逐车明细']) {
    const v = ov.viewOf(q), a = { from: '2026-11-01', to: '2026-11-30' };   // 与 index.js 同一条线：问句 → groupBy／detail，表再过 tblgate
    if (v === 'spec' || v === 'party') a.groupBy = v; else if (v === 'detail') a.detail = true;
    const r0 = await T2.ANSWER.outbound(boss, a, T, mkEnv());
    const r = Object.assign({}, r0, { table: TG.drop({ tool: 'getOutbound', args: a, result: r0 }, [q], false) ? [] : r0.table });
    const all = r.text + JSON.stringify(r.table);
    ok(cnt(all, '120.000') === 1 && !/合计|总计/.test(JSON.stringify(r.table)), '③「' + q + '」：总吨数 120.000 只出现 ' + cnt(all, '120.000') + ' 次、表里无合计行');
  }
}
(async () => {
  console.log('\n【d8066】问1180 ③ 合计数不重复');
  await suite('');
  console.log('\n── 撤修反证 ──');
  const k0 = K, n0 = N, m0 = M; const o = console.log; console.log = () => {};
  try { await suite('dup'); } finally { console.log = o; }
  const red = K - k0; N = n0; M = m0; K = k0;
  ok(red >= 2, '反证 dup：改坏后红 ' + red + ' 项（应 ≥2）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
