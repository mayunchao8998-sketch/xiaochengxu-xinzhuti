// -*- coding: utf-8 -*-
'use strict';
// 问1020-07：取数工具统一补 nearest（最近有数时段）。只在「查询时段内没数」时出现：有数不带；
//  取法：沿用本次工具的同一条取数路径（probe＝asst.answer，权限、按人、按账隔离一字不变），按同长度的窗口向前、向后各探 STEPS 步，
//  先找到有数的最近一段给出 { from, to, text }（text 是工具自己对那段的首句成品，不由成文侧拼）；都没有就不给，不编。
//  只认显式起止（from/to、start/end）或单日（date）；period 类（本周、本月）不探。窗口不越过今天，不探未来。
const { bjDayNo, dayOfNo, addDays } = require('./bjday');
const STEPS = 12, MAX_LEN = 62;
const PAIRS = [['from', 'to'], ['start', 'end']];
const ymd = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : '';
function windowOf(a) {
  for (const [ka, kb] of PAIRS) { const x = ymd(a[ka]), y = ymd(a[kb]); if (x && y) return { ka, kb, from: x <= y ? x : y, to: x <= y ? y : x }; }
  const d = ymd(a.date); if (d) return { ka: 'date', kb: null, from: d, to: d };
  return null;
}
function shift(a, w, n) {   // 窗口平移 n 个窗长
  const len = bjDayNo(w.to) - bjDayNo(w.from) + 1;
  const f = addDays(w.from, n * len), t = addDays(w.to, n * len);
  if (!f || !t) return null;
  const b = Object.assign({}, a);
  if (w.kb === null) b.date = f; else { b[w.ka] = f; b[w.kb] = t; }
  return { args: b, from: f, to: t };
}
const bad = r => !r || r.error || r.refused || r.ask || r.notFound || r.nameAsk || r.draft;
// isEmpty(r)：工具结果是否「没数」（由调用方传入，与回答兜底同一判据）
async function find(probe, isEmpty, args, today, r) {
  if (bad(r) || !isEmpty(r) || !ymd(today)) return null;
  const w = windowOf(args || {}); if (!w) return null;
  const len = bjDayNo(w.to) - bjDayNo(w.from) + 1;
  if (!(len >= 1 && len <= MAX_LEN)) return null;
  for (let k = 1; k <= STEPS; k++) {
    for (const dir of [-1, 1]) {   // 同距离先看更早的一段
      const s = shift(args, w, dir * k);
      if (!s || s.to > today) continue;
      let r2 = null;
      try { r2 = await probe(s.args); } catch (e) { r2 = null; }
      if (bad(r2) || isEmpty(r2)) continue;
      const line = String(r2.text || '').split('\n')[0].trim(), cut = line.indexOf('。'), first = cut >= 0 ? line.slice(0, cut + 1) : line;   // 只取首句（时段＋头条数），不带整段明细
      if (!first) continue;
      return { from: s.from, to: s.to, text: first };
    }
  }
  return null;
}
module.exports = { find, windowOf, STEPS };
