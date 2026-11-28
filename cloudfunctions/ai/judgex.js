// -*- coding: utf-8 -*-
// 问167：研判不能只有一句「偏少」。原先模型只拿到一天的数，写「若近几日日均出库高于这个数，库存会往下走」——自己没查，靠假设。
// 现在由程序在研判（用户问研判，或回答里已带了判断句）时补查对比数，算好数格、风险点、建议对象；模型只写结论句。
//   · 数全是程序用现成取数口径算的（订单进出库、core.stockBySpec、tools2 的毛利工具＝FIFO），不新增口径；
//   · 数格：标签在上数在下，单位写进标签，吨 3 位、万元 3 位、元 2 位千分位；
//   · 风险点和建议由模板拼，数来自上面的数格，建议指向一个具体岗位（物采、业务经理、财务、领导）；
//   · 「若／如果／假如……」开头的假设句一律剔除（有数据就不许假设）；
//   · 岗位闸：只对本岗位能用的工具补数；拒答、客户、闻喜库一律不补。
'use strict';
const core = require('./core.js');
const T2 = require('./tools2.js');
const SK = x => { try { return require('./speckey.js').specKey(x); } catch (e) { return String(x); } };
const CN = require('./custname.js');

const t3 = n => Number(n || 0).toFixed(3);
const w3 = n => (Number(n || 0) / 10000).toFixed(3);
const money2 = n => Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// 问953 轮9：可撑天数全站一个口径——与 getRunout 同样按整天取整（原来这里 toFixed(1) 出 13.5，那边出 13，同屏自相矛盾）
const days0 = x => String(Math.round(Number(x)));
const pct1 = (a, b) => (b > 0 ? ((a - b) / b * 100).toFixed(1) + '%' : '—');
const isOut = o => !!o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && !o.stockOwner;
const isIn = o => !!o && !o.voided && o.mode === 'in' && !o.stockOwner;
const inW = o => { const n = Number(o.totalWeight); return Number.isFinite(n) && n !== 0 ? n : (o.items || []).reduce((s, it) => s + Number(it.weight || 0), 0); };
const outW = o => (o.items || []).reduce((s, it) => s + Number(it.weight || 0), 0);

// 判断句信号：回答里已经带了研判味道，或用户问的就是研判
const SIGNAL = /偏(少|多|高|低|慢|快|紧)|建议|风险|理由|判断|说明了?|节奏|压力|不足|紧张|充足|下滑|上升|走低|走高/;
// 假设句：句首或「理由：」后面跟「若／如果／假如／倘若／要是」——有数据可查，就不许假设
const HYP_SENT = /(^|[。！？；\n])\s*(?:理由[:：]\s*)?(?:若|如果|假如|倘若|要是)[^。！？；\n]*[。！？；]?/g;
function stripHyp(text) {
  const t = String(text == null ? '' : text);
  const r = t.replace(HYP_SENT, (m, p) => p || '').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
  return r.length ? r : t;
}
const hasHyp = text => { HYP_SENT.lastIndex = 0; const r = HYP_SENT.test(String(text || '')); HYP_SENT.lastIndex = 0; return r; };

// 工具 → 研判域
const DOMAIN = { getArrivals: 'arrivals', getInboundBatches: 'arrivals', getOutbound: 'outbound', getSales: 'sales', getMySales: 'sales',
  getStock: 'stock', getRunout: 'stock', getHolding: 'stock', getMargin: 'margin', getMyProfit: 'margin', getUnbilled: 'unbilled',
  getCustOverview: 'customer', getCustomer: 'customer' };
const ROLE_DOMAIN = { arrivals: ['boss', 'admin', 'keeper', 'purchase'], outbound: ['boss', 'admin', 'sales', 'keeper'], sales: ['boss', 'admin', 'sales'],
  stock: ['boss', 'admin', 'keeper', 'purchase', 'sales'], margin: ['boss', 'admin', 'sales'], unbilled: ['boss', 'admin', 'sales'], customer: ['boss', 'admin', 'sales'] };

function sumOutBetween(os, a, b, spec) {
  let w = 0, cars = 0;
  os.forEach(o => { if (!isOut(o)) return; const d = String(o.date || ''); if (d < a || d > b) return;
    (o.items || []).forEach(it => { if (spec && String(it.spec) !== spec) return; w += Number(it.weight || 0); }); if (!o.correctsCode) cars++; });
  return { w: w, cars: cars };
}
function sumInBetween(os, a, b) {
  let w = 0, cars = 0;
  os.forEach(o => { if (!isIn(o)) return; const d = String(o.date || ''); if (d < a || d > b) return; w += inW(o); cars++; });
  return { w: w, cars: cars };
}
const cell = (k, v) => ({ k: k, v: String(v) });
const days = (a, b) => core.daysFrom(a, b) + 1;

// 库存和撑几天：返回 { total, runDays, short: [{spec, bal, daily, run, gap}] }；gap＝按近 14 天日均补到 14 天要补的吨数
function stockPicture(os, ps, today) {
  const by = core.stockBySpec(os, ps, today), from = core.ymdAdd(today, -13);
  let total = 0, out14All = 0; const rows = [];
  Object.keys(by).forEach(k => {
    const bal = Number(by[k].bal || 0); if (bal <= 0) return;
    total += bal;
    let o14 = 0; os.forEach(o => { if (!isOut(o)) return; const d = String(o.date || ''); if (d < from || d > today) return; (o.items || []).forEach(it => { if (SK(it.spec) === k) o14 += Number(it.weight || 0); }); });
    out14All += o14;
    const daily = o14 / 14;
    rows.push({ spec: k, bal: bal, daily: daily, run: daily > 0 ? bal / daily : Infinity, gap: Math.max(0, daily * 14 - bal) });
  });
  const short = rows.filter(r => r.daily > 0).sort((x, y) => x.run - y.run).slice(0, 3);
  return { total: total, out14: out14All, daily: out14All / 14, runDays: out14All > 0 ? total / (out14All / 14) : null, short: short };
}

async function ordersOf(env, dom, me) {
  if (dom === 'arrivals' || dom === 'stock') return env.orders();
  return env.ownOrders ? env.ownOrders() : env.orders();
}

// 各域的构造：返回 { cells, risk, advice }；任何一步取不到就返回 null（不硬凑）
const BUILD = {
  async arrivals(c) {
    const { os, today, me, args, env, ps } = c;
    const d = String((args && args.date) || '').slice(0, 10) || ((c.data && c.data.date) || today);
    const dn = sumInBetween(os, d, d), w7 = sumInBetween(os, core.ymdAdd(d, -6), d), w30 = sumInBetween(os, core.ymdAdd(d, -29), d), lw = sumInBetween(os, core.ymdAdd(d, -7), core.ymdAdd(d, -7));
    const canOut = ROLE_DOMAIN.outbound.indexOf(me.role) >= 0;
    const cells = [cell('当日到货（吨）', t3(dn.w)), cell('当日到货（车）', dn.cars),
      cell('上周同日到货（吨）', t3(lw.w)), cell('近 7 天日均到货（吨）', t3(w7.w / 7)), cell('近 30 天日均到货（吨）', t3(w30.w / 30))];
    let risk = '', advice = '';
    if (canOut) {
      const o7 = sumOutBetween(os, core.ymdAdd(d, -6), d);
      cells.push(cell('近 7 天日均出库（吨）', t3(o7.w / 7)));
      const sp = stockPicture(os, ps, today);
      cells.push(cell('在库合计（吨）', t3(sp.total)));
      if (sp.runDays !== null) cells.push(cell('按近 14 天出库可撑（天）', days0(sp.runDays)));
      sp.short.forEach(r => cells.push(cell(r.spec + ' 补到 14 天缺口（吨）', t3(r.gap))));
      const gapPer = o7.w / 7 - w7.w / 7;
      if (gapPer > 0) risk = '近 7 天日均出库 ' + t3(o7.w / 7) + ' 吨，比日均到货 ' + t3(w7.w / 7) + ' 吨多 ' + t3(gapPer) + ' 吨，库存每天净减约 ' + t3(gapPer) + ' 吨' + (sp.runDays !== null ? '，在库 ' + t3(sp.total) + ' 吨约可撑 ' + days0(sp.runDays) + ' 天' : '') + '。';
      else risk = '近 7 天日均到货 ' + t3(w7.w / 7) + ' 吨不低于日均出库 ' + t3(o7.w / 7) + ' 吨，库存没有净减。';
      const worst = sp.short.filter(r => r.gap > 0)[0];
      advice = worst ? '建议：请物采先补 ' + worst.spec + '，近 14 天日均出库 ' + t3(worst.daily) + ' 吨，在库 ' + t3(worst.bal) + ' 吨，缺口 ' + t3(worst.gap) + ' 吨。' : '建议：请物采按现有到货节奏继续跟车，暂无规格缺口。';
    } else {
      risk = '当日到货 ' + t3(dn.w) + ' 吨，近 7 天日均 ' + t3(w7.w / 7) + ' 吨，上周同日 ' + t3(lw.w) + ' 吨。';
      advice = '建议：请物采核对在途车，对照近 30 天日均到货 ' + t3(w30.w / 30) + ' 吨安排。';
    }
    return { cells: cells, risk: risk, advice: advice };
  },
  async outbound(c) {
    const { os, today, args, data } = c;
    const a = String(args.from || args.start || '') || (data && data.from) || today, b = String(args.to || args.end || '') || today;
    const n = days(a, b), pb = core.ymdAdd(a, -1), pa = core.ymdAdd(a, -n);
    const cur = sumOutBetween(os, a, b), prev = sumOutBetween(os, pa, pb), m30 = sumOutBetween(os, core.ymdAdd(b, -29), b);
    const cells = [cell('本期出库（吨）', t3(cur.w)), cell('上期同长出库（吨）', t3(prev.w)), cell('环比（%）', pct1(cur.w, prev.w)),
      cell('本期日均（吨）', t3(cur.w / n)), cell('近 30 天日均（吨）', t3(m30.w / 30)), cell('本期车数（车）', cur.cars)];
    const byParty = {}; const byPrev = {};
    os.forEach(o => { if (!isOut(o)) return; const d = String(o.date || ''); const cu = CN.custOf(o);
      if (d >= a && d <= b) byParty[cu] = (byParty[cu] || 0) + outW(o); else if (d >= pa && d <= pb) byPrev[cu] = (byPrev[cu] || 0) + outW(o); });
    const top = Object.keys(byParty).sort((x, y) => byParty[y] - byParty[x])[0];
    const drop = Object.keys(byPrev).map(k => ({ k: k, d: (byParty[k] || 0) - byPrev[k] })).sort((x, y) => x.d - y.d)[0];
    let risk = '', advice = '';
    if (prev.w > 0 && cur.w < prev.w) risk = '本期出库 ' + t3(cur.w) + ' 吨，比上期 ' + t3(prev.w) + ' 吨少 ' + t3(prev.w - cur.w) + ' 吨（' + pct1(cur.w, prev.w) + '）。';
    else if (top && cur.w > 0 && byParty[top] / cur.w >= 0.5) risk = '第一大客户 ' + top + ' 占本期出库 ' + (byParty[top] / cur.w * 100).toFixed(1) + '%（' + t3(byParty[top]) + ' 吨），集中度偏高。';
    else risk = '本期出库 ' + t3(cur.w) + ' 吨，上期 ' + t3(prev.w) + ' 吨，环比 ' + pct1(cur.w, prev.w) + '，没有下滑。';
    if (drop && drop.d < 0) advice = '建议：请业务经理回访 ' + drop.k + '，本期比上期少提 ' + t3(-drop.d) + ' 吨。';
    else advice = '建议：请业务经理继续跟进 ' + (top || '主要客户') + ' 的提货计划。';
    return { cells: cells, risk: risk, advice: advice };
  },
  async sales(c) {
    const { os, today, args } = c;
    const a = String(args.from || args.start || '') || today.slice(0, 8) + '01', b = String(args.to || args.end || '') || today;
    const n = days(a, b), pb = core.ymdAdd(a, -1), pa = core.ymdAdd(a, -n);
    const agg = (x, y) => { let w = 0, amt = 0; const pty = {}; os.forEach(o => { if (!isOut(o)) return; const d = String(o.date || ''); if (d < x || d > y) return;
      (o.items || []).forEach(it => { const wt = Number(it.weight || 0), p = Number(it.salePrice || 0); if (!(p > 0)) return; const am = Number(it.saleAmount || 0) || wt * p; w += wt; amt += am; const cu = CN.custOf(o); pty[cu] = (pty[cu] || 0) + wt; }); }); return { w: w, amt: amt, pty: pty }; };
    const cur = agg(a, b), prev = agg(pa, pb);
    const ap = cur.w > 0 ? cur.amt / cur.w : 0, pp = prev.w > 0 ? prev.amt / prev.w : 0;
    const cells = [cell('本期成交（吨）', t3(cur.w)), cell('上期同长成交（吨）', t3(prev.w)), cell('环比（%）', pct1(cur.w, prev.w)),
      cell('本期平均成交价（元/吨）', money2(ap)), cell('上期平均成交价（元/吨）', money2(pp)), cell('本期日均成交（吨）', t3(cur.w / n))];
    const dd = Object.keys(prev.pty).map(k => ({ k: k, d: (cur.pty[k] || 0) - prev.pty[k] })).sort((x, y) => x.d - y.d)[0];
    let risk = '', advice = '';
    if (prev.w > 0 && cur.w < prev.w) risk = '成交 ' + t3(cur.w) + ' 吨，比上期 ' + t3(prev.w) + ' 吨少 ' + t3(prev.w - cur.w) + ' 吨（' + pct1(cur.w, prev.w) + '）。';
    else if (pp > 0 && ap < pp) risk = '平均成交价 ' + money2(ap) + ' 元/吨，比上期 ' + money2(pp) + ' 元/吨低 ' + money2(pp - ap) + ' 元。';
    else risk = '成交 ' + t3(cur.w) + ' 吨，上期 ' + t3(prev.w) + ' 吨，环比 ' + pct1(cur.w, prev.w) + '，平均成交价没有走低。';
    advice = dd && dd.d < 0 ? '建议：请业务经理先回访 ' + dd.k + '，比上期少成交 ' + t3(-dd.d) + ' 吨。' : '建议：请业务经理保持现有客户节奏。';
    return { cells: cells, risk: risk, advice: advice };
  },
  async stock(c) {
    const { os, today, ps, me } = c;
    const sp = stockPicture(os, ps, today);
    const m = { in7: sumInBetween(os, core.ymdAdd(today, -6), today), out7: sumOutBetween(os, core.ymdAdd(today, -6), today) };
    const cells = [cell('在库合计（吨）', t3(sp.total)), cell('近 14 天日均出库（吨）', t3(sp.daily)), cell('按近 14 天出库可撑（天）', sp.runDays === null ? '—' : days0(sp.runDays)),
      cell('近 7 天日均到货（吨）', t3(m.in7.w / 7)), cell('近 7 天日均出库（吨）', t3(m.out7.w / 7))];
    sp.short.forEach(r => cells.push(cell(r.spec + ' 可撑（天）', isFinite(r.run) ? days0(r.run) : '—')));
    const w = sp.short.filter(r => r.gap > 0)[0];
    const risk = w ? w.spec + ' 在库 ' + t3(w.bal) + ' 吨，近 14 天日均出库 ' + t3(w.daily) + ' 吨，约可撑 ' + days0(w.run) + ' 天，补到 14 天缺口 ' + t3(w.gap) + ' 吨。' : '可撑天数最短的三个规格都已够 14 天，在库合计 ' + t3(sp.total) + ' 吨。';
    const advice = w ? (me.role === 'purchase' || me.role === 'keeper' || me.role === 'admin' || me.role === 'boss' ? '建议：请物采先补 ' + w.spec + ' ' + t3(w.gap) + ' 吨。' : '建议：请跟物采确认 ' + w.spec + ' 的补货。') : '建议：请库管按现有节奏出库，暂不用补。';
    return { cells: cells, risk: risk, advice: advice, gaps: w ? [{ spec: w.spec, gap: t3(w.gap) }] : [] };
  },
  async margin(c) {
    const { me, today, args, env } = c;
    const a = String(args.from || args.start || '') || today.slice(0, 8) + '01', b = String(args.to || args.end || '') || today;
    const n = days(a, b), pb = core.ymdAdd(a, -1), pa = core.ymdAdd(a, -n);
    const cur = await T2.ANSWER.margin(me, Object.assign({}, args, { groupBy: 'spec', from: a, to: b }), today, env);
    const prev = await T2.ANSWER.margin(me, Object.assign({}, args, { groupBy: 'spec', from: pa, to: pb }), today, env);
    if (!cur || !cur.data || cur.refused || cur.data.gross === undefined) return null;
    const pd = prev && prev.data && prev.data.gross !== undefined ? prev.data : null;
    const cells = [cell('本期毛利（万元）', w3(cur.data.gross)), cell('上期同长毛利（万元）', pd ? w3(pd.gross) : '—'), cell('本期毛利率（%）', cur.data.rate === null || cur.data.rate === undefined ? '—' : Number(cur.data.rate).toFixed(1)),
      cell('上期毛利率（%）', pd && pd.rate !== null && pd.rate !== undefined ? Number(pd.rate).toFixed(1) : '—'), cell('本期销售（吨）', t3(cur.data.tons)), cell('本期销售额（万元）', w3(cur.data.sale))];
    const gs = (cur.data.groups || []).slice().sort((x, y) => x.gross - y.gross), low = gs[0];
    let risk = '', advice = '';
    if (low && low.gross < 0) risk = low.key + ' 本期毛利 ' + w3(low.gross) + ' 万元，为负（FIFO 口径）。';
    else if (pd && cur.data.gross < pd.gross) risk = '毛利 ' + w3(cur.data.gross) + ' 万元，比上期 ' + w3(pd.gross) + ' 万元少 ' + w3(pd.gross - cur.data.gross) + ' 万元。';
    else risk = '毛利 ' + w3(cur.data.gross) + ' 万元' + (pd ? '，上期 ' + w3(pd.gross) + ' 万元' : '') + '，没有下滑（FIFO 口径）。';
    advice = low ? '建议：请业务经理核对 ' + low.key + ' 的报价，它是本期毛利最低的一组（' + w3(low.gross) + ' 万元）。' : '建议：请业务经理保持现有报价。';
    return { cells: cells, risk: risk, advice: advice };
  },
  async unbilled(c) {
    const { os, today } = c;
    const list = os.filter(o => isOut(o) && o.saleSettleStatus === 'settled' && o.saleInvoiceStatus !== 'invoiced');
    if (!list.length) return null;
    const tot = list.reduce((s, o) => s + Number(o.totalSale || 0), 0);
    const age = o => core.daysFrom(String(o.date || ''), today);
    const old = list.slice().sort((x, y) => age(y) - age(x))[0];
    const over30 = list.filter(o => age(o) > 30);
    const by = {}; list.forEach(o => { const k = String(o.party || '—'); by[k] = (by[k] || 0) + Number(o.totalSale || 0); });
    const top = Object.keys(by).sort((x, y) => by[y] - by[x])[0];
    const sumIn = (x, y) => list.reduce((t, o) => { const d = String(o.date || ''); return d >= x && d <= y ? t + Number(o.totalSale || 0) : t; }, 0);
    const n30 = sumIn(core.ymdAdd(today, -29), today), p30 = sumIn(core.ymdAdd(today, -59), core.ymdAdd(today, -30));
    const cells = [cell('未开票（单）', list.length), cell('未开票合计（万元）', w3(tot)), cell('最久一单（天）', age(old)), cell('超 30 天（单）', over30.length), cell('最大客户未开票（万元）', w3(by[top])),
      cell('近 30 天新增未开票（万元）', w3(n30)), cell('前 30 天新增未开票（万元）', w3(p30))];
    const risk = '最久一单 ' + (old.code || '') + ' 已 ' + age(old) + ' 天未开票，超 30 天的有 ' + over30.length + ' 单；未开票最多的是 ' + top + '，' + w3(by[top]) + ' 万元。';
    const advice = '建议：请业务经理联系 ' + top + ' 补开票资料，开票由财务办理。';
    return { cells: cells, risk: risk, advice: advice };
  },
  async customer(c) {
    const { os, today, args } = c;
    const party = String(args.party || '').trim(); if (!party) return null;
    const mine = os.filter(o => isOut(o) && CN.custOf(o).indexOf(party) >= 0);
    const seg = (x, y) => { let w = 0, k = 0; mine.forEach(o => { const d = String(o.date || ''); if (d < x || d > y) return; w += outW(o); if (!o.correctsCode) k++; }); return { w: w, k: k }; };
    const cur = seg(core.ymdAdd(today, -29), today), prev = seg(core.ymdAdd(today, -59), core.ymdAdd(today, -30));
    const last = mine.map(o => String(o.date || '')).sort().pop() || '';
    const cells = [cell('近 30 天提货（吨）', t3(cur.w)), cell('前 30 天提货（吨）', t3(prev.w)), cell('环比（%）', pct1(cur.w, prev.w)), cell('近 30 天提货（车）', cur.k), cell('距上次提货（天）', last ? core.daysFrom(last, today) : '—')];
    const risk = prev.w > 0 && cur.w < prev.w ? party + ' 近 30 天提货 ' + t3(cur.w) + ' 吨，比前 30 天 ' + t3(prev.w) + ' 吨少 ' + t3(prev.w - cur.w) + ' 吨（' + pct1(cur.w, prev.w) + '）。' : party + ' 近 30 天提货 ' + t3(cur.w) + ' 吨，前 30 天 ' + t3(prev.w) + ' 吨，没有下滑。';
    const advice = '建议：请业务经理' + (prev.w > 0 && cur.w < prev.w ? '本周回访 ' + party + '，了解减量原因。' : '继续跟进 ' + party + ' 的下一次提货计划。');
    return { cells: cells, risk: risk, advice: advice };
  }
};

// 主入口。返回 { cells, risk, advice, domain } 或 null。
//   cx: { me, outs, q, mode, env, today, ps? }
async function build(cx) {
  const me = cx.me, outs = (cx.outs || []).filter(o => o && !o.denied && o.result && !o.result.error && !o.result.refused);
  if (!me || me.role === 'guest' || me.role === 'wenxi' || !outs.length) return null;
  // 真调 ea2e36e1 D207：按客户／规格／单号查出来是空的，而补数用的是全公司口径（不认这些筛选），会把别家客户的占比挂在空结果后面；这种情形不补。
  //   没带筛选的空结果（昨天没到货）本身就是判断依据，照补
  const flt = o => { const g = (o && o.args) || {}; return !!(g.party || g.spec || g.code || g.plate || g.truck); };
  if (cx.outs.some(o => o && !o.denied && flt(o)) && require('./assistant.js').allEmptyOuts(cx.outs.filter(o => o && !o.denied))) return null;
  const last = outs.slice().reverse().find(o => DOMAIN[o.tool]);
  if (!last) return null;
  const dom = DOMAIN[last.tool];
  if (ROLE_DOMAIN[dom].indexOf(me.role) < 0) return null;
  // 分公司、科室领导：到货、库存、毛利的公司口径不给，补数也不给（同工具自己的拒答）
  if (me.role === 'boss' && require('./data.js').unitScope(me) && (dom === 'arrivals' || dom === 'margin' || dom === 'stock')) return null;
  const env = cx.env, today = cx.today;
  try {
    const os = await ordersOf(env, dom, me);
    const ps = dom === 'arrivals' || dom === 'stock' ? await env.prices() : null;
    const r = await BUILD[dom]({ me: me, os: os, ps: ps, today: today, args: last.args || {}, data: (last.result && last.result.data) || {}, env: env });
    if (r && r.cells) r.cells = r.cells.filter(c => c && !/^(—|-|)$/.test(String(c.v)));   // 问232-⑨：取不到的格整格不出，不写「—」占位
    if (!r || !r.cells || !r.cells.length) return null;
    return Object.assign({ domain: dom }, r);
  } catch (e) { return null; }
}
// 是否该补：用户问的就是研判，或回答里已经带了判断句
//   「请说明起止日期」是向用户要日期，不是判断句：先剔掉「请说明／请告知／请给」这类请求再认信号词
const REQ_ASK = /请(说明|告知|告诉|提供|给出?)[^。！？\n]{0,20}/g;
const wanted = (mode, text) => mode === '研判' || SIGNAL.test(String(text || '').replace(REQ_ASK, ' '));

module.exports = { build, wanted, stripHyp, hasHyp, SIGNAL, DOMAIN, stockPicture };
