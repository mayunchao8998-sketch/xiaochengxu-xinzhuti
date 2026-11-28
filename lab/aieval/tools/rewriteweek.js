// -*- coding: utf-8 -*-
// 问088 L244：每周把「自查重写 / 重写仍不过、保留原答」的稿子汇成一页给运维看。只读、离线，不自动写任何库、不进线上。
//   输入：审计记录数组的 JSON 文件，每条 { at, role, q, calls:[{selfcheck:true,…}], selfcheck:[未通过项] }
//   判定：calls 里有 selfcheck:true 的算「发起过重写」；记录末尾 selfcheck 仍非空算「重写后仍不过、保留原答」。
//   命令行：node aieval/tools/rewriteweek.js <审计记录.json>
'use strict';
const fs = require('fs');
function weekly(records) {
  const rows = (Array.isArray(records) ? records : []).filter(r => r && Array.isArray(r.calls) && r.calls.some(c => c && c.selfcheck));
  const kept = rows.filter(r => Array.isArray(r.selfcheck) && r.selfcheck.length);
  const items = {};
  kept.forEach(r => r.selfcheck.forEach(k => { items[k] = (items[k] || 0) + 1; }));
  const top = Object.keys(items).sort((a, b) => items[b] - items[a] || (a < b ? -1 : 1)).map(k => ({ item: k, n: items[k] }));
  return { total: records && records.length || 0, rewrote: rows.length, kept: kept.length, top, samples: kept.slice(0, 5).map(r => ({ role: r.role, q: String(r.q || '').slice(0, 40) })) };
}
const line = w => '自查重写周报：共 ' + w.total + ' 条，发起重写 ' + w.rewrote + ' 条，重写后仍不过 ' + w.kept + ' 条' + (w.top.length ? '；未过项：' + w.top.map(t => t.item + '×' + t.n).join('、') : '');
module.exports = { weekly, line };
if (require.main === module) {
  const f = process.argv[2]; if (!f) { console.log('用法：node aieval/tools/rewriteweek.js <审计记录.json>'); process.exit(2); }
  console.log(line(weekly(JSON.parse(fs.readFileSync(f, 'utf8')))));
}
