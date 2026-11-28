// 2026-11-12 问953-B11 调价影响试算：「每吨调 X 元，按这段时间的卖出吨，毛利变多少」。
//   只做算术：新毛利 ＝ 原毛利 ＋ X × 卖出吨（待核吨不计）；成本不动（先进先出出库成本与售价无关）；前提是卖出吨不变（系统没有价格弹性，不预测销量变化）。
//   数从 getMargin 同一口径取（先进先出），不另算一份；「该不该调」是判断，不替领导拍，只给调前调后对比。
//   范围：两类领导和运维；分公司领导、业务经理等一律拒（IN.gate）。
'use strict';
const IN = require('./insight.js');
const T2 = require('./tools2.js');
const { normSpec } = require('./specs.js');

const ROLES = ['boss', 'admin'];
const money = v => (Math.round(Number(v || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const t3 = v => (Math.round(Number(v || 0) * 1000) / 1000).toFixed(3);
const pct = (g, s) => (s > 0 ? (Math.round(g / s * 1000) / 10).toFixed(1) + '%' : '—');

async function answer(me, args, today, env) {
  const g = IN.gate(me, ROLES, '调价影响试算'); if (g) return g;
  args = args || {};
  const delta = Number(args.delta);
  if (args.delta === undefined || args.delta === null || args.delta === '' || !Number.isFinite(delta)) return { text: '每吨调多少元？请给一个数（涨填正数，降填负数）。', table: [] };
  if (Math.abs(delta) > 2000) return { text: '每吨调 ' + delta + ' 元超出常见范围，请核对后再问。', table: [] };
  const sp = T2.spanInfo(args, today, 30);
  const spec = args.spec ? normSpec(args.spec) : '';
  const m = await T2.ANSWER.margin(me, { start: sp.a, end: sp.b, spec: spec || undefined, groupBy: 'spec' }, today, env);
  const d = m && m.data;
  if (!d || d.sale === undefined || !(d.tons > 0)) return { text: ((m && m.text) || sp.a + ' 至 ' + sp.b + ' 没有卖出的货') + ' 无从试算。', table: [] };
  const w = Number(d.tons) - Number(d.pendTons || 0);
  const addC = require('./cents.js').lineCents(w, delta); if (addC === null) return { text: '数太大或不是有效数字，无从试算。', table: [] };
  const add = addC / 100;
  const sale0 = Number(d.sale), gross0 = Number(d.gross);
  const sale1 = sale0 + add, gross1 = gross0 + add;
  const span = sp.a + ' 至 ' + sp.b + ' ' + (spec ? spec + ' ' : '');
  return {
    text: span + '若每吨' + (delta >= 0 ? '涨' : '跌') + ' ' + Math.abs(delta) + ' 元，按这段时间卖出 ' + t3(w) + ' 吨（销量不变）算，毛利' + (add >= 0 ? '多' : '少') + ' ' + money(Math.abs(add)) + ' 元，由 ' + money(gross0) + ' 元变为 ' + money(gross1) + ' 元（毛利率 ' + pct(gross0, sale0) + ' → ' + pct(gross1, sale1) + '）。成本不变；系统没有价格对销量的影响，销量变化没算。该不该调由领导定。',
    table: [{ 项: '调前', '卖出（吨）': t3(w), '销售额（元）': money(sale0), '毛利（元）': money(gross0), 毛利率: pct(gross0, sale0) }, { 项: '调后', '卖出（吨）': t3(w), '销售额（元）': money(sale1), '毛利（元）': money(gross1), 毛利率: pct(gross1, sale1) }],
    data: { delta: delta, tons: w, pendTons: Number(d.pendTons || 0), grossBefore: gross0, grossAfter: gross1, addGross: add, saleBefore: sale0, saleAfter: sale1, method: 'FIFO', assumption: '销量不变' }
  };
}

module.exports = { answer, ROLES };
