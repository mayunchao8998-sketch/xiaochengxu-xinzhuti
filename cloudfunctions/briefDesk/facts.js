// -*- coding: utf-8 -*-
// 问1241：备数——按「账（自营／集采／本部）× 窗口（近 4 周／上周／上月）」算合计数，再按读者四类拼成备数包。
// 口径同 marketBrief（问1064～1068）：库存在领导审批后才核减、未来单不算在库、出库以闻喜库填的数为准（集采、本部只认闻喜库填完的出库）、毛利与采购价一律 FIFO（引擎同看板 kpi.periodKpi）。
// 只放合计数：不含客户名、人名、电话；不放「待核吨」（问1166：单据不待核）。全只读，不写库。
'use strict';
const CORE = require('./runtime/core.js'), CON = require('./runtime/consignrep.js'), PRC = require('./runtime/price.js'), PB = require('./runtime/priceband.js');
const KPI = require('./runtime/kpi.js'), HOL = require('./runtime/holiday.js');
const { specKey } = require('./runtime/speckey.js');
const G = require('./gate.js');
const OWNERS = { self: '', cs: '集采分公司', hq: '物资贸易总部' };   // 单据上的货主字段（自营无货主）
const r3 = n => Math.round((Number(n) || 0) * 1000) / 1000, r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const BASE = o => !!o && o.voided !== true;
const wxDone = o => o.mode !== 'out' || o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wbConfirmed === true;
const dow = day => new Date(day + 'T00:00:00Z').getUTCDay();   // 0 周日

function windowOf(type, day, cut) {
  if (type === 'weekly') {   // 上一个完整的周一～周日
    const back = (dow(day) === 0 ? 6 : dow(day) - 1) + 7, from = CORE.ymdAdd(day, -back);
    return { 名: '上周', 起: from, 止: CORE.ymdAdd(from, 6) };
  }
  if (type === 'monthly') {   // 上一个完整的自然月
    const y = +day.slice(0, 4), m = +day.slice(5, 7), py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    const p2 = n => ('0' + n).slice(-2), from = py + '-' + p2(pm) + '-01', last = CORE.ymdAdd(day.slice(0, 7) + '-01', -1);
    return { 名: '上月', 起: from, 止: last };
  }
  return { 名: '近4周', 起: CORE.ymdAdd(cut, -27), 止: cut };   // daily、market：近 4 周
}
function bookOrders(owner, all) {   // 一家账的单据：集采、本部去掉货主字段，自营只取无货主的（同 marketBrief）
  return owner ? all.filter(o => BASE(o) && String(o.stockOwner || '') === owner).map(o => { const c = Object.assign({}, o); delete c.stockOwner; return c; })
    : all.filter(o => BASE(o) && !o.stockOwner);
}
function outTons(orders, from, to, filled) {
  const m = {};
  (orders || []).forEach(o => {
    if (!BASE(o) || o.mode !== 'out') return;
    if (filled && !wxDone(o)) return;
    const d = String(o.date || ''); if (d < from || d > to) return;
    (o.items || []).forEach(it => { const w = Number(it && it.weight) || 0; if (w && it.spec) { const k = specKey(it.spec); m[k] = (m[k] || 0) + w; } });
  });
  return m;
}
function marginOne(mine, prices, a, b, filled) {
  const src = filled ? mine.filter(wxDone) : mine;
  let k = null;
  try { k = KPI.periodKpi(src, prices, a, b); } catch (e) { k = null; }
  if (!k || k.ready === false) return { 可算: false, 说明: '这段时间的单据暂时算不出毛利' };
  const sold = r3((k.outW || 0) + (k.directW || 0)), t = r3(sold - (k.noAvgW || 0));
  const per = x => (t > 0.0005 && x !== null && x !== undefined) ? r2(x / t) : null;
  return { 可算: true, 售出吨: sold, 均售价_元每吨: per(k.gSale), FIFO采购价_元每吨: per(k.cost), 吨毛利_元: per(k.gross), 毛利_元: r2(k.gross), 毛利率_百分比: k.rate === null || k.rate === undefined ? null : r2(k.rate) };
}
function ageBands(mine, cut, filled) {
  const g = {};
  mine.forEach(o => {
    if (!BASE(o) || (o.mode !== 'in' && o.mode !== 'out') || (filled && !wxDone(o)) || String(o.date || '') > cut) return;
    (o.items || []).forEach(it => {
      const w = Number(it && it.weight) || 0; if (!w || !it.spec) return;
      const k = specKey(it.spec); g[k] = g[k] || { ins: [], out: 0 };
      if (o.mode === 'in' && w > 0) g[k].ins.push({ d: String(o.date || ''), w }); else g[k].out += Math.abs(w);
    });
  });
  const res = { '2周内': 0, '2到4周': 0, '4周以上': 0 };
  Object.keys(g).forEach(k => {
    let left = g[k].out;
    g[k].ins.sort((a, b) => a.d.localeCompare(b.d)).forEach(b => {
      const take = Math.min(left, b.w); left -= take; const rem = b.w - take;
      if (rem > 0.0005) { const days = b.d ? Math.max(0, Math.round((Date.parse(cut + 'T00:00:00Z') - Date.parse(b.d + 'T00:00:00Z')) / 86400000)) : 0; res[days <= 14 ? '2周内' : days <= 28 ? '2到4周' : '4周以上'] += rem; }
    });
  });
  Object.keys(res).forEach(k => { res[k] = r3(res[k]); });
  return res;
}
function planTons(plans, owner) { const mine = (plans || []).filter(p => p && (owner ? String(p.stockOwner || '') === owner : !p.stockOwner)); return r3(CON.planSum(mine).approved); }
function futureTons(mine, cut) { let t = 0; mine.forEach(o => { if (o.mode === 'out' && String(o.date || '') > cut) (o.items || []).forEach(it => { t += Math.abs(Number(it && it.weight) || 0); }); }); return r3(t); }

// 一家账一个窗口的合计数
function bookFacts(key, win, all, plans, pxs, today) {
  const owner = OWNERS[key], cut = today, mine = bookOrders(owner, all), filled = !!owner;
  const to = win.止 < cut ? win.止 : cut;
  const bal = {};
  if (owner) CON.stock(mine, cut).forEach(r => { if (r.bal > 0) bal[r.spec] = (bal[r.spec] || 0) + r.bal; });
  else { const st = CORE.stockBySpec(mine, pxs, today); Object.keys(st).forEach(k => { if (st[k].bal > 0) bal[specKey(k)] = (bal[specKey(k)] || 0) + st[k].bal; }); }
  const out = outTons(mine, win.起, to, filled);
  const list = o => Object.keys(o).sort().map(k => ({ 规格: k, 吨: r3(o[k]) }));
  const sum = o => r3(Object.keys(o).reduce((a, k) => a + o[k], 0));
  return { 账: G.bookName(key), 在库截止日: cut, 在库吨: list(bal), 在库吨合计: sum(bal), 出库吨: list(out), 出库吨合计: sum(out), 经营: marginOne(mine, pxs, win.起, to, filled), 库龄吨: ageBands(mine, cut, filled), 已批准未出货吨: planTons(plans, owner), 未来单吨: futureTons(mine, cut) };
}
// 行情：建龙挂牌价用最新已有的一天并标日期；行情数据每条线取最新 3 个点；观点只给摘要
function marketPart(prices, mdata, views, today, now) {
  const flat = PRC.expandPrices((prices || []).filter(d => d && !d.mirrorOf));
  const seen = {}, specs = [];
  flat.forEach(p => { if (p && p.diameter !== undefined) { const cat = String(p.category || '螺纹钢'), k = cat + 'Φ' + Number(p.diameter); if (!seen[k]) { seen[k] = 1; specs.push(k); } } });
  const price = specs.sort().map(spec => {
    const s = PB.publishedSeries(flat, spec, today).map(x => ({ d: x.d || x.date, mill: x.v !== undefined ? x.v : x.mill })).filter(x => x.d && isFinite(Number(x.mill)));
    if (!s.length) return null;
    const last = s[s.length - 1], prev = s.length > 1 ? s[s.length - 2] : null, wk = s.length > 5 ? s[s.length - 6] : null;
    return { 规格: spec, 建龙价日期: last.d, 建龙价_元每吨: r2(last.mill), 采购价_元每吨: r2(last.mill - PRC.SPREAD_YUAN), 较前一个工作日_元: prev ? r2(last.mill - prev.mill) : null, 较5个工作日前_元: wk ? r2(last.mill - wk.mill) : null };
  }).filter(Boolean);
  const lines = {};
  (mdata || []).filter(r => r && String(r.asOf) <= today).forEach(r => { const k = [r.metric, r.region, r.spec].join('|'); (lines[k] = lines[k] || []).push(r); });
  const data = [];
  Object.keys(lines).sort().forEach(k => { lines[k].sort((a, b) => String(a.asOf).localeCompare(String(b.asOf))).slice(-3).forEach(r => { if (r.metric !== 'policy') data.push({ 指标: r.metric, 地区: r.region, 规格: r.spec, 值: r.value, 单位: r.unit, 日期: r.asOf, 来源: r.source }); }); });
  const from = now - 7 * 24 * 3600 * 1000;
  const view = (views || []).filter(v => v && v.status === '在架' && Number(v.publishedAt) >= from).sort((a, b) => Number(b.publishedAt) - Number(a.publishedAt)).slice(0, 8)
    .map(v => ({ 摘要: v.summary, 机构: v.org, 日期: new Date(Number(v.publishedAt) + 8 * 3600000).toISOString().slice(0, 10), 方向: v.direction }));
  return { 建龙挂牌价: price, 行情数据: data, 观点: view };
}
const RULES = ['只用本包 facts 里的数，一个字不改地抄，不估、不算差、不四舍五入成别的数', '吨、万元写 3 位小数；元写 2 位小数并加千分位（如 1,234.50 元）；毛利率写百分数', '只写本包 books 里的账，不提别家，不拿别家比较；稿里要带 books 原样', '不写「待核」「磅差」', '大白话，每句不超过 40 字，标题不超过 40 字', '日期以备数包的 day 为准'];
const FORMAT = { packId: '照抄备数包 id', day: '照抄', type: '照抄', aud: '照抄', books: '照抄备数包 books 数组', title: '1～40 字', body: '正文，每句 ≤40 字' };

// 拼包。data：{ orders, plans, prices, mdata, views }；types：要备哪几类稿
// 运行时副本里 stockCutDay 按真实「今天」截止（未来单不算在库）。备数按业务日 day 截止：同步算的这一段把时钟定在 day 当天中午（北京），
// 正式备数 day≤今天，效果不变；测试日期在今后时不致被截回真实今天。
function buildPacks(data, o) {
  const realNow = Date.now, pin = Date.parse(o.day + 'T12:00:00+08:00');
  if (!(pin > 0)) return buildPacks0(data, o);
  Date.now = () => pin;
  try { return buildPacks0(data, o); } finally { Date.now = realNow; }
}
function buildPacks0(data, o) {
  const now = o.now, day = o.day, types = o.types || ['market', 'daily'];
  const pxs = PRC.expandPrices((data.prices || []).filter(x => x && !x.mirrorOf)), cut = day;
  const cache = {}, facts = (key, type) => { const w = windowOf(type, day, cut), ck = key + '|' + w.名; return cache[ck] || (cache[ck] = bookFacts(key, w, data.orders || [], data.plans || [], pxs, day)); };
  const mk = marketPart(data.prices, data.mdata, data.views, day, now);
  const packs = [];
  types.forEach(type => {
    Object.keys(G.AUDS).forEach(aud => {
      const keys = G.AUDS[aud].books, w = windowOf(type, day, cut), books = keys.map(k => facts(k, type));
      const f = { 各家: books };
      if (books.length > 1) {   // 合计只在读者本来就能看的几家之间加
        const sum = fn => r3(books.reduce((a, b) => a + fn(b), 0));
        f.合计 = { 在库吨合计: sum(b => b.在库吨合计), 出库吨合计: sum(b => b.出库吨合计), 已批准未出货吨: sum(b => b.已批准未出货吨), 未来单吨: sum(b => b.未来单吨) };
        if (books.every(b => b.经营.可算 === true)) f.合计.毛利_元 = r2(books.reduce((a, b) => a + b.经营.毛利_元, 0));
      }
      if (type === 'market') f.行情 = mk;
      packs.push({ id: G.slotOf(type, aud), day, type, typeName: G.TYPES[type], aud, audName: G.AUDS[aud].label, books: keys.map(G.bookName), period: w, facts: f, rules: RULES, format: FORMAT, createdAt: now });
    });
  });
  return packs;
}
module.exports = { OWNERS, windowOf, bookFacts, marketPart, buildPacks, r2, r3, RULES };
