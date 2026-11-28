// d1150 · 2026-10-10 F 路（核2「qFlow 翻页」①）：翻页中途进新单，不重、不漏。
//   原来 createTime 倒序 + _id 正序 + skip(page*20)：第 1 页取完后新进一张（录入更晚，排最前），整体往下挪一格，
//   第 2 页头一张就是第 1 页尾一张——客户端照单 concat，列表里同一张出现两次。
//   改：createTime+_id 复合游标（cur → { list, hasMore, next }），客户端 concat 前按 _id 去重兜底。
//   含同一录入时刻的 5 张、第 1 页正好断在这 5 张中间（验 _id 决胜不跳不重）、中途补进一张录入更早的（该出在后面的页里，出且只出一次）。
// 反证：M1 撤服务端游标条件（cur 不起作用）→ s2、s3、c3 红；M2 撤客户端去重 → c5 红（服务端回重叠页时）。
const H = require('./_flowcur');
const { ok, O, U, reset, q, RANGE, listPage, idsOf, dupOf, S, T0, API, LIST } = H;

async function main() {
  const seed = () => { const os = []; for (let i = 0; i < 45; i++) os.push(O(i, i >= 23 && i < 28 ? { createTime: new Date(T0 + 25 * 60000) } : {})); reset([U('a', 'admin')], os); };
  // —— 服务端：逐页按游标取 ——
  seed();
  const p1 = await q('o-a', Object.assign({ cur: null }, RANGE));
  ok('s1', p1.ok && p1.data && Array.isArray(p1.data.list) && p1.data.list.length === 20 && p1.data.hasMore === true && p1.data.next && p1.data.next.id,
    '带 cur 回 { list, hasMore, next }，第 1 页 20 张、hasMore 真（得 ' + (p1.ok ? JSON.stringify(Array.isArray(p1.data) ? '数组' + p1.data.length : { n: (p1.data.list || []).length, hasMore: p1.data.hasMore, next: p1.data.next }) : p1.msg) + '）');
  S.orders.push(O(900, { _id: 'NEW', createTime: new Date(T0 + 999 * 60000) }));    // 中途新进一张（最新）
  S.orders.push(O(901, { _id: 'BACK', createTime: new Date(T0 + 3 * 60000 + 30000) }));   // 中途补进一张录入更早的（排在第 3 页里）
  const pages = [p1];
  for (let k = 0; k < 5 && pages[pages.length - 1].ok && pages[pages.length - 1].data && pages[pages.length - 1].data.hasMore; k++) pages.push(await q('o-a', Object.assign({ cur: pages[pages.length - 1].data.next }, RANGE)));
  const all = [].concat.apply([], pages.map(p => (p.ok && p.data && p.data.list) || []));
  const ids = idsOf(all), dup = dupOf(ids);
  const miss = [];
  for (let i = 0; i < 45; i++) if (ids.indexOf('F' + H.pad(i)) < 0) miss.push('F' + H.pad(i));
  ok('s2', ids.length > 0 && !dup.length, '★ 服务端逐页拼起来没有重复（重复 ' + (dup.join(',') || '无') + '）');
  ok('s3', ids.length > 0 && !miss.length && ids.indexOf('BACK') >= 0, '★ 原有 45 张全在、中途补进的录入更早那张也在（缺 ' + (miss.join(',') || '无') + (ids.indexOf('BACK') < 0 ? '，BACK' : '') + '）');
  ok('s4', ids.indexOf('NEW') < 0 && pages.length === 3 && pages[2].data && pages[2].data.hasMore === false, '新进的那张在游标之前不混进后页（刷新时出）；第 3 页 hasMore 假（共 ' + pages.length + ' 页）');

  // —— 真流水页：第 1 页后进新单，再触底两次 ——
  seed();
  const pg = listPage('o-a', 'admin');
  pg.reload(); await pg.settle();
  ok('c1', pg.data.list.length === 20 && !pg.data.done, '流水页首屏 20 张、未到底（得 ' + pg.data.list.length + '）');
  S.orders.push(O(900, { _id: 'NEW', createTime: new Date(T0 + 999 * 60000) }));
  S.orders.push(O(901, { _id: 'BACK', createTime: new Date(T0 + 3 * 60000 + 30000) }));
  pg.loadMore(); await pg.settle(); pg.loadMore(); await pg.settle(); pg.loadMore(); await pg.settle();
  const lid = idsOf(pg.data.list), ldup = dupOf(lid), lmiss = [];
  for (let i = 0; i < 45; i++) if (lid.indexOf('F' + H.pad(i)) < 0) lmiss.push('F' + H.pad(i));
  ok('c2', !ldup.length, '★ 流水页列表无重复（重复 ' + (ldup.join(',') || '无') + '）');
  ok('c3', !lmiss.length && lid.indexOf('BACK') >= 0, '★ 流水页 45 张 + 补进那张都在（缺 ' + (lmiss.join(',') || '无') + '）');
  ok('c4', pg.data.done === true && !pg.data.error, '到底由服务端 hasMore 定：done 真、无错（done=' + pg.data.done + ' error=' + (pg.data.error || '') + '）');

  // —— 客户端去重兜底：服务端回了与上一页重叠的一张 ——
  const { mkPage } = require('./mpload');
  globalThis.wx._store = { user_role: 'admin' };
  const P = [{ list: [{ _id: 'A1', mode: 'out', date: '2026-10-05' }, { _id: 'A2', mode: 'out', date: '2026-10-05' }], hasMore: true, next: { t: 2, id: 'A2' } },
    { list: [{ _id: 'A2', mode: 'out', date: '2026-10-05' }, { _id: 'A3', mode: 'out', date: '2026-10-05' }], hasMore: false, next: { t: 1, id: 'A3' } }];
  let n = 0;
  const pm = mkPage('pages/list/index.js', { call: async a => (a === 'qFlow' ? P[Math.min(n++, 1)] : []) });
  pm.onLoad(); pm.setData({ ym: '2026-10', ymLabel: '2026-10', ymTouched: true, view: 'flow' });
  pm.reload(); for (let i = 0; i < 50; i++) await H.tick(); pm.loadMore(); for (let i = 0; i < 50; i++) await H.tick();
  ok('c5', idsOf(pm.data.list).join(',') === 'A1,A2,A3', '★ 客户端 concat 前按 _id 去重（得 ' + idsOf(pm.data.list).join(',') + '）');
}

H.run(__filename, '流水翻页：中途进新单不重不漏', main, {
  M1: { what: '撤服务端游标条件', want: ['s2', 's3', 'c3'], patch: [[API, "if (cur && cur.k === k) { const d = cast(cur.t);", 'if (false) { const d = cast(cur.t);']] },
  M2: { what: '撤客户端去重', want: ['c5'], patch: [[LIST, 'const allList = uniqById(this.data.list, res.list.map(fmt));', 'const allList = this.data.list.concat(res.list.map(fmt));']] }
});
