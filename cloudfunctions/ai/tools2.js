// 2026-09-24 AI 开放（规格-AI开放-价格成本批次-20260924 §三、§四；用户直接下令「AI 限制都要开放」，审核定稿）。
// 8 个新工具 + 扩 4 个。铁律同 core.js：涨跌、差额、合计、百分比、均价一律程序在这里算好，模型只照念。只读，一个都不写库。
// 红线（§一）：R1 业务经理只算自己名下、分公司领导只算本单位的钱；R2 客户不给任何绝对价；R3 闻喜库无 AI；
// R4 进价内部共享、库管和客户不给成本列，批次毛利只给公司领导和运维；R6 只查不办。
const core = require('./core.js');
const data = require('./data.js');
const P = require('./price.js');
const { normSpec } = require('./specs.js');
const CN = require('./custname.js');
const ST12 = require('./state12.js');

const t3 = n => Number(n || 0).toFixed(3);
const r2 = n => Math.round(Number(n || 0) * 100) / 100;
const r1 = n => Math.round(Number(n || 0) * 10) / 10;
const w2 = n => (Number(n || 0) / 10000).toFixed(3);
const sgn = n => (n > 0 ? '涨 ' : (n < 0 ? '跌 ' : '持平 ')) + (n ? Math.abs(r2(n)) + ' 元/吨' : '');
const own = (me, o) => !!o && !!o.salesOpenid && (o.salesOpenid === me._openid || (!!me.oldOpenid && o.salesOpenid === me.oldOpenid));
const isTop = me => !!me && (me.role === 'admin' || (me.role === 'boss' && !data.unitScope(me)));
const showCode = o => { const t = String((o && o.ticketNo) || '').trim(); return (o && (o.mode === 'out' || o.mode === 'direct') && /^SJTH-\d{6}-\d{3}$/.test(t)) ? t : String((o && o.code) || ''); };
function span(args, today, back) {
  let a = args.from || args.start || '', b = args.to || args.end || '';
  if (!b) b = today;
  if (!a) a = back === 'month' ? today.slice(0, 8) + '01' : (back === 'today' ? b : core.ymdAdd(b, -(back || 30)));
  if (a > b) { const x = a; a = b; b = x; }
  if (core.daysFrom(a, b) > 366) a = core.ymdAdd(b, -366);
  return [a, b];
}
const md = d => String(d || '').slice(5);
// 用哪份单：钱类按范围（业务经理名下 / 分公司本单位 / 公司领导全部）；库存、进价全公司一本账
async function scoped(env, me) { return env.ownOrders ? env.ownOrders() : data.scopedOrders(me); }

// ① 逐日价格和涨跌
async function priceHistory(me, args, today, env) {
  const s = args.spec;
  if (!s) return { text: '请说是哪个规格。', table: [] };
  const [a, b] = span(args, today, 30);
  const ps = await env.prices();
  const pub = core.publishedSeries(ps, s, b).filter(x => x.date >= a);
  const m0 = P.millOf(ps, s, a), m1 = P.millOf(ps, s, b), g0 = P.priceOf(ps, s, a), g1 = P.priceOf(ps, s, b);
  const chg = (m0 && m1) ? m1 - m0 : 0;
  // 变价的日子：发布日里和前一个发布价不一样的
  const ch = []; let prev = m0;
  pub.forEach(x => { if (prev && x.mill !== prev) ch.push({ date: x.date, mill: x.mill, d: x.mill - prev }); prev = x.mill; });
  if (me.role === 'guest') {
    // 客户版（审核 09-24 定①、09-19 口径）：只给区间涨跌额（方向 + 数值）和变价次数，任何一天的绝对价都不给
    if (!m0 || !m1) return { text: s + ' 这段时间没有价格记录。', table: [] };
    return { text: s + ' ' + md(a) + ' 到 ' + md(b) + ' ' + sgn(chg) + '，期间变价 ' + ch.length + ' 次。',
      table: [{ 规格: s, 区间: a + ' 至 ' + b, 涨跌元每吨: r2(chg), 变价次数: ch.length }], data: { spec: s, from: a, to: b, chg: r2(chg), n: ch.length } };
  }
  if (!m0 || !m1) return { text: s + ' 这段时间取不到挂牌价。', table: [] };
  const days = []; for (let d = a; d <= b; d = core.ymdAdd(d, 1)) days.push({ d: d, m: P.millOf(ps, s, d) });
  const vals = days.filter(x => x.m > 0);
  const hi = vals.reduce((x, y) => (y.m > x.m ? y : x), vals[0]), lo = vals.reduce((x, y) => (y.m < x.m ? y : x), vals[0]);
  const avg = r2(vals.reduce((t, x) => t + x.m, 0) / vals.length);
  const pct = m0 ? r1(chg / m0 * 100) : 0;
  const spread = r2(m1 - g1);
  const text = s + ' 挂牌价 ' + a + ' 是 ' + m0 + '，' + b + ' 是 ' + m1 + '，' + sgn(chg) + '（' + (chg >= 0 ? '+' : '') + pct + '%）。'
    + '最高 ' + hi.m + '（' + hi.d + '），最低 ' + lo.m + '（' + lo.d + '），均价 ' + avg + '。变价 ' + ch.length + ' 次。'
    + '指导价 ' + g0 + ' → ' + g1 + '；挂牌比指导高 ' + spread + ' 元/吨。';
  return { text: text,
    // 审核 09-24：起止同一天（或变价日正好是起止日）表里不重复，按日期去重
    table: [{ 日期: a, 挂牌价: m0, 指导价: g0, 变动: '' }].concat(ch.slice(-18).map(x => ({ 日期: x.date, 挂牌价: x.mill, 指导价: P.priceOf(ps, s, x.date), 变动: (x.d > 0 ? '+' : '') + x.d })), [{ 日期: b, 挂牌价: m1, 指导价: g1, 变动: '' }])
      .filter((row, i, arr) => arr.findIndex(y => y.日期 === row.日期) === i),
    data: { spec: s, from: a, to: b, mill0: m0, mill1: m1, chg: r2(chg), pct: pct, hi: hi.m, hiDate: hi.d, lo: lo.m, loDate: lo.d, avg: avg, n: ch.length, changes: ch.map(x => x.date), guide0: g0, guide1: g1, guideChg: r2(g1 - g0), spread: spread } };
}

// ② 入库批次（一张入库单 × 一个规格 = 一批，同周报批次涨跌 batchLots）
async function inboundBatches(me, args, today, env) {
  const s = args.spec ? normSpec(args.spec) : '';
  const os = await env.orders(), ps = await env.prices();
  const truckOf = {}; os.forEach(o => { if (o && o.mode === 'in') truckOf[String(o.code || '')] = String(o.truck || ''); });
  const res = P.batchLots(os, ps, { start: '0000-00-00', end: today, today: today });
  let lots = [];
  res.specs.forEach(sp => { if (!s || sp.spec === s) sp.lots.forEach(L => lots.push(Object.assign({ spec: sp.spec }, L))); });
  if (args.from || args.to) { const [a, b] = span(args, today, 30); lots = lots.filter(L => L.inDate >= a && L.inDate <= b); }
  lots.sort((x, y) => (y.inDate + y.code).localeCompare(x.inDate + x.code));
  const n = Math.max(1, Math.min(20, Number(args.n) || (/上批|最近一批/.test(String(args.q || '')) ? 1 : 5)));
  const pick = lots.slice(0, n);
  if (!pick.length) return { text: (s || '这个规格') + ' 没有入库批次。', table: [] };
  const money = me.role !== 'keeper';   // 库管不给价格列（同看板库管不看钱，审核 09-24 定②）
  const tot = pick.reduce((t, L) => t + L.inW, 0);
  const pw = pick.filter(L => L.cost > 0), avg = pw.length ? r2(pw.reduce((t, L) => t + L.cost * L.inW, 0) / pw.reduce((t, L) => t + L.inW, 0)) : 0;
  const L0 = pick[0], L1 = lots[1];
  let text = (n === 1 ? '上批' : '最近 ' + pick.length + ' 批') + (s ? ' ' + s : '') + '：';
  text += n === 1
    ? L0.inDate + ' 入库，单号 ' + L0.code + '，车 ' + (truckOf[L0.code] || '—') + '，' + t3(L0.inW) + ' 吨' + (money ? '，成本 ' + L0.cost + ' 元/吨' + (L0.est ? '（估）' : '') + '，当天指导价 ' + L0.g0 : '') + '，还剩 ' + t3(L0.left) + ' 吨。'
    : '合计 ' + t3(tot) + ' 吨' + (money && avg ? '，成本加权均价 ' + avg + ' 元/吨' : '') + '。';
  if (money && L1 && L0.spec === L1.spec && L0.cost > 0 && L1.cost > 0) text += '最新一批比上一批成本' + (L0.cost >= L1.cost ? '高 ' : '低 ') + Math.abs(r2(L0.cost - L1.cost)) + ' 元/吨。';
  return { text: text,
    // 2026-09-25 返修 31（审核 5h）：这些批次是 batchLots 按先进先出算的分析批次（不是实物批次），每批带匹配方式
    table: pick.map(L => Object.assign({ 日期: L.inDate, 规格: L.spec, 单号: L.code, 匹配方式: '先进先出测算', 车牌: truckOf[L.code] || '', 吨: t3(L.inW) },
      money ? { 成本价: L.cost + (L.est ? '（估）' : ''), 当日指导价: L.g0 } : {}, { 剩余吨: t3(L.left), 库龄天: core.daysFrom(L.inDate, today) })),
    data: { n: pick.length, tons: r2(tot), avgCost: money ? avg : undefined, lots: pick.map(L => Object.assign({ date: L.inDate, code: L.code, tons: L.inW, left: L.left }, money ? { cost: L.cost, est: L.est, guide: L.g0 } : {})) } };
}

// ③ 出库 / 发货
async function outbound(me, args, today, env) {
  const [a, b] = span(args, today, 'today');
  const money = me.role !== 'keeper';
  const os = me.role === 'keeper' ? await env.orders() : await scoped(env, me);
  const s = args.spec ? normSpec(args.spec) : '', party = String(args.party || '').trim();
  const list = os.filter(o => o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && String(o.date || '') >= a && String(o.date || '') <= b
    && (me.role !== 'sales' || own(me, o)) && (!party || CN.custOf(o).indexOf(party) >= 0));
  const bySpec = {}, byParty = {}, rows = [];
  let cars = 0, w = 0, sale = 0, dW = 0;
  list.forEach(o => {
    const its = (o.items || []).filter(it => !s || normSpec(it.spec) === s);
    if (!its.length) return;
    const plates = {}; its.forEach(it => { const p = core.normPlate(it.truck || o.truck || ''); if (p) plates[p] = 1; });
    cars += Math.max(1, Object.keys(plates).length);
    its.forEach(it => {
      const x = Number(it.weight || 0), amt = Number(it.saleAmount || 0), k = normSpec(it.spec), c = CN.custOf(o);
      w += x; sale += amt; if (o.mode === 'direct') dW += x;
      (bySpec[k] = bySpec[k] || { w: 0, sale: 0 }).w += x; bySpec[k].sale += amt;
      (byParty[c] = byParty[c] || { w: 0, sale: 0 }).w += x; byParty[c].sale += amt;
      if (rows.length < 20) rows.push(Object.assign({ 日期: o.date, 单号: showCode(o), 车牌: o.truck || '', 客户: c, 规格: k, 吨: t3(x) }, o.mode === 'direct' ? { 方式: '直发' } : {}, money ? { 售价: Number(it.salePrice || 0) || '', 金额: r2(amt) } : {}));
    });
  });
  const when = a === b ? (a === today ? '今天' : a) : a + ' 至 ' + b;
  if (!cars) return { text: when + (me.role === 'sales' ? '您名下' : '') + '没有出库。', table: [] };
  const sp = Object.keys(bySpec).sort((x, y) => bySpec[y].w - bySpec[x].w);
  const pt = Object.keys(byParty).sort((x, y) => byParty[y].w - byParty[x].w);
  const text = when + (me.role === 'sales' ? '您名下' : '') + '发货 ' + cars + ' 车、' + t3(w) + ' 吨' + (dW ? '（其中直发 ' + t3(dW) + ' 吨）' : '') + (money ? '，销售额 ' + w2(sale) + ' 万元' : '') + '。'
    + '按规格：' + sp.slice(0, 5).map(k => k + ' ' + t3(bySpec[k].w) + ' 吨').join('，') + '。'
    + '按客户：' + pt.slice(0, 5).map(k => k + ' ' + t3(byParty[k].w) + ' 吨').join('，') + '。';
  return { text: text, table: rows, data: { cars: cars, tons: r2(w), sale: money ? r2(sale) : undefined, direct: r2(dW),
    bySpec: sp.map(k => Object.assign({ spec: k, tons: r2(bySpec[k].w) }, money ? { sale: r2(bySpec[k].sale) } : {})),
    byParty: pt.map(k => Object.assign({ party: k, tons: r2(byParty[k].w) }, money ? { sale: r2(byParty[k].sale) } : {})) } };
}

// ④ 按维度毛利（规格 / 客户 / 单 / 批次）
async function margin(me, args, today, env) {
  const GB = { spec: 'spec', party: 'party', order: 'order', batch: 'batch', 规格: 'spec', 客户: 'party', 单: 'order', 单据: 'order', 批次: 'batch', 批: 'batch' };
  // 2026-09-24 隔离复核 Q8：按枚举校验（hasOwnProperty，防 __proto__ / constructor 这类摸到原型上），不认的回提示、不按默认算
  const gk = typeof args.groupBy === 'string' ? args.groupBy : (args.groupBy === undefined ? 'spec' : null);
  if (gk === null || !Object.prototype.hasOwnProperty.call(GB, gk)) return { text: '按什么算？可以按规格、客户、单或批次。', table: [] };
  const by = GB[gk];
  const [a, b] = span(args, today, 'month');
  const s = args.spec ? normSpec(args.spec) : '', party = String(args.party || '').trim(), code = String(args.code || '').trim();
  const ps = await env.prices();
  if (by === 'batch') {
    // 批次毛利只给公司领导和运维（同周报批次涨跌，审核 09-24 定③）
    if (!isTop(me)) return { text: '批次毛利这一项看不了，只有公司领导和运维能看。', table: [], refused: true };
    const res = P.batchLots(await env.orders(), ps, { start: a, end: b, today: today });
    const rows = [];
    res.specs.forEach(sp => { if (!s || sp.spec === s) sp.lots.forEach(L => { if (!code || L.code === code) rows.push(Object.assign({ spec: sp.spec }, L)); }); });
    if (!rows.length) return { text: '这段时间没有涉及的批次。', table: [] };
    const sold = rows.filter(L => L.gpTon !== null);
    const earn = sold.filter(L => L.gpTon > 0).length, lose = sold.filter(L => L.gpTon < 0).length;
    const tbd = rows.filter(L => L.costPending).length;
    // 2026-09-24 D25 ③⑦（Codex 第七八轮正式回复）：AI 和页面、Excel、Word 同一套标签——逐行标「先进先出测算」，毛利叫「测算毛利（未扣资金成本）」，半批缺价的写「成本待核」
    return { text: a + ' 至 ' + b + (s ? ' ' + s : '') + ' 涉及 ' + rows.length + ' 批，赚 ' + earn + ' 批、亏 ' + lose + ' 批' + (tbd ? '、成本待核 ' + tbd + ' 批' : '') + '（先进先出测算，不是实物批次；测算毛利未扣资金成本）。',
      table: rows.slice(0, 20).map(L => ({ 规格: L.spec, 批次: L.code, 匹配方式: '先进先出测算', 入库日: L.inDate, 成本价: L.cost + (L.est ? '（估）' : ''), 已出吨: t3(L.outW),
        '每吨测算毛利（未扣资金成本）': L.costPending ? '成本待核（可计 ' + t3(L.pricedW) + ' 吨）' : (L.gpTon === null ? '未出库' : L.gpTon), '合计测算毛利（未扣资金成本）': L.gpSum === null ? '' : L.gpSum })),
      data: { n: rows.length, earn: earn, lose: lose, costPending: tbd, method: '先进先出测算', lots: rows.map(L => ({ spec: L.spec, code: L.code, cost: L.cost, costPending: !!L.costPending, gpTon: L.gpTon, gpSum: L.gpSum })) } };
  }
  // 成本按公司一本账的加权均价（同经营报告、core.bizWindow）；卖出的单按范围（名下 / 本单位 / 全部）
  const avg = core.avgAsOf((await env.orders()).filter(o => o && !o.voided), ps, b);
  const os = await scoped(env, me);
  const g = {};
  os.forEach(o => {
    if (!o || o.voided || (o.mode !== 'out' && o.mode !== 'direct')) return;
    const dt = String(o.date || ''); if (dt < a || dt > b) return;
    if (me.role === 'sales' && !own(me, o)) return;
    const c = CN.custOf(o), oc = showCode(o);
    if (party && c.indexOf(party) < 0) return;
    if (code && oc !== code && String(o.code || '') !== code) return;
    (o.items || []).forEach(it => {
      const k = normSpec(it.spec); if (s && k !== s) return;
      const w = Number(it.weight || 0), sale = Number(it.saleAmount || 0);
      const cost = o.mode === 'direct' ? P.lineCost(it, o.date, ps).amount : w * (avg[k] || 0);
      const key = by === 'spec' ? k : (by === 'party' ? c : oc);
      const x = g[key] || (g[key] = { w: 0, sale: 0, cost: 0 });
      x.w += w; x.sale += sale; x.cost += cost;
    });
  });
  const keys = Object.keys(g).sort((x, y) => (g[y].sale - g[y].cost) - (g[x].sale - g[x].cost));
  if (!keys.length) return { text: a + ' 至 ' + b + ' 没有卖出的货。', table: [] };
  const T = keys.reduce((t, k) => ({ w: t.w + g[k].w, sale: t.sale + g[k].sale, cost: t.cost + g[k].cost }), { w: 0, sale: 0, cost: 0 });
  const gross = T.sale - T.cost, rate = T.sale > 0 ? r1(gross / T.sale * 100) : null;
  const unit = me.role === 'boss' && data.unitScope(me) ? data.unitScope(me) : (me.role === 'sales' ? '您名下' : '');
  const text = unit + a + ' 至 ' + b + (s ? ' ' + s : '') + (party ? ' ' + party : '') + '：销售 ' + t3(T.w) + ' 吨、' + r2(T.sale) + ' 元，成本 ' + r2(T.cost) + ' 元，毛利 ' + r2(gross) + ' 元' + (rate === null ? '' : '（毛利率 ' + rate + '%）') + '。';
  return { text: text,
    table: keys.slice(0, 20).map(k => ({ 组: k, 销售吨: t3(g[k].w), 销售额: r2(g[k].sale), 成本: r2(g[k].cost), 毛利: r2(g[k].sale - g[k].cost), 毛利率: g[k].sale > 0 ? r1((g[k].sale - g[k].cost) / g[k].sale * 100) + '%' : '—' })),
    data: { tons: r2(T.w), sale: r2(T.sale), cost: r2(T.cost), gross: r2(gross), rate: rate, groups: keys.map(k => ({ key: k, tons: r2(g[k].w), sale: r2(g[k].sale), cost: r2(g[k].cost), gross: r2(g[k].sale - g[k].cost) })) } };
}

// ⑤ 销售（成交价）
async function sales(me, args, today, env) {
  const [a, b] = span(args, today, 'month');
  const os = await scoped(env, me);
  const party = String(args.party || '').trim(), s = args.spec ? normSpec(args.spec) : '';
  const mine = os.filter(o => o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && (me.role !== 'sales' || own(me, o)));
  if (me.role === 'sales' && party && !mine.some(o => CN.custOf(o).indexOf(party) >= 0)) return { text: '这个客户不在您名下，看不了。', table: [], refused: true };
  const deals = [], byMgr = {};
  mine.forEach(o => {
    const dt = String(o.date || ''); if (dt < a || dt > b) return;
    const c = CN.custOf(o); if (party && c.indexOf(party) < 0) return;
    (o.items || []).forEach(it => {
      const k = normSpec(it.spec); if (s && k !== s) return;
      const p = Number(it.salePrice || 0), w = Number(it.weight || 0); if (!(p > 0)) return;
      deals.push({ date: dt, party: c, spec: k, w: w, p: p, amt: Number(it.saleAmount || 0) || w * p });
      const m = String(o.salesManager || '—'); (byMgr[m] = byMgr[m] || { w: 0, amt: 0 }).w += w; byMgr[m].amt += Number(it.saleAmount || 0) || w * p;
    });
  });
  if (!deals.length) return { text: a + ' 至 ' + b + ' 没有成交记录。', table: [] };
  deals.sort((x, y) => y.date.localeCompare(x.date));
  const W = deals.reduce((t, x) => t + x.w, 0), A = deals.reduce((t, x) => t + x.amt, 0);
  const hi = deals.reduce((x, y) => (y.p > x.p ? y : x)), lo = deals.reduce((x, y) => (y.p < x.p ? y : x));
  const avgP = W > 0 ? r2(A / W) : 0;
  let text = a + ' 至 ' + b + (party ? ' ' + party : '') + (s ? ' ' + s : '') + '：成交 ' + deals.length + ' 笔、' + t3(W) + ' 吨、' + r2(A) + ' 元，成交均价 ' + avgP + ' 元/吨，最高 ' + hi.p + '（' + hi.date + '），最低 ' + lo.p + '（' + lo.date + '）。';
  const mg = Object.keys(byMgr).sort((x, y) => byMgr[y].w - byMgr[x].w);
  if (me.role !== 'sales' && mg.length > 1) text += '按业务经理：' + mg.slice(0, 5).map(m => m + ' ' + t3(byMgr[m].w) + ' 吨').join('，') + '。';
  return { text: text, table: deals.slice(0, 20).map(x => ({ 日期: x.date, 客户: x.party, 规格: x.spec, 吨: t3(x.w), 单价: x.p })),
    data: { n: deals.length, tons: r2(W), amount: r2(A), avg: avgP, hi: hi.p, lo: lo.p, byManager: me.role !== 'sales' ? mg.map(m => ({ name: m, tons: r2(byMgr[m].w) })) : undefined } };
}

// ⑥ 我该办的（按岗位；给单号查到哪一步）
async function approvals(me, args, today, env) {
  const code = String(args.code || '').trim();
  const pls = await env.plans();
  const os = (me.role === 'sales' || me.role === 'boss') ? await scoped(env, me) : await env.orders();
  if (code) {
    const p = me.role === 'purchase' ? null : pls.filter(x => String(x.schemeCode || x.code || '') === code && (me.role !== 'sales' || ((x._openid === me._openid || own(me, x)) && !data.handedAway(me, x))))[0];   // 2026-09-24 返修 30
    // 2026-09-24 隔离复核 Q6：物采只认入库类单号（同 I5），出库单、计划一律查不到
    const o = p ? null : os.filter(x => (showCode(x) === code || String(x.code || '') === code) && (me.role !== 'sales' || own(me, x)) && (me.role !== 'purchase' || x.mode === 'in'))[0];
    const st = p ? ST12.of('plan', p) : (o ? ST12.of('order', o) : null);
    if (!st) return { text: '没找到这张单，或者不在您能看的范围里。', table: [] };
    // 2026-09-25 审核 5f F7：AI 认「证据未补齐」等小签（同 api stateView.flags；客户只给异常 / 差异 / 改单三类）
    const fl = (ST12.flags(p ? 'plan' : 'order', p || o, me) || []).filter(f => me.role !== 'guest' || ['exception', 'diff', 'csChange', 'paused'].indexOf(f.key) >= 0).map(f => f.label);
    return { text: code + ' 现在是「' + st.label + '」' + (st.next ? '，下一步：' + st.next : '') + (fl.length ? '；' + fl.join('、') : '') + '。', table: [{ 单号: code, 状态: st.label, 标记: fl.join('、') }], data: { code: code, state: st.label, flags: fl } };
  }
  const items = [];
  const add = (k, arr) => items.push({ k: k, n: arr.length, codes: arr.slice(0, 10) });
  if (me.role === 'boss' || me.role === 'admin') add('待审批计划', pls.filter(p => p.status === 'pending').map(p => p.schemeCode || p.code || ''));
  // 2026-09-25 审核 5f F7：库管结束重拍的出库单，等公司领导 / 运维接受缺证（同 permtable acceptGap：分公司领导不行）
  if (me.role === 'admin' || (me.role === 'boss' && !data.unitScope(me))) add('待接受缺证', os.filter(o => !o.voided && o.gapPending === true).map(showCode));
  if (me.role === 'keeper' || me.role === 'admin') {
    add('待导出提货单', pls.filter(p => p.status === 'approved' && p.exported !== true).map(p => p.schemeCode || ''));
    add('待确认凭证', os.filter(o => !o.voided && o.mode === 'out' && (ST12.of('order', o) || {}).code === 'keeper_confirm').map(showCode));
    add('未核实到货', os.filter(o => !o.voided && o.mode === 'in' && o.verified !== true).map(o => o.code || ''));
  }
  if (me.role === 'purchase' || me.role === 'admin') {
    add('待对账结算', os.filter(o => !o.voided && o.mode === 'in' && o.settleStatus !== 'settled').map(o => o.code || ''));
    add('进项票未核销', os.filter(o => !o.voided && o.mode === 'in' && o.settleStatus === 'settled' && o.invoiceStatus !== 'invoiced').map(o => o.code || ''));
  }
  if (me.role === 'sales') {
    const mo = os.filter(o => !o.voided && (o.mode === 'out' || o.mode === 'direct') && own(me, o));
    const mp = pls.filter(p => (p._openid === me._openid || own(me, p)) && !data.handedAway(me, p));   // 返修 30
    add('待确认客户计划', mp.filter(p => p.status === 'customer_submitted').map(p => p.schemeCode || ''));
    add('待开结算单', mo.filter(o => o.mode === 'out' && o.saleSettleStatus !== 'settled').map(showCode));
    add('待开票', mo.filter(o => o.saleSettleStatus === 'settled' && o.saleInvoiceStatus !== 'invoiced').map(showCode));
  }
  const has = items.filter(x => x.n);
  const unit = me.role === 'boss' && data.unitScope(me) ? data.unitScope(me) : '';
  return { text: has.length ? (unit ? unit + '：' : '') + has.map(x => x.k + ' ' + x.n + ' 张').join('，') + '。' : '现在没有等您办的。',
    table: items.map(x => ({ 待办: x.k, 张数: x.n, 单号: x.codes.join('、') })), data: { items: items } };
}

// ⑦ 车辆趟次（口径同 api vehicleTrips；领导一律不给客户存货趟次）
async function vehicleTrips(me, args, today, env) {
  const k = core.normPlate(args.truck || '');
  if (!k || k.length < 5) return { text: '请给完整车牌。', table: [] };
  const [a, b] = span(args, today, 'month');
  const trips = await data.vehicleTrips(me, k, a, b);
  if (!trips.length) return { text: '这辆车 ' + a + ' 至 ' + b + ' 没有您能看的趟次。', table: [] };   // 不回显车牌：看不了的车连「有这辆车」都不说
  const W = trips.reduce((t, x) => t + x.w, 0);
  // 审核 09-24 定：客户的趟不给单号（同 api qVehicle / 返修 I7），只给日期、规格、吨数、状态
  const guest = me.role === 'guest';
  return { text: k + ' ' + a + ' 至 ' + b + ' 拉了 ' + trips.length + ' 趟、' + t3(W) + ' 吨。',
    table: trips.slice(0, 20).map(x => Object.assign({ 日期: x.date, 进出: x.dir === 'in' ? '进' : '出' }, guest ? {} : { 单号: x.code }, { 规格: x.spec || '', 吨: t3(x.w), 状态: x.state || '' })),
    data: { truck: k, trips: trips.length, tons: r2(W) } };
}

// ⑧ 建龙厂库存
async function millStock(me, args) {
  const m = await data.millStock();
  if (!m || !(m.rows || []).length) return { text: '还没有录建龙厂库存。', table: [] };
  const s = args.spec ? normSpec(args.spec) : '';
  const dia = s ? Number((s.match(/Φ(\d+)/) || [])[1] || 0) : 0;
  const rows = m.rows.filter(r => !dia || Number((String(r.name || '').match(/(\d+)/) || [])[1] || 0) === dia);
  const tons = r => (r.multi ? Number(r.e4 || 0) + Number(r.e5 || 0) + Number(r.ty || 0) : Number(r.stock || 0));
  const T = rows.reduce((t, r) => t + tons(r), 0);
  return { text: '建龙厂库存（截至 ' + (m.asOf || '—') + '）' + (s ? s + ' 一档' : '') + '合计 ' + t3(T) + ' 吨。',
    table: rows.slice(0, 20).map(r => ({ 品类: r.cat || '', 规格: r.name || '', 吨: t3(tons(r)) })), data: { asOf: m.asOf || '', tons: r2(T) } };
}

const ANSWER = { priceHistory, inboundBatches, outbound, margin, sales, approvals, vehicleTrips, millStock };
module.exports = { ANSWER: ANSWER, span: span, isTop: isTop, showCode: showCode };
