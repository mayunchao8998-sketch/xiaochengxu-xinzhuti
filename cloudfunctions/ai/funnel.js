// 2026-10-19 问088 L412 漏斗：一段时间内「提计划→审批通过→出库→结算」四环节的单数和吨数，相邻环节的差，以及差里前 N 个单号当线索
//   只给线索（如「已批未出 N 单」），不下结论、不推原因。本漏斗按登录人所在账算（山晋、本部、集采各一本，账本视图里的计划和出库单已按账隔开，回包末行标账名）；四环节只数计划、出库、结算，不谈收款方式，所以三家全文都不出现应收二字，各账的收款口径（山晋先款后货，本部、集采可先货后款）由问收款的工具按本账说。
//   口径：按计划日期落在区间内的计划分批（同一批计划往下走）；出库只认计划关联的自营出库单、未作废、日期不晚于今天（未来单不算）；直发无计划，不进漏斗。
//   只给公司领导、贸易分公司领导。
'use strict';
const IN = require('./insight.js');
const data = require('./data.js');
const T2 = require('./tools2.js');

const ROLES = ['boss', 'admin', 'sales'];   // 2026-11-07 问737：业务经理开，只数本人名下的计划和出库单   // 2026-10-31 问349：运维全开
const MAX_TOPN = 50;

const planTons = p => {
  const t = Number(p.totalWeight);
  if (Number.isFinite(t) && t) return t;
  return (p.rows || p.items || []).reduce((a, r) => a + (Number(r.weight) || 0), 0);
};
const codeOf = p => String(p.schemeCode || p.code || p._id || '');
const PENDING = { customer_submitted: 1, pending: 1, locked: 1 };

async function answer(me, args, today, env) {
  // 问1297-11：本部、集采的领导按登录人当前账取本账漏斗（env 已是账视图：计划、出库单只剩本账，别家数＝0）；其余分公司、科室领导照旧拒
  const bookBoss = !!me && me.role === 'boss' && !!data.ledgerUnit(me);
  const g = bookBoss ? null : IN.gate(me, ROLES, '漏斗'); if (g) return g;
  args = args || {};
  const sp = T2.spanInfo(args, today, 30);
  let topN = Number(args.topN); if (!Number.isFinite(topN) || topN < 1) topN = 5; topN = Math.min(MAX_TOPN, Math.floor(topN));
  let ps;
  try { ps = await (env.plansStrict ? env.plansStrict() : env.plans()); } catch (e) { return { text: '现在查不到计划，请稍后再问。', table: [] }; }
  let os = await env.orders();
  if (me.role === 'sales') {   // 问737：只本人的计划、本人的出库单（不出现别人的单号、吨数）
    const A = require('./assistant.js');
    ps = A.minePlans(ps, me);
    os = (os || []).filter(o => !!o.salesOpenid && (o.salesOpenid === me._openid || (!!me.oldOpenid && o.salesOpenid === me.oldOpenid) || (Array.isArray(me.retiredOpenids) ? me.retiredOpenids : []).indexOf(o.salesOpenid) >= 0));
  }
  const inSpan = d => d >= sp.a && d <= sp.b;
  const cohort = (ps || []).filter(p => p && p.status !== 'canceled' && !p.stockOwner && p.mode !== 'in' && inSpan(String(p.planDate || '').slice(0, 10)))
    .sort((x, y) => String(x.planDate).localeCompare(String(y.planDate)) || codeOf(x).localeCompare(codeOf(y)));
  const byPlan = {};
  (os || []).forEach(o => {
    if (!o || o.mode !== 'out' || o.voided === true || o.stockOwner || !o.planId) return;
    if (String(o.date || '') > today) return;   // 未来单不算
    (byPlan[String(o.planId)] = byPlan[String(o.planId)] || []).push(o);
  });
  const outTons = o => (o.items || []).reduce((a, it) => a + (Number(it.weight) || 0), 0);
  const L = { l1: { n: 0, t: 0 }, l2: { n: 0, t: 0 }, l3: { n: 0, t: 0 }, l4: { n: 0, t: 0 } };
  const c1 = [], c2 = [], c3 = []; let rej = 0;
  cohort.forEach(p => {
    const t = planTons(p), code = codeOf(p);
    L.l1.n++; L.l1.t += t;
    if (p.status !== 'approved') { c1.push(code); if (p.status === 'rejected') rej++; return; }
    L.l2.n++; L.l2.t += t;
    const outs = byPlan[String(p._id)] || [];
    const shipped = outs.reduce((a, o) => a + outTons(o), 0);
    if (!(shipped > 0)) { c2.push(code); return; }
    L.l3.n++; L.l3.t += shipped;
    if (outs.every(o => o.saleSettleStatus === 'settled')) { L.l4.n++; L.l4.t += shipped; } else c3.push(code);
  });
  // 提了未批的线索只数「还在等」的；已驳回另标
  const gap = (a, b) => ({ n: a.n - b.n, t: a.t - b.t });
  const g1 = gap(L.l1, L.l2), g2 = gap(L.l2, L.l3), g3 = gap(L.l3, L.l4);
  const head = codes => codes.slice(0, topN).join('、') + (codes.length > topN ? ' 等' : '');
  const names = ['提计划', '审批通过', '出库', '结算'];
  const lv = [L.l1, L.l2, L.l3, L.l4];
  const rows = [];
  names.forEach((nm, i) => rows.push({ 环节: nm, '单数（单）': String(lv[i].n), '吨数（吨）': IN.t3(lv[i].t) }));
  const gaps = [
    { k: '提了未批', g: g1, c: c1, extra: rej ? '（含已驳回 ' + rej + ' 单）' : '' },
    { k: '已批未出', g: g2, c: c2, extra: '' },
    { k: '已出未结算', g: g3, c: c3, extra: '' }
  ];
  gaps.forEach(x => rows.push({ 环节: x.k, '单数（单）': String(x.g.n), '吨数（吨）': IN.sg3(x.g.t), 线索单号: x.c.length ? head(x.c) : '无' }));
  // 问197 工具侧统一输出格式（问1075 cover28 真调 Z78b890／Ze02426：首句无数）：首行先给「卡在哪一环＋单数吨数」，成文照写即首句带数
  const top = gaps.slice().sort((a, b) => (b.g.n - a.g.n) || (b.g.t - a.g.t))[0];
  const lead = top.g.n > 0 ? '卡在' + top.k + '：' + top.g.n + ' 单 ' + IN.sg3(top.g.t) + ' 吨。\n' : '各环节之间没有积压，提计划 ' + L.l1.n + ' 单。\n';
  const text = lead + sp.a + ' 到 ' + sp.b + ' 提的计划，往下走到各环节：\n'
    + names.map((nm, i) => nm + ' ' + lv[i].n + ' 单 ' + IN.t3(lv[i].t) + ' 吨').join('\n')
    + '\n环节之间的差（线索，不下结论）：\n'
    + gaps.map(x => x.k + ' ' + x.g.n + ' 单 ' + IN.sg3(x.g.t) + ' 吨' + x.extra + (x.c.length ? '，前 ' + Math.min(topN, x.c.length) + ' 个：' + head(x.c) : '')).join('\n')
    + '\n出库吨数按计划关联的实际出库算，直发没有计划不进漏斗，未来日期的出库单不算。'
    + (sp.notes.length ? '（' + sp.notes.join('；') + '）' : '');
  return { text: text, table: rows, data: { from: sp.a, to: sp.b, levels: { plan: L.l1, approved: L.l2, shipped: L.l3, settled: L.l4 }, gaps: { unapproved: g1, unshipped: g2, unsettled: g3 } } };
}
module.exports = { answer, ROLES, MAX_TOPN };
