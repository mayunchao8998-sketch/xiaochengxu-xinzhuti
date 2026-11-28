// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问239 解题单／查数计划／下笔前核（问235／236／237 的总根）。纯程序：问句进来先拆成「解题单」五项，按解题单定查哪个工具、带什么参数，
//  下笔前逐项核（答到了没有、范围与问句一致没有）。核不上的首句明说「××这一项没核上／查不了」，不亮「已核对」。取值名与 E 的 lab/ai_bank/solve5.json 一致（只增不改，新增「回款」「仓库」「单位」取值）。
const WH = require('./whfilter.js');
const P234 = require('./period234.js');

const OBJ = [
  ['毛利', /毛利|利润|盈亏|赚了|亏了|赚多少/],
  ['回款', /回款|收款|到账/],
  ['入库', /(?<![价])进(?:了|货|多少|几)|入库|到货|进场|收货|采购了/],
  ['出库', /出了|出库|出货|发货|发了|拉走|卖了多少|销量|出多少/],
  ['库存', /库存|在库|存货|现货|还有多少|剩多少|货值|压了多少钱|压款/],
  ['价格', /价格|报价|指导价|多少钱|采购价|进价|挂牌/],
  ['计划', /计划/],
  ['额度', /额度|预付/],
  ['周报', /周报|经营报告/]
];
const METRIC = [['车数', /几车|多少车|车数|车次/], ['吨', /多少吨|吨数|几吨|吨/], ['金额', /金额|多少钱|销售额|万元/], ['毛利', /毛利|利润/], ['笔数', /几笔|多少笔/], ['均价', /均价|平均价/]];
const CMP = [['环比', /环比|比上[月周]/], ['同比', /同比|比去年/], ['排名', /排名|最多的|前[三五十\d]+/], ['两对象对比', /对比|相比|分别|各自/]];
// 工具覆盖的对象（识别不到的工具＝不判，免误伤）
const COVER = {
  getOutbound: ['出库'], getSales: ['出库'], getVehicleTrips: ['出库', '入库'], getInboundBatches: ['入库', '价格'], getArrivals: ['入库'],
  getStock: ['库存'], getStockValue: ['库存'], getHolding: ['库存'], getRunout: ['库存'], getMargin: ['毛利'], getMyProfit: ['毛利'], getBizSummary: ['入库', '出库', '毛利', '周报'],
  getPrices: ['价格'], getPriceHistory: ['价格'], getPlans: ['计划'], getMySales: ['出库']
};
function objsOf(q) {
  const t = String(q || ''), set = [];
  OBJ.forEach(p => { if (p[1].test(t)) set.push(p[0]); });
  if (/进出/.test(t)) { ['入库', '出库'].forEach(x => { if (set.indexOf(x) < 0) set.push(x); }); }
  // 毛利／利润的问句里，「进出」「销售」是它的组成，不再单列
  // 问752：「撑几天／能卖多少天」问的是库存天数，「日均出库／出货速度」是算它的速率，不是另一个要查的对象；否则只调 getRunout 会被判「出库没核上」，换成出库流水冲掉正确答案
  if (/撑几天|撑多久|够卖|能卖多少天|可撑|卖几天/.test(t)) return ['库存'];
  // 问752：「压了多少钱的货／库存值多少钱／货值」问的是库存占的钱（货值），「多少钱」不是在问单价；没出现价格类字眼时不当「价格」对象，否则调了库存／货值工具反被判「价格没核上」冲掉正确答案
  if (set.indexOf('价格') >= 0 && !/价格|报价|指导价|采购价|进价|挂牌/.test(t) && /压.{0,8}多少钱|多少钱的货|货值|库存值|库存.{0,4}多少钱|占.{0,6}多少钱/.test(t)) { const r = set.filter(x => x !== '价格'); if (r.indexOf('库存') < 0) r.push('库存'); return r; }
  if (set.indexOf('毛利') >= 0) return ['毛利'];   // 「进出利润」＝毛利一个对象，进出是它的组成
  return set;
}
// 解题单
// 问502（d4551 E）：「今天／昨天／前天」是明确的单日，不是没说时段；否则问492 的「无时段入库／出库补本月」会把「今天出库多少吨」查成本月，单日离群改查（问260-4）也不再触发
function dayWord(t, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) return null;
  const m = /前天|昨天|昨日|今天|今日/.exec(t); if (!m) return null;
  const d = m[0] === '前天' ? -2 : /昨/.test(m[0]) ? -1 : 0, day = require('./core.js').ymdAdd(today, d);
  return { 种类: '单日', from: day, to: day };
}
function solve(q, o) {
  o = o || {};
  const t = String(q || ''), today = o.today || '';
  const rg = o.rangeOf ? o.rangeOf(t, today) : null;
  const per = P234.resolve(t, today, o.dataStart);
  const time = per ? { 种类: per.kind, from: per.from, to: per.to, open: !!per.open, words: per.words }
    : (rg && rg[0] ? { 种类: rg[0] === rg[1] ? '单日' : '区间', from: rg[0], to: rg[1] } : (dayWord(t, today) || { 种类: '无(现状)' }));
  const sp = o.specOf ? o.specOf(t) : '';
  const cmp = CMP.filter(p => p[1].test(t)).map(p => p[0]);
  // 审核裁定-4：只点了单位、没点对象（「集采分公司？」「建投物贸本部？」）：按进出对象查，不放行模型那句「好的。」
  const unit0 = WH.unitFrom(t);
  const objs = objsOf(t);
  if (!objs.length && unit0 && unit0 !== '*') objs.push('出库');
  return {
    问句: t.slice(0, 60),
    今天: today,
    对象: objs,
    指标: METRIC.filter(p => p[1].test(t)).map(p => p[0]),
    时间: time,
    比较: cmp.length ? cmp : ['无'],
    范围: { 仓库: WH.warehouseFrom(t), 单位: WH.unitFrom(t), 规格: sp || '' }
  };
}
// 查数计划：每个对象该查哪个工具、带什么参数。能程序直查的才给（入库、出库、寄存账毛利）；补不上的参数标「这一项查不了」
// 入库／出库没说时段按本月（问492：查数计划与查数前补参数共用这一份）
function monthDefault(sol) {
  if (!sol || !sol.今天 || !(sol.对象.indexOf('入库') >= 0 || sol.对象.indexOf('出库') >= 0)) return null;
  return { from: sol.今天.slice(0, 8) + '01', to: sol.今天 };
}
function plan(sol, allowed, opts) {
  const items = [];
  const ledger = !!(opts && opts.ledger);   // 审核裁1：两单位的人入库只查「到货」（吨数口径），不走带成本价的入库批次
  const ok = n => (!allowed || allowed.indexOf(n) >= 0) && !(ledger && n === 'getInboundBatches');
  const t = sol.时间, sc = sol.范围;
  const common = () => { const a = {}; if (t.from && t.种类 !== '无(现状)') { a.from = t.from; a.to = t.to; } else { const m = monthDefault(sol); if (m) { a.from = m.from; a.to = m.to; } } if (sc.仓库) a.warehouse = sc.仓库; if (sc.单位) a.unit = sc.单位 === '*' ? '全公司' : sc.单位; if (sc.规格) a.spec = sc.规格; return a; };
  sol.对象.forEach(ob => {
    if (ob === '出库') items.push(ok('getOutbound') ? { 对象: ob, tool: 'getOutbound', args: common() } : { 对象: ob, cannot: '出库这一项查不了（本岗位没有出库查询）' });
    else if (ob === '入库') {
      const a = common();
      items.push(sc.规格 && ok('getInboundBatches') ? { 对象: ob, tool: 'getInboundBatches', args: a } : (ok('getArrivals') ? { 对象: ob, tool: 'getArrivals', args: a } : (ok('getInboundBatches') ? { 对象: ob, tool: 'getInboundBatches', args: a } : { 对象: ob, cannot: '入库这一项查不了（本岗位没有入库查询）' })));
    } else if (ob === '毛利') {
      // 贸易分公司（自营账）算利润；寄存账（集采、本部）这里不单算毛利，给各自账的出库、到货（问237；问522／523：现行口径带金额、各看本账）
      const us = sc.单位 === '*' ? [WH.SELF].concat(WH.CONSIGN) : (sc.单位 ? [sc.单位] : [WH.SELF]);
      us.forEach(u => {
        if (u === WH.SELF) { if (ok('getBizSummary')) { const a0 = {}; if (t.from && t.种类 !== '无(现状)') { a0.start = t.from; a0.end = t.to; } items.push({ 对象: ob, tool: 'getBizSummary', args: a0, unit: u }); } else items.push({ 对象: ob, cannot: '贸易分公司利润这一项查不了' }); }
        else if (ok('getOutbound') && ok('getArrivals')) { const a1 = Object.assign(common(), { unit: u }); items.push({ 对象: ob, tool: 'getOutbound', args: a1, unit: u, consignNote: true }, { 对象: ob, tool: 'getArrivals', args: Object.assign({}, a1), unit: u, consignNote: true }); }
        else items.push({ 对象: ob, cannot: u + '这一项查不了' });
      });
    }
  });
  return items;
}
const covers = (tool, ob) => { const c = COVER[tool]; return !c || c.indexOf(ob) >= 0; };
// 下笔前核：逐项核解题单。outs＝本轮工具调用 [{tool,args,result,denied}]。返回 { miss:[{项,话}], ok:true/false }
function check(sol, outs, TOOLS) {
  const miss = [];
  const live = (outs || []).filter(o => o && !o.denied && o.result && !o.result.error && !o.result.ask && !o.result.refused);   // 审核裁定-4：被拒绝的结果不算核上
  if (!sol.对象.length || !live.length) return { miss, ok: true };
  const HIDE = require('./solvehook239.js').HIDE;
  const propsOf = tool => (TOOLS && TOOLS[tool] && TOOLS[tool].parameters && TOOLS[tool].parameters.properties) ? Object.assign({}, TOOLS[tool].parameters.properties, HIDE[tool] || {}) : null;
  sol.对象.forEach(ob => {
    if (ob === '毛利') {
      const us = sol.范围.单位 === '*' ? [WH.SELF].concat(WH.CONSIGN) : (sol.范围.单位 ? [sol.范围.单位] : [WH.SELF]);
      us.forEach(u => {
        if (u === WH.SELF) { if (sol.范围.单位 === '*' && !live.some(o => covers(o.tool, '毛利') && COVER[o.tool] && !(o.result.data && o.result.data.unit))) miss.push({ 项: '单位', 话: '贸易分公司的利润这一项没核上' }); }
        else if (!live.some(o => (o.tool === 'getOutbound' || o.tool === 'getArrivals') && o.result.data && o.result.data.unit === u)) miss.push({ 项: '单位', 话: u + '的寄存账吨数这一项没核上' });
      });
      if (sol.范围.单位 && sol.范围.单位 !== WH.SELF) return;
    }
    const hits = live.filter(o => covers(o.tool, ob) && (COVER[o.tool] || o.tool === 'getBizSummary'));
    const known = live.filter(o => COVER[o.tool]);
    if (!known.length) return;
    // 审核裁定-4：这个对象的工具被拒了（寄存账没有入库查询）：说「查不了」，不说「没核上」
    if (!hits.length && (outs || []).some(o => o && o.result && o.result.refused && covers(o.tool, ob) && COVER[o.tool])) { miss.push({ 项: '对象', 话: ob + '这一项查不了' }); return; }
    if (!hits.length) { miss.push({ 项: '对象', 话: ob + '这一项没核上（答的是' + (COVER[known[known.length - 1].tool] || []).join('、') + '的数）' }); return; }
    // 时间：有明确区间的，查询用的起止要覆盖问句的起止
    const tm = sol.时间;
    if (tm.from && tm.种类 !== '无(现状)') {
      const tr = hits.filter(o => { const p = propsOf(o.tool); return p && p.from && p.to; });
      if (tr.length) {
        // 回考修二：走势工具起日前没有指导价时顺延 from，并在 askedFrom 留问句原起日、结论句明说没价的日子，不算范围没核上（只认 getPriceHistory 的 askedFrom，别的工具带了也不放过）
        const good = tr.some(o => { const a = o.args || {}, f = String(a.from || a.start || a.date || ''), e = String(a.to || a.end || a.date || ''); const d = o.result.data || {}; const rf = String((o.tool === 'getPriceHistory' && d.askedFrom) || d.from || f), re = String(d.to || e); return rf && rf <= tm.from && re >= tm.to; });
        if (!good) miss.push({ 项: '时间', 话: ob + '的时间范围（' + tm.from + ' 至 ' + tm.to + '）这一项没核上' });
      }
    }
    // 仓库：问句点了仓库，用到的工具必须带仓库
    if (sol.范围.仓库) {
      const bad = hits.filter(o => { const p = propsOf(o.tool); const d = o.result.data || {}; return !(p && p.warehouse && (d.warehouse || (o.args && o.args.warehouse))); });
      if (bad.length === hits.length) miss.push({ 项: '仓库', 话: sol.范围.仓库 + '这一项查不了（' + hits.map(o => o.tool).join('、') + ' 按仓库分不了）' });
    }
    // 单位
    if (sol.范围.单位 && sol.范围.单位 !== '*') {
      const bad = hits.filter(o => { const p = propsOf(o.tool); const d = o.result.data || {}; return !(p && p.unit && (d.unit === sol.范围.单位 || sol.范围.单位 === WH.SELF || (!d.unit && o.args && WH.unitNorm(o.args.unit) === sol.范围.单位))); });   // 问717：结果不回单位名的工具（getStock），认调用时带的单位（别名「本部／集采」归一后相同）；被拒的已在 live 外
      if (bad.length === hits.length && sol.范围.单位 !== WH.SELF) miss.push({ 项: '单位', 话: sol.范围.单位 + '这一项没核上' });
    } else if (sol.范围.单位 === '*') {
      if (!hits.some(o => o.result.data && o.result.data.units)) miss.push({ 项: '单位', 话: '三本账分开这一项没核上' });
    }
  });
  return { miss, ok: !miss.length };
}
// 首句：核不上的项
function missLead(miss) { return miss.length ? miss.map(m => m.话).filter((x, i, a) => a.indexOf(x) === i).join('；') + '。' : ''; }
// 「查不了」时的可选项：由工具能力生成，不由模型编
function canDo(sol) {
  const o = sol.对象[0] || '';
  const m = { 入库: '可按日期区间、仓库、单位查入库车数和吨数', 出库: '可按日期区间、仓库、单位、客户、规格查出库车数和吨数', 毛利: '可查贸易分公司毛利；集采分公司、物资贸易总部各看本账，可查出库和到货' };
  return m[o] || '';
}
// 问234-③：半屏标题由程序按解题单拼（范围＋对象＋时间，≤14 字，无对象为空串）；不取模型正文，不含金额、人名、车牌
function titleOf(sol) {
  if (!sol || !(sol.对象 || []).length) return '';
  const sc = sol.范围 || {}, tm = sol.时间 || {};
  const scope = sc.单位 === '*' ? '全公司' : (sc.仓库 || sc.单位 || '');
  const obj = sol.对象.slice(0, 2).join('');
  const when = tm.words || (tm.种类 && tm.种类.indexOf('无') !== 0 ? (tm.from && tm.from === tm.to ? tm.from.slice(5) : (tm.种类 === '区间' ? (tm.from || '').slice(5) + '至' + (tm.to || '').slice(5) : tm.种类)) : '');
  let t = scope + obj; if (when) t += ' ' + when;
  t = t.replace(/[0-9]{6,}/g, '');
  if (t.length > 14) t = (scope + obj).slice(0, 14);
  return t.slice(0, 14);
}
module.exports = { solve, plan, monthDefault, check, missLead, canDo, COVER, objsOf, titleOf };
