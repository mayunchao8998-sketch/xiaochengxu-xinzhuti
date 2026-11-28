// -*- coding: utf-8 -*-
// d6080 · 问737 · 业务经理开放经营汇总、周差额、出货异动、漏斗、历史趋势：只给本人名下，金额照给，别人的一个数不漏
//   用户令「所有金额对业务经理全部开放」：这五个工具原先整个对业务经理关着；现改为按人取数——只取本人名下的单据、计划，不开全公司范围
//   进货是全公司的事、预付流入是公司整体数，不能按人分，业务经理的回答里不出这两项（不是拒答整个工具）
//   断言：业务经理甲的回答里有甲的客户、吨数、金额；没有乙的客户、吨数、金额、计划单号；库管、客户仍拒；公司领导全公司口径不变
//   撤修反证：①经营汇总取全公司订单 ②出货异动取全公司订单 ③漏斗取全公司计划 ④历史趋势取全公司订单 ⑤周差额又把进货带进业务经理回答 ⑥经营汇总岗位表去掉业务经理 → 各自必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6080_q737_sales_own_tools.js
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
const TODAY = '2026-10-30';
const out = (id, code, who, party, date, w, price, plan) => ({ _id: id, code, mode: 'out', wxStatus: 'done', voided: false, date, party, customerName: party, salesOpenid: who, orgUnit: '贸易分公司', saleSettleStatus: 'settled', planId: plan || '', totalWeight: w, items: [{ spec: 'Φ25×9000', weight: w, salePrice: price, saleAmount: w * price }] });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 103, items: [{ diameter: 25, category: '螺纹钢', mill: 3500 }] }];
  S.orders = [
    { _id: 'in1', code: 'IN1', mode: 'in', date: '2026-09-01', orgUnit: '公司领导', items: [{ spec: 'Φ25×9000', weight: 1000, settled: true, costPrice: 3300, costAmount: 1000 * 3300 }] },
    out('a1', 'TH-A1', 'o-A', '客户甲', '2026-10-27', 50, 3800, 'PA1'), out('a0', 'TH-A0', 'o-A', '客户甲', '2026-10-20', 30, 3800, 'PA0'),
    out('b1', 'TH-B1', 'o-B', '客户乙', '2026-10-28', 70, 3900, 'PB1'), out('b0', 'TH-B0', 'o-B', '客户乙', '2026-10-21', 40, 3900, 'PB0')
  ];
  const plan = (id, code, who, w) => ({ _id: id, schemeCode: code, status: 'approved', planDate: '2026-10-19', salesOpenid: who, _openid: who, rows: [{ weight: w }] });
  S.plans = [plan('PA1', 'JH-甲1', 'o-A', 50), plan('PA0', 'JH-甲0', 'o-A', 30), plan('PB1', 'JH-乙1', 'o-B', 70), plan('PB0', 'JH-乙0', 'o-B', 40)];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [{ id: 'f1', date: '2026-10-05', amount: 9990000, kind: 'pay' }] }];
}
const me = (role, openid, e) => Object.assign({ _openid: openid, role, status: 'active', orgUnit: '贸易分公司', name: 't' + openid }, e || {});
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => data.plans(), asOf: () => '' });
const ask = async (w, intent, a) => asst.answer(w, intent, a || {}, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message, err: 1 }));
const dump = o => JSON.stringify([o.text, o.table, o.data]);
const OTHER = /客户乙|TH-B|JH-乙|70\.000|40\.000|110\.000|27\.3|15\.6|42\.9/;   // 乙的客户、单号、吨数、销售额（70×3900＝27.3 万、40×3900＝15.6 万，合计 42.9 万）
(async () => {
  seed();
  const A = me('sales', 'o-A'), B = me('sales', 'o-B');
  // 1 经营汇总
  let r = await ask(A, 'bizSummary', { period: 'custom', start: '2026-10-26', end: '2026-10-30' });
  ok(!r.refused && !r.err && /销售 50\.000 吨、19\.000 万元/.test(r.text || ''), '1 经营汇总：业务经理甲看到自己的销售 50.000 吨、19.000 万元（实得「' + String(r.text).slice(0, 60) + '」）');
  ok(!OTHER.test(dump(r)), '1 经营汇总：没有乙的客户、吨数、金额');
  ok(!/采购入库|进货|入库/.test(r.text || '') && !(r.table || []).some(x => x['项目'] === '入库') && !r.bx && !r.brief, '1 经营汇总：业务经理的回答里没有全公司的进货、入库行，不带导出和文稿（它们含进货）');
  const rb = await ask(B, 'bizSummary', { period: 'custom', start: '2026-10-26', end: '2026-10-30' });
  ok(/销售 70\.000 吨、27\.300 万元/.test(rb.text || '') && !/客户甲|TH-A|50\.000|19\.000/.test(dump(rb)), '1 经营汇总：乙只看到乙的 70.000 吨、27.300 万元，没有甲的');
  // 2 周差额（比上期）
  r = await ask(A, 'fnWeekDiff', { start: '2026-10-26', end: '2026-10-30' });
  ok(!r.refused && /销售多 20\.000 吨/.test(r.text || '') && /销售额多 7\.600 万元/.test(r.text || ''), '2 周差额：甲比上期销售多 20.000 吨、销售额多 7.600 万元（实得「' + String(r.text).slice(0, 80) + '」）');
  ok(!OTHER.test(dump(r)) && !/进货/.test(r.text || ''), '2 周差额：没有乙的数，没有进货');
  // 3 出货异动
  r = await ask(A, 'shipShift', { weeks: 1 });
  ok(!r.refused && /客户甲/.test(dump(r)) && !OTHER.test(dump(r)), '3 出货异动：只有甲的客户，没有乙的客户和吨数（实得「' + String(r.text).slice(0, 60) + '」）');
  // 4 漏斗
  r = await ask(A, 'funnel', { from: '2026-10-01', to: '2026-10-30' });
  ok(!r.refused && /提计划 2 单 80\.000 吨/.test(r.text || ''), '4 漏斗：甲提计划 2 单 80.000 吨（实得「' + String(r.text).slice(0, 60) + '」）');
  ok(!/JH-乙|110\.000|\b4 单\b/.test(dump(r)), '4 漏斗：没有乙的计划单号和吨数');
  // 5 历史趋势
  r = await ask(A, 'histTrend', {});
  ok(!r.refused && /合计 80\.000 吨/.test(r.text || ''), '5 历史趋势：甲名下合计 80.000 吨（实得「' + String(r.text).slice(0, 70) + '」）');
  ok(!OTHER.test(dump(r)) && !/预付/.test(dump(r)) && !/999|99\.9/.test(dump(r)), '5 历史趋势：没有乙的吨数，不出公司整体的预付流入（配置里放了 999 万的预付批次）');
  // 6 反证：其他岗位仍拒、领导全公司口径不变
  for (const role of ['keeper', 'customer']) {
    const w = me(role, 'o-' + role);
    for (const it of ['bizSummary', 'fnWeekDiff', 'shipShift', 'funnel', 'histTrend']) ok(!asst.roleOk(w, it), '6 ' + role + ' 的岗位表里没有 ' + it + '（不因业务经理放开而连带放开）');
    for (const it of ['fnWeekDiff', 'funnel', 'histTrend']) { const x = await ask(w, it, { start: '2026-10-26', end: '2026-10-30' }); ok(x.refused === true && !/50\.000|客户甲|19\.000/.test(dump(x)), '6 ' + role + ' 直调 ' + it + ' 工具自己也拒，不带数'); }
  }
  ok(asst.roleOk(me('purchase', 'o-p'), 'shipShift') && !asst.roleOk(me('purchase', 'o-p'), 'bizSummary') && !asst.roleOk(me('purchase', 'o-p'), 'funnel') && !asst.roleOk(me('purchase', 'o-p'), 'histTrend'), '6 物采：出货异动原本就有，经营汇总、漏斗、历史趋势仍无');
  const BOSS = me('boss', 'o-boss', { orgUnit: '公司领导' });
  r = await ask(BOSS, 'bizSummary', { period: 'custom', start: '2026-10-26', end: '2026-10-30' });
  ok(/销售 120\.000 吨/.test(r.text || '') && /采购入库/.test(r.text || ''), '6 公司领导经营汇总全公司口径不变：销售 120.000 吨，含采购入库（实得「' + String(r.text).slice(0, 60) + '」）');
  r = await ask(BOSS, 'histTrend', {});
  ok(/预付款流入合计 999\.000 万元/.test(r.text || '') && /合计 190\.000 吨/.test(r.text || ''), '6 公司领导历史趋势全公司口径不变：合计 190.000 吨、含预付流入');
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
  if (!isRevert) {
    const P = [
      ['① 经营汇总取全公司订单', [{ file: 'cloudfunctions/ai/assistant.js', from: "const osB = (me.role === 'boss' || isS) ? await ownOrdersOf(env, me) : await env.orders()", to: "const osB = (me.role === 'boss') ? await ownOrdersOf(env, me) : await env.orders()" }]],
      ['② 出货异动取全公司订单', [{ file: 'cloudfunctions/ai/shipshift.js', from: "IN.shipLines(me.role === 'sales' ? (os || []).filter(o => ownOf(me, o)) : os, pA, today)", to: "IN.shipLines(os, pA, today)" }]],
      ['③ 漏斗取全公司计划', [{ file: 'cloudfunctions/ai/funnel.js', from: "ps = A.minePlans(ps, me);", to: "" }]],
      ['④ 历史趋势取全公司订单', [{ file: 'cloudfunctions/ai/histtrend.js', from: "if (isS) os = (os || []).filter(", to: "if (false) os = (os || []).filter(" }]],
      ['⑤ 周差额把进货带进业务经理回答', [{ file: 'cloudfunctions/ai/finnum.js', from: "if (q.inW && me.role !== 'sales') parts.push", to: "if (q.inW) parts.push" }]],
      ['⑥ 经营汇总岗位表去掉业务经理', [{ file: 'cloudfunctions/ai/assistant.js', from: "bizSummary: { roles: ['boss', 'admin', 'sales'] }", to: "bizSummary: { roles: ['boss', 'admin'] }" }]],
      ['⑦ 历史趋势给业务经理带出公司预付流入', [{ file: 'cloudfunctions/ai/histtrend.js', from: "const pp = isS ? { state: 'skip' } : await prepayByMonth();", to: "const pp = await prepayByMonth();" }]],
      ['⑧ 经营汇总给业务经理带出进货行', [{ file: 'cloudfunctions/ai/assistant.js', from: "table: (isS ? [] : [{ 项目: '入库'", to: "table: (false ? [] : [{ 项目: '入库'" }]]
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
