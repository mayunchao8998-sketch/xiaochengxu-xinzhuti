// -*- coding: utf-8 -*-
// 问1093-09（问898 审核定）：出账稿四个数的只读对账脚本——从原始入库、出库明细独立按先进先出重算，和页面（云函数回执）逐分对。
// 用法：node lab/recon_q1093_09_ledger.js <原始数据.json> [--page <页面回执.json>]；不带参数跑内置自检（含一次反证）。
// 原始数据：{ ins:[{date,spec,milli,costFen}], outs:[{date,code,spec,milli,saleFen}], marks:{规格:单吨现价分}, page:{saleFen,cogsFen,grossFen,pendingMilli,dropFen,lossN} }
// 只读：不碰云端、不写库、不读密钥。口径同 shared/fifo.js 摘要：出库只扣入库日早于出库日的层（老到新）；同日、无货部分不算成本也不算毛利，计入未计价吨；
// 收入按吨同比例拆到分（累计分配）；成本按层累计分配；亏损单 ＝ 毛利 < 0 的出库行所在单；跌价 ＝ 在库剩余按 现价 − 层单价，规格内轧差后为负的规格之和。
'use strict';
const fs = require('fs');
const mulDiv = (a, b, c) => Math.round(a * b / c);   // 对账量级（<2^53）够用；与页面逐分对
function recompute(raw) {
  const layers = raw.ins.map((x, i) => ({ i, date: x.date, spec: x.spec, left: x.milli, milli: x.milli, costFen: x.costFen, takenFen: 0 }))
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.i - b.i);
  const outs = raw.outs.map((x, i) => Object.assign({ i }, x)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.i - b.i);
  let sale = 0, cogs = 0, pending = 0; const lossCodes = {};
  for (const o of outs) {
    let need = o.milli, matched = 0, cost = 0;
    for (const L of layers) {
      if (!need) break;
      if (L.spec !== o.spec || L.left <= 0 || !(L.date < o.date)) continue;
      const t = Math.min(need, L.left), after = L.milli - L.left + t;
      const upTo = mulDiv(L.costFen, after, L.milli), before = mulDiv(L.costFen, L.milli - L.left, L.milli);
      cost += upTo - before; L.left -= t; need -= t; matched += t;
    }
    pending += need;
    const s = o.milli ? mulDiv(o.saleFen, matched, o.milli) : 0;
    sale += s; cogs += cost;
    if (matched && s - cost < 0) lossCodes[o.code] = 1;
  }
  // 跌价按整规格轧差（weekrisk 口径：规格内各层浮盈浮亏相抵，合计为负才计入）；退回一：原按层只取负部分，与页面口径不同，种子夹具对账暴露后改正
  const specNet = {};
  for (const L of layers) {
    const mk = raw.marks && raw.marks[L.spec]; if (mk == null || L.left <= 0) continue;
    const unit = L.costFen / L.milli * 1000;
    specNet[L.spec] = (specNet[L.spec] || 0) + Math.round((mk - unit) * L.left / 1000);
  }
  let drop = 0; for (const k of Object.keys(specNet)) if (specNet[k] < 0) drop += specNet[k];
  return { saleFen: sale, cogsFen: cogs, grossFen: sale - cogs, pendingMilli: pending, dropFen: drop, lossN: Object.keys(lossCodes).length };
}
function compare(mine, page) {
  const bad = [];
  for (const k of ['saleFen', 'cogsFen', 'grossFen', 'pendingMilli', 'dropFen', 'lossN']) if (page[k] !== undefined && page[k] !== mine[k]) bad.push(k + '：页面 ' + page[k] + ' ≠ 重算 ' + mine[k]);
  return bad;
}
if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] && a[0][0] !== '-') {
    const raw = JSON.parse(fs.readFileSync(a[0], 'utf8')); const pi = a.indexOf('--page');
    const page = pi >= 0 ? JSON.parse(fs.readFileSync(a[pi + 1], 'utf8')) : raw.page || {};
    const mine = recompute(raw), bad = compare(mine, page);
    console.log(JSON.stringify(mine)); console.log(bad.length ? '✗ 不一致 ' + bad.length + ' 项\n' + bad.join('\n') : '✅ 重算与页面逐分一致');
    process.exit(bad.length ? 1 : 0);
  }
  // 内置自检：3 张入库、4 张出库（含同日、无货、亏损）
  const raw = { ins: [{ date: '2026-11-02', spec: 'A', milli: 10000, costFen: 3500000 }, { date: '2026-11-05', spec: 'A', milli: 5000, costFen: 1900000 }, { date: '2026-11-08', spec: 'B', milli: 4000, costFen: 1600000 }],
    outs: [{ date: '2026-11-06', code: 'C1', spec: 'A', milli: 12000, saleFen: 4440000 }, { date: '2026-11-09', code: 'C2', spec: 'A', milli: 2000, saleFen: 700000 }, { date: '2026-11-08', code: 'C3', spec: 'B', milli: 1000, saleFen: 420000 }, { date: '2026-11-10', code: 'C4', spec: 'B', milli: 3500, saleFen: 1300000 }],
    marks: { A: 370000, B: 390000 } };   // 现价：分/吨
  const m = recompute(raw);
  const want = { saleFen: 6440000, cogsFen: 6420000, grossFen: 20000, pendingMilli: 1000, dropFen: -15000, lossN: 2 };   // 手算：C1 +180000、C2 −60000、C3 同日待定 1 吨、C4 −100000；在库 A 1 吨 −10000、B 0.5 吨 −5000
  console.log(JSON.stringify(m));
  const ok1 = compare(m, want).length === 0, ok2 = compare(Object.assign({}, m, { grossFen: m.grossFen + 1 }), want).length === 1;
  console.log(ok1 && ok2 ? '✅ 对账脚本自检通过（逐分一致；差 1 分必报）' : '✗ 自检失败 ' + JSON.stringify(compare(m, want)));
  process.exit(ok1 && ok2 ? 0 : 1);
}
module.exports = { recompute, compare };
