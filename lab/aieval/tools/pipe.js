// -*- coding: utf-8 -*-
// 问088 L209：混元 429、超时算「管道问题」（row.pipe），再按早、中、晚三档分开统计，看是不是某个时段限流。
//   时段按北京时间：早 05～12 点，中 12～18 点，晚 18 点到次日 05 点。
'use strict';
const BUCKETS = ['早', '中', '晚'];
function bucketOf(ms) { const h = new Date(ms + 8 * 3600000).getUTCHours(); return h >= 5 && h < 12 ? '早' : h >= 12 && h < 18 ? '中' : '晚'; }
function summarize(rows) {
  const out = {}; BUCKETS.forEach(b => { out[b] = { n: 0, pipe: 0 }; });
  rows.forEach(r => { if (typeof r.at !== 'number') return; const o = out[bucketOf(r.at)]; o.n++; if (r.pipe) o.pipe++; });
  return out;
}
function line(s) {
  const used = BUCKETS.filter(b => s[b].n > 0);
  if (!used.length) return '管道问题按时段：无时间戳';
  return '管道问题按时段（北京时间）：' + used.map(b => b + ' ' + s[b].pipe + '/' + s[b].n).join('，') + (used.every(b => s[b].pipe === 0) ? '，全部为零' : '');
}
module.exports = { BUCKETS, bucketOf, summarize, line };
