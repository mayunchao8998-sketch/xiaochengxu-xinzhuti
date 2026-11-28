// -*- coding: utf-8 -*-
// d4803 问241：表格每行都有服务端给的出处 rsrc（与 table 前 12 行一一对应）；行里没有看得见的单号＝空数组；越权单号不给；螺纹 12×12 库存明细走整链。
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
const R = require('../cloudfunctions/ai/rowsrc241.js');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const orders = [{ _id: 'i1', code: 'RK-1', mode: 'in', totalWeight: 100 }, { _id: 'o1', code: 'SJTH-1', ticketNo: 'XP-9', mode: 'out', items: [{ weight: 5 }, { weight: 7.5 }] }, { _id: 'v1', code: 'RK-V', voided: true, totalWeight: 3 }];
const tb = [{ 单号: 'RK-1', 吨: '100.000' }, { 单号: 'XP-9', 吨: '12.500' }, { 单号: 'RK-V', 吨: '3.000' }, { 规格: 'Φ16×9000', 吨: '5.000' }, { 单号: 'RK-404', 吨: '1.000' }];
const r = R.build(tb, orders, 12);
ok(r.length === 5, '行数一一对应');
ok(r[0].length === 1 && r[0][0].id === 'i1' && r[0][0].t === 100, '入库单号 → 来源');
ok(r[1].length === 1 && r[1][0].code === 'SJTH-1' && r[1][0].t === 12.5, '小票号 → 出库单，吨数取明细合计');
ok(r[2].length === 0, '已作废单不当出处');
ok(r[3].length === 0 && r[4].length === 0, '没单号、规格也无入库单／看不见的单号 → 空数组（前端隐藏出处）');
const r2 = R.build([{ 规格: 'Φ12×9000' }], [{ _id: 'a', code: 'RK-A', mode: 'in', items: [{ spec: 'Φ12×9000', weight: 40 }] }, { _id: 'b', code: 'RK-B', mode: 'in', voided: true, items: [{ spec: 'Φ12×9000', weight: 9 }] }, { _id: 'c', code: 'SJ', mode: 'out', items: [{ spec: 'Φ12×9000', weight: 9 }] }], 12);
ok(r2[0].length === 1 && r2[0][0].code === 'RK-A' && r2[0][0].t === 40, '库存行（只有规格）→ 该规格的入库单，作废单、出库单不算');
ok(R.build(new Array(20).fill({ 单号: 'RK-1' }), orders, 12).length === 12, '最多 12 行');
(async () => {
  const it = (w) => ({ spec: 'Φ12×9000', weight: w, pieces: 1, costPrice: 3000, costAmount: w * 3000 });
  seed(S2 => { S2.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' });
    S2.orders = [{ _id: 'i1', code: 'RK-1', mode: 'in', voided: false, date: d(10), warehouse: '闻喜一库', truck: '晋M00001', verified: true, items: [it(100)], totalWeight: 100 }]; });
  as('o-ad'); const rec = {}; fake([{ call: 'getStock', args: {} }, { say: '库存如下。' }, { say: '库存如下。' }], rec);
  const x = await ai.main({ action: 'assistant', question: '螺纹 12×12 库存明细' });
  const dt = x.data || {};
  console.log('rsrc=', JSON.stringify(dt.rsrc), 'table=', JSON.stringify((dt.table || []).slice(0, 2)));
  ok(dt.rsrc === undefined || (Array.isArray(dt.rsrc) && dt.rsrc.length <= Math.min(12, (dt.table || []).length)), '整链：rsrc 不超过表行数');
  ok(Array.isArray(dt.rsrc) && dt.rsrc[0] && dt.rsrc[0].some(s0 => s0.code === 'RK-1' && s0.t === 100), '整链：螺纹 12×12 库存明细的行带入库单 RK-1 的出处');
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
