// d1153 · 2026-10-10 F 路（核2「qFlow 翻页」④）：返回恢复——翻过两页后去详情、期间进新单 / 封存一张，回来原地重取。
//   原来 refreshKeep 按页码并发重取 0..page-1（skip，期间增删照样错位）；改一次取「从头到上次翻到的游标」：
//   条数、游标照旧，再触底从原处接着读；请求数不涨（原 2 页 = 2 次，现 1 次）。
//   另验：退出「这批单」（_rpExit）翻回原来那几页；冷启动 routeCtx 恢复筛选后从头按游标读全。
// 反证：M1 原地重取不带 until（只取首页）→ r2、r3 红；M2 服务端 until 不设上界（多取过原处）→ r3、r4 红。
const H = require('./_flowcur');
const { ok, O, U, reset, listPage, idsOf, dupOf, S, T0, API, LIST } = H;

const seed = n => { const os = []; for (let i = 0; i < n; i++) os.push(O(i)); reset([U('a', 'admin')], os); };
const expectIds = (n, drop, add) => { const e = add ? add.slice() : []; for (let i = n - 1; i >= 0; i--) if (drop.indexOf('F' + H.pad(i)) < 0) e.push('F' + H.pad(i)); return e; };

async function main() {
  // —— ① 详情返回原地重取 ——
  seed(50);
  const pg = listPage('o-a', 'admin');
  pg.reload(); await pg.settle(); pg.loadMore(); await pg.settle();
  ok('r1', pg.data.list.length === 40 && pg.data.page === 2 && pg._cur && pg._cur.id === 'F010', '前提：翻了 2 页 40 张，游标停在 F010（得 ' + pg.data.list.length + ' 张，游标 ' + (pg._cur && pg._cur.id) + '）');
  S.orders.push(O(900, { _id: 'NEW', createTime: new Date(T0 + 999 * 60000) }));   // 期间新进一张
  S.orders.find(x => x._id === 'F030').todoSealed = true;                           // 期间封存一张
  const before = pg.calls.length;
  pg._lastLoadAt = 0; pg.onShow(); await pg.settle();
  const rc = pg.calls.slice(before);
  ok('r2', rc.length === 1 && rc[0].cur === null && rc[0].until && rc[0].until.id === 'F010', '★ 回来只发 1 次请求、带 until=原游标（得 ' + rc.length + ' 次 ' + JSON.stringify(rc.map(c => ({ cur: c.cur, until: c.until && c.until.id }))) + '）');
  const want1 = expectIds(50, ['F030'], ['NEW']).filter(x => x === 'NEW' || Number(x.slice(1)) >= 10);
  ok('r3', idsOf(pg.data.list).join(',') === want1.join(',') && pg.data.done === false, '★ 条数不缩：新单进来、封存那张去掉、原 40 张其余照旧，仍未到底（得 ' + pg.data.list.length + ' 张，首 ' + idsOf(pg.data.list)[0] + ' 尾 ' + idsOf(pg.data.list).slice(-1)[0] + '）');
  ok('r4', pg._cur && pg._cur.id === 'F010', '游标仍在 F010（得 ' + (pg._cur && pg._cur.id) + '）');
  pg.loadMore(); await pg.settle();
  const all = idsOf(pg.data.list), want2 = expectIds(50, ['F030'], ['NEW']);
  ok('r5', all.join(',') === want2.join(',') && !dupOf(all).length && pg.data.done === true, '★ 再触底从 F009 接着读到底：不重不漏（得 ' + all.length + ' 张，应 ' + want2.length + '；重 ' + (dupOf(all).join(',') || '无') + '）');

  // —— ② 退出「这批单」翻回原来那几页 ——
  seed(70);
  const b = listPage('o-a', 'admin');
  b.reload(); await b.settle(); b.loadMore(); await b.settle(); b.loadMore(); await b.settle();
  b._rpBack = { ym: '2026-10', ymLabel: '2026-10', ymTouched: true, flt: 'all', view: 'flow', page: b.data.page, scrollTop: 0 };
  b._rpIds = ['F001']; b.setData({ flt: 'rp', list: [], days: [], page: 0, done: false });
  b._rpExit('all'); await b.settle(); await b.settle();
  const bl = idsOf(b.data.list);
  ok('e1', b.data.page === 3 && bl.length === 60 && !dupOf(bl).length && bl[0] === 'F069' && bl[59] === 'F010' && b.data.flt === 'all', '退出这批单：翻回 3 页 60 张、不重（得 ' + b.data.page + ' 页 ' + bl.length + ' 张）');

  // —— ③ 冷启动：routeCtx 恢复筛选，从头按游标读全 ——
  seed(50);
  const c = listPage('o-a', 'admin');   // listPage 会重置存储，钥匙在它之后写
  require('../miniprogram/utils/route.js').saveCtx('/pages/list/index', { filter: { flt: 'invoice' } });
  c.onShow(); await c.settle(); await c.settle();
  const cl = idsOf(c.data.list);
  ok('k1', c.data.flt === 'invoice' && cl.length === 50 && !dupOf(cl).length && c.data.done === true && c.calls.length === 3 && c.calls.every(x => 'cur' in x),
    '冷启动恢复「未开票」筛选，接着按游标读完本月 50 张、不重（flt=' + c.data.flt + '，' + cl.length + ' 张，' + c.calls.length + ' 次）');
}

H.run(__filename, '流水翻页：返回原地重取 / 退出这批单 / 冷启动恢复', main, {
  M1: { what: '原地重取不带 until', want: ['r2', 'r3'], patch: [[LIST, "call('qFlow', Object.assign({ start: start, end: end, cur: c, until: until,", "call('qFlow', Object.assign({ start: start, end: end, cur: c, until: null,"]] },
  M2: { what: '服务端 until 不设上界', want: ['r3', 'r4'], patch: [[API, "if (until && until.k === k) { const u = cast(until.t);", 'if (false) { const u = cast(until.t);']] }
});
