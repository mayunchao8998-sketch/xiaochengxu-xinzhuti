// -*- coding: utf-8 -*-
// d7560 · 问1082-02 销项发票核销金额：整数分、零容差、票面不得大于所选单据金额之和；≤0／非有限数拒；跨账 ids 拒（三本各一条）
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7560_q1082_invoice_amount.js
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const C = require('./d7124_q1004_w3_common.js');
const { L, S, FAM, NAME, TOK, reset: reset0, ok, finish, call } = C;
const api = L.load('cloudfunctions/api/index.js', {});
const OWN = { '': 'o-sb', [C.J]: 'o-sj', [C.H]: 'o-sh' };
function reset() {
  reset0(); S.__env = 'cloud-test';
  FAM.forEach(ow => {
    const t = TOK[ow];
    const b = { voided: false, mode: 'out', date: '2026-11-05', createTime: new Date(2026, 10, 5), orgUnit: ow || '贸易分公司', customer: 'CU' + t, customerName: 'CU' + t, party: 'CU' + t, _openid: OWN[ow], salesOpenid: OWN[ow], wxStatus: 'done', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', items: [{ spec: 'HRB400E Φ25', weight: 10, saleAmount: 1000.1 }], totalSale: 1000.1 };
    if (ow) b.stockOwner = ow;
    S.orders.push(Object.assign({}, b, { _id: 'oiu' + t, code: 'CKU' + t, truck: '晋Z' + t + 'U' }));
    S.orders.push(Object.assign({}, b, { _id: 'oiw' + t, code: 'CKW' + t, truck: '晋Z' + t + 'W', totalSale: 200.05, items: [{ spec: 'HRB400E Φ25', weight: 2, saleAmount: 200.05 }] }));
  });
}
const run = async (w, ev, ids) => { const lg = console.log; console.log = () => {}; console.error = () => {}; try { reset(); const r = await call(api, w, ev); return { r, os: ids.map(i => S.orders.find(x => x._id === i)) }; } finally { console.log = lg; } };
(async () => {
  console.log('\n【d7560】问1082-02 核销金额');
  for (const f of FAM) {
    const w = OWN[f], t = TOK[f], n = NAME[f] + ' ';
    const u = 'oiu' + t, v = 'oiw' + t;
    // 单据金额 1000.10；加 1 分拒、等额过
    let x = await run(w, { action: 'markSaleInvoiceBatch', ids: [u], no: 'P1', amount: 1000.11, date: '2026-11-10' }, [u]);
    ok(!(x.r && x.r.ok) && x.os[0].saleInvoiceStatus !== 'invoiced', n + '票面比单据多 1 分被拒（回 ' + ((x.r && x.r.msg) || '') + '）');
    x = await run(w, { action: 'markSaleInvoiceBatch', ids: [u], no: 'P1', amount: 1000.1, date: '2026-11-10' }, [u]);
    ok(x.r && x.r.ok && x.os[0].saleInvoiceStatus === 'invoiced' && x.os[0].saleInvoiceTotal === 1000.1, n + '票面等于单据金额通过');
    // 两单合计 1200.15（0.1＋0.05 类浮点位）：加 1 分拒、等额过
    x = await run(w, { action: 'markSaleInvoiceBatch', ids: [u, v], no: 'P2', amount: 1200.16, date: '2026-11-10' }, [u, v]);
    ok(!(x.r && x.r.ok) && x.os.every(o => o.saleInvoiceStatus !== 'invoiced'), n + '两单合计 1200.15，票面 1200.16 被拒且一张都没标');
    x = await run(w, { action: 'markSaleInvoiceBatch', ids: [u, v], no: 'P2', amount: 1200.15, date: '2026-11-10' }, [u, v]);
    ok(x.r && x.r.ok && x.os.every(o => o.saleInvoiceStatus === 'invoiced'), n + '两单合计等额通过');
    // 少开不动
    x = await run(w, { action: 'markSaleInvoiceBatch', ids: [u], no: 'P3', amount: 500, date: '2026-11-10' }, [u]);
    ok(x.r && x.r.ok && x.os[0].saleInvoiceStatus === 'invoiced', n + '少开照常通过');
    // 非法金额
    for (const bad of [0, -1, NaN, Infinity, 'abc', '', null, undefined, '1e3', true]) {
      x = await run(w, { action: 'markSaleInvoiceBatch', ids: [u], no: 'P4', amount: bad, date: '2026-11-10' }, [u]);
      ok(!(x.r && x.r.ok) && x.os[0].saleInvoiceStatus !== 'invoiced', n + '非法票面 ' + String(bad) + ' 被拒');
    }
    // 跨账：别账单 id 混进来，别账单不得被标；只剩别账 id 时一张都没标
    for (const g of FAM.filter(y => y !== f)) {
      const o2 = 'oiu' + TOK[g];
      x = await run(w, { action: 'markSaleInvoiceBatch', ids: [u, o2], no: 'P5', amount: 1000.1, date: '2026-11-10' }, [u, o2]);
      ok(x.os[1].saleInvoiceStatus !== 'invoiced', n + '跨账 ids 带 ' + NAME[g] + ' 的单：别账单没被标');
      ok(!(x.r && x.r.ok && x.r.data.n > 1), n + '跨账 ids 带 ' + NAME[g] + ' 的单：不得标出两张');
      x = await run(w, { action: 'markSaleInvoiceBatch', ids: [o2], no: 'P5', amount: 1, date: '2026-11-10' }, [o2]);
      ok(x.os[0].saleInvoiceStatus !== 'invoiced', n + '只给 ' + NAME[g] + ' 的单：没被标');
    }
    // 已核销单（别的票号）：不覆盖
    x = await run(w, { action: 'markSaleInvoiceBatch', ids: [u], no: 'P6', amount: 1, date: '2026-11-10' }, [u]);
    const lg = console.log; console.log = () => {};
    S.orders.find(o => o._id === u).saleInvoiceStatus = 'invoiced'; S.orders.find(o => o._id === u).saleInvoiceNo = 'OLD';
    const r6 = await call(api, w, { action: 'markSaleInvoiceBatch', ids: [u], no: 'P6X', amount: 1, date: '2026-11-10' }); console.log = lg;
    ok(S.orders.find(o => o._id === u).saleInvoiceNo === 'OLD' && r6 && r6.ok && r6.data.conflict.length === 1, n + '已核销单换票号不覆盖，列入 conflict');
  }
  finish('d7560');
})();
