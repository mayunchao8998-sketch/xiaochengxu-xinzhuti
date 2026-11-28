// q206 · 2026-10-03 代码：只读查法——已开销售结算单里「同规格多行、每行都贴了规格合计吨」的单（改动清单 206，审核 205 核后必改①）
// 背景：清单 206 之前，开单（issueSaleBill）对老单、直发（没有盖章出库单、也不是库管改定）每行吨数取开单页传来的规格合计，
//       同规格两行就各贴一份合计，合计吨数翻倍、金额跟着翻倍。206 起改按 spreadBySpec 分摊。
// 判据（只看单据本身，不碰库存、不写任何东西）：
//   mode 是 out/direct、saleSettleStatus=settled、saleSettleBy=bill、不是 wbKeeperFixed、没有盖章单（warehouseBills 空且 warehouseBill 无 at）；
//   某规格 ≥2 行、各行吨数全相等（=w）；出库吨＝最后一条「开销售结算单」日志里「按实发数订正吨数：规格 旧→新」的旧数，
//   没列进去的行旧数＝新数；Σ新 ≠ Σ旧（差过 0.0005 吨）就列出来。日志缺「开销售结算单」的单列为「日志缺、只能人工核」。
// 局限：①某规格每行原吨数本来就等于开单合计（例如三行各 1 吨、开单合计 1 吨）时旧算法不产生订正日志，本法查不出；
//       ②开过、撤销、又开过的单，日志里的旧数是上一次开单后的数，同样会被列出、要人工看。
// 用法：node lab/q206_samespec_weight.js <orders.json>   （本机导出的 JSON 数组；本脚本不连库，不写库）
//       require('./q206_samespec_weight').scan(orders) → [{ code, spec, n, sumNew, sumOld, note }]
'use strict';
const fs = require('fs');

function hasWB(o) {
  if (Array.isArray(o.warehouseBills) && o.warehouseBills.length) return true;
  return !!(o.warehouseBill && o.warehouseBill.at);
}
function lastBillLog(o) {
  const L = (o.logs || []).filter(function (g) { return g && /开销售结算单/.test(String(g.act || '')); });
  return L.length ? String(L[L.length - 1].detail || L[L.length - 1].note || L[L.length - 1].text || '') : null;
}
// 「按实发数订正吨数：Φ12 1.105→2.210、Φ12 1.105→2.210（件数未动…」→ { 'Φ12': [1.105, 1.105] }
function oldOf(txt) {
  const out = {};
  const i = txt.indexOf('按实发数订正吨数：');
  if (i < 0) return out;
  const body = txt.slice(i + 9).split('（')[0];
  body.split('、').forEach(function (seg) {
    const m = /^(.*) (-?\d+(?:\.\d+)?)→(-?\d+(?:\.\d+)?)$/.exec(seg.trim());
    if (m) (out[m[1]] = out[m[1]] || []).push(Number(m[2]));
  });
  return out;
}
function r3(x) { return Number(Number(x).toFixed(3)); }

function scan(orders) {
  const hits = [];
  (orders || []).forEach(function (o) {
    if (!o || o.voided === true) return;
    if (o.mode !== 'out' && o.mode !== 'direct') return;
    if (o.saleSettleStatus !== 'settled' || o.saleSettleBy !== 'bill') return;
    if (o.wbKeeperFixed === true || hasWB(o)) return;
    const by = {};
    (o.items || []).forEach(function (it) { const sp = String(it.spec || ''); (by[sp] = by[sp] || []).push(Number(it.weight || 0)); });
    const txt = lastBillLog(o);
    const olds = txt === null ? null : oldOf(txt);
    Object.keys(by).forEach(function (sp) {
      const ws = by[sp];
      if (ws.length < 2 || !(ws[0] > 0) || !ws.every(function (w) { return Math.abs(w - ws[0]) < 0.0005; })) return;
      const sumNew = r3(ws.reduce(function (a, w) { return a + w; }, 0));
      if (olds === null) { hits.push({ code: o.code || o._id, spec: sp, n: ws.length, sumNew: sumNew, sumOld: null, note: '日志缺、只能人工核' }); return; }
      const ol = olds[sp] || [];
      const sumOld = r3(ol.reduce(function (a, w) { return a + w; }, 0) + (ws.length - ol.length) * ws[0]);
      if (Math.abs(sumNew - sumOld) > 0.0005) hits.push({ code: o.code || o._id, spec: sp, n: ws.length, sumNew: sumNew, sumOld: sumOld, note: '' });
    });
  });
  return hits;
}

module.exports = { scan: scan, oldOf: oldOf };

if (require.main === module) {
  const f = process.argv[2];
  if (!f) { console.log('用法：node lab/q206_samespec_weight.js <orders.json>'); process.exit(2); }
  const hits = scan(JSON.parse(fs.readFileSync(f, 'utf8')));
  hits.forEach(function (h) { console.log([h.code, h.spec, h.n + ' 行', 'Σ现 ' + h.sumNew, 'Σ出库 ' + (h.sumOld === null ? '?' : h.sumOld), h.note].join('\t')); });
  console.log('共 ' + hits.length + ' 处');
}
