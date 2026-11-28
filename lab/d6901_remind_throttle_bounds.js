// -*- coding: utf-8 -*-
// 问901 第 6.2／8.6 节验收：主动提醒每天最多 3 条、22:00～07:00 不推——schedule() 边界逐点验（纯函数，不读库不调模型）。
'use strict';
const path = require('path');
const RT = require(path.join(__dirname, '../cloudfunctions/ai/remind_trend.js'));
const RT2 = require(path.join(__dirname, '../cloudfunctions/aitrade/runtime/remind_trend.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const cards = ['G25', 'G23', 'G29', 'G26', 'G24', 'G25', 'G23'].map((id, i) => ({ id, n: i }));
for (const [name, M] of [['ai 正本', RT], ['aitrade 副本', RT2]]) {
  console.log(name);
  for (const h of [22, 23, 0, 3, 6]) { const r = M.schedule(cards, { hour: h, sentToday: 0, max: 3 }); ok(r.cards.length === 0 && r.why === 'QUIET', h + ' 点静默，一条不出（held=' + r.held + '）'); }
  for (const h of [7, 8, 12, 21]) { const r = M.schedule(cards, { hour: h, sentToday: 0, max: 3 }); ok(r.cards.length === 3, h + ' 点可推，且恰 3 条'); }
  ok(M.schedule(cards, { hour: 9, sentToday: 0, max: 99 }).cards.length === 3, '上限配成 99 也只出 3 条');
  ok(M.schedule(cards, { hour: 9, sentToday: 2, max: 3 }).cards.length === 1, '今天已发 2 条，只再出 1 条');
  ok(M.schedule(cards, { hour: 9, sentToday: 3, max: 3 }).cards.length === 0, '今天已发 3 条，不再出');
  ok(M.schedule(cards, { hour: 9, sentToday: 7, max: 3 }).cards.length === 0, '已发超过 3 条，不出');
  const ids = M.schedule(cards, { hour: 9, sentToday: 0, max: 3 }).cards.map(c => c.id).join(',');
  ok(ids === 'G25,G25,G23', '按轻重先办排序（预付紧先于客户负毛利）：' + ids);
}
console.log('d6901：' + (bad ? '有红 ' + bad : '全绿'));
process.exit(bad ? 1 : 0);
