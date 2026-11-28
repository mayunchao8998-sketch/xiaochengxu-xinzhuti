// -*- coding: utf-8 -*-
// 问1241：程序句——Claude、Muse 两档都缺或都不过核时，按备数包原样拼一份简版。数全抄备数包，写法固定，必过 gate.check。
'use strict';
const G = require('./gate.js');
const r3 = n => (Math.round((Number(n) || 0) * 1000) / 1000).toFixed(3);
const thou = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const t3 = n => { const s = r3(Math.abs(n)); const p = s.split('.'); return (n < 0 ? '-' : '') + p[0] + '.' + p[1]; };   // 吨：3 位，不加千分位（gate 允许两种）
const y2 = n => { const v = Math.round((Number(n) || 0) * 100) / 100, s = Math.abs(v).toFixed(2).split('.'); return (v < 0 ? '-' : '') + thou(s[0]) + '.' + s[1]; };

function bookLine(b) {
  const out = [];
  out.push(b.账 + '截至' + b.在库截止日 + '，在库' + t3(b.在库吨合计) + '吨。');
  out.push(b.账 + '出库' + t3(b.出库吨合计) + '吨。');
  const m = b.经营;
  if (m && m.可算 === true) {
    out.push(b.账 + '毛利' + y2(m.毛利_元) + '元。');
    if (m.毛利率_百分比 !== null && m.毛利率_百分比 !== undefined) out.push(b.账 + '毛利率' + (Math.round(m.毛利率_百分比 * 100) / 100).toFixed(2) + '%。');
  }
  out.push(b.账 + '已批准未出货' + t3(b.已批准未出货吨) + '吨。');
  return out;
}
// 返回 { title, body }
function make(pack) {
  const f = pack.facts || {}, ls = ['这是程序按备数自动生成的简版。'];
  (f.各家 || []).forEach(b => bookLine(b).forEach(x => ls.push(x)));
  if (f.合计) ls.push('合计在库' + t3(f.合计.在库吨合计) + '吨，出库' + t3(f.合计.出库吨合计) + '吨。');
  if (f.行情 && f.行情.建龙挂牌价) f.行情.建龙挂牌价.slice(0, 6).forEach(p => ls.push(p.规格 + '建龙价' + y2(p.建龙价_元每吨) + '元每吨，日期' + p.建龙价日期 + '。'));
  const title = String(pack.day) + pack.typeName + '（程序简版）';
  return { title, body: ls.join('') };
}
// 行情稿的 marketBrief 结构：全从备数包抄，写法固定，必过 gate.checkBrief。没有挂牌价时方向写「不明」
function brief(pack) {
  const f = pack.facts || {}, ps = (f.行情 && f.行情.建龙挂牌价) || [], p0 = ps[0] || null, books = f.各家 || [];
  const cl = [], layers = [];
  if (p0) cl.push({ id: 'c1', text: p0.规格 + '建龙价' + y2(p0.建龙价_元每吨) + '元每吨，日期' + p0.建龙价日期 + '。', sources: [{ type: 'self', site: '建龙挂牌价', title: '建龙挂牌价', caliber: '备数包' }], nums: [p0.建龙价_元每吨], why: '直接抄备数包里的建龙挂牌价。' });
  books.forEach((b, i) => cl.push({ id: 'c' + (cl.length + 1), text: b.账 + '在库' + t3(b.在库吨合计) + '吨，出库' + t3(b.出库吨合计) + '吨。', sources: [{ type: 'self', site: b.账, title: '三家库存出货', caliber: '备数包' }], nums: [b.在库吨合计, b.出库吨合计], why: '直接抄备数包里这家账的在库和出库。' }));
  if (!cl.length) cl.push({ id: 'c1', text: '备数包里暂时没有可写的数。', sources: [{ type: 'self', site: '备数包', title: '行情数据', caliber: '备数包' }], nums: [], why: '备数包没有挂牌价也没有账的数。' });
  if (p0) layers.push({ n: 1, name: '价格', head: p0.规格 + '建龙挂牌价', cells: [{ k: '建龙价', v: p0.建龙价_元每吨, u: '元/吨' }, { k: '采购价', v: p0.采购价_元每吨, u: '元/吨' }], refs: ['c1'] });
  const first = p0 ? 1 : 0, own = books.map((b, i) => ({ b, id: cl[first + i] && cl[first + i].id })).filter(x => x.id);
  if (own.length) layers.push({ n: layers.length + 1, name: '我们', head: '各家账的在库和出库', cells: own.map(x => ({ k: x.b.账.slice(0, 6) + '在库', v: x.b.在库吨合计, u: '吨' })).slice(0, 8), refs: own.map(x => x.id) });
  const dl = p0 && p0.较5个工作日前_元 !== null && p0.较5个工作日前_元 !== undefined ? p0.较5个工作日前_元 : null;
  const dir = dl === null ? '不明' : dl > 0 ? '涨' : dl < 0 ? '跌' : '持平';
  const view = { dir, range: p0 ? y2(p0.建龙价_元每吨) + '～' + y2(p0.建龙价_元每吨) : '暂无挂牌价' };
  const ids = cl.map(c => c.id);
  return { view, claims: cl, conclusion: { text: '这是程序按备数写的简版，方向以挂牌价近5个工作日变化为准。', refs: ids.slice(0, 1) }, advice: { text: '数以备数为准，请结合业务判断。', refs: ids.slice(0, 1) }, layers };
}
// 带身份字段的成稿，能直接过 gate
function doc(pack) { const d = make(pack), o = { packId: pack.id, day: pack.day, type: pack.type, aud: pack.aud, books: pack.books.slice(), title: d.title, body: d.body }; if (pack.type === 'market') o.brief = brief(pack); return o; }
module.exports = { make, doc, brief, t3, y2 };
