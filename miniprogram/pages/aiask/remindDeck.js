'use strict';
// 2026-10-16 审查补口 B：问 AI 欢迎区「今天的 3 条」——G10～G14（api qRemind）、G15～G20（ai qRemind）、G22～G29（ai qRemindTrend）三条线合成一组。
// 选法与推送生产者 aitrade/remind_scan.produce 同一顺序，站内站外看到同样的 3 条：
//   ① G15～G20 先按「大小」(MAG) 排、同大小按 keyOf 排，每线截 3 条（= remind_scan.plan）；老板／运维不含 G18（plan 里只给业务经理本人），慢销 G17 并进来
//   ② 拼接顺序＝G15～G20、G10～G14、G22～G29；同内容只留先到的一条（contentOf）
//   ③ 稳定按 mag 从大到小排（G10～G14、G22～G29 的 mag 取 0，同大小保持拼接顺序），取前 3 条
//   ④ 超出的算进「另 N 条在周报」：api 自己的 more ＋ 这里被挤出去的条数
// 下面 MAG／keyOf／contentOf 与 cloudfunctions/aitrade/remind_scan.js 逐字同口径（改一边另一边也改，lab/d2016 对拍）。
const MAX = 3;
const num = v => (Number.isFinite(v) ? v : 0);
const MAG = { G15: x => Math.abs(num(x.totalFen)), G16: x => num(x.excessFen), G17: x => num(x.idleDays), G18: x => num(x.lessFen), G19: x => num(x.overpayFen), G30: x => num(x.magFen), G20: x => (Number.isFinite(x.missFen) ? x.missFen : num(x.restockMilli)) };
const keyOf = x => [x.id, x.spec || '', x.id === 'G16' ? (x.code || (x.grid && x.grid[0] && x.grid[0].v) || '') : x.id === 'G19' ? (x.code || '') : x.id === 'G18' ? (x.planId || '') : x.id === 'G30' ? (String(x.book || '') + '#' + (x.code || '')) : ''].join('|');   // 问774：G30 按账本分，集采、山晋、本部同批号也不撞
const cellsOf = x => (Array.isArray(x.grid) ? x.grid.map(c => c && c.v) : Array.isArray(x.cells) ? x.cells.map(c => c && (c.v !== undefined ? c.v : c.n)) : []);
const contentOf = x => [String(x.id || '').toUpperCase(), x.spec || '', x.title || '', cellsOf(x).join(',')].concat(x.book !== undefined ? [x.book] : []).join('|');   // 问774：只有带账本的条（G30）才并入账本名，其余条的指纹不变

// 服务端 qRemind（ai）→ 本人该看的 G15～G20 线：已按 plan 的口径排好并截 3 条
function rules(rem, role) {
  if (!rem || !Array.isArray(rem.items)) return [];
  const top = role === 'boss' || role === 'admin';
  const list = rem.items.filter(x => x && x.id && !(top && x.id === 'G18')).concat(top && Array.isArray(rem.slow) ? rem.slow.filter(x => x && x.id) : []);
  return list.map(x => ({ x: x, mag: (MAG[x.id] || (() => 0))(x) }))
    .sort((a, b) => b.mag - a.mag || (keyOf(a.x) < keyOf(b.x) ? -1 : 1)).slice(0, MAX).map(e => ({ kind: 'rem', x: e.x, mag: e.mag }));
}
// src：{ rem: ai qRemind 的 data, rm: { items, more }（api qRemind）, rt: [qRemindTrend 的 cards] }；返回 { shown: [{kind,x,mag}], more }
function deck(src, role) {
  src = src || {};
  const g = rules(src.rem, role);
  const a = ((src.rm && src.rm.items) || []).filter(x => x && x.id).map(x => ({ kind: 'rm', x: x, mag: Number.isFinite(x.mag) ? x.mag : 0 }));
  const t = (src.rt || []).filter(x => x && x.id).map(x => ({ kind: 'rt', x: x, mag: Number.isFinite(x.mag) ? x.mag : 0 }));
  const seen = {}, all = [];
  g.concat(a, t).forEach(e => { const c = contentOf(e.x); if (seen[c]) return; seen[c] = true; all.push(e); });
  const sorted = all.map((e, i) => ({ e: e, i: i })).sort((p, q) => q.e.mag - p.e.mag || p.i - q.i).map(o => o.e);
  const apiMore = src.rm && Number(src.rm.more) > 0 ? Number(src.rm.more) : 0;
  return { shown: sorted.slice(0, MAX), more: apiMore + Math.max(0, sorted.length - MAX) };
}
module.exports = { MAX: MAX, MAG: MAG, keyOf: keyOf, contentOf: contentOf, rules: rules, deck: deck };
