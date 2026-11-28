// -*- coding: utf-8 -*-
// 问717 阶段二补：能力覆盖卷。能力清单（docs/问717-能力清单-20261107.md）里「有工具、训练卷零题」的 28 件事，每件事程序出 4 题，
//   按能力覆盖出，不照任何错题写；沿用 paper276／主卷的 JSON 格式（setup:'main200'，叠 seed_main200 的三家去敏快照），判分器不动。
//   账：只用山晋自营（公司领导、山晋业务经理、山晋库管、山晋客户），数据面单一，三家分账另有主卷管。
//   标准答案：能由种子数据直接算的（A 档）程序独立算——库存和货值按 FIFO，出库以闻喜库填的数为准（这里只是算数口径，不碰闻喜库代码），
//     指导价、采购价＝指导价−103（93 运费＋10 让价），保本价＝最老一层进价＋库龄×0.45 资金成本（core.js 同口径），
//     欠款／未开票＝山晋已出库单金额合计；写进 exp.mustNums，并由 oracle 逐个核到工具原话里（不一致就出卷失败）。
//   算不出的（B 档，工具靠种子里别处的数：建龙厂库存、预付额度、计划进度、待办、装订、试结、漏斗等）：不编标准数，
//     判据＝调对口工具＋回答里的数每个都在本轮工具结果里（number）＋首句是结论（first），oracle 核「这个人、这句问话、这些参数」工具真能出结果（不报缺参、无权）。
//   留出：固定种子（heldout_gate.LIMIT.SEED）＋每件事 ceil(20%)（4 题取 1 题），沿用 gen_bulk.split；留出卷不入库，--held <路径> 才写，备份放 /Volumes/尿袋/渲染/问717/。
//   与其它训练卷不重复：出题时跳过 paper276／350／350m／主卷训练里已有的（人，问句）。
// 用法：node lab/aieval/gen_cover28.js [--outdir 目录] [--held 留出卷路径] [--verify] [--no-oracle]
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const M200 = require('./gen_main200.js');
const SD = require('./seed_main200.js');
const GATE = require('./heldout_gate.js');
const G = require('./gen_bulk.js');
const { priceRows } = require('./seed');
const { UNITS, INB, OUTB, TODAY, ago } = SD.DATA;
const argv = process.argv.slice(2); const argOf = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const OUTDIR = path.resolve(argOf('outdir', __dirname));
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const t3 = v => (Math.round(v * 1000) / 1000).toFixed(3);
const money = v => (Math.round(v * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const HOLD_RATE = 0.45;   // 库龄资金成本 元/吨/天（cloudfunctions/ai/core.js 同口径）
const U = 'shanjin', A = 'Φ18×9000', B = 'Φ20×12000';
const N_PER_THING = 4;

// ───────── 标准答案纯函数（A 档）─────────
const layers = (spec) => M200.fifoLayers(U, spec);   // 先进先出剩余层（days 未保留，下面另算）
function oldestAge(spec) {   // 最久库龄：剩余层里最老一批的入库天数
  const raw = (INB[U][spec] || []).slice().sort((a, b) => b[0] - a[0]);
  let out = M200.outsOf(U, spec, null); const left = [];
  raw.forEach(b => { const take = Math.min(b[1], out); out -= take; if (b[1] - take > 1e-9) left.push(b); });
  return left.length ? left[0][0] : 0;
}
function oldestCost(spec) {   // 最老剩余层进价
  const raw = (INB[U][spec] || []).slice().sort((a, b) => b[0] - a[0]);
  let out = M200.outsOf(U, spec, null);
  for (const b of raw) { const take = Math.min(b[1], out); out -= take; if (b[1] - take > 1e-9) return b[2]; }
  return null;
}
const stockOf = spec => M200.fifoStock(U, spec);
function runoutDays(spec) {
  const w14 = OUTB[U].filter(o => o[1] === spec && o[0] <= 13).reduce((a, o) => a + o[2], 0);   // 近 14 天（今天往前 13 天）
  return Math.floor(stockOf(spec) / (w14 / 14));
}
function marginOf(spec, word) {   // FIFO 毛利：出库按日期从早到晚吃入库批次，只算窗口内的出库
  const rg = G.resolveRange(word, TODAY), lay = (INB[U][spec] || []).slice().sort((a, b) => b[0] - a[0]).map(b => ({ w: b[1], p: b[2] }));
  let rev = 0, cost = 0, tons = 0;
  OUTB[U].filter(o => o[1] === spec).sort((a, b) => b[0] - a[0]).forEach(o => {
    let need = o[2], c = 0; for (const l of lay) { if (need <= 1e-9) break; const take = Math.min(l.w, need); l.w -= take; need -= take; c += take * l.p; }
    const d = ago(o[0]); if (d >= rg.from && d <= rg.to) { rev += o[2] * o[3]; cost += c; tons += o[2]; }
  });
  return { rev, cost, tons, profit: rev - cost, rate: rev ? (rev - cost) / rev * 100 : 0 };
}
const outsAll = word => M200.outsOf(U, null, G.resolveRange(word, TODAY));
function monthTons(spec, ym) { return OUTB[U].filter(o => o[1] === spec && ago(o[0]).slice(0, 7) === ym && ago(o[0]) <= TODAY).reduce((a, o) => a + o[2], 0); }
function priceWindow(spec) {   // 指导价近 30 天窗口：首末两条，最高最低
  const dia = Number(/Φ(\d+)/.exec(spec)[1]), from = ago(30);
  const rows = priceRows().filter(r => r.diameter === dia && r.date >= from && r.date <= TODAY).sort((a, b) => a.date < b.date ? -1 : 1);
  const first = rows[0], last = rows[rows.length - 1];
  return { first: first.mill, last: last.mill, rise: last.mill - first.mill, hi: Math.max.apply(null, rows.map(r => r.mill)), lo: Math.min.apply(null, rows.map(r => r.mill)), buyLast: last.mill - last.spread };
}
const recvWan = () => OUTB[U].filter(o => ago(o[0]) <= TODAY).reduce((a, o) => a + o[2] * o[3], 0) / 10000;
const recvN = () => OUTB[U].filter(o => ago(o[0]) <= TODAY).length;
const CALC = {
  holdVal: s => [t3(M200.fifoValueWan(U, s))],
  holdNums: s => [t3(M200.fifoValueWan(U, s)), String(oldestAge(s))],
  runout: s => [String(runoutDays(s))],
  hiLo: s => { const w = priceWindow(s); return [money(w.hi), money(w.lo)]; },
  rise: s => [money(priceWindow(s).rise)],
  breakFifo: s => [money(oldestCost(s) + oldestAge(s) * HOLD_RATE)],
  margin: s => [String(Math.round(marginOf(s, '本月').profit))],   // 工具原话：毛利 N 元（整数，无千分位）
  marginRate: s => { const m = marginOf(s, '本月'); return [String(Math.round(m.profit)), (Math.round(m.rate * 10) / 10).toFixed(1)]; },
  myTons: () => [t3(outsAll('本周'))],
  weekDiff: () => [t3(outsAll('本周') - outsAll('上周'))],
  trend: s => [t3(monthTons(s, ago(0).slice(0, 7))), t3(monthTons(s, ago(30).slice(0, 7)))],
  trendAll: s => [t3(M200.outsOf(U, s, null))],
  recv: () => [t3(recvWan())],
  recvN: () => [t3(recvWan()), String(recvN())]
};

// ───────── 28 件事（k 与能力清单 capmap.ITEMS 的 k 一一对应）─────────
// 每件事 4 个模板：[标准, 口语, 错字, 标准二]；tpl = [问句, 工具们, 工具参数（给 oracle 和 exp.args）, 标准数函数名|null, 选项]
const S = A;
const sub = (q, sp) => q.replace('{S}', sp);
const THINGS = [
  { k: '库龄与资金占用', who: ['boss', 'sales'], t: [
    ['{S}压款多少万元，库龄多久', ['getHolding'], { spec: S }, 'holdNums'], ['{S}压了多少钱的货，放了多久了', ['getHolding'], { spec: S }, 'holdNums'],
    ['{S}压款多少万园，库令多久', ['getHolding'], { spec: S }, 'holdVal'], ['{S}最久库龄是多少天，占用资金多少', ['getHolding'], { spec: S }, 'holdNums']] },
  { k: '还能撑几天', who: ['boss', 'sales', 'keeper'], t: [
    ['{S}按近期出货速度还能撑几天', ['getRunout'], { spec: S }, 'runout'], ['{S}还够卖几天', ['getRunout'], { spec: S }, 'runout'],
    ['{S}还能撑几添', ['getRunout'], { spec: S }, 'runout'], ['{S}按近两周日均出库，在库能卖多少天', ['getRunout'], { spec: S }, 'runout']] },
  { k: '建龙厂库存', who: ['boss', 'sales', 'keeper'], t: [
    ['建龙那边还有多少货', ['getMillStock'], {}, null], ['建龙厂{S}还有多少吨', ['getMillStock'], { spec: S }, null],
    ['建龙厂库村还有多少', ['getMillStock'], {}, null], ['看下建龙厂现在的库存', ['getMillStock'], {}, null]] },
  { k: '调价历史、涨跌走势', who: ['boss', 'sales'], t: [
    ['{S}近一个月指导价涨了多少', ['getPriceHistory'], { spec: S }, 'rise'], ['{S}这一个月价格涨跌怎么样', ['getPriceHistory'], { spec: S }, 'rise'],
    ['{S}近一个月指导加涨了多少', ['getPriceHistory'], { spec: S }, 'rise'], ['{S}近一个月指导价最高最低各是多少', ['getPriceHistory'], { spec: S }, 'hiLo']] },
  { k: '外网参考行情', who: ['boss', 'sales'], t: [
    ['太原市场行情怎么样', ['getMarketRef'], {}, null], ['外面行情现在大概多少', ['getMarketRef'], {}, null],
    ['太原市场行清怎么样', ['getMarketRef'], {}, null], ['{S}外网参考价是多少', ['getMarketRef'], { spec: S }, null]] },
  { k: '这个价合不合适', who: ['boss'], t: [
    ['{S}报 3400 一吨合适吗', ['getPriceCheck'], { spec: S }, null, { oa: { spec: S, quote: 3400 } }], ['{S}这个价 3400 行不行', ['getPriceCheck'], { spec: S }, null, { oa: { spec: S, quote: 3400 } }],
    ['{S}报 3400 一吨合是吗', ['getPriceCheck'], { spec: S }, null, { oa: { spec: S, quote: 3400 } }], ['{S}报 3350 一吨，和近期成交比怎么样', ['getPriceCheck'], { spec: S }, null, { oa: { spec: S, quote: 3350 } }]] },
  { k: '报价利润空间与保本价', who: ['boss', 'sales'], t: [
    ['{S}报 3400 一吨，利润空间多少', ['getQuoteRoom'], { spec: S }, null, { oa: { spec: S, quote: 3400 } }], ['{S}最老那批货的保本价是多少', ['getBreakevenFifo'], { spec: S }, 'breakFifo'],
    ['{S}最老那批货的保本家是多少', ['getBreakevenFifo'], { spec: S }, 'breakFifo'], ['{S}报 3300 一吨，卖 50 吨是赔是赚', ['getLossJudge'], { spec: S }, null, { oa: { spec: S, quote: 3300, tons: 50 } }]] },
  { k: '压货利息', who: ['boss', 'sales'], t: [
    ['{S}压 50 吨 30 天利息多少', ['getHoldInterest'], { spec: S }, null, { oa: { spec: S, tons: 50, days: 30 } }], ['{S}50 吨压一个月要多少利息', ['getHoldInterest'], { spec: S }, null, { oa: { spec: S, tons: 50, days: 30 } }],
    ['{S}压 50 吨 30 天利吸多少', ['getHoldInterest'], { spec: S }, null, { oa: { spec: S, tons: 50, days: 30 } }], ['{S}80 吨压 20 天，利息是多少', ['getHoldInterest'], { spec: S }, null, { oa: { spec: S, tons: 80, days: 20 } }]] },
  { k: '先处理哪个规格', who: ['boss', 'sales'], t: [
    ['现在先处理哪个规格', ['getSpecPriority'], {}, null], ['先卖哪个规格好', ['getSpecPriority'], {}, null],
    ['现在先处里哪个规格', ['getSpecPriority'], {}, null], ['几个规格里先动哪个', ['getSpecPriority'], {}, null]] },
  { k: '毛利（规格、客户、单、批次）', who: ['boss', 'sales'], t: [
    ['{S}本月毛利多少', ['getMargin'], { spec: S }, 'margin', { oa: { spec: S, from: '2026-09-01', to: '2026-09-20' } }], ['{S}这个月赚了多少', ['getMargin'], { spec: S }, 'margin', { oa: { spec: S, from: '2026-09-01', to: '2026-09-20' } }],
    ['{S}本月毛里多少', ['getMargin'], { spec: S }, 'margin', { oa: { spec: S, from: '2026-09-01', to: '2026-09-20' } }], ['{S}本月毛利和毛利率各是多少', ['getMargin'], { spec: S }, 'marginRate', { oa: { spec: S, from: '2026-09-01', to: '2026-09-20' } }]] },
  { k: '我名下毛利', who: ['boss', 'sales'], t: [
    ['本周我名下销售多少吨', ['getMyProfit'], {}, null, { oa: { start: '2026-09-14', end: '2026-09-20' } }], ['我名下这周赚了多少钱', ['getMyProfit'], {}, null, { oa: { start: '2026-09-14', end: '2026-09-20' } }],
    ['本周我名下销守多少吨', ['getMyProfit'], {}, null, { oa: { start: '2026-09-14', end: '2026-09-20' } }], ['我名下这周的销售吨数和毛利', ['getMyProfit'], {}, null, { oa: { start: '2026-09-14', end: '2026-09-20' } }]] },
  { k: '本期比上期（环比）', who: ['boss', 'sales'], t: [
    ['本周比上周多卖了多少吨', ['getWeekDiff'], {}, null, { oa: { start: '2026-09-14', end: '2026-09-20' } }], ['这周跟上周比销量差多少', ['getWeekDiff'], {}, null, { oa: { start: '2026-09-14', end: '2026-09-20' } }],
    ['本周比上周多卖了多少顿', ['getWeekDiff'], {}, null, { oa: { start: '2026-09-14', end: '2026-09-20' } }], ['本周销售和上周对比，涨了多少吨', ['getWeekDiff'], {}, null, { oa: { start: '2026-09-14', end: '2026-09-20' } }]] },
  { k: '多规格毛利对比', who: ['boss', 'sales'], t: [
    ['Φ18×9000和Φ20×12000的毛利比一下', ['getMarginCompare'], {}, null, { oa: { start: '2026-09-01', end: '2026-09-20', specs: 'Φ18×9000,Φ20×12000' } }], ['Φ18×9000跟Φ20×12000哪个毛利高', ['getMarginCompare'], {}, null, { oa: { start: '2026-09-01', end: '2026-09-20', specs: 'Φ18×9000,Φ20×12000' } }],
    ['Φ18×9000和Φ20×12000的毛里比一下', ['getMarginCompare'], {}, null, { oa: { start: '2026-09-01', end: '2026-09-20', specs: 'Φ18×9000,Φ20×12000' } }], ['Φ18×9000、Φ20×12000本月毛利对比', ['getMarginCompare'], {}, null, { oa: { start: '2026-09-01', end: '2026-09-20', specs: 'Φ18×9000,Φ20×12000' } }]] },
  { k: '出货异动、备货提示', who: ['boss', 'sales'], t: [
    ['哪个规格出货变了', ['getShipShift'], {}, null], ['最近出货有没有异常，该备哪个规格', ['getShipShift'], {}, null],
    ['哪个规格出货便了', ['getShipShift'], {}, null], ['近几周出货有什么变化，要提前备什么货', ['getShipShift'], {}, null]] },
  { k: '近两年月度出货趋势', who: ['boss', 'sales'], t: [
    ['{S}近一年各月出货多少吨', ['getShipTrend'], { spec: S }, null, { oa: { spec: S } }], ['{S}近一年每个月出了多少货', ['getShipTrend'], { spec: S }, null, { oa: { spec: S } }],
    ['{S}近一年每个月出了多少获', ['getShipTrend'], { spec: S }, null, { oa: { spec: S } }], ['{S}最近一年一共出货多少吨', ['getShipTrend'], { spec: S }, null, { oa: { spec: S } }]] },
  { k: '提计划到结算漏斗', who: ['boss', 'sales'], t: [
    ['提了的计划卡在哪个环节', ['getFunnel'], {}, null], ['计划到结算卡在哪儿了', ['getFunnel'], {}, null],
    ['计划到结算卡在那个环节', ['getFunnel'], {}, null], ['近一个月提计划到出库结算的漏斗是什么样', ['getFunnel'], {}, null]] },
  { k: '月末试结', who: ['boss'], t: [
    ['这个月试结差多少', ['getMonthTrial'], {}, null], ['月末试结结果是多少', ['getMonthTrial'], {}, null],
    ['这个月试节差多少', ['getMonthTrial'], {}, null], ['本月试结的收入和成本各多少万元', ['getMonthTrial'], {}, null]] },
  { k: '在途计划卡哪步', who: ['boss', 'sales'], t: [
    ['在途计划卡在哪一步', ['getPlanProgress'], {}, null], ['计划现在走到哪了', ['getPlanProgress'], {}, null],
    ['在图计划卡在哪一步', ['getPlanProgress'], {}, null], ['山晋甲客户的计划现在到哪一步了', ['getPlanProgress'], {}, null]] },
  { k: '待我办的、待审批', who: ['boss', 'sales', 'keeper'], t: [
    ['有几张计划等着我批', ['getApprovals'], {}, null], ['有什么待我办的', ['getApprovals'], {}, null],
    ['有几张计划等着我配', ['getApprovals'], {}, null], ['待审批的一共有几张', ['getApprovals'], {}, null]] },
  { k: '记不清单号找单', who: ['boss', 'sales'], t: [
    ['记不清单号了，山晋甲客户最近那张出库单是哪张', ['findDoc'], {}, null, { oa: { party: '山晋甲' } }], ['山晋甲客户最近那张提货单是哪张', ['findDoc'], {}, null, { oa: { party: '山晋甲' } }],
    ['记不清单号了，山晋甲客户最近那张出裤单', ['findDoc'], {}, null, { oa: { party: '山晋甲' } }], ['山晋甲客户上周给他的那张单是哪张', ['findDoc'], {}, null, { oa: { party: '山晋甲' } }]] },
  { k: '提货需求整理成计划草稿（不提交）', who: ['sales', 'guest'], noOracle: true, t: [
    ['帮我整理一份计划草稿，Φ18×9000 20 吨', ['draftPlan'], {}, null], ['山晋甲客户要 Φ18×9000 20 吨，先出个草稿别提交', ['draftPlan'], {}, null],
    ['帮我整里一份计划草稿，Φ18×9000 20 吨', ['draftPlan'], {}, null], ['把这个提货需求整理成计划草稿，不用提交：Φ20×12000 15 吨', ['draftPlan'], {}, null]] },
  { k: '装订状态、单据拍齐', who: ['boss', 'keeper'], t: [
    ['本月出库单装订齐了吗', ['getBinderStatus'], {}, null], ['本月单据装订了没有', ['getBinderStatus'], {}, null],
    ['本月出库单装钉齐了吗', ['getBinderStatus'], {}, null], ['本月提货单装订了几张', ['getBinderStatus'], {}, null]] },
  { k: '欠款、未回款', who: ['boss', 'sales'], t: [
    ['谁欠钱，一共欠多少万元', ['getReceivables'], {}, 'recv'], ['还有多少货款没收回来', ['getReceivables'], {}, 'recv'],
    ['谁欠钱，一共欠多少万园', ['getReceivables'], {}, 'recv'], ['未回款的单一共多少万元', ['getReceivables'], {}, 'recv']] },
  { k: '未开票', who: ['boss', 'sales'], t: [
    ['哪些单没开票，一共多少万元', ['getUnbilled'], {}, 'recv'], ['还有多少没开发票', ['getUnbilled'], {}, 'recv'],
    ['那些单没开票，一共多少万元', ['getUnbilled'], {}, 'recv'], ['已结算还没开票的有几单，合计多少万元', ['getUnbilled'], {}, 'recvN']] },
  { k: '已开票', who: ['boss', 'sales'], t: [
    ['开过票的有哪些', ['getBilled'], {}, null, { noData: true }], ['已开票的单有多少', ['getBilled'], {}, null, { noData: true }],
    ['开过票的有那些', ['getBilled'], {}, null, { noData: true }], ['已经开了发票的单一共多少万元', ['getBilled'], {}, null, { noData: true }]] },
  { k: '预付额度与可用', who: ['boss', 'sales'], t: [
    ['预付额度还剩多少', ['getCredit'], {}, null], ['额度还有多少能用', ['getCredit'], {}, null],
    ['预付额度还剩多少万园', ['getCredit'], {}, null], ['公司预付额度已用多少，可用多少万元', ['getCredit'], {}, null]] },
  { k: '钱够不够', who: ['boss', 'sales'], t: [
    ['补 50 万够不够', ['getCashEnough'], {}, null, { oa: { amountWan: 50 } }], ['要付 80 万，钱够不够', ['getCashEnough'], {}, null, { oa: { amountWan: 80 } }],
    ['补 50 万够不勾', ['getCashEnough'], {}, null, { oa: { amountWan: 50 } }], ['再付 120 万，额度够不够', ['getCashEnough'], {}, null, { oa: { amountWan: 120 } }]] },
  { k: '每日经营提示', who: ['boss', 'sales', 'keeper', 'guest'], noOracle: true, t: [
    ['今天有什么要注意的', ['getDaily'], {}, null], ['今天经营有什么提示', ['getDaily'], {}, null],
    ['今天有什么要注意得', ['getDaily'], {}, null], ['每日经营提示看一下', ['getDaily'], {}, null]] },
  // 问1123-28：问1093-16/17 新增 getSummaryReport，能力清单「总结报告」训练卷零题——补一件事；判据同每日经营提示（调对工具＋数都在工具结果里＋首句是结论，不冒充标准数）
  { k: '总结报告', who: ['boss', 'sales'], noOracle: true, t: [
    ['做个本月经营复盘总结', ['getSummaryReport'], {}, null], ['帮我复盘一下这个月', ['getSummaryReport'], {}, null],
    ['写个本月总洁', ['getSummaryReport'], {}, null], ['出一份本周经营总结报告', ['getSummaryReport'], {}, null]] }
];
const PERSON = { boss: { grp: '公司领导', role: 'boss', unit: U, who: 'o-bT' }, sales: { grp: '业务经理', role: 'sales', unit: U, who: UNITS[U].sales }, keeper: { grp: '库管', role: 'keeper', unit: U, who: UNITS[U].keeper }, guest: { grp: '客户', role: 'guest', unit: U, who: 'o-g' } };

// 已有训练卷里出现过的（人，问句）：不再出同一句
const norm = s => String(s || '').replace(/[\s，,。.？?！!、]/g, '');
const USED = new Set(['paper276.json', 'paper350.json', 'paper350m.json', 'paper-main200.json'].reduce((a, f) => a.concat(JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')).items.map(i => i.who + '|' + norm(i.q))), []));

function buildAll() {
  const out = [];
  THINGS.forEach(th => {
    th.t.forEach((tp, i) => {
      const [q0, tools, args, fn, opt] = tp, o = opt || {};
      const p = PERSON[th.who[i % th.who.length]], q = sub(q0, S), style = i === 2 ? 'typo' : i === 1 ? 'oral' : 'std';
      if (USED.has(p.who + '|' + norm(q))) throw new Error('补卷问句与已有训练卷重复：' + p.who + ' ' + q);
      const exp = { tools: tools.slice() };
      if (args && Object.keys(args).length) exp.args = Object.assign({}, args);
      exp.noArgs = [];
      if (o.noData) exp.noData = true;
      const nums = fn ? CALC[fn](S) : null;
      if (nums) { if (nums.some(n => !/\d/.test(String(n)))) throw new Error('标准数空 ' + th.k + ' ' + q); exp.mustNums = nums; }
      const key = ['补卷', th.k, p.who, q].join('|');
      out.push({ id: 'Z' + sha(key).slice(0, 6), grp: '补卷-' + th.k, role: p.grp, who: p.who, unit: p.unit, setup: 'main200', q, history: [], exp, expected: { fn: 'cover28', thing: th.k, calc: fn || (o.noData ? 'noData' : 'toolOnly'), tool: tools[0] }, style, source: '问717 补卷：' + th.k + '×' + p.grp + '×山晋×' + style,
        _oa: o.oa || args || {}, _noOracle: !!th.noOracle });
    });
  });
  const ids = new Set(); out.forEach(c => { if (ids.has(c.id)) throw new Error('题号撞了 ' + c.id); ids.add(c.id); });
  return out.sort((a, b) => a.id < b.id ? -1 : 1);
}
const strip = it => { const c = Object.assign({}, it); delete c._oa; delete c._noOracle; return c; };

// ───────── oracle：每个（人，问句，参数）真跑一次工具，A 档标准数必须在工具原话里，B 档须真能出结果 ─────────
function makeAsk() {
  const H = require('./harness.js'), MD = require('./model'); let CUR = null;
  const om = async p => { const msgs = p.messages, tl = msgs.filter(m => m.role === 'tool'); const last = tl.length ? MD.render(tl[tl.length - 1].content) : '';
    if ((!tl.length || /还没展开|重新调用/.test(last)) && tl.length < 3 && p.tools && p.tools.length) return { text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c' + tl.length, type: 'function', function: { name: CUR.tool, arguments: JSON.stringify(CUR.args || {}) } }] }]), usage: { total_tokens: 1 } };
    const t = last || '没查到。'; return { text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } }; };
  return async (who, q, tool, args) => { CUR = { tool, args }; const r = await H.runOnce({ id: 'orc', who, q, history: [], seed: [], expect: { tools: [tool] }, setup: S2 => SD.apply(S2) }, om); if (r.error) throw new Error('oracle 失败：' + q + ' ' + r.error);
    const outs = (r.toolOut || []).map(x => MD.render(x)); const real = outs.filter(t => !/还没展开/.test(t)); return real.length ? real[0] : ''; };   // 模型那次调用的结果在 toolOut 最前（程序自查补的在后面）；「还没展开」的重调提示不算
}
const hasNum = (text, n) => { const v = String(n).replace(/,/g, ''); const re = new RegExp('(?<![\\d.])' + v.replace(/\./g, '\\.') + '(?![\\d])'); return re.test(String(text).replace(/(\d),(?=\d{3})/g, '$1')); };
async function oracleCheck(items, ask) {
  const bad = []; let n = 0;
  for (const it of items) {
    if (it._noOracle) continue;
    const t = await ask(it.who, it.q, it.exp.tools[0], it._oa); n++;
    if (it.exp.mustNums) it.exp.mustNums.forEach(m => { if (!hasNum(t, m)) bad.push(it.id + ' ' + it.q + ' 程序算 ' + m + ' 工具原话 ' + t.replace(/\s+/g, ' ').slice(0, 90)); });
    else if (it.exp.noData) { if (!/没有|没查到|无/.test(t)) bad.push(it.id + ' ' + it.q + ' 种子里其实有数：' + t.slice(0, 60)); }
    else if (!t.trim() || /^(还缺|请说清|这个没有权限|这个查不到|没有权限)/.test(t.trim())) bad.push(it.id + ' ' + it.q + ' 工具没出结果：' + t.slice(0, 60));
  }
  return { n, bad };
}
const pack = (a, sp) => JSON.stringify({ version: 717, created: '2026-11-07', split: sp, seed: GATE.LIMIT.SEED, ratio: GATE.LIMIT.RATIO, today: TODAY, count: a.length, items: a }, null, 1);
async function gen(opts) {
  const items = buildAll();
  const chk = opts && opts.noOracle ? { n: 0, bad: [] } : await oracleCheck(items, makeAsk());
  if (chk.bad.length) throw new Error('oracle 与程序标准答案不一致 ' + chk.bad.length + ' 处：' + chk.bad.slice(0, 40).join('；'));
  const clean = items.map(strip), s = G.split(clean);
  return { items: clean, train: pack(s.train, 'train'), held: pack(s.held, 'heldout'), s, oracleN: chk.n };
}
module.exports = { THINGS, CALC, buildAll, gen, pack, oracleCheck, makeAsk, N_PER_THING, PERSON, strip };
if (require.main === module) (async () => {
  const g = await gen({ noOracle: argv.includes('--no-oracle') });
  const fileT = path.join(OUTDIR, 'paper-cover28.json'), heldOut = argOf('held', '');
  if (argv.includes('--verify')) {
    const same = fs.readFileSync(fileT, 'utf8') === g.train;
    console.log('复算：与盘上补卷逐字一致=' + same + '；oracle 核对 ' + g.oracleN + ' 个（人，问句，参数），A 档标准数全在工具原话里，B 档工具均出结果');
    process.exit(same ? 0 : 1);
  }
  fs.mkdirSync(OUTDIR, { recursive: true }); fs.writeFileSync(fileT, g.train); if (heldOut) fs.writeFileSync(heldOut, g.held);
  console.log('补卷：训练 ' + g.s.train.length + ' 题＋留出 ' + g.s.held.length + ' 题（共 ' + g.items.length + '，' + THINGS.length + ' 件事）；oracle 核对 ' + g.oracleN + ' 个（人，问句，参数）');
})().catch(e => { console.error('出卷失败：' + String((e && e.message) || e).slice(0, 8000)); process.exit(2); });
