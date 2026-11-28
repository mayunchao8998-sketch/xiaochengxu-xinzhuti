// 2026-10-18 问089-2：经营数字成品工具。数字全由程序算好，模型只挑工具、念结果。
// 做法：不另写一套算法，每个工具都从现有意图的结构化结果里取数（breakeven／sellHold／credit／bizSummary／margin／holding／guidePrice），
//   所以和看板、盈亏页同一个函数同一个结果，岗位闸、分公司领导取整、周快照、先进先出口径全部原样继承；
//   本模块只做：取数→换算→按「结论在前、来源和取数截至在后」拼一句话。基于学来的第 L135、L116、L369、L416 条。
// 子编号：089-2-1 采购价 / 089-2-2 报价空间 / 089-2-3 保本价(先进先出) / 089-2-4 压 N 天利息 / 089-2-5 亏本判断 / 089-2-6 钱够不够 / 089-2-7 周报差额 / 089-2-8 毛利多规格对比 / 089-2-9 库存货值
//   089-2-10 快路径 fastMatch
// 第 4 项（同名不同数，只记录不改，AI 现在用哪个）：见本文件末尾 SAME_NAME 注释表。
const core = require('./core.js');
const P = require('./price.js');
const { normSpec, resolveSpec } = require('./specs.js');
const { specKey } = require('./speckey.js');

const REFUSE = () => ({ text: '这一项看不了。', table: [], refused: true });
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const pos = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
// 元：两位小数加千分位；吨、万元：三位小数
const yuan = v => (Math.round(num(v) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wan = v => (num(v) / 10000).toFixed(3);
const ton = v => (Math.round(num(v) * 1000) / 1000).toFixed(3);
const sgn = v => (v >= 0 ? '赚 ' : '亏 ') + yuan(Math.abs(v)) + ' 元';
const tail = (src, env) => {
  const at = env && typeof env.asOf === 'function' ? String(env.asOf() || '') : '';
  return '来源：' + src + (at ? '，取数截至 ' + at : '') + '。';
};

// 各工具允许的岗位（与 INTENTS 同口径；库管、客户一律没有，业务经理只看自己范围由底层意图裁）
const ROLES = {
  fnPurchase: ['boss', 'admin', 'purchase', 'sales'],
  fnQuoteRoom: ['boss', 'admin', 'purchase', 'sales'],
  fnBreakevenFifo: ['boss', 'admin', 'purchase', 'sales'],
  fnHoldInterest: ['boss', 'admin', 'purchase', 'sales'],
  fnLossJudge: ['boss', 'admin', 'purchase', 'sales'],   // 问736：业务经理放开（金额全开、只读）
  fnCash: ['boss', 'admin', 'sales'],
  fnWeekDiff: ['boss', 'admin', 'sales'],   // 问737：业务经理只比本人名下的销售、毛利（进货不答）
  fnMarginCmp: ['boss', 'admin', 'sales'],
  fnStockValue: ['boss', 'admin', 'purchase', 'sales'],
  fnSumReport: ['boss', 'admin', 'sales'],   // 问1093-16：总结报告（岗位同 bizSummary；各节再按子工具自己的岗位／账本裁，拒的节不出）
  fnMonthTrial: ['boss', 'admin']   // 问089-5-04：月末试结，岗位同 api actQMonthTrial（fundSeeOk：运维，或不挂单位的公司领导）
};

async function answer(me, intent, args, today, env, H) {
  args = args || {};
  if (!me || (ROLES[intent] || []).indexOf(me.role) < 0) return REFUSE();
  if (intent === 'fnPurchase' && !args.spec) { const sp = spreadPolicy(me, args.q || (env && env.askQ)); if (sp) return sp; }   // 问147-3：无规格且问的是价差口径＝答 P04（同样判岗）
  const ask = (i, a) => (H.INTENTS[i].roles.indexOf(me.role) >= 0 ? H.answerCore(me, i, a, today, env) : Promise.resolve(REFUSE()));
  const F = { fnPurchase, fnQuoteRoom, fnBreakevenFifo, fnHoldInterest, fnLossJudge, fnCash, fnWeekDiff, fnMarginCmp, fnStockValue, fnMonthTrial, fnSumReport }[intent];
  if (!F) return { text: '没有这个工具。', table: [] };
  return F(me, args, today, env, H, ask);
}

// ---------- 089-2-1 采购价：指导价（建龙价）－当期价差（一般 103＝运费 93＋让价 10） ----------
async function fnPurchase(me, a, today, env, H, ask) {
  const s = normSpec(a.spec || '');
  if (!s) return { text: '请说清是哪个规格，我才能给采购价。', table: [] };
  const ps = await env.prices();
  const mill = core.millOf(ps, s, today), pri = P.priceOf(ps, s, today);
  const g = pos(a.guide);
  if (g) {
    // 用户给了指导价：采购价＝给的指导价－今天这个规格的价差
    const spread = mill > 0 && pri > 0 ? core.r2(mill - pri) : 0;
    if (!(spread > 0)) return { text: s + ' 今天取不到价差，算不出采购价。', table: [] };
    const p = core.r2(g - spread);
    return { text: s + ' 指导价 ' + yuan(g) + ' 元/吨时，采购价 ' + yuan(p) + ' 元/吨（指导价 ' + yuan(g) + ' － 价差 ' + yuan(spread) + (spread === 103 ? '，价差＝运费 93＋让价 10' : '') + '）。' + tail('价格库当期价差', env),
      table: [{ 项目: '指导价', 元每吨: yuan(g) }, { 项目: '价差', 元每吨: yuan(spread) }, { 项目: '采购价', 元每吨: yuan(p) }],
      data: { spec: s, guide: g, spread: spread, purchase: p } };
  }
  const r = await ask('guidePrice', { spec: s });
  if (r.refused) return r;
  if (!(mill > 0 && pri > 0)) return { text: s + ' 今天价格库里没有价，算不出采购价。', table: [] };
  const spread = core.r2(mill - pri);
  return { text: s + ' 今天采购价 ' + yuan(pri) + ' 元/吨（指导价 ' + yuan(mill) + ' － 价差 ' + yuan(spread) + (spread === 103 ? '，价差＝运费 93＋让价 10' : '') + '）。' + tail('价格库当日价', env),
    table: [{ 项目: '指导价', 元每吨: yuan(mill) }, { 项目: '价差', 元每吨: yuan(spread) }, { 项目: '采购价', 元每吨: yuan(pri) }],
    data: { spec: s, guide: mill, spread: spread, purchase: pri } };
}

// ---------- 取保本结果（报价空间、保本价共用）：只认先进先出，没有先进先出数就不给（问770） ----------
async function breakevenOf(ask, a) {
  const r = await ask('breakeven', { spec: a.spec, quote: a.quote, freight: a.freight, region: a.region });
  if (r.refused || !r.breakeven) return { fail: r };
  const B = r.breakeven, fr = B.freight > 0 ? B.freight : 0;
  const fifo = B.fifo || null;
  const cost = core.r2(B.even + fr);   // breakeven 工具的 even 已是最老批先进先出保本（库里没货时是今日采购价）
  return { B: B, fifo: fifo, fr: fr, cost: cost, basis: fifo ? '先进先出（最老批 ' + fifo.code + '）' : (B.noStock ? '今日采购价（库里没这个货）' : '先进先出成本') };
}

// ---------- 089-2-2 报价空间 ----------
async function fnQuoteRoom(me, a, today, env, H, ask) {
  const quote = pos(a.quote);
  if (!quote) return { text: '请说清报价（元/吨），我才能算空间。', table: [] };
  const x = await breakevenOf(ask, a);
  if (x.fail) return x.fail;
  const B = x.B, concede = pos(a.concede), tons = pos(a.tons);
  const room = core.r2(quote - x.cost), roomC = core.r2(quote - concede - x.cost);
  const ps = await env.prices(), mill = core.millOf(ps, B.spec, today);
  const above = mill > 0 ? core.r2(quote - mill) : null;
  const eff = concede ? roomC : room;
  const loss = eff < 0;
  const head = loss ? '这个价亏本，每吨亏 ' + yuan(-eff) + ' 元' : '这个价能做，每吨赚 ' + yuan(eff) + ' 元';
  let t = B.spec + ' 报价 ' + yuan(quote) + ' 元/吨：' + head + '（按' + x.basis + '成本' + (x.fr ? '含运费 ' + yuan(x.fr) + ' 元/吨' : '，自提') + ' ' + yuan(x.cost) + ' 元/吨）。';
  t += '保本价 ' + yuan(x.cost) + ' 元/吨，每吨空间 ' + sgn(room) + '。';
  if (concede) t += '再让 ' + yuan(concede) + ' 元/吨后，每吨' + sgn(roomC) + '。';
  if (tons) t += '整单 ' + ton(tons) + ' 吨，毛利 ' + sgn(core.r2(eff * tons)) + '。';
  if (above !== null) t += '比今天指导价 ' + yuan(mill) + ' 元/吨' + (above >= 0 ? '高 ' : '低 ') + yuan(Math.abs(above)) + ' 元。';
  if (above !== null && above > 0) t = '不建议：报价高过今天指导价 ' + yuan(above) + ' 元/吨，大概率卖不动。' + t;   // G5
  if (loss) t += '亏本单事前可以拦，须领导确认后再报；成交后只能记账，不能撤。';
  t += tail('保本价工具（先进先出）', env);
  return { text: t, table: [{ 项目: '保本价', 元每吨: yuan(x.cost) }, { 项目: '报价', 元每吨: yuan(quote) }, { 项目: '每吨空间', 元每吨: yuan(room) }]
    .concat(concede ? [{ 项目: '让价后每吨', 元每吨: yuan(roomC) }] : []).concat(tons ? [{ 项目: '整单毛利', 元: yuan(core.r2(eff * tons)) }] : []),
    data: { spec: B.spec, quote: quote, concede: concede, tons: tons, cost: x.cost, room: room, roomAfter: roomC, order: tons ? core.r2(eff * tons) : null, aboveGuide: above, loss: loss, needLeader: loss, basis: x.basis } };
}

// ---------- 089-2-3 保本价：只按先进先出（问770 起不再给整仓均价对照） ----------
async function fnBreakevenFifo(me, a, today, env, H, ask) {
  const x = await breakevenOf(ask, { spec: a.spec, freight: a.freight, region: a.region });
  if (x.fail) return x.fail;
  const B = x.B, f = x.fifo;
  let t = B.spec + ' 保本价 ' + yuan(x.cost) + ' 元/吨（' + x.basis + (x.fr ? '，含运费 ' + yuan(x.fr) + ' 元/吨' : '，自提') + '）。';
  if (f) t += '最老批 ' + f.code + '（' + f.date + ' 入库）成本 ' + yuan(f.cost) + ' ＋ 库龄 ' + f.age + ' 天×' + core.HOLD + '＝库龄成本 ' + yuan(core.r2(f.age * core.HOLD)) + '。';
  t += tail('保本价工具', env);
  return { text: t, table: [{ 项目: '保本价', 元每吨: yuan(x.cost) }],
    data: { spec: B.spec, cost: x.cost, basis: x.basis, fifo: f ? { code: f.code, date: f.date, cost: f.cost, even: f.even } : null } };
}

// ---------- 089-2-4 压 N 天利息 ----------
async function fnHoldInterest(me, a, today, env, H) {
  const days = Math.floor(num(a.days));
  if (!(days > 0) || days > 3650) return { text: '请说清压多少天（1 到 3650）。', table: [] };
  let tons = pos(a.tons), s = normSpec(a.spec || ''), src = '您给的吨数';
  if (!tons) {
    if (!s) return { text: '请说清吨数或规格，我才能算利息。', table: [] };
    // 审核 10-19 问089-6-07 同源：业务经理只给规格时，在库吨与在库货值、压款同范围（公司完整进出库），否则恒答「库里没有货」
    const st = core.stockBySpec(me.role === 'sales' ? await env.orders() : await H.ownOrdersOf(env, me), await env.prices(), today)[specKey(s)];
    if (!st || !(st.bal > 0)) return { text: s + ' 现在库里没有货，请给个吨数。', table: [] };
    tons = st.bal; src = '在库吨数';
  }
  const per = core.r2(core.HOLD * days), total = core.r2(core.HOLD * tons * days);
  return { text: (s ? s + ' ' : '') + ton(tons) + ' 吨压 ' + days + ' 天，利息 ' + yuan(total) + ' 元（每吨 ' + yuan(per) + ' 元＝' + core.HOLD + ' 元/吨/天 × ' + days + ' 天）。' + tail(src + '＋库龄成本日率', env),
    table: [{ 项目: '吨数', 吨: ton(tons) }, { 项目: '天数', 天: String(days) }, { 项目: '利息', 元: yuan(total) }],
    data: { spec: s, tons: tons, days: days, perTon: per, interest: total, rate: core.HOLD } };
}

// ---------- 089-2-5 亏本单判断 ----------
async function fnLossJudge(me, a, today, env, H, ask) {
  const r = await ask('sellHold', { spec: a.spec, tons: a.tons, quote: a.quote, freight: a.freight });
  if (r.refused || !r.sellhold || r.sellhold.status !== 'ok') return r;
  const c = r.sellhold.cases, now = num(c[0].pnl), tons = pos(a.tons), quote = pos(a.quote);
  const loss = now < 0;
  let t = (loss ? '亏本：' : '不亏：') + H.normSpec(a.spec) + ' ' + ton(tons) + ' 吨按 ' + yuan(quote) + ' 元/吨现在卖，合计' + sgn(now) + '（每吨' + sgn(core.r2(now / tons)) + '）。';
  t += '压 30 天' + sgn(num(c[1].pnl)) + '，压 60 天' + sgn(num(c[2].pnl)) + '。';
  if (loss) t += '须领导确认；事前可以拦，成交后只能记账。';
  t += tail('卖还是压（先进先出）', env);
  return { text: t, table: [{ 项目: '现在卖', 元: yuan(now) }, { 项目: '压 30 天', 元: yuan(c[1].pnl) }, { 项目: '压 60 天', 元: yuan(c[2].pnl) }],
    data: { spec: H.normSpec(a.spec), tons: tons, quote: quote, pnl: now, perTon: core.r2(now / tons), loss: loss, needLeader: loss } };
}

// ---------- 089-2-6 可用现金够不够 ----------
async function fnCash(me, a, today, env, H, ask) {
  const w = pos(a.amountWan);
  if (!w) return { text: '请说清要多少万元。', table: [] };
  const r = await ask('credit', { amountWan: w });
  if (r.refused || !r.cash) return r;
  const left = num(r.cash.left), need = w * 10000, ok = need <= left;
  const t = '要 ' + wan(need) + ' 万元，可用 ' + wan(left) + ' 万元' + (ok ? '，够，剩 ' + wan(left - need) + ' 万元。' : '，不够，差 ' + wan(need - left) + ' 万元。')   // 问1004-139 四轮：结论词放在带数的首句里，不单独成「够。」一句（真模型会把开头的「够，」拆成独立短句，首句没数）
    + '可用＝额度 ' + wan(r.cash.limit) + ' － 已用 ' + wan(r.cash.used) + '（万元）。' + tail('预付额度', env);
  return { text: t, table: [{ 项目: '额度', 万元: wan(r.cash.limit) }, { 项目: '已用', 万元: wan(r.cash.used) }, { 项目: '可用', 万元: wan(left) }, { 项目: '要', 万元: wan(need) }],
    data: { need: need, left: left, enough: ok }, cash: r.cash };
}

// ---------- 089-2-7 周报差额（与上期同口径） ----------
async function fnWeekDiff(me, a, today, env, H, ask) {
  const r = await ask('bizSummary', { start: a.start, end: a.end });
  if (r.refused) return r;
  const d = r.data;
  if (!d || !d.diff || !d.prev) return r.text ? r : { text: '这段时间没有可比的上期数。', table: [] };
  const q = d.diff, ch = x => (x ? (x.d >= 0 ? '多 ' : '少 ') : '') ;
  const parts = [];
  parts.push('销售' + ch(q.saleW) + ton(Math.abs(q.saleW.d)) + ' 吨' + (q.saleW.pct === null || q.saleW.pct === undefined ? '' : '（' + (q.saleW.pct >= 0 ? '+' : '') + q.saleW.pct + '%）'));
  if (q.sale) parts.push('销售额' + ch(q.sale) + wan(Math.abs(q.sale.d)) + ' 万元');
  if (q.gross) parts.push('毛利' + ch(q.gross) + wan(Math.abs(q.gross.d)) + ' 万元');
  if (q.inW && me.role !== 'sales') parts.push('进货' + ch(q.inW) + ton(Math.abs(q.inW.d)) + ' 吨');
  if (q.inAmt && me.role !== 'sales') parts.push('进货额' + ch(q.inAmt) + wan(Math.abs(q.inAmt.d)) + ' 万元');
  // 问1004-138：差额和百分比由工具给成品字段（与成品句同口径同位数），模型照抄即可，不自己换位数
  const fin = [];
  const addF = (k, x, f, u) => { if (x) fin.push({ 项目: k, 方向: x.d >= 0 ? '多' : '少', 差额: f(Math.abs(x.d)) + ' ' + u, 百分比: (x.pct === null || x.pct === undefined) ? '' : ((x.pct >= 0 ? '+' : '') + x.pct + '%') }); };
  addF('销售量', q.saleW, ton, '吨'); addF('销售额', q.sale, wan, '万元'); addF('毛利', q.gross, wan, '万元');
  if (me.role !== 'sales') { addF('进货量', q.inW, ton, '吨'); addF('进货额', q.inAmt, wan, '万元'); }
  return { text: d.from + ' 至 ' + d.to + ' 比上期（' + d.prev.from + ' 至 ' + d.prev.to + '）：' + parts.join('，') + '。' + tail('经营汇总（与看板同口径）', env),
    table: [], data: { from: d.from, to: d.to, prev: d.prev, diff: q, 成品差额: fin } };
}

// ---------- 089-2-8 毛利多规格合计与两段对比 ----------
async function fnMarginCmp(me, a, today, env, H, ask) {
  const from = a.start || a.from || '', to = a.end || a.to || '';
  const T = H.T2;
  if (!T.ucYmdOk(from) || !T.ucYmdOk(to) || from > to) return { text: '请给起止日期（起日不晚于止日）。', table: [] };
  const n = core.daysFrom(from, to) + 1;
  let pf = a.prevStart || '', pt = a.prevEnd || '';
  if (!(T.ucYmdOk(pf) && T.ucYmdOk(pt))) { pt = core.ymdAdd(from, -1); pf = core.ymdAdd(pt, -(n - 1)); }
  const want = String(a.specs || '').split(/[,，、\s]+/).filter(Boolean).map(x => resolveSpec(x) || normSpec(x));   // 问1004-136 四轮（Z7e5627）：「18*9」这类缩写走全站共用的规格解析（specs.resolveSpec）归成全名，不再逐字比对而全是 0
  const g1 = await ask('margin', { groupBy: 'spec', from: from, to: to });
  if (g1.refused || !g1.data || !g1.data.groups) return g1.refused ? g1 : { text: g1.text || '这段时间没有可算的毛利。', table: [] };
  const g0 = await ask('margin', { groupBy: 'spec', from: pf, to: pt });
  const pick = r => { const G = (r.data && r.data.groups) || []; const sel = want.length ? G.filter(x => want.indexOf(x.key) >= 0) : G; return { tons: sel.reduce((s, x) => s + num(x.tons), 0), sale: sel.reduce((s, x) => s + num(x.sale), 0), gross: sel.reduce((s, x) => s + num(x.gross), 0), n: sel.length }; };
  const A = pick(g1), B = pick(g0);
  const d = A.gross - B.gross;
  const rate = x => (x.sale > 0 ? (x.gross / x.sale * 100).toFixed(1) + '%' : '—');
  return { text: from + ' 至 ' + to + (want.length ? ' ' + want.join('、') : ' 全部规格') + ' 毛利 ' + wan(A.gross) + ' 万元（销售 ' + ton(A.tons) + ' 吨，毛利率 ' + rate(A) + '），比前一段 ' + pf + ' 至 ' + pt + ' 的 ' + wan(B.gross) + ' 万元' + (d >= 0 ? '多 ' : '少 ') + wan(Math.abs(d)) + ' 万元。' + tail('毛利（先进先出）', env),
    table: [{ 时段: from + ' 至 ' + to, 销售吨: ton(A.tons), 毛利万元: wan(A.gross) }, { 时段: pf + ' 至 ' + pt, 销售吨: ton(B.tons), 毛利万元: wan(B.gross) }],
    data: { cur: A, prev: B, diff: d, from: from, to: to, pf: pf, pt: pt, method: 'FIFO' } };
}

// ---------- 089-2-9 库存货值（先进先出，与看板压款同一取数 stockBySpec.cost） ----------
async function fnStockValue(me, a, today, env, H, ask) {
  if (H.unitBoss(me)) return ask('holding', { spec: a.spec });   // 分公司／科室领导：只认周快照的压款，原样用库龄资金占用的回答
  const s = a.spec ? normSpec(a.spec) : '';
  // 2026-10-19 问089-6-07：业务经理看在库货值与「在库压款」同一范围（压款读公司完整进出库，10-17 pp45 定稿「业务经理可看在库货值」）；此前走 ownOrdersOf 只剩自己名下出库单，在库恒为 0。其余岗位取数不变，仍 FIFO
  const st = core.stockBySpec(me.role === 'sales' ? await env.orders() : await H.ownOrdersOf(env, me), await env.prices(), today);
  const rows = Object.keys(st).map(k => st[k]).filter(x => x && x.bal > 0 && (!s || specKey(x.spec) === specKey(s)));
  if (!rows.length) return { text: (s || '全部规格') + ' 现在库里没有货。', table: [] };
  const value = rows.reduce((t, x) => t + num(x.cost), 0), tons = rows.reduce((t, x) => t + num(x.bal), 0), noP = rows.reduce((t, x) => t + num(x.noPriceW), 0);
  return { text: (s || '全部规格') + ' 在库货值 ' + wan(value) + ' 万元（在库 ' + ton(tons) + ' 吨，先进先出成本）。' + (noP > 0 ? '其中 ' + ton(noP) + ' 吨暂无进价，未计入货值。' : '') + tail('在库成本（同看板压款）', env),
    table: rows.slice(0, 20).map(x => ({ 规格: x.spec, 在库吨: ton(x.bal), 货值万元: wan(x.cost) })),
    data: { value: core.r2(value), tons: core.r2(tons), noPriceW: core.r2(noP), method: 'FIFO' } };
}

// ---------- 问089-5-04 月末试结（只读，不写库） ----------
// 三口径（发生日、收到日、调整后入账）× 销售收入、采购成本、运费，外加迟到发票等差异合计。取数同 api 的 actQMonthTrial（monthtrial.js 同字节镜像）：
// 自营单（不含寄存货）、未作废；纯计算，不建集合、不写库。金额口径，没有毛利（所以不涉及 FIFO 成本层）；分公司／科室领导拒（同 fundSeeOk）。
async function fnMonthTrial(me, a, today, env, H, ask) {
  // 问1004-91：集采、本部领导出本家账（货主＝本人单位的单子，当作这本账自己的单算）；贸易分公司、科室领导仍拒
  const bkUnit = me && me.role === 'boss' && !me._lv && require('./orgunits.js').isConsignUnit(String(me.orgUnit || '')) ? String(me.orgUnit) : '';
  if (H.unitBoss(me) && !bkUnit) return REFUSE();
  const MT = require('./monthtrial.js');
  const m = a.month === undefined || a.month === null || a.month === '' ? String(today).slice(0, 7) : String(a.month);
  if (!MT.okMonth(m)) return { text: '月份格式不对（要 2026-10 这样）。', table: [] };
  const t = MT.trial({ orders: bkUnit ? (await env.ordersAll()).filter(o => String(o.stockOwner || '') === bkUnit) : await env.orders(), book: bkUnit, prices: await env.prices(), month: m, lineCost: P.lineCost });
  const row = n => t.table.filter(x => x.name === n)[0] || { occ: 0, recv: 0, adj: 0 };
  const names = ['销售收入', '采购成本', '运费'];
  return { text: m + ' 月末试结（只读）：' + names.map(n => n + ' 发生日 ' + wan(row(n).occ) + '、收到日 ' + wan(row(n).recv) + '、调整后入账 ' + wan(row(n).adj)).join('；') + ' 万元；差异合计 ' + wan(t.foot.amount) + ' 万元，迟到发票 ' + t.foot.lateInvoices + ' 张。' + tail('月末试结（金额口径，不含毛利）', env),
    table: t.table.map(x => ({ 项目: x.name, 发生日万元: wan(x.occ), 收到日万元: wan(x.recv), 调整后万元: wan(x.adj) })),
    data: { month: m, rows: t.table, diffAmount: t.foot.amount, lateInvoices: t.foot.lateInvoices, missing: t.foot.missing, method: 'monthtrial' } };
}

// 问1093-18-09：在库「较上期」＝现在在库吨 − 上期末在库吨；上期末在库同口径（同 fnStockValue 的取单、同 stockBySpec 截日：未来单不算在库、领导审批完才核减），
//   等于「本期末在库 − 本期入库 ＋ 本期出库」。没有对比期、分公司／科室领导（只认周快照）、读不出来：给 null，不造数
async function prevStockDiff(me, env, H, today, bd) {
  try {
    if (!bd || !bd.prev || !bd.prev.to || H.unitBoss(me)) return null;
    const ords = me.role === 'sales' ? await env.orders() : await H.ownOrdersOf(env, me), prs = await env.prices();
    const at = d => { const st = core.stockBySpec((ords || []).filter(o => String(o.date || '') <= d), prs, d); return Object.keys(st).reduce((t, k) => t + num(st[k].bal), 0); };
    const end = bd.to && String(bd.to) < String(today) ? String(bd.to) : String(today);   // 问1130-03：值与差同一截日——查过去的期按期末截，比的是「该期末 vs 上期末」，不是「今天 vs 上期末」
    const now = at(end), pv = at(String(bd.prev.to));
    const d = (Math.round((now - pv) * 1000) / 1000) || 0;   // 问1130-03：差为 0（含 −0）归一成 0，免得显示「-0.000」
    return { 差: d, 率: pv > 0.0005 ? (Math.round(d / pv * 1000) / 10) || 0 : null, 末: Math.round(now * 1000) / 1000 };
  } catch (e) { return null; }
}
// ---------- 问1093-16 总结报告：经营／库存／计划／客户／资金五节＋下一步，每节原文取自既有工具，这里不重算、不改一个数 ----------
// 各节走 ask（岗位、三本账、业务经理只看本人名下都由子工具自己裁）；子工具拒了或没数的节整节不出，不补、不猜。
// 「下一步」＝盈利要办的事（profitRemind：调价、压库、滞销、涨价没跟上、缺货）＋等我批的单（approvals），原文列出。
async function fnSumReport(me, a, today, env, H, ask) {
  // 期间照 bizSummary（period＝week／month／custom＋起止，缺省本周）。问1093-34：调用方同时给了 period＝month／week 和起止日期（如季度复盘填 month＋07-01～09-20），
  //   原来 period 压过起止，回的是本月，与问的期间对不上，模型再补取一遍经营数；现在给了完整起止就按起止取（＝custom），回包期间＝问的期间。
  const st = a.start || a.from, en = a.end || a.to;
  const per = { period: st && en ? 'custom' : a.period, start: st, end: en };
  const SEC = [
    ['经营', 'bizSummary', per],
    ['库存', 'fnStockValue', {}],
    ['计划', 'planProgress', {}],
    ['客户', 'custChange', {}],
    ['资金', 'credit', {}]
  ];
  // 下一步只收「真有事」的：profitRemind 的 remind 数组非空、approvals 的 data.total > 0（按结构判，不看文字）
  const NEXT = [['盈利提醒', 'profitRemind', {}, r => Array.isArray(r.remind) && r.remind.length > 0], ['待我审批', 'approvals', {}, r => !!(r.data && r.data.total > 0)]];
  const run = async list => {
    const out = [];
    for (const x of list) {
      let r = null;
      try { r = await ask(x[1], x[2]); } catch (e) { r = null; }
      if (r && !r.refused && r.text && !/^这一项看不了/.test(r.text) && (!x[3] || x[3](r))) out.push({ h: x[0], intent: x[1], text: String(r.text), table: r.table || [], data: r.data || null, brief: r.brief || null });
    }
    return out;
  };
  const secs = await run(SEC), nxt = await run(NEXT);
  if (!secs.length) return { text: '这一项看不了。', table: [], refused: true };
  const lines = [];
  secs.forEach(x => lines.push('【' + x.h + '】' + x.text));
  if (nxt.length) { lines.push('【下一步】'); nxt.forEach(x => lines.push('· ' + x.h + '：' + x.text)); }
  // 问1093-18 汇报版结构化字段：全部取自子工具已出的数（brief／data／原文），这里只摆放、不重算、不造数；缺的项整项不出
  const sent = t => String(t || '').split(/[。；;\n]/).map(z => z.trim()).filter(Boolean);
  const biz = secs.filter(x => x.intent === 'bizSummary')[0], stk = secs.filter(x => x.intent === 'fnStockValue')[0];
  const bd = biz && biz.data ? biz.data : null, bf = biz && biz.brief ? biz.brief : null;
  const metaOf = k => { const m = bf && Array.isArray(bf.meta) ? bf.meta.filter(z => z.k === k)[0] : null; return m ? String(m.v) : ''; };
  const cells = [];
  if (bd && bd.saleW !== null && bd.saleW !== undefined) cells.push({ 标签: '销售（吨）', 值: bd.saleW.toFixed(3), 较上期: bd.diff && bd.diff.saleW ? { 差: bd.diff.saleW.d, 率: bd.diff.saleW.pct } : null });
  if (bd && bd.gross !== null && bd.gross !== undefined) cells.push({ 标签: '毛利（万元）', 值: (Math.round(bd.gross / 10) / 1000).toFixed(3), 较上期: bd.diff && bd.diff.gross ? { 差: bd.diff.gross.d, 率: bd.diff.gross.pct } : null });
  if (stk && stk.data && stk.data.tons !== undefined && stk.data.tons !== null) { const pd = await prevStockDiff(me, env, H, today, bd), past = !!(bd && bd.to && String(bd.to) < String(today) && pd && pd.末 !== undefined); cells.push({ 标签: '在库（吨）', 值: ton(past ? pd.末 : stk.data.tons), 较上期: pd ? { 差: pd.差, 率: pd.率 } : null }); }   // 问1130-03：查过去的期，值也按期末，同差一个截日
  const unit = me && require('./orgunits.js').isConsignUnit(String(me.orgUnit || '')) ? String(me.orgUnit) : '山晋国贸';
  const 汇报 = {
    单位: unit,
    期间: { 起: bd ? bd.from : (st || ''), 止: bd ? bd.to : (en || ''), 对比期: bd && bd.prev ? { 起: bd.prev.from, 止: bd.prev.to } : null },
    口径: metaOf('口径') || (bf ? '' : '先进先出，当前测算'),
    总体: bf && bf.lead ? String(bf.lead) : '',
    数格: cells,
    分段要点: secs.map(x => ({ 节: x.h, 要点: (x.intent === 'bizSummary' && bf && Array.isArray(bf.pts) && bf.pts.length ? bf.pts.map(String) : sent(x.text)).slice(0, 4) })),
    需要定的事: nxt.map(x => ({ 项: x.h, 要点: sent(x.text).slice(0, 4) }))
  };
  return { text: lines.join('\n'), table: [],
    data: { method: 'sumreport', 节: secs.map(x => ({ 节: x.h, 工具: x.intent, 文: x.text })), 下一步: nxt.map(x => ({ 项: x.h, 工具: x.intent, 文: x.text })), 汇报: 汇报 } };
}

// ---------- 089-2-10 快路径：常见盈利问法由程序直接调成品工具、用模板句作答，不走模型 ----------
// 条件：不接上文、≤60 字、不带「为什么／怎么算／分析／预测」这类要讲道理的词；本岗位没这个工具就交回原流程
const WHY = /为什么|怎么算|怎么得|分析|预测|建议|应该|该不该|要不要|对比|比较|趋势|走势|原因/;
// 2026-10-26 问147-3：问「价差口径怎么算」是问口径，不是取某规格采购价。含 价差/103/让价 且含 口径/怎么算/构成/是什么/含义 ＝口径问句
const SPREAD_Q = /价差|103|让价/, SPREAD_ASK = /口径|怎么算|构成|是什么|含义/;
const isSpreadAsk = q => { const t = String(q == null ? '' : q); return SPREAD_Q.test(t) && SPREAD_ASK.test(t); };
// 问717：问「某岗位能不能看进价」是问口径（P06），不是取某规格采购价
const isSeeAsk = q => { const t = String(q == null ? '' : q); return /进价|采购价/.test(t) && /能看|可看|可以看|看得[到见]|能不能看|有没有权/.test(t); };
// 口径直答：只取 policy.js 原文（P04 价差口径、P06 进价可见），岗位按条目的 roles 判（不在 roles 的岗位 pick 为空＝不给）
function policyId(q) { return isSpreadAsk(q) ? 'P04' : isSeeAsk(q) ? 'P06' : ''; }
function spreadPolicy(me, q) {
  const id = me ? policyId(q) : '';
  const hit = id ? require('./policy.js').pick(me, q).filter(e => e.id === id)[0] : null;
  return hit ? { text: hit.text, table: [] } : null;
}
const can_ = (t, allowed) => Array.isArray(allowed) && allowed.indexOf(t) >= 0;
function fastMatch(q, allowed, hasHistory, specOf, role) {
  if (hasHistory) return null;
  const s0 = String(q == null ? '' : q).trim();
  // 口径直答放在 WHY（含「怎么算」）之前；只在本岗位 P04 可见、且能走采购价工具时命中，其余照旧交回原流程
  if (s0 && s0.length <= 60 && role && policyId(s0) && spreadPolicy({ role: role }, s0) && Array.isArray(allowed) && allowed.indexOf('getPurchasePrice') >= 0) return { id: 'n-policy', tool: 'getPurchasePrice', args: { policy: policyId(s0), q: s0 } };
  // 问737：指导价走势固定流程直出——只认「规格＋指导价走势」整句，别的带「走势」的问法（预测、会涨会跌、分析）仍交模型；默认近 30 天逐日指导价，数由程序算好
  const tm = s0.match(/^(.+?)\s*指导价走势$/);
  if (tm && specOf && Array.isArray(allowed) && allowed.indexOf('getPriceHistory') >= 0) { const sp = specOf(tm[1]); if (sp && String(sp).replace(/\s/g, '') === tm[1].replace(/\s/g, '')) return { id: 'n-trend', tool: 'getPriceHistory', args: { spec: sp } }; }
  // 问1093-16：「写个本周／本月总结」整句直出总结报告（固定流程，取数并行不靠模型挑）；带起止日期、对比、分析的问法交回原流程
  const sm = s0.match(/^(?:请|帮我|给我|麻烦)?\s*(?:写|出|做|来|生成)?\s*(?:一?个|一份|份)?\s*(本周|本月|这周|这个月|这月)?\s*(?:的)?(?:经营|工作)?(?:总结|复盘)(?:报告)?\s*[。！!？?]*$/);
  if (sm && can_('getSummaryReport', allowed)) return { id: 'n-sumrep', tool: 'getSummaryReport', args: /月/.test(sm[1] || '') ? { period: 'month' } : {} };
  if (!s0 || s0.length > 60 || WHY.test(s0)) return null;   // 长度与「为什么」类词按原问句判，口语改写不能把它们改没
  const s = require('./synonyms.js').normalize(s0);   // 问089-5-09：口语变体先归成规范说法
  const can = t => Array.isArray(allowed) && allowed.indexOf(t) >= 0;
  const spec = specOf ? specOf(s) : '';
  if (spec && (s.match(/\d{2}\s*[×xX*乘]\s*\d{1,5}/g) || []).length > 1) return null;   // 问717：一句里问了两个规格，不替用户挑一个，交回原流程
  const nums = (s.replace(/[Φφ]?\s*\d{2}\s*[×xX*乘]\s*\d{4}/g, ' ').match(/\d+(?:\.\d+)?/g) || []).map(Number);
  // 合并 089-2 审核：问句说送货（送到某地／运费）时，保本和报价空间要带地区算运费；认不出地区的不走快路径，交给模型
  const hitsR = require('./freight.js').FREIGHT.filter(f => f.v > 0 && ((f.region && s.indexOf(f.region) >= 0) || (f.label && s.indexOf(f.label) >= 0)));
  const hitR = hitsR.length && hitsR.every(f => f.v === hitsR[0].v) ? hitsR[0] : null;   // 同名地区运费不一样（如几个市都有「城区」）算认不出
  const deliver = /送|运费|运到|拉到/.test(s);
  if (deliver && !hitR && /保本|能不能卖|能卖吗|赚多少|赚不赚|亏吗|亏不亏|有得赚|还剩多少|让\s*\d/.test(s)) return null;
  const rg = deliver && hitR ? { region: hitR.region || hitR.city || hitR.label } : {};
  let m;
  if ((m = s.match(/(\d+(?:\.\d+)?)\s*万(?:元|块)?/)) && /钱.{0,4}够|够.{0,4}钱|够不够|够吗|额度.{0,3}够/.test(s) && /钱|额度|预付|够/.test(s) && can('getCashEnough')) return { id: 'n-cash', tool: 'getCashEnough', args: { amountWan: Number(m[1]) } };
  if ((m = s.match(/压\s*(\d+)\s*天/)) && /利息|多少钱|成本/.test(s) && can('getHoldInterest')) {
    const rest = s.replace(m[0], ''); const t = rest.match(/(\d+(?:\.\d+)?)\s*吨/);
    if (t || spec) return { id: 'n-hold', tool: 'getHoldInterest', args: Object.assign({ days: Number(m[1]) }, t ? { tons: Number(t[1]) } : {}, spec ? { spec: spec } : {}) };
    return null;
  }
  if (/货[值直]|压款|库存.{0,3}(值多少钱|多少钱|金额)/.test(s) && !nums.length && !/车|出了|出库|多少吨|几吨|库龄|多少天|几天|多久|多长时间|几个月|多少个月/.test(s0) && can('getStockValue')) return { id: 'n-value', tool: 'getStockValue', args: spec ? { spec: spec } : {} };   // 2026-10-24 d2702：问的是某几车／库龄时，整库货值答非所问，交回原流程
  if (spec && (m = s.match(/(?:再)?让\s*(\d+(?:\.\d+)?)/)) && nums.length >= 2 && can('getQuoteRoom')) {
    const cs = Number(m[1]), rest = nums.filter((x, i) => !(x === cs && nums.indexOf(x) === i && true));
    const quote = rest.filter(x => x >= 1000)[0];
    const tn = (s.match(/(\d+(?:\.\d+)?)\s*吨/) || [])[1];
    if (quote) return { id: 'n-room-c', tool: 'getQuoteRoom', args: Object.assign({ spec: spec, quote: quote, concede: cs }, tn ? { tons: Number(tn) } : {}, rg) };
    return null;
  }
  if (spec && /能不能卖|能卖吗|赚多少|赚不赚|亏吗|亏不亏|有得赚|还剩多少/.test(s) && can('getQuoteRoom')) {
    const quote = nums.filter(x => x >= 1000)[0];
    if (quote) { const tn = (s.match(/(\d+(?:\.\d+)?)\s*吨/) || [])[1]; return { id: 'n-room', tool: 'getQuoteRoom', args: Object.assign({ spec: spec, quote: quote }, tn ? { tons: Number(tn) } : {}, rg) }; }
    return null;
  }
  if (spec && /保本价|保本/.test(s) && !nums.length && can('getBreakevenFifo')) return { id: 'n-be', tool: 'getBreakevenFifo', args: Object.assign({ spec: spec }, rg) };
  if (spec && /采购价|进价/.test(s) && /多少|几|(?:看|查)[下看一]?/.test(s) && !/最近一次|上一次|上次|进货|入库|货款|这批|批次/.test(s0) && can('getPurchasePrice')) {   // 2026-10-24 d2702：问某次实际进货价（入库采购价）不是价格库当日采购价，交回原流程（该口径有权限闸）
    const g = nums.filter(x => x >= 1000)[0];
    return { id: 'n-purchase', tool: 'getPurchasePrice', args: Object.assign({ spec: spec }, g ? { guide: g } : {}) };
  }
  return null;
}

// ---------- 第 4 项：同名不同数（只记录，不改口径；AI 现在用哪个） ----------
// 1) 「指导价」：本来＝建龙价 mill（P.millOf）；P.priceOf＝mill－当期价差＝采购价。089-2-0 起 AI 输出里 mill 叫指导价、priceOf 叫采购价。
//    遗漏未改（不碰）：remind_stock 卡片文案、core.G03_RANGE_LABEL、weekrisk 标签、price.js 注释。
// 2) 保本价：breakeven.even（在库均价＋库龄成本）和最老批 fifo.even 两个数。问770 起 AI 报价空间、保本价工具只给 fifo.even；无分批权限的岗位（分公司／科室领导）不输出保本价。
// 3) 毛利四种算法：kpi.js:75、weeklyreport.js:133、price.js:238 batchLots.gpTon、planpl.calcPL。AI 毛利一律走 margin／bizSummary（FIFO，与看板同）。
// 4) 「在库吨」至少五种口径：AI 库存走 stockBySpec.bal（扣已审出库，不含未来单）；卖还是压走 stockLayers（排除寄存）；占用额度 fundUsed 不排寄存——未统一，只记录。
// 5) 库龄三种：stockBySpec.age（加权）、sellHold 最老批库龄、unit 领导档中点。AI 报价空间用最老批库龄，库龄/压款工具用加权。
// 6) 寄存货：fundUsed、holdDaysOf 不排 stockOwner，其他排。
// 7) 采购价三种：priceOf（当日 mill－价差）、入库单实际进价（成本价）、规则价（planpl，审批页）。AI 采购价工具用第一种，成本一律用入库实际进价（FIFO 层）。
// 8) 额度三个数并存（limit／used／left）；policy P05 写「运维看不了」与现实不符（10-11 起运维可看可改），文案未改。
module.exports = { answer, fastMatch, spreadPolicy, ROLES, yuan, wan, ton };
