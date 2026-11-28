// -*- coding: utf-8 -*-
// 问905：离线核一个建龙发票包（路径传参，只读，不连线上、不写任何东西）。
// 用法：node lab/d6905_pkg_offline.js <包.zip>
// 压缩包按不可信数据：只交给 settle 的 parseInvoiceZip（内存里解），不解到磁盘、不执行里面任何东西。
require('./clock_after_launch');
const fs = require('fs');
const { load, S } = require('./load');
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
const settle = load('cloudfunctions/settle/index.js');
const p = process.argv[2];
if (!p) { console.log('用法：node lab/d6905_pkg_offline.js <包.zip>'); process.exit(2); }
const buf = fs.readFileSync(p);
const pkg = settle.parseInvoiceZip(buf);
const L = pkg.linesData, H = pkg.handover;
console.log('— 包内容：票头 ' + Object.keys(L.invMeta).length + ' 张，明细 ' + L.lines.length + ' 行，移交单 ' + (H.invoices || []).length + ' 张');
const per = {};
L.lines.forEach(l => { const a = per[l.invoiceNo] || (per[l.invoiceNo] = { tons: 0, amt: 0, tax: 0, specs: {} }); a.tons += l.qty; a.amt += l.amtNoTax; a.tax += l.tax; a.specs[l.spec] = (a.specs[l.spec] || 0) + l.qty; });
Object.keys(per).sort().forEach(n => { const a = per[n], m = L.invMeta[n] || {}; console.log('  票 ' + n + '  吨 ' + a.tons.toFixed(3) + '  不含税 ' + a.amt.toFixed(2) + '  税额 ' + a.tax.toFixed(2) + '  含税 ' + (a.amt + a.tax).toFixed(2) + '  | 票头含税 ' + m.inc + ' 不含税 ' + m.amt + ' 税 ' + m.tax + '  | 规格 ' + Object.keys(a.specs).map(s => s + '=' + a.specs[s].toFixed(3)).join(',')); });
// 只比包内部：settleAgg 传空表，看 internal 三项差（逐规格对线上要线上数据，这里不连线上）
const rec = settle.reconcileInvoice(pkg, {});
console.log('— 内部核对 checks：' + JSON.stringify(rec.checks));
console.log('— 合计：' + JSON.stringify(rec.totals));
const ck = rec.checks;
const internalOk = Math.abs(ck.lineVsMeta) < 0.02 && Math.abs(ck.lineTaxVsMeta) < 0.02 && Math.abs(ck.metaVsHandover) < 0.02 && ck.invoiceNoMatch;
console.log('internalOk=' + internalOk + '（明细对票头 ' + ck.lineVsMeta + '，税 ' + ck.lineTaxVsMeta + '，票头对移交单 hoGap ' + ck.metaVsHandover + '，票号集合一致 ' + ck.invoiceNoMatch + '）');
// 逐规格吨数（供与线上逐张核）
console.log('— 逐规格吨数（包内）：');
rec.rows.forEach(r => console.log('  ' + r.spec + '  ' + r.invQty.toFixed(3) + ' 吨  含税 ' + r.invInc.toFixed(2)));

// ───────── 问905 续：把线上 18 张采购单做成离线桩，跑完整 invoiceParse／invoiceApply 判定（不连线上、不写任何东西） ─────────
// 单行数据照审核只读线上所得；桩里补的字段：mode:'in'、voided:false、settleStatus:'settled'、items[].settled:true、weight＝settleQty、ticketNo／code＝单号；
// 不补 stockOwner／stockHost（建龙线上单无寄存字段，docInScope 走 !isConsignDoc 分支）。
const STUB = [
  ['RK20261019-001', '2026-10-19', 'Φ16×12000', 36.975, 113217.45, 13025.02], ['RK20261019-002', '2026-10-19', '盘螺Φ8', 35.08, 112326.16, 12922.48], ['RK20261019-003', '2026-10-19', '盘螺Φ8', 35.2, 112710.4, 12966.68],
  ['RK20261021-001', '2026-10-21', 'Φ20×12000', 35.266, 104457.89, 12017.28], ['RK20261022-001', '2026-10-22', 'Φ22×12000', 36.482, 111707.88, 12851.35],
  ['RK20261022-002', '2026-10-22', 'Φ28×12000', 36.51, 113619.12, 13071.23], ['RK20261022-003', '2026-10-22', 'Φ28×12000', 36.51, 113619.12, 13071.23],
  ['RK20261022-004', '2026-10-22', 'Φ32×12000', 37.485, 116653.32, 13420.29], ['RK20261022-005', '2026-10-22', 'Φ32×12000', 27.489, 85545.77, 9841.55],
  ['RK20261023-001', '2026-10-23', 'Φ12×9000', 36.358, 113873.26, 13100.46], ['RK20261024-001', '2026-10-24', 'Φ12×12000', 37.504, 117462.53, 13513.39],
  ['RK20261028-001', '2026-10-28', 'Φ25×9000', 35.896, 108477.71, 12479.74],
  ['RK20261030-001', '2026-10-30', 'Φ20×12000', 35.266, 103399.91, 11895.57], ['RK20261031-001', '2026-10-31', 'Φ20×12000', 35.266, 103399.91, 11895.57],
  ['RK20261031-002', '2026-10-31', 'Φ20×12000', 35.266, 103399.91, 11895.57], ['RK20261031-003', '2026-10-31', 'Φ20×12000', 35.266, 103399.91, 11895.57],
  ['RK20261031-004', '2026-10-31', 'Φ28×12000', 34.076, 105022.23, 12082.2], ['RK20261031-005', '2026-10-31', 'Φ28×12000', 34.076, 105022.23, 12082.2]
];
const FILES = {};
require('./load').stub.downloadFile = async ({ fileID }) => { if (!FILES[fileID]) throw new Error('无 ' + fileID); return { fileContent: FILES[fileID] }; };
const freshOrders = () => { S.orders = STUB.map(r => ({ _id: r[0], code: r[0], ticketNo: 'T' + r[0], mode: 'in', date: r[1], voided: false, settleStatus: 'settled', items: [{ spec: r[2], weight: r[3], settled: true, settleQty: r[3], costAmount: r[4], tax: r[5] }] })); };
S.users = [{ _id: 'u-p', _openid: 'o-p', name: '物采员', role: 'purchase', status: 'active' }];
(async () => {
  const as = require('./load').as;
  const st = async (ev) => { as('o-p'); return await settle.main(ev); };
  freshOrders();
  FILES['f'] = buf;
  const r = await st({ action: 'invoiceParse', fileID: 'f' });
  console.log('\n— 桩上 invoiceParse：ok=' + r.ok + (r.ok ? '' : ' ' + JSON.stringify(r).slice(0, 400)));
  if (r.ok) {
    const R = r.result;
    console.log('  区间 ' + JSON.stringify(R.period || R.range || null) + '  diffCount=' + R.diffCount + '  checks=' + JSON.stringify(R.checks) + '  totals=' + JSON.stringify(R.totals));
    (R.rows || []).forEach(x => console.log('  规格 ' + x.spec + '  票 ' + (x.invQty != null ? x.invQty.toFixed(3) : '') + ' 吨／结算 ' + (x.stQty != null ? x.stQty.toFixed(3) : '') + ' 吨  含税差 ' + (x.dInc != null ? x.dInc : '') + '  ' + (x.status || '')));
  }
  const a = await st({ action: 'invoiceApply', fileID: 'f' });
  console.log('— 桩上 invoiceApply：ok=' + a.ok + ' ' + JSON.stringify(a.applied || a).slice(0, 600));
  const stamped = S.orders.filter(o => o.items.some(i => i.invoiced === true)).map(o => o.code + ' ' + o.items[0].settleQty + ' → ' + o.items[0].invoiceNo);
  console.log('— 会盖章的单 ' + stamped.length + ' 张：\n  ' + stamped.join('\n  '));
  // 断言（只严）：已知两包各自应盖的单号集合、票号、含税、diffCount；其他包只打印不断言
  const EXPECT = {
    '26142000001655547526': { cars: 7, amount: 732121.81, ids: STUB.slice(11).map(x => x[0]), inv: { '26142000001655547526': 7 } },
    '26142000001602328516': { cars: 11, amount: 1215192.9, ids: STUB.slice(0, 11).map(x => x[0]), inv: { '26142000001602328516': 9, '26142000001602328531': 2 } }
  };
  const key = Object.keys(L.invMeta).find(n => EXPECT[n]);
  let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  if (key) {
    const E = EXPECT[key];
    ok(r.ok && r.result.diffCount === 0 && Math.abs(r.result.totals.dInc) < 0.005, '桩上 batchOk（结算对发票含税差 0）且 diffCount=0');
    ok(a.ok && (a.applied || {}).cars === E.cars && Math.abs(a.applied.amount - E.amount) < 0.005, '会盖章 ' + E.cars + ' 车、含税 ' + E.amount);
    ok(JSON.stringify(stamped.map(x => x.split(' ')[0]).sort()) === JSON.stringify(E.ids.slice().sort()), '盖章的单号集合正好是本包区间内的单（不多不少，跨包同规格不串）');
    const byInv = {}; S.orders.forEach(o => o.items.forEach(i => { if (i.invoiced === true) byInv[i.invoiceNo] = (byInv[i.invoiceNo] || 0) + 1; }));
    ok(JSON.stringify(byInv) === JSON.stringify(E.inv) || Object.keys(E.inv).every(k => byInv[k] === E.inv[k]), '各票号盖章车数 ' + JSON.stringify(E.inv));
    ok(S.orders.filter(o => !E.ids.includes(o.code)).every(o => !o.items[0].invoiced), '区间外的单一张没盖');
    ok((r.result.rows || []).every(x => x.status === 'ok'), '逐规格 status 全 ok（「盘螺Φ8」与发票「Ф8」同一规格键）');
    const a2 = await st({ action: 'invoiceApply', fileID: 'f' });
    ok(a2.ok && (a2.applied || {}).cars === 0 && a2.applied.already === true, '同一包再核销：不重复盖章（already=true）');
  } else console.log('  （非已知包，只打印，不断言）');
  console.log(bad ? '❌ 离线桩断言有 ' + bad + ' 处不对' : '✅ 离线桩断言通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 崩了：', e); process.exit(1); });
