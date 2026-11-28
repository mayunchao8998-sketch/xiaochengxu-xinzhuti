// 生成文件，禁止手改：正本 cloudfunctions/ai/consignrep.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 322a46f4dfaf5911aff1076b2d20021ddf13b3ea06203a5023f9a2320d8ecda8
// -*- coding: utf-8 -*-
'use strict';
// 2026-10-30 问200-7／漏B／漏C：集采分公司、物资贸易总部的人，周报、经营报告、主动提醒、每日要点出「本单位吨数版」。
//   全部程序算、不进模型；只用本单位寄存单（data.ledgerOrders）和本单位寄存计划（data.scopedPlans），一个钱字段都不读、不出。
//   库龄按数量先进先出（入库先到先出），只出档（≤15、16～30、31～60、>60 天），不出精确天数和批次单号。
//   自营版（周报、经营报告、提醒、日报）一字不变：只有 data.ledgerUnit(me) 非空才走这里
const core = require('./core.js');
const r3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
const t3 = n => r3(n).toFixed(3);
const cell = (label, v) => ({ label: label, v: v });
const ACTIVE = ['customer_submitted', 'pending', 'locked', 'approved'];
const BANDS = ['≤15天', '16～30天', '31～60天', '>60天'];
function bandOf(days) {
  const d = Number(days) || 0;
  return d <= 15 ? BANDS[0] : d <= 30 ? BANDS[1] : d <= 60 ? BANDS[2] : BANDS[3];
}
// 问363（用户：出库最后必须以闻喜库为准）：出库单闻喜库填完（待库管确认／已完成／库管已确认）才算真出库，数量就是闻喜库填的数；没填的不算出库
const wxFilled = o => o.mode !== 'out' || o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wbConfirmed === true;
const SPEC = s => require('./speckey.js').specKey(s);
// 本单位在库：数量先进先出，截到 asOf（未来单不算在库），作废不算，直发不进库
function stock(orders, asOf) {
  const map = {};
  (orders || []).forEach(o => {
    if (!o || o.voided === true || (o.mode !== 'in' && o.mode !== 'out') || !wxFilled(o)) return;
    if (String(o.date || '') > asOf) return;
    (o.items || []).forEach(it => {
      const w = Number(it && it.weight) || 0; if (!w || !it.spec) return;
      const k = SPEC(it.spec);
      if (!map[k]) map[k] = { ins: [], outW: 0 };
      if (o.mode === 'in' && w > 0) map[k].ins.push({ date: String(o.date || ''), w: w });
      else map[k].outW += Math.abs(w);
    });
  });
  const out = [];
  Object.keys(map).forEach(k => {
    const g = map[k]; g.ins.sort((a, b) => a.date.localeCompare(b.date));
    let left = g.outW, bal = 0, oldest = 0; const band = {};
    g.ins.forEach(b => {
      const take = Math.min(left, b.w); left -= take;
      const rem = b.w - take;
      if (rem > 0.0005) { const d = b.date ? days(b.date, asOf) : 0; bal += rem; oldest = Math.max(oldest, d); band[bandOf(d)] = r3((band[bandOf(d)] || 0) + rem); }
    });
    if (bal > 0.0005) out.push({ spec: k, bal: r3(bal), band: band, oldBand: bandOf(oldest), over: left > 0.0005 ? r3(left) : 0 });
    else if (left > 0.0005) out.push({ spec: k, bal: 0, band: {}, oldBand: '', over: r3(left) });
  });
  out.sort((a, b) => b.bal - a.bal || a.spec.localeCompare(b.spec));
  return out;
}
function days(a, b) { const n = Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); return Number.isFinite(n) ? Math.max(0, n) : 0; }
// 区间内本单位入库、出库吨（按规格）
function flow(orders, a, b) {
  const m = {}; let inW = 0, outW = 0;
  (orders || []).forEach(o => {
    if (!o || o.voided === true || (o.mode !== 'in' && o.mode !== 'out') || !wxFilled(o)) return;
    const d = String(o.date || ''); if (d < a || d > b) return;
    (o.items || []).forEach(it => {
      const w = Number(it && it.weight) || 0; if (!w || !it.spec) return;
      const k = SPEC(it.spec); if (!m[k]) m[k] = { inW: 0, outW: 0 };
      if (o.mode === 'in') { m[k].inW += w; inW += w; } else { m[k].outW += w; outW += w; }
    });
  });
  return { inW: r3(inW), outW: r3(outW), by: m };
}
const planW = p => r3(((p && p.rows) || []).reduce((s, r) => s + (Number(r && r.weight) || 0), 0));
function planSum(plans) {
  const s = { pending: 0, locked: 0, approved: 0, nPending: 0, bySpec: {} };
  (plans || []).forEach(p => {
    if (!p || ACTIVE.indexOf(p.status) < 0 || p.mode === 'direct') return;
    const w = planW(p);
    if (p.status === 'pending' || p.status === 'customer_submitted') { s.pending += w; s.nPending += 1; ((p.rows) || []).forEach(r => { if (r && r.spec) { const k = SPEC(r.spec); s.bySpec[k] = r3((s.bySpec[k] || 0) + (Number(r.weight) || 0)); } }); }
    else if (p.status === 'locked') s.locked += w;
    else s.approved += w;
  });
  s.pending = r3(s.pending); s.locked = r3(s.locked); s.approved = r3(s.approved);
  return s;
}
// 问522／523：不再把「不是集采就是本部」写死——有单位就用本人所属寄存单位名（本部沿用简称「本部」），没单位的兜底仍叫本部
function unitName(me) { const u = require('./data.js').ledgerUnit(me); return !u || u === '物资贸易总部' ? '本部' : u; }
// 周报／经营报告（吨数版）。kind：'week' 本周一到今天；'month' 本月 1 日到今天。区间过 unitSpan（整周、整月），月初头 7 天停在上月末
function report(me, orders, plans, today, kind) {
  const T2 = require('./tools2.js');
  const asOf = T2.ucMonthAsOf(me, today);
  const dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const a0 = kind === 'month' ? today.slice(0, 8) + '01' : core.ymdAdd(today, -dow);
  const [a, b] = T2.unitSpan(a0 > asOf ? asOf.slice(0, 8) + '01' : a0, asOf, asOf);
  const f = flow(orders, a, b), st = stock(orders, b), ps = planSum(plans);
  const bal = r3(st.reduce((s, x) => s + x.bal, 0));
  const u = unitName(me);
  const cells = [['入库（吨）', f.inW], ['出库（吨）', f.outW], ['结存（吨）', bal], ['待审批（吨）', ps.pending], ['已锁货（吨）', ps.locked]].map(x => ({ k: x[0], v: t3(x[1]) }));
  const specs = Object.keys(f.by).concat(st.map(x => x.spec)).filter((k, i, arr) => arr.indexOf(k) === i);
  const table = specs.map(k => {
    const fl = f.by[k] || { inW: 0, outW: 0 }, s = st.find(x => x.spec === k) || { bal: 0, oldBand: '' };
    return { 规格: k, '入库（吨）': t3(fl.inW), '出库（吨）': t3(fl.outW), '结存（吨）': t3(s.bal), 最老库龄: s.oldBand || '—' };
  });
  const head = (a === b ? a : a + ' 至 ' + b) + ' ' + u + '寄存账';
  const lines = [head + '：入库 ' + t3(f.inW) + ' 吨，出库 ' + t3(f.outW) + ' 吨，结存 ' + t3(bal) + ' 吨。'];
  if (ps.nPending) lines.push('待审批计划 ' + ps.nPending + ' 笔，共 ' + t3(ps.pending) + ' 吨。');
  const old = st.filter(x => x.oldBand === BANDS[3]);
  if (old.length) lines.push('库龄超过 60 天的规格：' + old.slice(0, 5).map(x => x.spec).join('、') + '。');
  return { text: lines.join(''), data: { cells: cells }, table: table, period: [a, b], asOf: b, consign: u };
}
// 主动提醒（吨数版）：C01 库龄 >60 天、C02 待审批吨超过在库（缺口）、C03 本月没出过库的在库规格
function remind(me, orders, plans, today) {
  const T2 = require('./tools2.js'), asOf = T2.ucMonthAsOf(me, today);
  const st = stock(orders, asOf), ps = planSum(plans), items = [];
  st.filter(x => x.band[BANDS[3]] > 0).slice(0, 5).forEach(x => items.push({ id: 'C01', spec: x.spec, title: x.spec + ' 有压库超过 60 天的', grid: [cell('结存（吨）', t3(x.bal)), cell('>60天（吨）', t3(x.band[BANDS[3]]))], source: '本单位寄存账', action: '看出库计划' }));
  const lu0 = require('./data.js').ledgerUnit(me), apOk = !lu0 || require('./data.js').canApprove(me, { stockOwner: lu0 });   // 问744：批不了的账（杨晓锋点名集采）不提「待审批超在库」这类要他办的事
  if (apOk) Object.keys(ps.bySpec).forEach(k => {
    const s = st.find(x => x.spec === k), bal = s ? s.bal : 0, need = ps.bySpec[k];
    if (need - bal > 0.0005) items.push({ id: 'C02', spec: k, title: k + ' 待审批吨数超过在库', grid: [cell('待审批（吨）', t3(need)), cell('在库（吨）', t3(bal)), cell('缺口（吨）', t3(need - bal))], source: '本单位寄存账', action: '核入库' });
  });
  const mStart = asOf.slice(0, 8) + '01', moved = flow(orders, mStart, asOf).by;
  const slow = st.filter(x => x.bal > 0 && !(moved[x.spec] && moved[x.spec].outW > 0)).slice(0, 5).map(x => ({ spec: x.spec, grid: [cell('结存（吨）', t3(x.bal)), cell('最老库龄', x.oldBand)] }));
  const res = { ver: 'c200-1', role: 'consign', unit: unitName(me), items: items, na: [] };
  if (slow.length) res.slow = slow;
  if (!items.length) res.calm = unitName(me) + '寄存账今天没有要提醒的。';
  return res;
}
// 每日要点（吨数版，替换全公司日报的行情、出库建议、最老库存）
function daily(me, orders, plans, today) {
  const T2 = require('./tools2.js'), asOf = T2.ucMonthAsOf(me, today);
  const st = stock(orders, asOf), ps = planSum(plans);
  return { unit: unitName(me), asOf: asOf, grid: [cell('结存（吨）', t3(st.reduce((s, x) => s + x.bal, 0))), cell('待审批（吨）', t3(ps.pending)), cell('已锁货（吨）', t3(ps.locked))],
    oldest: st.filter(x => x.bal > 0).sort((x, y) => BANDS.indexOf(y.oldBand) - BANDS.indexOf(x.oldBand)).slice(0, 5).map(x => ({ spec: x.spec, bal: x.bal, ageBand: x.oldBand })) };
}
// 问句是不是要周报／经营报告（去掉报告类词后不剩别的钱词）
const REPORT_RE = /周报|月报|经营报告|经营情况|经营|报告|汇报|总结|文稿/;
function reportAsk(q, moneyRe) {
  const t = String(q || '');
  if (!REPORT_RE.test(t)) return '';
  const rest = t.replace(/周报|月报|经营报告|经营情况|经营|报告|汇报|总结|文稿/g, '');   // 导出、研判不去掉：照旧拒（两单位不出导出件、不出研判）
  if (moneyRe && moneyRe.test(rest)) return '';
  return /月报|本月|这个月|月度/.test(t) ? 'month' : 'week';
}
module.exports = { stock, flow, planSum, report, remind, daily, reportAsk, bandOf, BANDS, REPORT_RE };
