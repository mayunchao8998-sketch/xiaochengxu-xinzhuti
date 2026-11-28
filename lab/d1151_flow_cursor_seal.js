// d1151 · 2026-10-10 F 路（核2「qFlow 翻页」①）：翻页中途封存 / 作废一张，不漏、不重。
//   原来 skip(page*20)：第 1 页取完后第 1 页里有一张被封存（todoSealed，查询直接滤掉），整体往上挪一格，
//   原来第 21 张挪进「第 1 页」的位置，第 2 页从原第 22 张起——第 21 张永远翻不到。
//   作废（voided）不滤，单子还在流水里（带状态行），也不能因此错位。
//   改：createTime+_id 复合游标，前面删增不影响后面从哪接。
// 反证：M1 撤服务端游标条件 → s2、c2 红。
const H = require('./_flowcur');
const { ok, O, U, reset, q, RANGE, listPage, idsOf, dupOf, S, API } = H;

const seal = id => { const o = S.orders.find(x => x._id === id); o.todoSealed = true; };
const voidIt = id => { const o = S.orders.find(x => x._id === id); o.voided = true; };

async function main() {
  const seed = () => { const os = []; for (let i = 0; i < 45; i++) os.push(O(i)); reset([U('a', 'admin')], os); };
  // 第 1 页是 F044..F025；中途封存 F040（第 1 页里）、作废 F039（第 1 页里）、封存 F010（还没翻到）
  const expect = []; for (let i = 44; i >= 0; i--) if (i !== 10) expect.push('F' + H.pad(i));
  // —— 服务端 ——
  seed();
  const p1 = await q('o-a', Object.assign({ cur: null }, RANGE));
  seal('F040'); voidIt('F039'); seal('F010');
  const pages = [p1];
  for (let k = 0; k < 5 && pages[pages.length - 1].ok && pages[pages.length - 1].data && pages[pages.length - 1].data.hasMore; k++) pages.push(await q('o-a', Object.assign({ cur: pages[pages.length - 1].data.next }, RANGE)));
  const ids = idsOf([].concat.apply([], pages.map(p => (p.ok && p.data && p.data.list) || [])));
  const miss = expect.filter(x => ids.indexOf(x) < 0), dup = dupOf(ids);
  ok('s1', p1.ok && p1.data && Array.isArray(p1.data.list), '带 cur 回游标形状（得 ' + (p1.ok ? (Array.isArray(p1.data) ? '数组' : '对象') : p1.msg) + '）');
  ok('s2', ids.length > 0 && !miss.length && !dup.length, '★ 服务端逐页：封存一张后后面一张不丢、不重（缺 ' + (miss.join(',') || '无') + '；重 ' + (dup.join(',') || '无') + '）');
  ok('s3', ids.indexOf('F010') < 0, '还没翻到就封存的 F010 不出（封存口径照旧）');
  // —— 真流水页 ——
  seed();
  const pg = listPage('o-a', 'admin');
  pg.reload(); await pg.settle();
  seal('F040'); voidIt('F039'); seal('F010');
  pg.loadMore(); await pg.settle(); pg.loadMore(); await pg.settle(); pg.loadMore(); await pg.settle();
  const lid = idsOf(pg.data.list), lmiss = expect.filter(x => lid.indexOf(x) < 0), ldup = dupOf(lid);
  ok('c1', pg.data.done === true && !pg.data.error, '流水页翻到底（done=' + pg.data.done + '）');
  ok('c2', !lmiss.length, '★ 流水页：中途封存一张，原第 21 张（F024）照样翻得到（缺 ' + (lmiss.join(',') || '无') + '）');
  ok('c3', !ldup.length && lid.indexOf('F010') < 0, '流水页无重复、F010 不出（重 ' + (ldup.join(',') || '无') + '）');
  const v = pg.data.list.find(x => x._id === 'F039');
  ok('c4', !!v && lid.filter(x => x === 'F039').length === 1, '作废的 F039 还在且只一张（作废不是封存，流水照列）');
}

H.run(__filename, '流水翻页：中途封存 / 作废不漏不重', main, {
  M1: { what: '撤服务端游标条件', want: ['s2', 'c2'], patch: [[API, "if (cur && cur.k === k) { const d = cast(cur.t);", 'if (false) { const d = cast(cur.t);']] }
});
