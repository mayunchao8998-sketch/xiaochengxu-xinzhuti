// 生成文件，禁止手改：正本 shared/periodempty.js，由 tools/gen_shared.py 生成。正本 sha256 8c574dcc692bcacdbbecc9c96655f156f94285f430437eb6f3ebd1c96022419e
// -*- coding: utf-8 -*-
// 问841：本期尚无业务（periodEmpty）判据与说法，全站唯一一份（api／ai／export 经 gen_shared 镜像，preflight【七十六】核一致）。
// 判据：本期（本周／本月）零出入库、零单据即成立；没有「距起点多久」这条，周二也成立。
// 说法由本文件按当天周几／几号生成，页面、导出、问AI 都不自己拼。
'use strict';
const { bjDayNo, bjDay, dayOfNo, ymdOk } = require('./bjday');
const WK = ['日', '一', '二', '三', '四', '五', '六'];
function weekdayOf(ymd) { return ymdOk(ymd) ? ((bjDayNo(ymd) + 4) % 7 + 7) % 7 : -1; }   // 0=周日
function weekStartOf(ymd) { const n = bjDayNo(ymd); return dayOfNo(n - ((n + 3) % 7 + 7) % 7); }   // 本周周一
function textOf(kind, today) {
  const w = weekdayOf(today);
  if (kind === 'week') {
    const fresh = w >= 1 && w <= 3 ? '才刚开始，' : '';   // 周一～周三仍属刚开始，之后只说没有
    return '今天是周' + WK[w] + '，本周' + fresh + '还没有出入库，暂时给不出本周的具体数据；可以看上周。';
  }
  const m = Number(today.slice(5, 7)), d = Number(today.slice(8, 10));
  return '今天是 ' + m + ' 月 ' + d + ' 日，本月' + (d <= 3 ? '才刚开始，' : '') + '还没有出入库，暂时给不出本月的具体数据；可以看上月。';
}
// n：本期区间内的非作废订单数＋计划数（已按调用方范围收口）。kind 只认 week／month，其余（上周、上月、自选）不判。
function judge(kind, today, n) {
  if ((kind !== 'week' && kind !== 'month') || !ymdOk(today)) return null;
  const empty = !(Number(n) > 0);
  return { empty, period: kind, weekday: weekdayOf(today), text: empty ? textOf(kind, today) : '' };
}
function ctMs(t) { const n = t instanceof Date ? t.getTime() : (t && typeof t === 'object' && t.getTime ? t.getTime() : (typeof t === 'string' ? Date.parse(t) : Number(t))); return isFinite(n) && n > 0 ? n : null; }
// 数 n：orders 的 date 落在 [start,end] 且未作废；plans 的 createTime（北京日）落在区间且未作废。inScope 为空＝不限范围。
function activity(orders, plans, start, end, inScope, book) {   // 问1203：book 显式（自营＝''），按 stockOwner === book 数，不改写单据
  let n = 0; const bk = String(book || '');
  (orders || []).forEach(o => { if (o && !o.voided && String(o.stockOwner || '') === bk && String(o.date) >= start && String(o.date) <= end && (!inScope || inScope(o))) n++; });
  (plans || []).forEach(p => { if (!p || p.voided || String(p.stockOwner || '') !== bk || (inScope && !inScope(p))) return; const ms = ctMs(p.createTime); if (ms === null) return; const d = bjDay(ms); if (d >= start && d <= end) n++; });
  return n;
}
function forPeriod(kind, today, start, end, orders, plans, inScope, book) { return judge(kind, today, activity(orders, plans, start, end, inScope, book)); }
module.exports = { judge, activity, forPeriod, textOf, weekdayOf, weekStartOf };
