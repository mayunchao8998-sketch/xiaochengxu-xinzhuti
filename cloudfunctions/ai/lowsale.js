// 2026-11-12 问953-B12 批量「卖低了」：一段时间里成交价低于当日指导价的出库单清单（单号、客户、规格、吨、成交价、指导价、低多少）。
//   指导价＝建龙价（P.millOf，取成交日当期，周末归前一个工作日），和 getPrices 同一份；只比价，不判盈亏（盈亏看 getMargin）。
//   成交价取行上的 salePrice，没有就用 saleAmount÷weight；没有当期指导价的行单独计数，不拿别的价顶。
//   范围：两类领导和运维（同 getPriceCheck）；分公司领导、其他岗位一律拒。
'use strict';
const IN = require('./insight.js');
const T2 = require('./tools2.js');
const P = require('./price.js');
const { normSpec } = require('./specs.js');

const ROLES = ['boss', 'admin'];
const y2 = v => (Math.round(Number(v || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const t3 = v => (Math.round(Number(v || 0) * 1000) / 1000).toFixed(3);

async function answer(me, args, today, env) {
  const g = IN.gate(me, ROLES, '卖低了清单'); if (g) return g;
  args = args || {};
  const sp = T2.spanInfo(args, today, 30);
  const want = args.spec ? normSpec(args.spec) : '';
  const ps = await env.prices();
  const rows = []; let scanned = 0, noGuide = 0;
  ((await env.orders()) || []).forEach(o => {
    if (!o || o.voided || (o.mode !== 'out' && o.mode !== 'direct') || o.channel === 'internal' || o._other) return;
    const d = String(o.date || ''); if (d < sp.a || d > sp.b) return;
    (o.items || []).forEach(it => {
      const w = Number(it.weight) || 0; if (!(w > 0)) return;
      const k = normSpec(it.spec); if (want && k !== want) return;
      const sale = Number(it.salePrice) > 0 ? Number(it.salePrice) : (Number(it.saleAmount) > 0 ? Number(it.saleAmount) / w : 0);
      if (!(sale > 0)) return;
      scanned++;
      const guide = P.millOf(ps, it.spec, d);
      if (!(guide > 0)) { noGuide++; return; }
      if (sale < guide) rows.push({ code: String(o.code || ''), date: d, party: String(o.customerName || o.party || ''), spec: k, w: w, sale: sale, guide: guide, gap: guide - sale });
    });
  });
  const span = sp.a + ' 至 ' + sp.b + ' ' + (want ? want + ' ' : '');
  const tail = noGuide ? '另有 ' + noGuide + ' 行当天查不到指导价，没比。' : '';
  if (!rows.length) return { text: span + '共比了 ' + scanned + ' 行出库，没有成交价低于当日指导价的。' + tail, table: [], data: { n: 0, scanned: scanned, noGuide: noGuide } };
  rows.sort((a, b) => b.gap * b.w - a.gap * a.w);
  const tons = rows.reduce((t, r) => t + r.w, 0), loss = rows.reduce((t, r) => t + r.gap * r.w, 0);
  const top = rows.slice(0, 20);
  return {
    text: span + '共比了 ' + scanned + ' 行出库，成交价低于当日指导价的 ' + rows.length + ' 行、' + t3(tons) + ' 吨，合计比指导价少收 ' + y2(loss) + ' 元（只比价，不含成本，赚不赚看 getMargin）。' + (rows.length > top.length ? '表里列少收最多的前 ' + top.length + ' 行。' : '') + tail,
    table: top.map(r => ({ 单号: r.code, 日期: r.date, 客户: r.party, 规格: r.spec, '吨数（吨）': t3(r.w), '成交价（元/吨）': y2(r.sale), '指导价（元/吨）': y2(r.guide), '低于指导价（元/吨）': y2(r.gap) })),
    data: { n: rows.length, scanned: scanned, noGuide: noGuide, tons: tons, loss: Math.round(loss * 100) / 100, rows: top.map(r => ({ code: r.code, date: r.date, party: r.party, spec: r.spec, tons: r.w, sale: r.sale, guide: r.guide, gap: r.gap })) }
  };
}

module.exports = { answer, ROLES };
