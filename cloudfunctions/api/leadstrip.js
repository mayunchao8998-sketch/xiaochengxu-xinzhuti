// 2026-10-25 问141-04～07：领导 AI 页内条（库存页 3 条、指导价页 1 条）。纯函数：不读库、不写库，取数由 index.js 的 leadStripsFor 做。
// 每条＝一个对象，字段名固定（141-08 每日简报直接汇总，不另取数）：
//   { id:'141-04'｜'141-05'｜'141-06'｜'141-07', rule:'J05'｜'G17'｜'G15'｜'P103', page:'inventory'｜'prices', spec, tone:'rd'｜'', ai:true, tight:四格时为 true（标签不折行）,
//     title, cells:[{ l:标签, n:数字, cls:''｜'neg'｜'am' }], label:出处, act:按钮字, more:同规则还有几条没展示 }
// 数格口径：万元 3 位；元 2 位加千分位；吨 3 位（沿用 aiwatch.yuan2／wan3）。
'use strict';
const AIW = require('./aiwatch.js');
const RS = require('./remind_stock.js');

// 标准价差（元/吨）＝ 93 到太原运费 ＋ 10 让价；指导价 − 103 ＝ 采购价（用户定，别再改）。本规则是新规则，常量只写在这一处。
const STD_SPREAD = require('./price.js').SPREAD_YUAN;

function numTxt(v) { const n = Math.round(Number(v) * 100) / 100; return String(n); }   // 价差：整数不带小数，有小数最多 2 位

// 141-04：最老一批在库超过 60 天（J05 同一口径，aiwatch.agedSpecs）；多个规格只给最老的一个，其余计入 more
function aged(pool, todayNo, names) {
  const hit = AIW.agedSpecs(pool, todayNo, names);
  if (!hit.length) return [];
  return [agedItem(hit[0], hit.length - 1)];
}
function agedItem(g, more) {
  const cells = [{ l: '库龄（天）', n: String(g.days), cls: 'neg' }];
  if (g.fen !== null && g.fen !== undefined) cells.push({ l: '在库货值（万元）', n: AIW.wan3(g.fen), cls: '' });
  if (Number.isFinite(g.costFen)) cells.push({ l: '资金成本（元）', n: AIW.yuan2(g.costFen), cls: 'neg' });
  return { id: '141-04', rule: 'J05', page: 'inventory', spec: g.spec, specKey: g.key, tone: 'rd', ai: true, title: g.spec + ' 压库 ' + g.days + ' 天', cells: cells, label: '在库 FIFO 剩余层', act: '看这批', more: more, amt: Number.isFinite(g.fen) ? g.fen : (Number.isFinite(g.costFen) ? g.costFen : 0) };
}

// 141-05：某规格连续 ≥ 门槛天没出货（G17，门槛 cfg.slowDays 可调）；没有出库日数据整条不给
function slow(inp, cfg, names) {
  const r = RS.g17(inp, cfg);
  if (r.na || !r.items.length) return [];
  return [slowItem(r.items[0], names, r.items.length - 1)];
}
function slowItem(it, names, more) {
  const c = it.calc, nm = (names && names[it.spec]) || it.spec;
  return { id: '141-05', rule: 'G17', page: 'inventory', spec: nm, specKey: it.spec, tone: '', ai: true, tight: true, title: nm + ' 已 ' + it.idleDays + ' 天没出货',
    cells: [{ l: '没出货（天）', n: String(it.idleDays), cls: 'am' }, { l: '在库（吨）', n: Number(c.tons).toFixed(3), cls: '' }, { l: '占资金（万元）', n: c.costFen === null ? RS.NA : AIW.wan3(c.costFen), cls: '' }, { l: '门槛（天）', n: String(c.slowDays), cls: '' }],
    label: it.source, act: '看测算', more: more, amt: Number.isFinite(c.costFen) ? c.costFen : 0 };
}

// 141-06：挂牌价低于在库 FIFO 剩余层加权成本（G15）；多个规格只给合计浮亏最大的（问808：出处照先进先出写批号，不带「加权」；只浮亏两格上色，挂牌、成本墨色），其余计入 more
function below(inp, names) {
  const hit = RS.g15(inp).sort(function (a, b) { return a.totalFen - b.totalFen || (a.spec < b.spec ? -1 : 1); });
  if (!hit.length) return [];
  return [belowItem(hit[0], names, hit.length - 1)];
}
function belowItem(it, names, more) {
  const nm = (names && names[it.spec]) || it.spec;
  return { id: '141-06', rule: 'G15', page: 'inventory', spec: nm, specKey: it.spec, tone: 'rd', ai: true, tight: true, title: nm + ' 挂牌低于在库成本',
    cells: [{ l: '挂牌（元/吨）', n: AIW.yuan2(it.markFen), cls: '' }, { l: '成本（元/吨）', n: AIW.yuan2(it.perFen), cls: '' }, { l: '每吨浮亏（元）', n: AIW.yuan2(-it.dFen), cls: 'neg' }, { l: '合计浮亏（元）', n: AIW.yuan2(-it.totalFen), cls: 'neg' }],
    label: String(it.source || ('在库 ' + it.batchN + ' 批')).replace(/ · 先进先出(加权)?$/, '，先进先出'), act: '看测算', more: more, amt: Number.isFinite(it.totalFen) ? -it.totalFen : 0 };
}

// 141-07：本期（生效日 ≤ 今天的最近一期）指导价价差与 103 不一致；只提示，不改价、不拦。prices＝展开后的扁平价目（PRICE.expandPrices）
function spreadOff(prices, today) {
  let day = '';
  (prices || []).forEach(function (p) { const d = String((p && p.date) || ''); if (d && d <= today && d > day) day = d; });
  if (!day) return [];
  let pick = null;
  (prices || []).forEach(function (p) {
    if (!p || String(p.date) !== day || p.spread === undefined || p.spread === null || p.spread === '') return;
    const sp = Number(p.spread);
    if (!Number.isFinite(sp) || sp === STD_SPREAD) return;
    if (!pick || Math.abs(sp - STD_SPREAD) > Math.abs(pick - STD_SPREAD)) pick = sp;
  });
  if (pick === null) return [];
  return [{ id: '141-07', rule: 'P103', page: 'prices', spec: '', tone: '', ai: true, title: '本期价差 ' + numTxt(pick) + '，不是 ' + STD_SPREAD,
    cells: [{ l: '本期价差（元/吨）', n: numTxt(pick), cls: '' }, { l: '标准价差（元/吨）', n: String(STD_SPREAD), cls: '' }, { l: '偏离（元/吨）', n: numTxt(Math.abs(pick - STD_SPREAD)), cls: 'neg' }],
    label: '指导价表 本期', act: '看指导价', more: 0, day: day }];
}

// ---------- 问1194：建议轮换 ----------
// 候选池＝压库、滞销、挂牌低于成本三条规则的【全部命中】（不再每条只取最差一个）＋价差偏离；每个候选带 amt（元→分，金额影响，没有就 0）。
// pool 全是程序算的数，不经模型。
function pool(f) {
  f = f || {};
  const out = [], names = f.names || {};
  if (f.pool) AIW.agedSpecs(f.pool, f.todayNo, names).forEach(function (g) { out.push(agedItem(g, 0)); });
  if (f.inp) {
    const r = RS.g17(f.inp, f.cfg || RS.DEF);
    if (!r.na) r.items.forEach(function (it) { out.push(slowItem(it, names, 0)); });
    RS.g15(f.inp).forEach(function (it) { out.push(belowItem(it, names, 0)); });
  }
  spreadOff(f.prices, f.today).forEach(function (x) { x.amt = 0; out.push(x); });
  return out;
}
function candKey(x) { return x.rule + '|' + (x.specKey || x.spec || ''); }
// 当天展示哪 k 条：按「近 N 天已展示次数少的在前、同次数金额大的在前」选；N 天的历史在这里按同一候选池逐日重放得到（无状态、同一天同一结果，不写库）。
const REPLAY = 60;
function pick(cands, dayNo, k, N) {
  k = k || 3; N = N || 6;
  const base = (cands || []).slice().sort(function (a, b) { return (b.amt || 0) - (a.amt || 0) || (candKey(a) < candKey(b) ? -1 : 1); });
  // 重放：从锚点（60 天一档的绝对日序）起逐日选，每天的「已展示次数」只数最近 N 天各天选过的；今天的结果取决于前 60 天的重放，所以每天都不同、同一天恒定
  const hist = [];
  function one() {
    const cnt = {};
    hist.slice(-N).forEach(function (day) { day.forEach(function (key) { cnt[key] = (cnt[key] || 0) + 1; }); });
    return base.slice().sort(function (a, b) { return (cnt[candKey(a)] || 0) - (cnt[candKey(b)] || 0); }).slice(0, k);   // sort 稳定：同次数保持金额降序
  }
  for (let d = Math.floor(dayNo / REPLAY) * REPLAY - REPLAY; d < dayNo; d++) hist.push(one().map(candKey));   // 起点锚在绝对日序（每 60 天一档），不随「今天」平移，否则每天重放出同一串
  const out = one();
  // 同规则的其余命中数计入 more，点开进该页仍能看到全部
  out.forEach(function (x) { x.more = base.filter(function (y) { return y.rule === x.rule; }).length - 1; });
  return out;
}

// 总入口：f＝{ page, pool, todayNo, inp（RS.companyInput 的结果）, cfg（RS.cfgFrom）, names, prices, today }；页决定出哪几条
function build(f) {
  f = f || {};
  if (f.rotDay !== undefined && f.rotDay !== null) return pick(pool(f), f.rotDay, f.rotK || 3, f.rotN || 6);   // 问1194：简报用轮换
  if (f.page === 'prices') return spreadOff(f.prices, f.today);
  if (f.page === 'inventory') return [].concat(aged(f.pool, f.todayNo, f.names), slow(f.inp || {}, f.cfg || RS.DEF, f.names), below(f.inp || {}, f.names));
  return [];
}
module.exports = { STD_SPREAD: STD_SPREAD, pool: pool, pick: pick, build: build, aged: aged, slow: slow, below: below, spreadOff: spreadOff };
