// 2026-09-24 AI 开放（规格-AI开放-价格成本批次-20260924 §三、§四；用户直接下令「AI 限制都要开放」，审核定稿）。
// 8 个新工具 + 扩 4 个。铁律同 core.js：涨跌、差额、合计、百分比、均价一律程序在这里算好，模型只照念。只读，一个都不写库。
// 红线（§一）：R1 业务经理只算自己名下、分公司领导只算本单位的钱；R2 客户不给任何绝对价；R3 闻喜库无 AI；
// R4 进价内部共享、库管和客户不给成本列，批次毛利只给公司领导和运维；R6 只查不办。
const core = require('./core.js');
const data = require('./data.js');
const P = require('./price.js');
const { normSpec, specAsk } = require('./specs.js');
const mo = (rows, n) => (rows && rows.length > n ? { total: rows.length, shown: n } : undefined);   // 2026-10-16 J03：表被截断时记下总行数
const CN = require('./custname.js');
const ST12 = require('./state12.js');

const t3 = n => Number(n || 0).toFixed(3);
const r2 = n => Math.round(Number(n || 0) * 100) / 100;
const r1 = n => Math.round(Number(n || 0) * 10) / 10;
const w2 = n => (Number(n || 0) / 10000).toFixed(3);
const sgn = n => (n > 0 ? '涨 ' : (n < 0 ? '跌 ' : '持平 ')) + (n ? Math.abs(r2(n)) + ' 元/吨' : '');
const own = (me, o) => !!o && !!o.salesOpenid && (o.salesOpenid === me._openid || (!!me.oldOpenid && o.salesOpenid === me.oldOpenid) || (Array.isArray(me.retiredOpenids) ? me.retiredOpenids : []).indexOf(o.salesOpenid) >= 0);   // 2026-09-26 审核 5cu 53b ①：换绑退役的旧微信（retiredOpenids）也算本人，旧单仍是他的；解除记的 revokedOpenids 不认
const isTop = me => !!me && (me.role === 'admin' || (me.role === 'boss' && !data.unitScope(me)));
const showCode = o => { const t = String((o && o.ticketNo) || '').trim(); return (o && (o.mode === 'out' || o.mode === 'direct') && /^SJTH-\d{6}-\d{3}$/.test(t)) ? t : String((o && o.code) || ''); };
// 2026-10-16 日期边界：span 同时记下「这个区间是怎么来的」，需要说明的（默认区间、只给一头、倒着给、超 366 天、止日在今天之后）由 withNote 写进回答
function spanInfo(args, today, back) {
  let a = args.from || args.start || '', b = args.to || args.end || '';
  const gotA = !!a, gotB = !!b, notes = [];
  if (!b) b = today;
  if (!a) a = back === 'month' ? today.slice(0, 8) + '01' : (back === 'today' ? b : core.ymdAdd(b, -(back || 30)));
  if (!gotA && !gotB) notes.push('没指定日期，按 ' + a + ' 到 ' + b + ' 算');
  else if (gotA !== gotB) notes.push((gotA ? '只给了起日' : '只给了止日') + '，另一头按默认补，按 ' + a + ' 到 ' + b + ' 算');
  if (a > b) { const x = a; a = b; b = x; if (gotA && gotB) notes.push('起止日期给反了，已对调，按 ' + a + ' 到 ' + b + ' 算'); }   // 问234-②：args.since（累计类问句，起点由程序定）不按 366 天截
  if (core.daysFrom(a, b) > 366 && !args.since) { a = core.ymdAdd(b, -366); notes.push('区间超过 366 天，只取止日往前 366 天，按 ' + a + ' 到 ' + b + ' 算'); }
  if (b > today) notes.push('止日在今天之后，按 ' + a + ' 到 ' + b + ' 算，还没到的日子没有单据');
  return { a: a, b: b, notes: notes };
}
function span(args, today, back) { const r = spanInfo(args, today, back); return [r.a, r.b]; }
// 把区间说明补在回答文字末尾（分公司、科室领导的窗口由 unitSpan 另定、文字里已写实际区间，不补）
function withNote(fn, back) {
  return async function (me, args, today, env) {
    const r = await fn(me, args, today, env);
    const a = args || {};
    if (!r || typeof r.text !== 'string' || r.refused || (me && me.role === 'boss' && data.unitScope(me))) return r;
    if (!ucYmdOk(String(a.from || a.start || '2026-01-01')) || !ucYmdOk(String(a.to || a.end || '2026-01-01'))) return r;
    const sp = spanInfo(a, today, back), n = sp.notes.slice();
    // 2026-10-16：节假日日历只录到某一年；区间越过这一年，价格按周末算工作日，要明说
    if (fn.name === 'priceHistory') { const cal = core.calMaxYear();
      if (cal && Number(String(sp.b).slice(0, 4)) > cal) n.push('节假日日历只录到 ' + cal + ' 年，' + (cal + 1) + ' 年起的节假日按周末算，那之后的日子是否取价日可能不准'); }
    if (n.length) { r.text += '（' + n.join('；') + '）'; if (r.data && typeof r.data === 'object') r.data.windowNote = n; }
    return r;
  };
}
// 带牌号的说法（HRB400E 20*9）：先去牌号再认规格；只在 ai 侧包，specs.js 有镜像不动
const GRADE_RE = /HRB\s*\d{3}[A-Z]*|HPB\s*\d{3}|CRB\s*\d{3}|Q\s*\d{3}[A-Z]?/gi;
// 「Φ20 九米」「十二米」中文数字定尺先换成「×9」「×12」再认（specs.js 有镜像不动，在 ai 侧预处理）
function specAskLoose(text) { const raw = String(text == null ? '' : text).replace(/十二\s*米/g, '×12').replace(/九\s*米/g, '×9')
    // 「N米的螺纹M」先摆成「螺纹M×N」（「螺纹M N米」「Φ20 的 12 米」specAsk 本来就认）
    .replace(/(\d{1,2})\s*米\s*(?:长)?的?\s*((?:螺纹钢?|圆钢|盘螺|线材)?)\s*([ΦφФ⌀]?\s*\d{2})(?!\d)(?!\s*[米×x*])/g, (m, L, k, d) => k + d.replace(/\s+/g, '') + '×' + L + ' ');
  const a = specAsk(raw); if (a.spec || a.ask) return a; return specAsk(raw.replace(GRADE_RE, ' ').replace(/\s+/g, '')); }
// 2026-10-16：不是当年的日期带上年份（跨年区间不再写成「10-14 到 09-27」看着像倒序）
const md = d => { const t = String(d || ''); return t.slice(0, 4) === new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4) ? t.slice(5) : t; };
// 2026-10-02 待办 1.7 补丁乙（隔离审查越3，审核 10-02）：分公司、科室领导问毛利，成本用全公司均价截到区间末日——末日挨天往前挪能把每天的进价倒推出来。
//   跟 api ucSnapWin 同规则：起止在同一自然周 → 整周；同一自然月 → 整月；跨月 → 起日所在月 1 日到止日所在月月末；末日都不超过今天（今天是合规时点）。
//   加闸代价：分公司领导问「9 月 3 日到 9 月 9 日的毛利」答的是整周；问单日、短区间也一样。依据：审核 10-02 隔离审查越3。
// 2026-10-03 待办 1.7 清单 187 补 收紧 5：日期先验 YYYY-MM-DD（同 api ucYmdOk，另加回读一致——2-30 这种不认），不合规退默认期（本月 1 日到今天），不抛
// 2026-10-03 待办 1.7 清单 187 补二 C2（D4）：加年份下限 2020-01-01（同 api ucYmdOk）
function ucYmdOk(d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= '2020-01-01' && !isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(Date.parse(d + 'T00:00:00Z')).toISOString().slice(0, 10) === d; }
function unitSpan(a, b, today) {
  if (!ucYmdOk(a) || !ucYmdOk(b)) return [today.slice(0, 8) + '01', today];
  if (a > today) return [today.slice(0, 8) + '01', today];   // 10-04 用户定第 1 条：月初设防后「今天」退到上月末，起日在它之后就给上月整月
  const sh = (d, n) => core.ymdAdd(d, n);
  const dow = d => new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay();
  const mEnd = d => { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  const mon = sh(a, -((dow(a) + 6) % 7)), sun = sh(mon, 6);
  let x, y;
  if (b <= sun) { x = mon; y = sun; }
  else { x = a.slice(0, 8) + '01'; y = mEnd(b); }
  if (y > today) y = today;
  if (x > y) x = y;
  // 2026-10-02 待办 1.7 越1/越2（审核 10-02 清单 187）：同 api ucSnapWin——起日前一天、止日都得是能取的时点（ucPointOk：今天、月末、离月末满 7 天的周日），
  //   跨月末那几周（如 8-24～8-30 对整个 8 月能差出 8-31 单日）退成起日所在的整自然月（问 9-28 答 9 月，不答 10 月）
  if (!ucPointOk(sh(x, -1), today) || !ucPointOk(y, today)) { x = a.slice(0, 8) + '01'; y = mEnd(a) > today ? today : mEnd(a); }
  return [x, y];
}
// 2026-10-03 待办 1.7 清单 187 补二 A（审核 10-03，隔离审 Y1～Y4）：分公司/科室领导 AI 金额统一出口，同 api unitCostCalc——金额取整到千元（k1）、均价取整到 10 元（t10），
//   毛利率按取整后的金额重算（原来精确毛利率 × 销售额能还原到元）。文字、表格、data 三处都从这里取数。公司领导、运维、业务经理原样（m/t 是原值）。
//   加闸代价：分公司/科室领导问毛利、经营数、名下毛利、预付额度，金额只到千元（文字里的「万元」小数点后第一位以下都是 0）。依据：审核 10-03 清单 187 补二 A。
const k1 = n => Math.round((Number(n) || 0) / 1000) * 1000;
const t10 = n => Math.round((Number(n) || 0) / 10) * 10;
function uo(me) {
  const on = !!(me && me.role === 'boss' && data.unitScope(me));
  const id = n => n;
  return { on: on, m: on ? k1 : id, t: on ? t10 : id,
    rate: (gross, sale, rd) => { const S = on ? k1(sale) : sale, G = on ? k1(gross) : gross; return S > 0 ? rd(G / S * 100) : null; } };
}
// 2026-10-04 用户定第 1 条（审核退回补口）：同 api ucMonthAsOf（api 改这里也改）——分公司/科室领导月初头 7 天，本月数据停在上月末；公司领导、贸易分公司领导原样
function ucMonthAsOf(me, d) {
  if (!data.unitScope(me) || !ucYmdOk(d)) return d;
  return Number(d.slice(8, 10)) <= 7 ? core.ymdAdd(d.slice(0, 8) + '01', -1) : d;
}
// 2026-10-02 待办 1.7 越1：与 api ucPointOk 同一判定（api 改这里也改）
function ucPointOk(d, today) {
  if (!ucYmdOk(d)) return false;   // 2026-10-03 待办 1.7 清单 187 补 收紧 5
  if (d === today) return true;
  if (d > today) return false;
  const dw = new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay();
  const mEnd = x => { const y = Number(x.slice(0, 4)), m = Number(x.slice(5, 7)); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  if (d === mEnd(d)) return true;
  if (dw !== 0) return false;
  const prevEnd = core.ymdAdd(d.slice(0, 8) + '01', -1), thisEnd = mEnd(d);
  return core.daysFrom(prevEnd, d) >= 7 && core.daysFrom(d, thisEnd) >= 7;
}
// 用哪份单：钱类按范围（业务经理名下 / 分公司本单位 / 公司领导全部）；库存、进价全公司一本账
async function scoped(env, me) { return env.ownOrders ? env.ownOrders() : data.scopedOrders(me); }

// 问414：图和数格与正文取同一段（默认 30 天），上限同 x088_g2.chartOf
const CHART_MAX = 60;
// ① 逐日价格和涨跌
async function priceHistory(me, args, today, env) {
  const s = args.spec;
  if (!s) return { text: '请说是哪个规格。', table: [] };
  const [a0, b0] = span(args, today, 30);
  // A1 #12：止日在今天之后，价只算到今天——还没到的日子没有指导价，不拿最近价顶那一天（均价、表里也不算未来日）
  const b = b0 > today ? today : b0;
  // A3 F3：跨年的「没有指导价」区间两头都写年份，免得「2025-09-19 到 08-02」看着像倒着
  const mdy = x => (a0.slice(0, 4) !== b.slice(0, 4) ? x : md(x));
  // 合并 089-2：客户、库管不认「指导价」这个词（客户绝不给建龙价，09-19 口径），没价的说法照旧叫挂牌价
  const PN = (me.role === 'guest' || me.role === 'keeper') ? '挂牌价' : '指导价';
  if (a0 > b) return { text: s + ' ' + md(a0) + ' 起的日子还没到，没有' + PN + '。', table: [], data: { spec: s, askedFrom: a0, to: b0 } };
  // 089-2-0：指导价＝建龙价(mill)，采购价＝指导价－当期价差(priceOf)；此前输出把两个名字对调，模型再按「采购价＝指导价－103」会减两遍
  const ps = await env.prices();
  let a = a0;
  // 2026-10-16 真机：起日早于该规格价格库最早一期时 m0=0 整段失败；起日没有价、区间内有价时，起日收到区间内第一个有指导价的日子（同一套 publishedSeries / millOf 取价规则）
  if (!P.millOf(ps, s, a0)) { const f = core.publishedSeries(ps, s, b).find(x => x.date > a0 && P.millOf(ps, s, x.date) > 0); if (f) a = f.date; }
  const pub = core.publishedSeries(ps, s, b).filter(x => x.date >= a);
  const m0 = P.millOf(ps, s, a), m1 = P.millOf(ps, s, b), g0 = P.priceOf(ps, s, a), g1 = P.priceOf(ps, s, b);
  const chg = (m0 && m1) ? m1 - m0 : 0;
  // 变价的日子：发布日里和前一个发布价不一样的
  const ch = []; let prev = m0;
  pub.forEach(x => { if (prev && x.mill !== prev) ch.push({ date: x.date, mill: x.mill, d: x.mill - prev }); prev = x.mill; });
  // 2026-10-16 整段都没价：说清价格库最早一期（同一套 publishedSeries / millOf），别让模型自己猜起点；只给日期不给价
  if (!m0 || !m1) {
    const ear = core.publishedSeries(ps, s).find(x => P.millOf(ps, s, x.date) > 0);
    if (ear && b < ear.date) return { text: s + ' 价格库最早一期是 ' + md(ear.date) + '，这段时间在那之前，没有' + PN + '。', table: [], data: { spec: s, askedFrom: a0, to: b, earliest: ear.date } };
    return { text: '价格库里没有 ' + s + ' 的' + PN + '。', table: [] };
  }
  if (me.role === 'guest' || me.role === 'keeper') {   // M 路 K-5
    // 客户版（2026-10-10 M 路 K-5：库管同客户版，不看钱）（审核 09-24 定①、09-19 口径）：只给区间涨跌额（方向 + 数值）和变价次数，任何一天的绝对价都不给
    return { text: s + ' ' + (a !== a0 ? mdy(a0) + ' 到 ' + mdy(core.ymdAdd(a, -1)) + ' 没有挂牌价，从 ' + md(a) + ' 起，' : '') + md(a) + ' 到 ' + md(b) + ' ' + sgn(chg) + '，期间变价 ' + ch.length + ' 次。',
      table: [{ 规格: s, 区间: a + ' 至 ' + b, 涨跌元每吨: r2(chg), 变价次数: ch.length }], data: { spec: s, askedFrom: a0, from: a, to: b, chg: r2(chg), n: ch.length } };
  }
  // 问953-B5：谁改的价——价格文档带 byName（录入人），只给两类领导和运维看；变价日对上哪天的文档就写哪天的录入人，对不上写「未记」，不猜
  let opBy = null;
  if (isTop(me) && typeof env.priceDocs === 'function') {
    opBy = {};
    ((await env.priceDocs()) || []).forEach(dc => { if (!dc || !dc.date) return; const o = opBy[dc.date]; if (!o || Number(dc.createTime || 0) >= Number(o.t || 0)) opBy[dc.date] = { n: String(dc.byName || '').trim(), t: dc.createTime }; });
  }
  const opOf = d => (opBy ? ((opBy[d] && opBy[d].n) || '未记') : undefined);
  const days = []; for (let d = a; d <= b; d = core.ymdAdd(d, 1)) days.push({ d: d, m: P.millOf(ps, s, d) });
  const vals = days.filter(x => x.m > 0);
  const hi = vals.reduce((x, y) => (y.m > x.m ? y : x), vals[0]), lo = vals.reduce((x, y) => (y.m < x.m ? y : x), vals[0]);
  const avg = r2(vals.reduce((t, x) => t + x.m, 0) / vals.length);
  const pct = m0 ? r1(chg / m0 * 100) : 0;
  const spread = r2(m1 - g1);
  const text = s + ' ' + (a !== a0 ? mdy(a0) + ' 到 ' + mdy(core.ymdAdd(a, -1)) + ' 没有指导价，从 ' + md(a) + ' 起，' : '') + '指导价 ' + a + ' 是 ' + y2(m0) + ' 元/吨，' + b + ' 是 ' + y2(m1) + ' 元/吨，' + (chg > 0 ? '涨 ' : chg < 0 ? '跌 ' : '持平 ') + (chg ? y2(Math.abs(chg)) + ' 元/吨' : '') + '（' + (chg >= 0 ? '+' : '') + pct + '%）。'
    + '最高 ' + y2(hi.m) + '（' + hi.d + '），最低 ' + y2(lo.m) + '（' + lo.d + '），平均指导价 ' + y2(avg) + '。变价 ' + ch.length + ' 次。'
    + '采购价 ' + y2(g0) + ' → ' + y2(g1) + '；指导价比采购价高 ' + y2(spread) + ' 元/吨。';   // 问412 二轮：结论句金额统一千分位＋2 位（工具侧写好，模型照抄，程序不改写模型原话）
  return { text: text,
    // 审核 09-24：起止同一天（或变价日正好是起止日）表里不重复，按日期去重
    table: [{ 日期: a, '指导价（元/吨）': m0, '采购价（元/吨）': g0, 变动: '' }].concat(ch.slice(-18).map(x => Object.assign({ 日期: x.date, '指导价（元/吨）': x.mill, '采购价（元/吨）': P.priceOf(ps, s, x.date), 变动: (x.d > 0 ? '+' : '') + x.d }, opBy ? { 调价人: opOf(x.date) } : {})), [{ 日期: b, '指导价（元/吨）': m1, '采购价（元/吨）': g1, 变动: '' }])
      .filter((row, i, arr) => arr.findIndex(y => y.日期 === row.日期) === i),
    data: { spec: s, askedFrom: a0, from: a, to: b, mill0: m0, mill1: m1, chg: r2(chg), pct: pct, hi: hi.m, hiDate: hi.d, lo: lo.m, loDate: lo.d, avg: avg, n: ch.length, changes: ch.map(x => x.date), changeLog: opBy ? ch.map(x => ({ date: x.date, mill: x.mill, d: x.d, by: opOf(x.date) })) : undefined, guide0: g0, guide1: g1, guideChg: r2(g1 - g0), spread: spread,
      cells: [{ k: '最低（元/吨）', v: y2(lo.m) }, { k: '平均指导价（元/吨）', v: y2(avg) }, { k: '变价（次）', v: String(ch.length) }, { k: '采购价（元/吨）', v: y2(g1) }, { k: '价差（元/吨）', v: y2(spread) }, { k: '涨跌（元/吨）', v: y2(chg) }],   // 问412：正文只留结论一句，其余六个数在数格里，同一份数
      docTitle: s + ' 指导价 ' + a + ' 至 ' + b + ' 走势文稿',   // 问412 二轮：文稿卡标题由工具侧生成完整标题，前端不从正文截
      chart: { title: s + ' 指导价', unit: '元/吨', pts: vals.slice(-CHART_MAX).map(x => ({ d: x.d, v: x.m })) } } };   // 2026-10-19 问088 L373：回答内小图表的序列（程序逐日取价，前端只画）
}

// ② 入库批次（一张入库单 × 一个规格 = 一批，同周报批次涨跌 batchLots）
async function inboundBatches(me, args, today, env) {
  // 2026-10-02 待办 1.7（审核报越权）：入库批次是全公司的单号、车牌、进价，分公司/科室领导一律拒，同 api 入库单只给实物（依据：待办总表 1.7 细则 D9 第 3 条，纯入库单归公司领导范围，另，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）。
  //   加闸代价：分公司领导问「上批进价」「哪天进的」答不了——有意如此，进货归公司领导
  //   问1093-01（问751 落地，11-16）：三家同岗同权、只隔数据——集采、本部的领导和业务经理有自己的寄存账（data.ledgerUnit），env.orders() 在源头已换成本单位账，照给本单位数据、别家不带；
  //     只有「有单位范围却没有自己账本」的人（空单位、已撤销单位）仍拒。
  if (me.role === 'boss' && data.unitScope(me) && !data.ledgerUnit(me)) return { text: '无权限或不存在。', table: [], refused: true };
  //   2026-10-10 隔离必修 F3：业务经理只有公司领导单位能看入库批次；加闸代价：分公司业务经理问上批进价答不了——有意如此
  if (me.role === 'sales' && !require('./orgunits.js').isFullUnit(me.orgUnit) && !data.ledgerUnit(me)) return { text: '无权限或不存在。', table: [], refused: true };   // 2026-10-10 隔离必修 F3：分公司业务经理不给入库单据；问677-集采②：集采业务经理看本单位寄存账（answer 先过 ledgerEnv，订单只含本单位入库单），业务经理可看进价口径，放行；集采领导照贸易分公司领导（上面 boss 闸不动）
  const s = args.spec ? normSpec(args.spec) : '';
  const T239 = require('./tools239.js');
  const sc = await T239.scope(me, args, env, await env.orders());   // 问235／237：仓库、单位范围
  if (sc.refused) return sc.refused;
  const os = sc.os, ps = await env.prices();
  const truckOf = {}; os.forEach(o => { if (o && o.mode === 'in') truckOf[String(o.code || '')] = String(o.truck || ''); });
  // 问1004-121：运维／领导按「全公司」或点名集采、本部查入库批次时，env.orders() 只有自营账，批次一条都排不出（集采行写成「没有入库批次」）；不是本单位自己的账，就拿所点单位的寄存账订单排批次
  const batchOs = sc.unitMode && data.ledgerUnit(me) !== sc.unit ? (await env.ordersAll()).filter(o => require('./whfilter.js').matchUnit(o, sc.unit)) : null;
  const res = P.batchLots(batchOs || (sc.wh || (sc.unitMode && data.ledgerUnit(me)) ? await env.orders() : os), ps, { start: '0000-00-00', end: today, today: today });
  let lots = [];
  res.specs.forEach(sp => { if (!s || sp.spec === s) sp.lots.forEach(L => lots.push(Object.assign({ spec: sp.spec }, L))); });
  if (sc.wh || sc.unitMode) { const okc = {}; os.forEach(o => { if (o && o.mode === 'in') okc[String(o.code || '')] = 1; }); lots = lots.filter(L => okc[String(L.code || '')]); }
  // 2026-10-16 只给一头不截断：给起日就取起日之后全部、给止日就取止日之前全部，不再补另一头的默认 30 天
  const fa = args.from || args.start || '', fb = args.to || args.end || '';
  if (fa || fb) { lots = lots.filter(L => (!fa || L.inDate >= fa) && (!fb || L.inDate <= fb)); }
  // 问235-③：问「一共进了几车」要的是区间合计，不是最近几批的合计——区间、仓库、单位任一给了，合计按订单整段算（程序算，车数＝入库单张数）
  const tot0 = (fa || fb || sc.wh || sc.unitMode) ? T239.inRangeTotals(os, { from: fa, to: fb, spec: s, wh: sc.wh, normSpec: normSpec }) : null;
  lots.sort((x, y) => (y.inDate + y.code).localeCompare(x.inDate + x.code));
  const nGiven = args.n !== undefined && args.n !== null && String(args.n).trim() !== '', nBad = nGiven && !(Number.isFinite(Number(args.n)) && Number(args.n) >= 1);   // 2026-10-16：批数不合法要说
  const n = Math.max(1, Math.min(20, Number(args.n) || (/上批|最近一批/.test(String(args.q || '')) ? 1 : 5)));
  const pick = lots.slice(0, n);
  const asOf = env.asOf ? env.asOf() : '';   // 2026-09-27 T4：来源、取数截至随答带
  if (!pick.length) return { text: T239.lead(sc) + (s || '这个规格') + (fa || fb ? ' ' + (fa || '最早') + ' 到 ' + (fb || '最近') + ' 没有入库批次。' : ' 没有入库批次。'), table: [] };
  const money = me.role !== 'keeper' && sc.money;   // 库管不给价格列（同看板库管不看钱，审核 09-24 定②）
  const tot = pick.reduce((t, L) => t + L.inW, 0);
  const pw = pick.filter(L => L.cost > 0);
  const L0 = pick[0], L1 = lots[1];
  // 到货间隔（通用统计，程序算）：最近一批距今、最近两批相隔、此前平均间隔；快慢由读的人（模型）自己判，工具不替某一种问法下结论
  let gapText = '';
  {
    const ds = []; lots.forEach(L => { if (L.inDate && ds.indexOf(L.inDate) < 0 && ds.length < 9) ds.push(L.inDate); });
    if (ds.length >= 3) {
      const gp = []; for (let i = 0; i + 1 < ds.length; i++) gp.push(core.daysFrom(ds[i + 1], ds[i]));
      const prev = gp.slice(1), av = prev.reduce((t, x) => t + x, 0) / prev.length;
      gapText = '到货间隔：最近一批 ' + mdCN(ds[0]) + ' 到货，距今 ' + core.daysFrom(ds[0], today) + ' 天；最近两批相隔 ' + gp[0] + ' 天，此前 ' + prev.length + ' 个间隔平均 ' + (Math.round(av * 10) / 10) + ' 天。';
    }
  }
  let text = T239.lead(sc) + (tot0 ? (fa || fb ? (fa || '最早') + ' 至 ' + (fb || today) + ' ' : '') + '入库共 ' + tot0.cars + ' 车、' + t3(tot0.tons) + ' 吨。' : '') + (n === 1 ? '上批' : '最近 ' + pick.length + ' 批') + (s ? ' ' + s : '') + '：';
  text += n === 1
    ? L0.inDate + ' 入库，单号 ' + L0.code + (truckOf[L0.code] ? '，车 ' + truckOf[L0.code] : '') + '，' + t3(L0.inW) + ' 吨' + (money ? (L0.cost > 0 ? '，成本 ' + y2(L0.cost) + ' 元/吨' + (L0.est ? '（估）' : '') : '，缺成本价') + (L0.g0 > 0 ? '，当天指导价 ' + y2(L0.g0) : '，缺当天指导价') : '') + '，还剩 ' + t3(L0.left) + ' 吨。'
    : '合计 ' + t3(tot) + ' 吨。';
  if (money && L1 && L0.spec === L1.spec && L0.cost > 0 && L1.cost > 0) text += '最新一批比上一批成本' + (L0.cost >= L1.cost ? '高 ' : '低 ') + y2(Math.abs(r2(L0.cost - L1.cost))) + ' 元/吨。';
  if (gapText) text += gapText;
  text += '（先进先出测算' + (asOf ? ' · 取数截至 ' + asOf : '') + '）';
  if (nBad) text += '（您给的批数「' + String(args.n).slice(0, 10) + '」不是正整数，按 ' + n + ' 批给）';
  return { text: text,
    // 2026-09-25 返修 31（审核 5h）：这些批次是 batchLots 按先进先出算的分析批次（不是实物批次），每批带匹配方式
    table: pick.map(L => Object.assign({ 日期: L.inDate, 规格: L.spec, 单号: L.code, 匹配方式: '先进先出测算', 车牌: truckOf[L.code] || '', 吨: t3(L.inW) },
      money ? { '成本价（元/吨）': L.cost > 0 ? L.cost + (L.est ? '（估）' : '') : '—', '当日采购价（元/吨）': L.g0 > 0 ? L.g0 : '—' } : {}, { 剩余吨: t3(L.left), 库龄天: core.daysFrom(L.inDate, today) })),
    data: { gapText: gapText || undefined, source: '先进先出测算', asOf: asOf, n: pick.length, tons: r2(tot), cars: tot0 ? tot0.cars : undefined, totalTons: tot0 ? r2(tot0.tons) : undefined, warehouse: sc.wh || undefined, unit: sc.unit || undefined, lots: pick.map(L => Object.assign({ date: L.inDate, code: L.code, tons: L.inW, left: L.left }, money ? { cost: L.cost, est: L.est, guide: L.g0 } : {})) } };
}

const y2 = v => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });   // 元：2 位加千分位（工具侧统一写法，模型照抄）
const mdCN = d => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? Number(m[1]) + '月' + Number(m[2]) + '日' : String(d || ''); };   // 2026-09-17 → 9月17日
// ③ 出库 / 发货
async function outbound(me, args, today, env) {
  const [a, b] = span(args, today, 'today');
  const T239 = require('./tools239.js');
  const sc = await T239.scope(me, args, env, me.role === 'keeper' ? await env.orders() : await scoped(env, me));   // 问235／237：仓库、单位两个范围条件
  if (sc.refused) return sc.refused;
  const ledgerAcct = !!sc.unitMode;   // 问237 审核裁2：寄存账（集采、本部）没有客户公司——不出按客户分组、逐车行和表里不带客户
  const money = me.role !== 'keeper' && sc.money;   // 寄存单位（集采、本部）带金额、各看本账
  const os = sc.os;
  const s = args.spec ? normSpec(args.spec) : '';
  const SQ = require('./staffq.js'), sq = await SQ.apply(me, args, env, os);   // 问166：人名是业务经理就按名下查，不当客户名
  if (sq.stop) return sq.stop;
  const party = sq.party;
  const list = os.filter(o => o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && String(o.date || '') >= a && String(o.date || '') <= b
    && (sc.unitMode || me.role !== 'sales' || own(me, o)) && SQ.keep(sq, o) && (!party || CN.custOf(o).indexOf(party) >= 0));
  const bySpec = {}, byParty = {}, rows = []; let nRows = 0; const det = [];
  const srcO = {};   // 清单 1：逐单吨数（出处），和合计同一口径累加
  let cars = 0, w = 0, sale = 0, dW = 0, nCorr = 0, noPriceW = 0;   // 2026-10-16：更正单（负吨）不算车，只并进吨数；没填售价的吨数另说
  list.forEach(o => {
    const its = (o.items || []).filter(it => !s || normSpec(it.spec) === s);
    if (!its.length) return;
    const plates = {}; its.forEach(it => { const p = core.normPlate(it.truck || o.truck || ''); if (p) plates[p] = 1; });
    if (o.correctsCode) nCorr++; else cars += Math.max(1, Object.keys(plates).length);
    its.forEach(it => {
      const x = Number(it.weight || 0), amt = Number(it.saleAmount || 0), k = normSpec(it.spec), c = CN.custOf(o);
      if (o._id) { const sk = String(o._id); (srcO[sk] = srcO[sk] || { kind: 'order', code: showCode(o), id: sk, t: 0 }).t += x; }
      w += x; sale += amt; if (o.mode === 'direct') dW += x; if (!(Number(it.salePrice || 0) > 0) && !(amt > 0)) noPriceW += x;
      (bySpec[k] = bySpec[k] || { w: 0, sale: 0 }).w += x; bySpec[k].sale += amt;
      (byParty[c] = byParty[c] || { w: 0, sale: 0 }).w += x; byParty[c].sale += amt;
      nRows++;
      det.push(mdCN(o.date) + ' ' + showCode(o) + ' ' + (ledgerAcct ? '' : c + ' ') + k + ' ' + t3(x) + ' 吨');   // 第 38 轮 rn17：逐车一行，模型问「哪天发的」时照抄
      if (rows.length < 20) rows.push(Object.assign({ 日期: o.date, 单号: showCode(o), 车牌: o.truck || '' }, ledgerAcct ? {} : { 客户: c }, { 规格: k, 吨: t3(x) }, o.mode === 'direct' ? { 方式: '直发' } : {}, money ? { '售价（元/吨）': Number(it.salePrice || 0) || '', '金额（元）': r2(amt) } : {}));
    });
  });
  const when = a === b ? (a === today ? '今天' : a) : a + ' 至 ' + b;
  if (!cars && !nCorr) return { text: T239.lead(sc) + SQ.lead(sq) + when + (me.role === 'sales' && !sq.label && !sc.unitMode ? '您名下' : '') + '没有出库。', table: [], data: { staff: sq.staff, cars: 0, tons: 0, warehouse: sc.wh || undefined, unit: sc.unit || undefined } };
  const sp = Object.keys(bySpec).sort((x, y) => bySpec[y].w - bySpec[x].w);
  const pt = Object.keys(byParty).sort((x, y) => byParty[y].w - byParty[x].w);
  const gb = (() => { const g = String(args.groupBy || '').trim(); const k = /^(spec|规格)$/.test(g) ? 'spec' : /^(party|客户)$/.test(g) ? 'party' : ''; return k === 'party' && ledgerAcct ? 'spec' : k; })();   // 问1181：寄存账没有客户公司，按客户一律改按规格
  const wantDetail = args.detail === true || args.detail === 'true';   // 问1180：逐车明细只在问明细时才带
  const head = T239.lead(sc) + SQ.lead(sq) + (party && !(sq && sq.label) ? party + '：' : '') + when + (me.role === 'sales' && !sq.label && !sc.unitMode ? '您名下' : '') + '发货 ' + cars + ' 车、' + t3(w) + ' 吨' + (dW ? '（其中直发 ' + t3(dW) + ' 吨）' : '') + (money ? '，销售额 ' + w2(sale) + ' 万元' + (noPriceW > 0 ? '（另有 ' + t3(noPriceW) + ' 吨没填售价，不在销售额里）' : '') : '') + '。' + (nCorr ? '其中含 ' + nCorr + ' 张更正单，按负吨并入、不算车。' : '');
  const grp = gb === 'party' ? pt : sp, gmap = gb === 'party' ? byParty : bySpec;
  const text = head + (gb ? '按' + (gb === 'party' ? '客户' : '规格') + '共 ' + grp.length + ' 项，见下表。'
    : wantDetail ? (nRows <= 10 ? '\n逐车：\n' + det.join('\n') : '\n逐车明细超过 10 行，这里只给合计，另 ' + cars + ' 车见下表。')
      : '最多的规格 ' + sp[0] + ' ' + t3(bySpec[sp[0]].w) + ' 吨' + (ledgerAcct || !pt.length ? '' : '，最多的客户 ' + pt[0] + ' ' + t3(byParty[pt[0]].w) + ' 吨') + '。');
  const gRows = gb ? grp.slice(0, 20).map(k => Object.assign({}, gb === 'party' ? { 客户: k } : { 规格: k }, { 吨: t3(gmap[k].w) }, money ? { '销售额（万元）': w2(gmap[k].sale) } : {})) : null;
  const srcL = Object.keys(srcO).map(k => srcO[k]);
  const cellsO = srcL.length && srcL.length <= 60 ? [{ k: '发货（吨）', v: t3(w), chk: 'sum', src: srcL }] : undefined;
  const nOrders = srcL.length;   // 问232-⑦／234-④：几张单、几车、几行明细分开记，由同一个列表数出来   // 清单 1：出库明细的数格出处（逐单吨数，过提问人范围由 cellSources 再核）
  return { text: text, table: gRows || rows, more: gRows ? mo(grp, 20) : mo({ length: nRows }, 20), data: { staff: sq.staff, cells: cellsO, cars: cars, orders: nOrders, rows: nRows, warehouse: sc.wh || undefined, unit: sc.unit || undefined, tons: r2(w), sale: money ? r2(sale) : undefined, direct: r2(dW),
    bySpec: sp.map(k => Object.assign({ spec: k, tons: r2(bySpec[k].w) }, money ? { sale: r2(bySpec[k].sale) } : {})),
    byParty: ledgerAcct ? undefined : pt.map(k => Object.assign({ party: k, tons: r2(byParty[k].w) }, money ? { sale: r2(byParty[k].sale) } : {})) } };
}

// ④ 按维度毛利（规格 / 客户 / 单 / 批次）
async function margin(me, args, today, env) {
  const GB = { spec: 'spec', party: 'party', order: 'order', batch: 'batch', sales: 'sales', 规格: 'spec', 客户: 'party', 单: 'order', 单据: 'order', 批次: 'batch', 批: 'batch', 业务经理: 'sales', 经理: 'sales', 人: 'sales' };   // 2026-11-12 问953-B4：按业务经理分组（范围仍由 scoped／own 管：业务经理只看到自己）
  // 2026-09-24 隔离复核 Q8：按枚举校验（hasOwnProperty，防 __proto__ / constructor 这类摸到原型上），不认的回提示、不按默认算
  const gk = typeof args.groupBy === 'string' ? args.groupBy : (args.groupBy === undefined ? 'spec' : null);
  if (gk === null || !Object.prototype.hasOwnProperty.call(GB, gk)) return { text: '按什么算？可以按规格、客户、单、批次或业务经理。', table: [] };
  const by = GB[gk];
  let [a, b] = span(args, today, 'month');
  // 2026-10-03 V1-3 甲①：分公司/科室领导成本、毛利只认封存周快照；问的正好是封存那一周就不再吸附
  const UW = me.role === 'boss' && data.unitScope(me) ? await (typeof env.ucWeek === 'function' ? env.ucWeek() : data.ucWeekSnap(me, today, env.apiCall)) : null;
  const UWhit = !!(UW && UW.week && a === UW.week[0] && b === UW.week[1]);
  if (me.role === 'boss' && data.unitScope(me) && !UWhit) [a, b] = unitSpan(a, b, ucMonthAsOf(me, today));   // 越3：分公司、科室领导只给整自然周、整自然月
  const SQm = require('./staffq.js'), sqm = by === 'batch' && !args.sales ? { ids: null, label: '', party: String(args.party || '').trim() } : await SQm.apply(me, args, env, await scoped(env, me));   // 问166：人名是业务经理就按名下算毛利
  if (sqm.stop) return sqm.stop;
  const s = args.spec ? normSpec(args.spec) : '', party = sqm.party, code = String(args.code || '').trim();
  const ps = await env.prices();
  if (by === 'batch') {
    // 批次毛利只给公司领导和运维（同周报批次涨跌，审核 09-24 定③）
    if (!isTop(me)) return { text: '批次毛利这一项看不了，只有公司领导和运维能看。', table: [], refused: true };
    const res = P.batchLots(await env.orders(), ps, { start: a, end: b, today: today });
    const rows = [];
    res.specs.forEach(sp => { if (!s || sp.spec === s) sp.lots.forEach(L => { if (!code || L.code === code) rows.push(Object.assign({ spec: sp.spec }, L)); }); });
    const asOf = env.asOf ? env.asOf() : '';   // 2026-09-27 T4：来源、取数截至随答带
    if (!rows.length) return { text: '这段时间没有涉及的批次。', table: [] };
    const sold = rows.filter(L => L.gpTon !== null);
    const earn = sold.filter(L => L.gpTon > 0).length, lose = sold.filter(L => L.gpTon < 0).length;
    const tbd = rows.filter(L => L.costPending).length;
    // 2026-09-24 D25 ③⑦（Codex 第七八轮正式回复）：AI 和页面、Excel、Word 同一套标签——逐行标「先进先出测算」，毛利叫「测算毛利（未扣资金成本）」，半批缺价的写「成本待核」
    return { text: a + ' 至 ' + b + (s ? ' ' + s : '') + ' 涉及 ' + rows.length + ' 批，赚 ' + earn + ' 批、亏 ' + lose + ' 批' + (tbd ? '、缺成本价 ' + tbd + ' 批' : '') + '（先进先出测算，不是实物批次；测算毛利未扣资金成本）。先进先出测算' + (asOf ? ' · 取数截至 ' + asOf : '') + '。',
      more: mo(rows, 20), table: rows.slice(0, 20).map(L => ({ 规格: L.spec, 批次: L.code, 匹配方式: '先进先出测算', 入库日: L.inDate, '成本价（元/吨）': (!(L.cost > 0) ? '—' : L.cost + (L.est ? '（估）' : '')), 已出吨: t3(L.outW),
        '每吨测算毛利（未扣资金成本）（元/吨）': L.costPending ? '缺成本价（可计 ' + t3(L.pricedW) + ' 吨）' : (L.gpTon === null ? '未出库' : L.gpTon), '合计测算毛利（未扣资金成本）（元）': L.gpSum === null ? '' : L.gpSum })),
      data: { source: '先进先出测算', asOf: asOf, n: rows.length, earn: earn, lose: lose, costPending: tbd, method: '先进先出测算', lots: rows.map(L => ({ spec: L.spec, code: L.code, cost: L.cost, costPending: !!L.costPending, gpTon: L.gpTon, gpSum: L.gpSum })) } };
  }
  // 2026-10-03 V1-2（C3）：出库成本按先进先出（shared/fifo.js，层是公司一本账）；卖出的单按范围（名下 / 本单位 / 全部）。
  //   出库订正已并回原单原行（吨、收入、成本都在原单上）；待核的吨和收入同组移出，不进成本毛利（gs＝毛利口径的收入）
  // 2026-10-11 复核（P1-X2 补漏）：先进先出不可靠（同 kpi.fifoPeriod 的判据）时这里也不给确定的成本毛利，整体待核
  // 2026-10-16 H03：与 kpi.fifoPeriod、core.bizWindow、周报同一 booking 归属并截到期末（订正单落在订正日、负吨冲回，不并回原单期间）；不可靠时整体待核
  const FP = require('./kpi.js').fifoPeriod(await env.orders(), ps, b);
  if (FP.ready === false) return { text: a + ' 至 ' + b + ' 缺成本核算结果，成本、毛利不报。', table: [] };
  const FR = FP.R;
  const os = await scoped(env, me);
  const g = {};
  let DS = 0, DC = 0;
  const srcM = {};   // 清单 1：逐单销售吨（出处），和 add 同一口径累加
  const addSrc = (id, code, w) => { if (id) { const sk = String(id); (srcM[sk] = srcM[sk] || { kind: 'order', code: String(code || ''), id: sk, t: 0 }).t += w; } };
  const add = (key, w, sale, gs, cost, pw) => { const x = g[key] || (g[key] = { w: 0, sale: 0, gs: 0, cost: 0, pw: 0 }); x.w += w; x.sale += sale; x.gs += gs; x.cost += cost; x.pw += pw; };
  const mgOf = o => String((o && o.salesManager) || '').replace(/\s+/g, '').trim() || '未记业务经理';   // 问953-B4：同 getSales 按业务经理口径（salesManager）
  const outSel = {};   // 本范围、过了人／客户／单号筛选的出库单（含订正单）；金额按引擎出库行的记账日落窗口
  os.forEach(o => {
    if (!o || o.voided || (o.mode !== 'out' && o.mode !== 'direct')) return;
    if (me.role === 'sales' && !own(me, o)) return;
    if (!SQm.keep(sqm, o)) return;   // 问166：按业务经理名下筛
    const c = CN.custOf(o), oc = showCode(o);
    if (party && c.indexOf(party) < 0) return;
    if (code && oc !== code && String(o.code || '') !== code) return;
    if (o.mode === 'out') { outSel[String(o._id || o.code)] = { c: c, oc: oc, m: mgOf(o) }; return; }
    const dt = String(o.date || ''); if (dt < a || dt > b) return;
    (o.items || []).forEach(it => {
      const k = normSpec(it.spec); if (s && k !== s) return;
      const sale = Number(it.saleAmount || 0);
      const lc = P.lineCost(it, o.date, ps).amount; DS += sale; DC += lc;   // V1-3 甲①：直发收入、成本另记（分公司/科室领导合计用）
      add(by === 'spec' ? k : (by === 'party' ? c : (by === 'sales' ? mgOf(o) : oc)), Number(it.weight || 0), sale, sale, lc, 0); addSrc(o._id, oc, Number(it.weight || 0));
    });
  });
  (FR.outs || []).forEach(X => {
    if (X.date < a || X.date > b) return;
    const sel = outSel[String(X.src._id || X.code)]; if (!sel) return;
    const k = normSpec(X.spec); if (s && k !== s) return;
    add(by === 'spec' ? k : (by === 'party' ? sel.c : (by === 'sales' ? sel.m : sel.oc)), X.milli / 1000, (X.okSaleFen + X.pendSaleFen) / 100, X.okSaleFen / 100, X.okCogsFen / 100, X.pendMilli / 1000);
    addSrc(X.src && X.src._id, sel.oc, X.milli / 1000);
  });
  const keys = Object.keys(g).sort((x, y) => (g[y].gs - g[y].cost) - (g[x].gs - g[x].cost));
  if (!keys.length) return { text: SQm.lead(sqm) + a + ' 至 ' + b + ' 没有卖出的货。', table: [] };
  const T = keys.reduce((t, k) => ({ w: t.w + g[k].w, sale: t.sale + g[k].sale, gs: t.gs + g[k].gs, cost: t.cost + g[k].cost, pw: t.pw + g[k].pw }), { w: 0, sale: 0, gs: 0, cost: 0, pw: 0 });
  T.dSale = DS; T.dCost = DC;
  // 2026-10-03 待办 1.7 清单 187 补二 A Y1：分公司/科室领导金额过 uo 出口（千元），毛利率按取整后的数算——原来按规格、按单逐组到分，3888 那批的进价能倒推
  const U = uo(me), M = v => r2(U.m(v));
  // 2026-10-03 V1-3 甲①：分公司/科室领导——逐组只给吨、销售额（逐组成本毛利快照里没有，不拿实时顶）；合计成本毛利只在问封存那一周、且不按规格/客户/单筛时取快照
  //   （出库成本 fifo.cogs、毛利口径收入 fifo.okSale，直发成本按实时，同报表页），否则待周结
  if (UW) {
    const d = UW.doc, whole = UWhit && !s && !party && !code && d && d.fifo;
    let cost = null, gross = null, rate = null;
    if (whole) { const dc = U.m(T.dCost || 0), ds = U.m(T.dSale || 0); cost = d.fifo.cogs + dc; const gs = d.fifo.okSale + ds; gross = gs - cost; rate = gs > 0 ? r1(gross / gs * 100) : null; }
    const pend = v => v === null ? '待周结' : v;
    return { text: data.unitScope(me) + a + ' 至 ' + b + (s ? ' ' + s : '') + (party ? ' ' + party : '') + '：销售 ' + t3(T.w) + ' 吨、' + M(T.sale) + ' 元，' + (whole ? '成本 ' + cost + ' 元，毛利 ' + gross + ' 元' + (rate === null ? '' : '（毛利率 ' + Number(rate).toFixed(1) + '%）') + '（' + a + ' 至 ' + b + ' 周结数）' : '成本、毛利待周结') + '。',
      // 2026-10-03 审核返修②（D9 第 3 条）：按单/客户/规格分组能还原单批进价——分公司/科室领导一律只回本单位汇总一行，不分组
      table: [{ 组: '合计', 销售吨: t3(T.w), '销售额（元）': M(T.sale), '成本（元）': pend(cost), '毛利（元）': pend(gross), 毛利率: rate === null ? '—' : Number(rate).toFixed(1) + '%' }],
      data: { tons: r2(T.w), sale: M(T.sale), cost: cost, gross: gross, rate: rate, pendTons: r2(T.pw), method: 'FIFO', week: whole ? UW.week : null } };
  }
  const gross = T.gs - T.cost, rate = U.rate(gross, T.gs, r1);
  const unit = me.role === 'boss' && data.unitScope(me) ? data.unitScope(me) : (me.role === 'sales' ? '您名下' : '');
  const text = SQm.lead(sqm) + unit + a + ' 至 ' + b + (s ? ' ' + s : '') + (party ? ' ' + party : '') + '：销售 ' + t3(T.w) + ' 吨、' + M(T.sale) + ' 元，成本 ' + M(T.cost) + ' 元，毛利 ' + M(gross) + ' 元' + (rate === null ? '' : '（毛利率 ' + Number(rate).toFixed(1) + '%）') + (T.pw > 0.0005 ? '；其中 ' + t3(T.pw) + ' 吨缺进价或售价，未计入毛利' : '') + '。';
  // 问953-B4：按业务经理分组时，全口径的领导和运维再给「这段时间没有卖出的业务经理」（名册里在职的业务经理反选）；业务经理自己、分公司领导、带筛选的不给
  let idle;
  if (by === 'sales' && me.role !== 'sales' && !data.unitScope(me) && !s && !party && !code && !sqm.staff && typeof env.staff === 'function') {
    const ros = (await env.staff()) || [];
    idle = ros.filter(x => x && x.role === 'sales' && x.name && !g[x.name]).map(x => x.name).sort();
  }
  const idleTxt = idle === undefined ? '' : (idle.length ? ' 这段时间没有卖出的业务经理：' + idle.join('、') + '。' : ' 在职业务经理这段时间都有卖出。');
  const srcML = Object.keys(srcM).map(k => srcM[k]).filter(x => Math.abs(x.t) > 1e-9);
  const cellsM = !data.unitScope(me) && srcML.length && srcML.length <= 60 ? [{ k: '销售（吨）', v: t3(T.w), chk: 'sum', src: srcML }] : undefined;   // 清单 1：毛利口径的卖出吨出处；分公司／科室领导不给单号层（同库存数格）
  return { text: text + idleTxt,
    more: mo(keys, 20), table: keys.slice(0, 20).map(k => { const gr = U.rate(g[k].gs - g[k].cost, g[k].gs, r1); return { 组: k, 销售吨: t3(g[k].w), '销售额（元）': M(g[k].sale), '成本（元）': M(g[k].cost), '毛利（元）': M(g[k].gs - g[k].cost), 毛利率: gr === null ? '—' : Number(gr).toFixed(1) + '%' }; }),
    data: { cells: cellsM, tons: r2(T.w), sale: M(T.sale), cost: M(T.cost), gross: M(gross), rate: rate, pendTons: r2(T.pw), method: 'FIFO', groups: keys.map(k => ({ key: k, tons: r2(g[k].w), sale: M(g[k].sale), cost: M(g[k].cost), gross: M(g[k].gs - g[k].cost), pendTons: r2(g[k].pw) })), idleSales: idle } };
}

// ⑤ 销售（成交价）
async function sales(me, args, today, env) {
  const [a, b] = span(args, today, 'month');
  const os = await scoped(env, me);
  const s = args.spec ? normSpec(args.spec) : '';
  const SQ = require('./staffq.js'), sq = await SQ.apply(me, args, env, os);   // 问166：人名是业务经理就按名下查，不当客户名
  if (sq.stop) return sq.stop;
  const party = sq.party;
  const mine = os.filter(o => o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && (me.role !== 'sales' || own(me, o)) && SQ.keep(sq, o));
  if (me.role === 'sales' && party && !mine.some(o => CN.custOf(o).indexOf(party) >= 0)) return { text: '这个客户不在您名下，看不了。', table: [], refused: true };
  const deals = [], byMgr = {}; let noPrice = 0, nCorr = 0;
  mine.forEach(o => {
    const dt = String(o.date || ''); if (dt < a || dt > b) return;
    const c = CN.custOf(o); if (party && c.indexOf(party) < 0) return;
    (o.items || []).forEach(it => {
      const k = normSpec(it.spec); if (s && k !== s) return;
      const p = Number(it.salePrice || 0), w = Number(it.weight || 0); if (!(p > 0)) { if (w > 0) noPrice++; return; }   // 2026-10-16：没填售价的发货另说，不让整段答成「没有成交」
      if (o.correctsCode) nCorr++;
      deals.push({ date: dt, party: c, spec: k, w: w, p: p, amt: Number(it.saleAmount || 0) || w * p, corr: !!o.correctsCode });
      const m = String(o.salesManager || '—'); (byMgr[m] = byMgr[m] || { w: 0, amt: 0 }).w += w; byMgr[m].amt += Number(it.saleAmount || 0) || w * p;
    });
  });
  if (!deals.length) return { text: SQ.lead(sq) + a + ' 至 ' + b + (noPrice ? ' 没有填了售价的成交，另有 ' + noPrice + ' 笔发货没填售价。' : ' 没有成交记录。'), table: [], data: noPrice ? { noPrice: noPrice } : undefined };
  deals.sort((x, y) => y.date.localeCompare(x.date));
  // A1 #9：这段只有更正单（负吨）时不报「成交 1 笔、-1.000 吨」——说没有新成交，更正按冲减多少吨写
  if (deals.every(x => x.corr)) {
    const cw = deals.reduce((t, x) => t + x.w, 0), ca = deals.reduce((t, x) => t + x.amt, 0);
    return { text: SQ.lead(sq) + a + ' 至 ' + b + (party ? ' ' + party : '') + (s ? ' ' + s : '') + '：没有新成交，只有 ' + deals.length + ' 笔更正，冲减 ' + t3(Math.abs(cw)) + ' 吨、' + r2(Math.abs(ca)) + ' 元。' + (noPrice ? '另有 ' + noPrice + ' 笔发货没填售价，不在成交里。' : ''),
      more: mo(deals, 20), table: deals.slice(0, 20).map(x => ({ 日期: x.date, 客户: x.party, 规格: x.spec, 类型: '更正', 冲减吨: t3(Math.abs(x.w)), '单价（元/吨）': x.p })),
      data: { n: 0, corrections: deals.length, corrTons: r2(cw), corrAmount: r2(ca), noPrice: noPrice || undefined } };
  }
  const W = deals.reduce((t, x) => t + x.w, 0), A = deals.reduce((t, x) => t + x.amt, 0);
  const hi = deals.reduce((x, y) => (y.p > x.p ? y : x)), lo = deals.reduce((x, y) => (y.p < x.p ? y : x));
  const avgP = W > 0 ? r2(A / W) : 0;
  let text = SQ.lead(sq) + a + ' 至 ' + b + (party ? ' ' + party : '') + (s ? ' ' + s : '') + '：成交 ' + deals.length + ' 笔、' + t3(W) + ' 吨、' + r2(A) + ' 元，' + (W > 0 ? '平均成交价 ' + avgP + ' 元/吨' : '净吨不为正，不给平均成交价') + '，最高 ' + hi.p + '（' + hi.date + '），最低 ' + lo.p + '（' + lo.date + '）。';
  if (nCorr) text += '其中含 ' + nCorr + ' 笔更正（负吨）。';
  if (noPrice) text += '另有 ' + noPrice + ' 笔发货没填售价，不在成交里。';
  const mg = Object.keys(byMgr).sort((x, y) => byMgr[y].w - byMgr[x].w);
  // 问1180／1181：成交同出库——总数问只答一句、不附逐笔表；分组（规格、客户、业务经理）走汇总表、不串进正文；问明细才给逐笔
  const view = require('./outview.js').norm(args.view);
  const grp = (keyOf, lab) => { const g = {}; deals.forEach(x => { const k = keyOf(x); (g[k] = g[k] || { w: 0, amt: 0 }); g[k].w += x.w; g[k].amt += x.amt; }); return Object.keys(g).sort((x, y) => g[y].w - g[x].w).slice(0, 30).map(k => ({ [lab]: k, 吨: t3(g[k].w), '成交额（元）': y2(g[k].amt) })); };
  const gv = view === 'mgr' && me.role === 'sales' ? '' : view;   // 业务经理只看自己名下，没有「按业务经理」
  const tblS = gv === 'detail' ? deals.slice(0, 20).map(x => ({ 日期: x.date, 客户: x.party, 规格: x.spec, 吨: t3(x.w), '单价（元/吨）': x.p }))
    : gv === 'spec' ? grp(x => x.spec, '规格') : gv === 'party' ? grp(x => x.party, '客户') : gv === 'mgr' ? mg.slice(0, 30).map(m => ({ 业务经理: m, 吨: t3(byMgr[m].w), '成交额（元）': y2(byMgr[m].amt) })) : [];
  if (gv === 'spec' || gv === 'party' || gv === 'mgr') text += '分' + (gv === 'spec' ? '规格' : gv === 'party' ? '客户' : '业务经理') + '见下表。';
  return { text: text, more: gv === 'detail' ? mo(deals, 20) : undefined, table: tblS,
    data: { staff: sq.staff, n: deals.length, tons: r2(W), amount: r2(A), avg: avgP, hi: hi.p, lo: lo.p, byManager: me.role !== 'sales' ? mg.map(m => ({ name: m, tons: r2(byMgr[m].w) })) : undefined } };
}

// ⑥ 我该办的（按岗位；给单号查到哪一步）
async function approvals(me, args, today, env) {
  if (args && args.view === 'pnl') return require('./planview.js').pnlAnswer(me, args, today, env);   // 问737 补：待批计划逐张盈亏（只给固定流程直出的整句走，模型工具表里没有这个参数）
  const code = String(args.code || '').trim();
  const pls = await env.plans();
  const os = (me.role === 'sales' || me.role === 'boss') ? await scoped(env, me) : await env.orders();
  if (code) {
    const p = me.role === 'purchase' ? null : pls.filter(x => String(x.schemeCode || x.code || '').toUpperCase() === code.toUpperCase() && (me.role !== 'sales' || ((x._openid === me._openid || own(me, x)) && !data.handedAway(me, x))))[0];   // 2026-09-24 返修 30
    // 2026-09-24 隔离复核 Q6：物采只认入库类单号（同 I5），出库单、计划一律查不到
    const o = p ? null : os.filter(x => (showCode(x).toUpperCase() === code.toUpperCase() || String(x.code || '').toUpperCase() === code.toUpperCase()) && (me.role !== 'sales' || own(me, x)) && (me.role !== 'purchase' || x.mode === 'in'))[0];
    const st = p ? ST12.of('plan', p) : (o ? ST12.of('order', o, { wbDone: data.wbAllDone(o) }) : null);
    if (!st) return { text: '没找到这张单，或者不在您能看的范围里。', table: [] };
    // 2026-09-25 审核 5f F7：AI 认「证据未补齐」等小签（同 api stateView.flags；客户只给异常 / 差异 / 改单三类）
    const fl = (ST12.flags(p ? 'plan' : 'order', p || o, me) || []).filter(f => me.role !== 'guest' || ['exception', 'diff', 'csChange', 'paused'].indexOf(f.key) >= 0).map(f => f.label);
    return { text: code + ' 现在是「' + st.label + '」' + (st.next ? '，下一步：' + st.next : '') + (fl.length ? '；' + fl.join('、') : '') + '。', table: [{ 单号: code, 状态: st.label, 标记: fl.join('、') }], data: { code: code, state: st.label, flags: fl } };
  }
  const items = [];
  const add = (k, arr) => items.push({ k: k, n: arr.length, codes: arr.slice(0, 10) });
  if (me.role === 'boss' || me.role === 'admin') {
    // 问1085-05：运维看全部单位时三本账的待批计划分行列、各写各的数，不加成一个总数（d7150 toolmatrix：单次回包混三本账）
    if (me.role === 'admin' && !data.ledgerUnit(me) && typeof env.plansAll === 'function') {
      const OUA = require('./orgunits.js'), bk = p => (OUA.isConsignUnit(p && p.stockOwner) ? String(p.stockOwner) + '（寄存账）' : '自营账');
      const pendAll = (await env.plansAll()).filter(p => p.status === 'pending' && data.canApprove(me, p));
      ['自营账'].concat(require('./orgunits.js').CONSIGN_UNITS.map(u => u + '（寄存账）')).forEach(nm => add('待审批计划·' + nm, pendAll.filter(p => bk(p) === nm).map(p => p.schemeCode || p.code || '')));
    } else add('待审批计划', pls.filter(p => p.status === 'pending' && data.canApprove(me, p)).map(p => p.schemeCode || p.code || ''));
  }
  // 2026-09-25 审核 5f F7：库管结束重拍的出库单，等公司领导 / 运维接受缺证（同 permtable acceptGap：分公司领导不行）
  if (me.role === 'admin' || (me.role === 'boss' && !data.unitScope(me))) add('待接受缺证', os.filter(o => !o.voided && o.gapPending === true).map(showCode));
  if (me.role === 'keeper' || me.role === 'admin') {
    add('待导出提货单', pls.filter(p => p.status === 'approved' && p.exported !== true).map(p => p.schemeCode || ''));
    add('待确认凭证', os.filter(o => !o.voided && o.mode === 'out' && (ST12.of('order', o, { wbDone: data.wbAllDone(o) }) || {}).code === 'keeper_confirm').map(showCode));
  }
  if (me.role === 'purchase' || me.role === 'admin') {
    add('待对账结算', os.filter(o => !o.voided && o.mode === 'in'  && o.settleStatus !== 'settled').map(o => o.code || ''));
    add('进项票未核销', os.filter(o => !o.voided && o.mode === 'in'  && o.settleStatus === 'settled' && o.invoiceStatus !== 'invoiced').map(o => o.code || ''));
  }
  if (me.role === 'sales') {
    const mo = os.filter(o => !o.voided && (o.mode === 'out' || o.mode === 'direct') && own(me, o));
    const mp = pls.filter(p => (p._openid === me._openid || own(me, p)) && !data.handedAway(me, p));   // 返修 30
    add('待确认客户计划', mp.filter(p => p.status === 'customer_submitted').map(p => p.schemeCode || ''));
    add('待开结算单', mo.filter(o => o.mode === 'out' && o.saleSettleStatus !== 'settled').map(showCode));
    add('待开票', mo.filter(o => o.saleSettleStatus === 'settled' && o.saleInvoiceStatus !== 'invoiced').map(showCode));
  }
  const has = items.filter(x => x.n), split = items.some(x => /^待审批计划·/.test(x.k));   // 问1085-05：按账分行时不出总合计（三本账不相加）
  const unit = me.role === 'boss' && data.unitScope(me) ? data.unitScope(me) : '';
  return { text: has.length ? (unit ? unit + '：' : '') + has.map(x => x.k + ' ' + x.n + ' 张').join('，') + (has.length > 1 && !split ? '，合计 ' + has.reduce((t, x) => t + x.n, 0) + ' 张' : '') + '。' : '现在没有等您办的。',
    table: items.map(x => ({ 待办: x.k, 张数: x.n, 单号: x.codes.join('、') })), data: { items: items, total: split ? undefined : has.reduce((t, x) => t + x.n, 0), noSum: split || undefined } };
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
    more: mo(trips, 20), table: trips.slice(0, 20).map(x => Object.assign({ 日期: x.date, 进出: x.dir === 'in' ? '进' : '出' }, guest ? {} : { 单号: x.code }, { 规格: x.spec || '', 吨: t3(x.w), 状态: x.state || '' })),
    data: { truck: k, trips: trips.length, tons: r2(W) } };
}

// ⑧ 建龙厂库存
async function millStock(me, args) {
  const m = await data.millStock();
  if (!m || !(m.rows || []).length) return { text: '还没有录建龙厂库存。', table: [] };
  // 2026-10-16 H01/H02：按完整规格键（直径、长度、品类）匹配；认不出明说，不再退成不过滤；只给直径而长度或品类有歧义时把问题原样带回
  let s = '', want = '';
  if (args.spec) {
    const r = specAskLoose(args.spec);
    if (r.ask) return { text: r.ask, table: [], data: { ask: r.ask } };
    // 2026-10-16 第三轮 P6：认不出明说「没认出规格」，并列出这一档（建龙厂库存）有的规格让对方选，模型不自己换写法重查
    if (!r.spec) {
      const opts = []; m.rows.forEach(x => { const nm = String(x.name || ''), ct = String(x.cat || ''); const sp = specAskLoose(nm).spec || specAskLoose(ct + nm).spec || ''; if (sp && opts.indexOf(sp) < 0) opts.push(sp); });
      return { text: '没认出规格，请说完整规格。认不出规格「' + String(args.spec).slice(0, 30) + '」，没法按它查建龙厂库存' + (opts.length ? '；可选规格：' + opts.slice(0, 12).join('、') : '') + '。', table: [], data: { unknownSpec: true, options: opts.slice(0, 12) } };
    }
    want = r.spec; s = want;
  }
  const rowSpec = r => { const nm = String(r.name || ''), ct = String(r.cat || ''); return specAskLoose(nm).spec || specAskLoose(ct + nm).spec || ''; };
  const rows = want ? m.rows.filter(r => rowSpec(r) === want) : m.rows;
  if (want && !rows.length) return { text: '建龙厂库存' + (m.asOf ? '（截至 ' + m.asOf + '）' : '') + '没有 ' + want + ' 这一档。', table: [], data: { asOf: m.asOf || '', tons: 0 } };
  const tons = r => (r.multi ? Number(r.e4 || 0) + Number(r.e5 || 0) + Number(r.ty || 0) : Number(r.stock || 0));
  const T = rows.reduce((t, r) => t + tons(r), 0);
  return { text: '建龙厂库存' + (m.asOf ? '（截至 ' + m.asOf + '）' : '') + (s ? s + ' 一档' : '') + '合计 ' + t3(T) + ' 吨。',
    more: mo(rows, 20), table: rows.slice(0, 20).map(r => ({ 品类: r.cat || '', 规格: r.name || '', 吨: t3(tons(r)) })), data: { asOf: m.asOf || '', tons: r2(T) } };
}

const gapW = (fn, back) => require('./gap219.js').wrap(fn, back, { SQ: require('./staffq.js'), scoped: scoped, spanInfo: spanInfo, normSpec: normSpec });   // 问219-3：按人查得 0 或有未挂账号的单，先查数据缺口、照实说
// 问367-2／3：只说品类（盘螺、高线）或「全部规格」的，不再整句「没查到」——按品类标准规格逐个查，再并成一份（每个规格各走原工具，岗位口径、客户版不变）；上限 12 个
const SPEC_ALL = /^(?:以上)?(?:全部|所有|各个?)(?:规格)?$|^以上$/, SPEC_CAT = /^(盘螺|高线|线材|螺纹钢?)$/;
function perSpec(fn, byData) {
  return async function (me, args, today, env) {
    const sp = String(args && args.spec || '').trim();
    const all = SPEC_ALL.test(sp), cm = SPEC_CAT.exec(sp);
    if (!all && !cm) return fn(me, args, today, env);
    const cat = cm ? (cm[1] === '线材' ? '高线' : cm[1].replace(/钢$/, '') === '螺纹' ? '螺纹钢' : cm[1]) : '';
    let names = require('./specs.js').SPECS.filter(x => !cat || x.cat === cat).map(x => x.name);
    if (byData) { const ps = await env.prices(); names = names.filter(n => core.publishedSeries(ps, n).length > 0); }
    names = names.slice(0, 12);
    if (!names.length) return fn(me, Object.assign({}, args, { spec: '' }), today, env);
    const rs = [];
    for (const n of names) rs.push(await fn(me, Object.assign({}, args, { spec: n }), today, env));
    const bad = rs.find(r => r && r.refused); if (bad) return bad;
    const got = rs.filter(r => r && r.table && r.table.length);
    if (!got.length) return rs[0];
    const tail = x => (String(x.text || '').match(/（[^]*）$/) || [''])[0], lt = tail(got[got.length - 1]);   // withNote 每份都补一句区间说明，相同的只在末尾留一句
    return { text: got.map((r, i) => (i < got.length - 1 && lt && tail(r) === lt) ? String(r.text).slice(0, -lt.length) : r.text).join('\n'), table: [].concat.apply([], got.map(r => r.table.map(row => (row && row['规格'] !== undefined) ? row : Object.assign({ 规格: (r.data && r.data.spec) || '' }, row)))), data: { specs: names, parts: got.map(r => r.data || null) } };
  };
}
const ANSWER = { priceHistory: perSpec(withNote(priceHistory, 30), true), inboundBatches: perSpec(require('./tools239.js').byUnit(inboundBatches), false), outbound: require('./tools239.js').byUnit(gapW(withNote(outbound, 'today'), 'today')), margin: withNote(margin, 'month'), sales: gapW(withNote(sales, 'month'), 'month'), approvals, vehicleTrips: gapW(withNote(vehicleTrips, 'month'), 'month'), millStock, marketRef: (me, args) => require('./marketquote.js').ask(me, args, { db: data.db(), normSpec: normSpec }) };   // 2026-10-19 问088：参考行情只读缓存（fresh 才重抓，有冷却）
module.exports = { specAskLoose: specAskLoose, ANSWER: ANSWER, spanInfo: spanInfo, span: span, unitSpan: unitSpan, ucPointOk: ucPointOk, ucMonthAsOf: ucMonthAsOf, ucYmdOk: ucYmdOk, uo: uo, isTop: isTop, showCode: showCode };
