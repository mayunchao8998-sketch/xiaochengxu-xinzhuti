// d1152 · 2026-10-10 F 路（核2「qFlow 翻页」②）：整页被权限再核滤光，不当到底。
//   服务端先按 salesOpenid ∈ ownSalesIds 下推查询，回包前逐行再过 ownsSales。两边口径不一致时（真代码里就有：
//   retiredOpenids 存成数字，下推时 map(String) 认得、ownsSales 的 indexOf 认不得），一页 20 张原始单可能全被滤掉。
//   原来客户端拿「回来的行数 < 20」判到底——空页即到底，本人更早的单永远翻不到，还显示「本月暂无单据」。
//   改：服务端 hasMore 按原始查询（多取一张）判；客户端空页且 hasMore 自动接着翻，最多 5 次；超了报「流水没读全」、不置到底，再触底接着读。
// 反证：M1 服务端 hasMore 改按滤后行数 → s1、c1、c2 红；M2 撤自动接着翻 → c1 红；M3 超上限当到底 → c4、c5 红。
const H = require('./_flowcur');
const { ok, O, U, reset, q, RANGE, listPage, idsOf, S, T0, API, LIST } = H;

// 本人 3 张（最早）；退役旧号 70001 的 n 张（较新，下推认、再核不认）；别的业务经理 o-x 的 5 张（最新，不该出）
function seed(n) {
  const os = [];
  for (let i = 0; i < 3; i++) os.push(O(i, { _id: 'OWN' + i, salesOpenid: 'o-s' }));
  for (let i = 0; i < n; i++) os.push(O(10 + i, { _id: 'R' + H.pad(i), salesOpenid: '70001' }));
  for (let i = 0; i < 5; i++) os.push(O(500 + i, { _id: 'X' + i, salesOpenid: 'o-x' }));
  reset([U('s', 'sales', { orgUnit: '贸易分公司', retiredOpenids: [70001] }), U('x', 'sales', { orgUnit: '贸易分公司' })], os);
}
const own = l => idsOf(l).filter(x => /^OWN/.test(x)).sort().join(',');
const leak = l => idsOf(l).filter(x => !/^OWN/.test(x));

async function main() {
  // —— 服务端：第 1 页原始 20 张全被再核滤掉 ——
  seed(30);
  const p1 = await q('o-s', Object.assign({ cur: null }, RANGE));
  ok('s1', p1.ok && p1.data && Array.isArray(p1.data.list) && p1.data.list.length === 0 && p1.data.hasMore === true,
    '★ 整页滤光：list 空、hasMore 仍真（按原始查询）（得 ' + (p1.ok ? JSON.stringify({ n: (p1.data.list || []).length, hasMore: p1.data.hasMore }) : p1.msg) + '）');
  const p2 = p1.ok && p1.data.next ? await q('o-s', Object.assign({ cur: p1.data.next }, RANGE)) : null;
  ok('s2', p2 && p2.ok && own(p2.data.list) === 'OWN0,OWN1,OWN2' && p2.data.hasMore === false && !leak(p2.data.list).length, '接着第 2 页拿到本人 3 张、到底（得 ' + (p2 && p2.ok ? idsOf(p2.data.list).join(',') : '无') + '）');

  // —— 真流水页 · 小例：空 1 页后自动接着翻 ——
  seed(30);
  const a = listPage('o-s', 'sales');
  a.reload(); await a.settle();
  ok('c1', own(a.data.list) === 'OWN0,OWN1,OWN2' && a.data.done === true && !a.data.error,
    '★ 首屏空页自动接着翻，本人 3 张出来、到底（得 ' + (idsOf(a.data.list).join(',') || '空') + '；done=' + a.data.done + '；error=' + (a.data.error || '') + '）');
  ok('c2', a.calls.length === 2 && a.calls.every(c => 'cur' in c), '自动接着翻共 2 次请求、都带游标（得 ' + a.calls.length + ' 次）');
  ok('c3', !leak(a.data.list).length, '别人的单（X*）、再核不认的单（R*）一张不出（漏出 ' + (leak(a.data.list).join(',') || '无') + '）');

  // —— 真流水页 · 上限：连空 6 页（首次 + 自动 5 次）——
  seed(130);
  const b = listPage('o-s', 'sales');
  b.reload(); await b.settle();
  const n1 = b.calls.length;
  ok('c4', b.data.list.length === 0 && b.data.done === false && b.data.error === '流水没读全，上拉接着读' && n1 === 6,
    '★ 超上限：明说没读全、不置到底（done=' + b.data.done + '；error=' + (b.data.error || '空') + '；请求 ' + n1 + ' 次）');
  ok('c4b', !(b.data.done && b.data.list.length > 0) && !!b.data.error, '此时「已加载全部」「本月暂无单据」都不出（两者都要求无 error）');
  b.loadMore(); await b.settle();
  ok('c5', own(b.data.list) === 'OWN0,OWN1,OWN2' && b.data.done === true && !b.data.error && !leak(b.data.list).length,
    '★ 再触底接着读：本人 3 张出来、到底、错清（得 ' + (idsOf(b.data.list).join(',') || '空') + '；done=' + b.data.done + '）');
}

H.run(__filename, '流水翻页：整页被权限滤光不当到底', main, {
  M1: { what: '服务端 hasMore 按滤后行数', want: ['s1', 'c1', 'c2'], patch: [[API,
    'return done({ list: await flowOutAll(me, sc.rows.filter(keep)), hasMore: sc.hasMore, next: sc.next, reach: reach });',
    'const kk = sc.rows.filter(keep); return done({ list: await flowOutAll(me, kk), hasMore: kk.length >= FLOW_PAGE, next: sc.next, reach: reach });']] },
  M2: { what: '撤自动接着翻', want: ['c1'], patch: [[LIST, 'if (!added && res.hasMore && empties < FLOW_EMPTY_MAX) { empties++; return step(); }', '']] },
  M3: { what: '超上限当到底', want: ['c4', 'c5'], patch: [[LIST, 'const short = !added && res.hasMore;', 'const short = false; if (!added && res.hasMore) res.hasMore = false;']] }
});
