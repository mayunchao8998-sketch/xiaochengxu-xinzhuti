// -*- coding: utf-8 -*-
// 问901 第 8.4 节：数字必须带出处；跨口径（不同日期窗口、实时与封存版）不得混比。
//   一轮问答里取到两份以上带「起止日」的结果（经营汇总、销售、出库），口径是「实时／周封存」＋「起止日、天数」。
//   两份口径不同类（实时对封存）或窗口天数不同：模型写的比较句（比、较、对比、环比、同比、增了、降了、多了、少了＋带数）整句撤回，各自口径单列；
//   口径可比（同类、同天数）：不撤，只在末尾带上每份的口径。只有一份口径、没有比较：原样。纯函数，不读库、不调模型。
'use strict';
const SENT = /\n*[^。！？!?；;\n]+[。！？!?；;]?\n*/g;   // 问953 审查：分句带上前后换行，撤句后分段不挤成一段（撤句判据不变）
const CMP = /(?:比|较|相比|对比|环比|同比|差了|增了|降了|涨了|跌了|多了|少了|高于|低于|增长|下降)/;
const D10 = x => /^\d{4}-\d{2}-\d{2}/.test(String(x || '')) ? String(x).slice(0, 10) : '';
// 问1000-2：起止日不是 YYYY-MM-DD（含带时间的取前十位）：兜得住就算天数，兜不住返回 null——按「口径对不上」拦，不让 NaN 混过去
const DAYS = (a, b) => { const x = D10(a), y = D10(b); if (!x || !y) return null; const n = Math.round((Date.parse(y + 'T00:00:00Z') - Date.parse(x + 'T00:00:00Z')) / 86400000) + 1; return Number.isFinite(n) && n > 0 ? n : null; };
// 整月对整月（从 1 号到月末）算同一跨度；其余要天数相等
const monthEnd = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const fullMonth = b => { const f = D10(b.from), t = D10(b.to); return /^\d{4}-\d{2}-01$/.test(f) && t === f.slice(0, 8) + String(monthEnd(+f.slice(0, 4), +f.slice(5, 7))).padStart(2, '0'); };
const sameSpan = (a, b) => a.days != null && b.days != null && (a.days === b.days || (fullMonth(a) && fullMonth(b)));
function basisList(outs) {
  const seen = {}, list = [];
  (outs || []).forEach(o => {
    const d = o && !o.denied && o.result && !o.result.error && o.result.data;
    if (!d || !d.from || !d.to) return;
    const sealed = !!d.src, k = (sealed ? '封存' : '实时') + '|' + d.from + '|' + d.to + '|' + String(d.src || d.asOf || '');
    if (seen[k]) return; seen[k] = 1;
    list.push({ kind: sealed ? '封存' : '实时', from: d.from, to: d.to, days: DAYS(d.from, d.to), tag: sealed ? String(d.src) : String(d.asOf || '') });
  });
  return list;
}
const label = b => b.kind + '版 ' + b.from + ' 至 ' + b.to + (b.tag ? '（' + b.tag + '）' : '');
function apply(text, outs) {
  const t = String(text == null ? '' : text), L = basisList(outs);
  if (L.length < 2) return { text: t, n: 0, mixed: false };
  const mixed = L.some(b => b.kind !== L[0].kind || !sameSpan(b, L[0]));
  const tail = '口径：' + L.map(label).join('；') + '。';
  if (!mixed) return { text: t + (t.indexOf('口径：') >= 0 ? '' : tail), n: 0, mixed: false };
  let n = 0;
  const kept = (t.match(SENT) || []).filter(s => { if (CMP.test(s) && /\d/.test(s)) { n++; return false; } return true; });
  return { text: kept.join('').trim() + (kept.join('').trim() ? ' ' : '') + '这几份数口径不同，不能直接相比，各列各的。' + tail, n, mixed: true };
}
module.exports = { apply, basisList };
