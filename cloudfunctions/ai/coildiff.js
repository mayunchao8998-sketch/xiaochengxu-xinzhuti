// 2026-11-12 问953-B8 盘螺磅差：按规格、按时段给「出库比入库多出的吨数」和占累计入库吨的千分比，说清有没有超 1‰（超了的部分记待核、不计入毛利）。
//   数据来源：先进先出引擎的盘螺出多于入记录（FIFO.coilDiffs，同日报、看板的「盘螺磅差」行一份算法）；只有盘螺有这个口径，其他规格不适用。
//   只到「规格＋时段」这一层；没有按单、按车的磅差（引擎不按单留这个数），问到按车按单的如实说没有。
//   范围：两类领导（公司级）和运维；分公司领导、其他岗位一律拒。
'use strict';
const IN = require('./insight.js');
const T2 = require('./tools2.js');
const { normSpec } = require('./specs.js');
const FIFO = require('./fifo.js');
const KPI = require('./kpi.js');

const ROLES = ['boss', 'admin'];
const TOLP = FIFO.COIL_TOL * 1000;   // 问1081-19：容差只认 fifo／speckey 的 COIL_TOL（问973＝1‰），回答、数格列名、tolerance 都从这里出，不再写死
const t3 = v => (Math.round(Number(v || 0) * 1000) / 1000).toFixed(3);

async function answer(me, args, today, env) {
  const g = IN.gate(me, ROLES, '盘螺出超入'); if (g) return g;
  args = args || {};
  const sp = T2.spanInfo(args, today, 30);
  const want = args.spec ? normSpec(args.spec) : '';
  const FP = KPI.fifoPeriod(await env.orders(), await env.prices(), sp.b);
  if (FP.ready === false || !FP.R) return { text: sp.a + ' 至 ' + sp.b + ' 先进先出核算未就绪，暂无法给出。', table: [] };
  let rows = FIFO.coilDiffs(FP.R, sp.a, sp.b, o => !(o && o._other));
  if (want) rows = rows.filter(d => normSpec(d.spec) === want);
  const span = sp.a + ' 至 ' + sp.b + ' ';
  if (!rows.length) return { text: span + (want ? want + ' ' : '') + '没有盘螺出库比入库多的部分（只有盘螺有这个口径，其他规格不适用）。', table: [], data: { n: 0 } };
  const over = rows.filter(d => d.pendMilli > 0);
  const lines = rows.map(d => ({ spec: d.spec, excess: d.excessMilli / 1000, permille: d.permille === null ? null : Math.round(d.permille * 100) / 100, pend: d.pendMilli / 1000, over: d.pendMilli > 0 }));
  return {
    // 问1166：不再显示磅差、‰、待核；出库以出库单填的数为准，超出入库的部分按该规格最后一批进价计成本、计入毛利
    // 旧：text: span + '盘螺磅差 ' + rows.length + ' 个规格：' + (over.length ? '超 ' + TOLP + '‰ 的有 ' + over.map(d => d.spec).join('、') + '，超出的部分待核、不计入毛利。' : '都没有超 ' + TOLP + '‰，按最后一批进价计入毛利。') + ' ' + rows.slice(0, 3).map(d => d.spec + ' ' + FIFO.coilNote(d)).join('；') + '。'
    text: span + '盘螺出库比入库多出的有 ' + rows.length + ' 个规格，都按出库单填的数记账，超出的部分按该规格最后一批进价计成本、计入毛利。' + ' ' + rows.slice(0, 3).map(d => d.spec + ' 多出 ' + t3(d.excessMilli / 1000) + ' 吨').join('；') + '。',
    // 旧：table: rows.slice(0, 20).map(d => ({ 规格: d.spec, '磅差（吨）': t3(d.excessMilli / 1000), '累计入库（吨）': t3(d.baseMilli / 1000), '磅差（‰）': d.permille === null ? '—' : d.permille.toFixed(2), ['是否超' + TOLP + '‰']: d.pendMilli > 0 ? '超' : '未超', '待核（吨）': t3(d.pendMilli / 1000) }))
    table: rows.slice(0, 20).map(d => ({ 规格: d.spec, '多出（吨）': t3(d.excessMilli / 1000), '累计入库（吨）': t3(d.baseMilli / 1000) })),
    data: { n: rows.length, over: over.length, lines: lines, tolerance: TOLP }
  };
}

module.exports = { answer, ROLES };
