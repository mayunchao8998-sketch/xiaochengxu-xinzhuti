// -*- coding: utf-8 -*-
// 问089-6-02：queryMetric 工具演练。每个指标用 queryMetric 和原工具各查一次，数值逐个相等（原工具这边的取数与取整全部写在本文件里，不借用 metrics.js 的 pick）；
//   越权、未知指标、非法维度／汇总／日期各有用例；工具面开关默认关；撤修反证（岗位、取数、小数位、开关各改一次必须变红）。
const C = require('./d2690_fn_common');
const { S, asst, T, run, as } = C;
const ai = C.ai;
const M = require('../cloudfunctions/ai/metrics.js');
const today = '2026-09-20';
const ALL6 = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest'];
const REP = { boss: ['o-bT'], admin: ['o-a'], keeper: ['o-k'], purchase: ['o-p'], sales: ['o-sA', 'o-sC'], guest: ['o-g'] };
const SPEC = 'Φ18×9000';
const f3 = v => (Math.round(v * 1000) / 1000).toFixed(3);
const f2 = v => (Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f0 = v => String(Math.round(v));
const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
const P = x => parseFloat(String(x).replace(/,/g, ''));
const sum = (r, k) => r.table.reduce((a, x) => a + P(x[k]), 0);
const pick = (r, n, k) => P(r.table.find(x => x['项目'] === n)[k]);
const MONEY4 = ['boss', 'admin', 'purchase', 'sales'];
const NOKP = ['boss', 'admin', 'keeper', 'purchase', 'sales'];
// [id, 单位标签, 格式, 岗位（字面量）, 原工具意图, 原工具参数, 取数]
const ORIG = [
  ['stock_tons', '吨', f3, NOKP, 'stock', { spec: SPEC }, r => sum(r, '在库吨')],
  ['stock_spot_guest', '吨', f3, ['guest'], 'stock', { spec: SPEC }, r => sum(r, '现货吨')],
  ['hold_age_days', '天', f0, NOKP, 'holding', { spec: SPEC }, r => Math.max.apply(null, r.table.map(x => P(x['库龄天'])))],
  ['hold_amount_wan', '万元', f3, MONEY4, 'holding', { spec: SPEC }, r => sum(r, '压款万元')],
  ['hold_perday_yuan', '元/天', f2, MONEY4, 'holding', { spec: SPEC }, r => sum(r, '每天多花元')],
  ['guide_price', '元/吨', f2, MONEY4, 'guidePrice', { spec: SPEC }, r => P(r.table[0]['指导价（元/吨）'])],
  ['purchase_price', '元/吨', f2, MONEY4, 'fnPurchase', { spec: SPEC }, r => pick(r, '采购价', '元每吨')],
  ['breakeven_fifo', '元/吨', f2, MONEY4, 'fnBreakevenFifo', { spec: SPEC }, r => pick(r, '保本价', '元每吨')],
  ['quote_room', '元/吨', f2, MONEY4, 'fnQuoteRoom', { spec: SPEC, quote: 3400 }, r => pick(r, '每吨空间', '元每吨')],
  ['hold_interest', '元', f2, MONEY4, 'fnHoldInterest', { spec: SPEC, tons: 10, days: 30 }, r => pick(r, '利息', '元')],
  ['loss_pnl', '元', f2, ['boss', 'admin', 'purchase', 'sales'], 'sellHold', { spec: SPEC, tons: 10, quote: 3400 }, r => r.sellhold.cases[0].pnl],
  ['credit_limit', '万元', f3, ['boss', 'admin', 'sales'], 'credit', {}, r => pick(r, '额度', '万元')],
  ['credit_used', '万元', f3, ['boss', 'admin', 'sales'], 'credit', {}, r => pick(r, '已用', '万元')],
  ['cash_left', '万元', f3, ['boss', 'admin', 'sales'], 'credit', {}, r => pick(r, '可用', '万元')],
  ['biz_sale_tons', '吨', f3, ['boss', 'admin', 'sales'], 'bizSummary', {}, r => pick(r, '出库', '吨')],
  ['biz_sale_wan', '万元', f3, ['boss', 'admin', 'sales'], 'bizSummary', {}, r => pick(r, '出库', '万元')],
  ['biz_gross_wan', '万元', f3, ['boss', 'admin', 'sales'], 'bizSummary', {}, r => pick(r, '毛利', '万元')],
  ['biz_in_tons', '吨', f3, ['boss', 'admin'], 'bizSummary', {}, r => pick(r, '入库', '吨')],
  ['biz_gross_diff_wan', '万元', f3, ['boss', 'admin', 'sales'], 'bizSummary', {}, r => r.data.diff.gross.d / 10000],
  ['margin_tons', '吨', f3, ['boss', 'admin', 'sales'], 'margin', { from: '2026-09-01', to: '2026-09-20' }, r => r.data.tons],
  ['margin_sale_wan', '万元', f3, ['boss', 'admin', 'sales'], 'margin', { from: '2026-09-01', to: '2026-09-20' }, r => r.data.sale / 10000],
  ['margin_gross_wan', '万元', f3, ['boss', 'admin', 'sales'], 'margin', { from: '2026-09-01', to: '2026-09-20' }, r => r.data.gross / 10000],
  ['margin_rate', '%', f1, ['boss', 'admin', 'sales'], 'margin', { from: '2026-09-01', to: '2026-09-20' }, r => r.data.rate],
  ['margin_cmp_diff_wan', '万元', f3, ['boss', 'admin', 'sales'], 'fnMarginCmp', { start: '2026-09-01', end: '2026-09-20', specs: SPEC }, r => r.data.diff / 10000],
  ['stock_value_wan', '万元', f3, MONEY4, 'fnStockValue', { spec: SPEC }, r => r.data.value / 10000],
  ['price_change', '元/吨', f2, ALL6, 'priceHistory', { spec: SPEC }, r => r.data.chg],
  // ---- 问089-6-01 补登（d3541 另有专测）----
  ['runout_days', '天', f0, NOKP, 'runout', { spec: SPEC }, r => { const t = r.table[0]; return t && P(t['近14天日均出库吨']) > 0 && P(t['在库吨']) > 0 ? P(t['预计可撑天']) : NaN; }],
  ['runout_daily_tons', '吨', f3, NOKP, 'runout', { spec: SPEC }, r => (r.table[0] ? P(r.table[0]['近14天日均出库吨']) : NaN)],
  ['price_spread', '元/吨', f2, MONEY4, 'guidePrice', { spec: SPEC }, r => P(r.table[0]['指导价（元/吨）']) - P(r.table[0]['采购价（元/吨）'])],
  ['arrive_cars', '车', f0, ['boss', 'admin', 'keeper', 'purchase'], 'arrivals', {}, r => Number((String(r.text).match(/到货 (\d+) 车/) || [])[1])],
  ['arrive_tons', '吨', f3, ['boss', 'admin', 'keeper', 'purchase'], 'arrivals', {}, r => Number((String(r.text).match(/车、([\d.]+) 吨/) || [])[1])],
  ['my_sale_tons', '吨', f3, ['boss', 'admin', 'sales'], 'myProfit', {}, r => pick(r, '销售吨', '值')],
  ['my_sale_wan', '万元', f3, ['boss', 'admin', 'sales'], 'myProfit', {}, r => pick(r, '销售额万元', '值')],
  ['my_cost_wan', '万元', f3, ['boss', 'admin', 'sales'], 'myProfit', {}, r => pick(r, '成本万元', '值')],
  ['my_gross_wan', '万元', f3, ['boss', 'admin', 'sales'], 'myProfit', {}, r => pick(r, '毛利万元', '值')]
];
// 月末试结 9 行 + 差异合计 + 迟到发票张数：对照取 fnMonthTrial 表格（万元三位）与 data
[['sale', '销售收入'], ['buy', '采购成本'], ['freight', '运费']].forEach(k => [['occ', '发生日'], ['recv', '收到日'], ['adj', '调整后']].forEach(c => {
  ORIG.push(['mt_' + k[0] + '_' + c[0], '万元', f3, ['boss', 'admin'], 'fnMonthTrial', { month: '2026-09' }, r => pick(r, k[1], c[1] + '万元')]);
}));
ORIG.push(['mt_diff_wan', '万元', f3, ['boss', 'admin'], 'fnMonthTrial', { month: '2026-09' }, r => r.data.diffAmount / 10000]);
ORIG.push(['mt_late_invoices', '车', f0, ['boss', 'admin'], 'fnMonthTrial', { month: '2026-09' }, r => r.data.lateInvoices]);
const O = {}; ORIG.forEach(x => { O[x[0]] = x; });
// 查询参数：范围必填的行带上 range
const qargs = id => {
  const a = { metric: id, spec: SPEC, quote: 3400, tons: 10, days: 30 };
  if (id === 'margin_cmp_diff_wan') a.range = { from: '2026-09-01', to: '2026-09-20' };
  if (/^mt_/.test(id)) a.month = '2026-09';
  a.detail = 'full';   // 问089-6 第六节：默认简要，本演练核口径要用详细档
  if (/^margin_(tons|sale|gross|rate)/.test(id)) a.range = { from: '2026-09-01', to: '2026-09-20' };
  return a;
};
const meOf = w => { if (!S.users.some(u => u._openid === 'o-sC')) S.users.push({ _id: 'sC', _openid: 'o-sC', name: '业务丙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' }); return S.users.find(u => u._openid === w); };   // run() 每次重播种，丙要补回
const envOf = me => ai._t.envLazy(me);
const callTool = (w, a) => { const me = meOf(w); return asst.answer(me, 'queryMetric', typeof a === 'object' && a && a.detail === undefined ? Object.assign({ detail: 'full' }, a) : a, today, envOf(me)); };   // 默认简要；本演练除专测外都要详细档
const callOrig = (w, intent, a) => { const me = meOf(w); return asst.answer(me, intent, a, today, envOf(me)); };
// 单行：返回失败说明列表（反证复用）
async function rowCheck(id) {
  const o = O[id], row = M.BY_ID[id], bad = [];
  if (!o) return ['没有独立对照：' + id];
  if (row.roles.slice().sort().join() !== o[3].slice().sort().join()) bad.push('岗位表与字面量不一致');
  for (const role of ALL6) {
    for (const w of REP[role]) {
      const q = await callTool(w, qargs(id));
      if (o[3].indexOf(role) >= 0) {
        const me = meOf(w);
        if (asst.INTENTS[o[4]].roles.indexOf(me.role) < 0) { bad.push('字面量岗位超出原工具岗位表'); continue; }
        const r = await callOrig(w, o[4], o[5]);
        let v = null; try { v = o[6](r); } catch (e) { v = null; }
        if (!r.refused && Number.isFinite(v)) {
          if (q.display !== o[2](v)) bad.push(role + '/' + w + ' 展示 ' + q.display + ' ≠ 原工具 ' + o[2](v));
          if (q.unit !== o[1]) bad.push('单位 ' + q.unit + ' ≠ ' + o[1]);
          if (!(q.caliber && /^\d{4}-\d{2}-\d{2}/.test(q.asOf))) bad.push('缺口径或截至时间');
        }
      } else if (q.value !== undefined || !(q.refused || q.notFound)) bad.push('越权：' + role + '/' + w + ' 拿到了数');
    }
  }
  return bad;
}
(async () => {
  C.seed(S); S.users.push({ _id: 'sC', _openid: 'o-sC', name: '业务丙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
  // ---- 工具面：默认关 ----
  const names = r => asst.toolsFor(r).map(x => x.name);
  T.ok(asst.FLAGS && asst.FLAGS.queryMetric === false, '开关默认关');
  T.ok(ALL6.every(r => names(r).indexOf('queryMetric') < 0), '开关关着：六个岗位的 toolsFor 都没有 queryMetric');
  T.ok(!asst.TOOLS.queryMetric, '开关关着时 TOOLS 里没有 queryMetric（字数尺子量真送出去的表，Fable 3a）');
  asst.FLAGS.queryMetric = true; T.ok(asst.TOOLS.queryMetric && asst.TOOLS.queryMetric.intent === 'queryMetric', '开关打开才合并 queryMetric 定义'); asst.FLAGS.queryMetric = false; T.ok(!asst.TOOLS.queryMetric, '关掉即撤');
  const off = await run('o-bT', 'queryMetric', { metric: 'stock_tons' });
  T.ok(/没有权限/.test(JSON.stringify(off)) && JSON.stringify(off).indexOf('98.000') < 0, '开关关着：模型调 queryMetric 进不来，没有数');
  // ---- 逐个指标：与原工具各查一次，数值相等 ----
  T.ok(M.ROWS.length === ORIG.length && M.ROWS.every(r => O[r.id]), '每个指标都有独立写在演练里的原工具对照（' + M.ROWS.length + ' 行）');
  const bads = {};
  for (const row of M.ROWS) { const b = await rowCheck(row.id); bads[row.id] = b; T.ok(b.length === 0, '指标 ' + row.id + ' 数值逐个相等、越权被拒' + (b.length ? '：' + b.slice(0, 3).join('；') : '')); }
  // ---- 别名 ----
  const q1 = await callTool('o-bT', { metric: '毛利' });
  T.ok(q1.metric === 'margin_gross_wan', '中文别名「毛利」认到 margin_gross_wan');
  const q2 = await callTool('o-sA', { metric: '我的毛利' });
  T.ok(q2.metric === 'margin_gross_wan' && q2.display === '1.284', '业务经理「我的毛利」只算自己名下 1.284 万元');
  // ---- 未知指标 ----
  for (const role of ALL6) {
    const w = REP[role][0];
    const q = await callTool(w, { metric: '完全不存在的东西xyz' });
    const vis = M.visible(role).map(x => x.id);
    T.ok(q.notFound === true && Array.isArray(q.near) && q.near.length >= 2 && q.near.length <= 3 && q.near.every(x => vis.indexOf(x.id) >= 0 && x.name), '未知指标 ' + role + '：notFound，near 2～3 个且都是本岗位能看的');
  }
  const gq = await callTool('o-g', { metric: '毛利率' });
  T.ok(gq.notFound && gq.near.every(x => ['stock_spot_guest', 'price_change'].indexOf(x.id) >= 0) && JSON.stringify(gq).indexOf('margin') < 0, '客户问毛利率：只给客户能看的近似指标，不露 margin');
  const kq = await callTool('o-k', { metric: 'credit_limit' });
  T.ok(kq.refused === true && kq.value === undefined && JSON.stringify(kq).indexOf('500.000') < 0, '库管点名额度：拒，回包不带数');
  const pq = await callTool('o-p', { metric: 'credit_used' });
  T.ok(pq.refused === true && JSON.stringify(pq).indexOf('96.600') < 0, '物采点名额度已用：拒，回包不带数');
  const sq = await callTool('o-sA', { metric: 'credit_limit' });
  T.ok(!sq.refused && sq.value === 500 && sq.display === '500.000', '这位业务经理（电商分公司，自营账单位）点名额度：给自营账实数 500.000（问737 用户令不分单位；集采、本部寄存账只答本账，见 d6079）');
  const sq2 = await callTool('o-sA', { metric: 'purchase_price', spec: SPEC });
  T.ok(sq2.display === '3,087.00', '业务经理可看入库采购价 3,087.00');
  const kq2 = await callTool('o-k', { metric: 'margin_gross_wan' });
  T.ok(kq2.refused === true, '库管点名毛利：拒');
  T.ok(!M.ROWS.some(r => r.id === 'inbound_avg_cost' || r.id === 'breakeven_avg'), '问770：均价口径的 inbound_avg_cost、breakeven_avg 两行已删，不再输出');
  const wq = await callTool('o-sB', { metric: 'inbound_avg_cost', spec: SPEC });
  T.ok(wq.notFound === true && wq.value === undefined && JSON.stringify(wq).indexOf('3,000') < 0, '分公司业务经理点名已删的入库均价：表里没有、不出数');
  const ub = await callTool('o-bE', { metric: 'credit_limit' });
  T.ok(ub.refused === true || ub.noData, '分公司领导看额度：原工具拒，指标也不给数');
  // ---- 非法参数 ----
  const e1 = await callTool('o-bT', { metric: 'stock_tons', by: 'zzz' });
  T.ok(e1.error === 'by' && e1.value === undefined, '非法维度 zzz：报错不出数');
  const e2 = await callTool('o-bT', { metric: 'guide_price', spec: SPEC, by: 'spec' });
  T.ok(e2.error === 'by', '指导价不能拆维度：报错');
  const e3 = await callTool('o-bT', { metric: 'stock_tons', by: 'spec', agg: 'median' });
  T.ok(e3.error === 'agg', '非法汇总 median：报错');
  const e4 = await callTool('o-bT', { metric: 'stock_tons', agg: 'sum' });
  T.ok(e4.error === 'agg', '没拆维度就给汇总方式：报错');
  const e5 = await callTool('o-bT', { metric: 'margin_rate', by: 'spec', agg: 'sum' });
  T.ok(e5.error === 'agg', '毛利率不能求和：报错');
  const e6 = await callTool('o-bT', { metric: 'stock_tons', range: { from: '2026-09-01', to: '2026-09-20' } });
  T.ok(e6.error === 'range', '在库吨不按日期查：报错');
  const e7 = await callTool('o-bT', { metric: 'margin_gross_wan', range: { from: '2026-09-20', to: '2026-09-01' } });
  T.ok(e7.error === 'range', '起日晚于止日：报错');
  const e8 = await callTool('o-bT', { metric: 'margin_gross_wan', range: { from: '2026-13-45', to: '2026-09-20' } });
  T.ok(e8.error === 'range', '不存在的日期：报错');
  const e9 = await callTool('o-bT', { metric: 'margin_cmp_diff_wan' });
  T.ok(e9.needParams && e9.needParams.indexOf('range') >= 0, '两段对比不给日期：回要补的参数');
  const e10 = await callTool('o-bT', { metric: 'quote_room', spec: SPEC });
  T.ok(e10.needParams && e10.needParams.indexOf('quote') >= 0, '报价空间不给报价：回要补的参数');
  const e11 = await callTool('o-bT', { metric: 'purchase_price' });
  T.ok(e11.needParams && e11.needParams.indexOf('spec') >= 0, '采购价不给规格：回要补的参数');
  const e12 = await callTool('o-bT', { metric: 'quote_room', spec: SPEC, quote: -5 });
  T.ok(e12.error === 'quote', '报价给负数：报错');
  const e13 = await callTool('o-bT', {});
  T.ok(e13.error === 'metric', '不给指标：报错');
  // ---- 拆维度 ----
  const g1 = await callTool('o-bT', { metric: 'stock_tons', by: 'spec' });
  const g1o = await callOrig('o-bT', 'stock', {});
  T.ok(g1.groups && g1.groups.length === g1o.table.length && g1.display === f3(sum(g1o, '在库吨')) && g1.groups.every((x, i) => x.display === f3(P(g1o.table[i]['在库吨']))), '在库吨按规格拆：明细与原工具逐行相等，合计相等');
  const g2 = await callTool('o-bT', { metric: 'stock_tons', by: 'spec', agg: 'max' });
  T.ok(g2.display === '120.000', '在库吨按规格拆取最大 120.000');
  const g3 = await callTool('o-sA', { metric: 'margin_gross_wan', by: 'party', range: { from: '2026-09-01', to: '2026-09-20' } });
  const g3o = await callOrig('o-sA', 'margin', { groupBy: 'party', from: '2026-09-01', to: '2026-09-20' });
  T.ok(g3.groups && g3.groups.length === g3o.data.groups.length && g3.groups.every((x, i) => x.display === f3(g3o.data.groups[i].gross / 10000)), '毛利按客户拆（业务经理）：明细与原工具相等');
  // ---- 工具面打开后走 runTool ----
  asst.FLAGS.queryMetric = true;
  T.ok(ALL6.every(r => names(r).indexOf('queryMetric') >= 0), '开关打开：六个岗位的 toolsFor 都有 queryMetric（仅测试里打开）');
  const on = await run('o-bT', 'queryMetric', { metric: 'stock_tons' });
  T.ok(JSON.stringify(on).indexOf('218.000') >= 0, '开关打开：模型调 queryMetric 回 218.000（全部规格合计）');
  const onK = await run('o-k', 'queryMetric', { metric: 'credit_limit' });
  T.ok(JSON.stringify(onK).indexOf('500.000') < 0, '开关打开：库管问额度仍拿不到数');
  const onG = await run('o-g', 'queryMetric', { metric: 'guide_price', spec: SPEC });
  T.ok(JSON.stringify(onG).indexOf('3,190') < 0 && JSON.stringify(onG).indexOf('3190') < 0, '开关打开：客户问指导价拿不到数');
  asst.FLAGS.queryMetric = false;
  // ---- 原有工具不变 ----
  const keep = ['getStock', 'getMargin', 'getPrices', 'getBizSummary', 'getHolding', 'getBreakeven'].filter(n => asst.TOOLS[n]);
  T.ok(keep.length >= 4 && names('boss').filter(n => keep.indexOf(n) >= 0).length === keep.length, '原有工具照旧在老板工具面里（' + keep.length + ' 个抽查）');
  // ---- 撤修反证 ----
  for (const row of M.ROWS) {
    const k = { roles: row.roles, pick: row.pick, unit: row.unit };
    const add = ALL6.filter(r => row.roles.indexOf(r) < 0)[0];
    if (add) { row.roles = row.roles.concat([add]); const b = await rowCheck(row.id); row.roles = k.roles; T.ok(b.length > 0, '反证 ' + row.id + ' 加岗位 ' + add + ' 变红'); }
    row.roles = row.roles.slice(1); const b2 = await rowCheck(row.id); row.roles = k.roles; T.ok(b2.length > 0, '反证 ' + row.id + ' 减岗位变红');
    row.pick = (r, A) => { const v = k.pick(r, A); return v === null ? v : v + 1; }; const b3 = await rowCheck(row.id); row.pick = k.pick; T.ok(b3.length > 0, '反证 ' + row.id + ' 改口径变红');
    row.unit = M.UNITS[row.unit].decimals === 3 ? 'day' : 'ton'; const b4 = await rowCheck(row.id); row.unit = k.unit; T.ok(b4.length > 0, '反证 ' + row.id + ' 改小数位变红');
  }
  // 开关反证：误开则「默认关」断言必红
  asst.FLAGS.queryMetric = true; const flagBad = ALL6.some(r => names(r).indexOf('queryMetric') >= 0); asst.FLAGS.queryMetric = false;
  T.ok(flagBad, '反证 开关误开：toolsFor 里出现 queryMetric（默认关断言会红）');
  // 原工具岗位表收紧：queryMetric 自动跟着收
  const sv = asst.INTENTS.margin.roles; asst.INTENTS.margin.roles = sv.filter(x => x !== 'sales');
  const tight = await callTool('o-sA', qargs('margin_gross_wan')); asst.INTENTS.margin.roles = sv;
  T.ok(tight.refused === true, '反证 原工具 margin 去掉业务经理：queryMetric 同步拒绝');
  const back = await callTool('o-sA', qargs('margin_gross_wan'));
  T.ok(back.display === '1.284', '反证后复原：业务经理毛利 1.284');
  T.end();
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
