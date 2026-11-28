'use strict';
// -*- coding: utf-8 -*-
// d8111 · 问1305-26 出库只在闻喜库填了数、领导批完之后才核减在库（wxCounted）
//   背景：fifo.js wxCounted 改恒真，d1881 仍绿。这里直接用 fifoBuild 钉：未填数的出库（pending／空／无状态）不核减、不进销货成本；
//   传齐待确认（kconfirm）、库管已确认（done）、复核中（recheck）、wbConfirmed 才核减；入库、直发、订正单不受此限；作废单不算。
//   反证：M0 wxCounted 恒真；M1 把 pending 也算；M2 去掉 recheck；M3 忽略 wbConfirmed。撤即红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8111_q1305_26_wxcounted_gate.js
const path = require('path');
const L = require('./load');
const FROM = "  return o.wbConfirmed === true || o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wxStatus === 'recheck';";
const MUTS = [
  ['M0 wxCounted 恒真（出库提前核减）', "function wxCounted(o) {\n  if (!o || o.mode !== 'out' || o.correctsCode) return true;", "function wxCounted(o) {\n  return true;\n  if (!o || o.mode !== 'out' || o.correctsCode) return true;"],
  ['M1 pending 也算已填', FROM, "  return o.wbConfirmed === true || o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wxStatus === 'recheck' || o.wxStatus === 'pending';"],
  ['M2 复核中不算', FROM, "  return o.wbConfirmed === true || o.wxStatus === 'kconfirm' || o.wxStatus === 'done';"],
  ['M3 忽略 wbConfirmed', FROM, "  return o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wxStatus === 'recheck';"],
];
const MI = process.env.D8111_MUT === undefined || process.env.D8111_MUT === '' ? -1 : Number(process.env.D8111_MUT);
const F = L.load('cloudfunctions/api/fifo.js', { replace: MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [] });
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const SPEC = 'Φ12×9000';
const IN = { _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: '2026-09-01', orgUnit: '公司领导', items: [{ spec: SPEC, weight: 20, settled: true, costPrice: 3000, costAmount: 60000 }] };
const out = (id, extra) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', voided: false, date: '2026-09-05', orgUnit: '公司领导', items: [{ spec: SPEC, weight: 5, saleAmount: 17500 }] }, extra || {});
const left = (orders) => { const R = F.fifoBuild(JSON.parse(JSON.stringify(orders)), () => null); const l = F.fifoLeft(R); return Object.keys(l).reduce((s, k) => s + l[k].milli, 0); };
console.log('\n【d8111】问1305-26 出库填数后才核减' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
const base = left([IN]);
ok(base === 20000, '入库 20 吨：在库 20.000 吨（实得 ' + base / 1000 + '）');
for (const [nm, ex] of [['待填（pending）', { wxStatus: 'pending' }], ['空状态', { wxStatus: '' }], ['无状态字段', {}], ['未知状态', { wxStatus: 'x' }]]) {
  ok(left([IN, out('o', ex)]) === base, '出库 ' + nm + '：不核减，在库仍 20.000 吨');
}
for (const [nm, ex] of [['传齐待确认 kconfirm', { wxStatus: 'kconfirm' }], ['库管已确认 done', { wxStatus: 'done' }], ['复核中 recheck', { wxStatus: 'recheck' }], ['wbConfirmed', { wbConfirmed: true }]]) {
  ok(left([IN, out('o', ex)]) === base - 5000, '出库 ' + nm + '：核减 5 吨，在库 15.000 吨');
}
ok(left([IN, out('o', { wxStatus: 'done', voided: true })]) === base, '作废的出库：不核减');
ok(left([IN, out('a', { wxStatus: 'pending' }), out('b', { wxStatus: 'done' })]) === base - 5000, '两单一未填一已确认：只核减已确认的 5 吨');
process.exit(MI >= 0 ? (bad ? 2 : 0) : (bad ? (console.log('❌ d8111 有 ' + bad + ' 处不对（共 ' + n + ' 项）'), 2) : (console.log('\n✅ d8111 全部通过（' + n + ' 项）'), 0)));
