// d1211 · 2026-10-10 F 路（Codex 0003 F-3）：返回列表页原地重取不再限 3 页 / 60 条。
//   原来 refreshKeep 翻过 3 页就整页 reload 回第一页；前 3 页也最多取 60 条（期间进新单，原窗口就取不全）。
//   改：带 until 按游标分次接着取，直到上次翻到的那张；安全上限 200 条（10 页）/ 4 次请求。
//   上限到了没取到原处：只放已取到的准确前缀，游标停在最后一张，滚到这张（#keepcut）、出「没读全」短状态，上拉从这里接着读，不回第一页。
//   一次请求失败（弱网）：原列表、原游标、页数都不动，出加载失败状态；下次回来再取。
// 场景：4 页返回、10 页返回、期间新插入超过原窗口、尾页删单（封存 / 真删游标那张）、弱网一页失败后恢复。
// 反证：M1 前端不认 reach（当一次就到）→ a1、b1、c1 红；M2 服务端 reach 恒真 → a1、b1 红；
//       M3 失败就 reload 回第一页 → w1 红；M4 截断不留定位（不出 keepcut、不滚）→ c2 红。
const H = require('./_flowcur');
const { ok, O, U, reset, listPage, idsOf, dupOf, S, T0, API, LIST } = H;

const scrolls = [];
require('./mpload');
globalThis.wx.pageScrollTo = o => { scrolls.push(o && o.selector); };
const seed = n => { const os = []; for (let i = 0; i < n; i++) os.push(O(i)); reset([U('a', 'admin')], os); };
const desc = n => { const e = []; for (let i = n - 1; i >= 0; i--) e.push('F' + H.pad(i)); return e; };
async function open(pages, hook) {
  const pg = listPage('o-a', 'admin', hook);
  pg.reload(); await pg.settle();
  for (let i = 1; i < pages; i++) { pg.loadMore(); await pg.settle(); }
  return pg;
}
async function back(pg) { const b = pg.calls.length; pg._lastLoadAt = 0; pg.onShow(); await pg.settle(); await pg.settle(); return pg.calls.slice(b); }
const drain = async pg => { for (let i = 0; i < 40 && !pg.data.done; i++) { pg.loadMore(); await pg.settle(); } };

async function main() {
  // —— ① 4 页返回：取回原 80 张、页数游标照旧 ——
  seed(100);
  const a = await open(4);
  const aCur = a._cur && a._cur.id;
  ok('a0', a.data.list.length === 80 && aCur === 'F020', '前提：翻了 4 页 80 张，游标 F020（得 ' + a.data.list.length + '，' + aCur + '）');
  const ac = await back(a);
  const al = idsOf(a.data.list);
  ok('a1', al.join(',') === desc(100).slice(0, 80).join(',') && a.data.page === 4 && a._cur.id === 'F020' && !a.data.error && a.data.done === false,
    '★ 4 页返回：原 80 张原样、第 4 页、游标仍 F020、没回第一页（得 ' + al.length + ' 张，第 ' + a.data.page + ' 页，' + ac.length + ' 次请求，error=' + (a.data.error || '无') + '）');
  ok('a2', ac.length === 2 && ac.every(c => c.until && c.until.id === 'F020') && ac[0].cur === null && ac[1].cur && ac[1].cur.id === 'F040',
    '分 2 次：首次 cur=null、次次从 F040 接着，都带 until（得 ' + JSON.stringify(ac.map(c => [c.cur && c.cur.id, c.lim])) + '）');
  await drain(a);
  ok('a3', idsOf(a.data.list).join(',') === desc(100).join(','), '再上拉读到底 100 张不重不漏（得 ' + a.data.list.length + '）');

  // —— ② 10 页返回：正好上限 200 张，全取回 ——
  seed(250);
  const b = await open(10);
  ok('b0', b.data.list.length === 200 && b._cur.id === 'F050', '前提：翻了 10 页 200 张，游标 F050');
  const bc = await back(b);
  const bl = idsOf(b.data.list);
  ok('b1', bl.join(',') === desc(250).slice(0, 200).join(',') && b.data.page === 10 && b._cur.id === 'F050' && !b.data.error,
    '★ 10 页返回：200 张原样、第 10 页、游标 F050（得 ' + bl.length + ' 张，' + bc.length + ' 次，lim ' + bc.map(c => c.lim).join('/') + '）');
  ok('b2', bc.length === 4 && bc.map(c => c.lim).join('/') === '60/60/60/20', '请求 4 次、每次只要还差的条数 60/60/60/20');

  // —— ③ 期间新插入超过原窗口：10 页 + 新进 30 张 → 230 > 200，截在 200，留定位 ——
  seed(250);
  const c = await open(10);
  for (let i = 0; i < 30; i++) S.orders.push(O(500 + i, { _id: 'N' + H.pad(i), createTime: new Date(T0 + (1000 + i) * 60000) }));
  scrolls.length = 0;
  await back(c);
  const cl = idsOf(c.data.list);
  const want = []; for (let i = 29; i >= 0; i--) want.push('N' + H.pad(i));
  const wantAll = want.concat(desc(250));
  ok('c1', cl.join(',') === wantAll.slice(0, 200).join(',') && c._cur.id === cl[199] && c.data.done === false && c.data.page === 10,
    '★ 新进 30 张超窗口：只放准确前缀 200 张（30 新 + 原 170）、游标停在第 200 张、未到底（得 ' + cl.length + ' 张，游标 ' + (c._cur && c._cur.id) + '）');
  ok('c2', c.data.error === '流水没读全，上拉接着读' && c.data.keepCutId === cl[199] && scrolls.indexOf('#keepcut') >= 0,
    '★ 截断有可见状态、滚到最后一张（error=' + (c.data.error || '无') + '，keepCutId=' + (c.data.keepCutId || '无') + '，滚 ' + JSON.stringify(scrolls) + '）');
  await drain(c);
  const call = idsOf(c.data.list);
  ok('c3', call.join(',') === wantAll.join(',') && !dupOf(call).length, '上拉从截断处接着读到底 280 张不重不漏（得 ' + call.length + '，重 ' + (dupOf(call).join(',') || '无') + '）');
  // 4 页 + 新进 50 张（130 < 200）：全取回，不截
  seed(100);
  const c4 = await open(4);
  for (let i = 0; i < 50; i++) S.orders.push(O(500 + i, { _id: 'N' + H.pad(i), createTime: new Date(T0 + (1000 + i) * 60000) }));
  await back(c4);
  ok('c4', c4.data.list.length === 130 && c4._cur.id === 'F020' && !c4.data.error && idsOf(c4.data.list)[129] === 'F020',
    '4 页 + 新进 50 张：130 张全取回到原处 F020、不截（得 ' + c4.data.list.length + '，' + (c4._cur && c4._cur.id) + '）');

  // —— ④ 尾页删单：游标那张（窗口最后一张）被封存 / 真删 ——
  for (const how of ['seal', 'gone']) {
    seed(120);
    const d = await open(5);
    const cur = d._cur.id;   // 第 5 页末 F020
    if (how === 'seal') S.orders.find(x => x._id === cur).todoSealed = true; else S.orders = S.orders.filter(x => x._id !== cur);
    S.orders = S.orders.filter(x => x._id !== 'F090');   // 窗口中间再真删一张
    await back(d);
    const dl = idsOf(d.data.list);
    const w = desc(120).filter(x => x !== cur && x !== 'F090');
    const upto = w.filter(x => Number(x.slice(1)) > Number(cur.slice(1)));
    ok('d1' + how, cur === 'F020' && dl.join(',') === upto.join(',') && !d.data.error && d.data.done === false && d._cur.id === 'F021',
      '★ 尾页删单（' + (how === 'seal' ? '封存' : '真删') + '游标那张 ' + cur + ' + 中间真删 F090）：取回原处之前全部 ' + upto.length + ' 张、游标落在原处前一张 F021（接着读等价）、不报错（得 ' + dl.length + '，游标 ' + (d._cur && d._cur.id) + '）');
    await drain(d);
    const dall = idsOf(d.data.list);
    ok('d2' + how, dall.join(',') === w.join(',') && !dupOf(dall).length, '接着读到底 ' + w.length + ' 张不重不漏（得 ' + dall.length + '）');
  }

  // —— ⑤ 弱网：回来时第 2 次请求失败 → 原样不动、不回第一页；下次回来恢复 ——
  seed(150);
  let failNext = false, n = 0;
  const e = await open(5, async (act, dd) => { if (act === 'qFlow' && failNext && dd && dd.until && ++n === 2) throw new Error('网络超时'); });
  const before = idsOf(e.data.list).join(','), bcur = e._cur.id;
  failNext = true;
  await back(e);
  ok('w1', idsOf(e.data.list).join(',') === before && e._cur.id === bcur && e.data.page === 5 && /^加载失败/.test(e.data.error || '') && e.data.loading === false,
    '★ 弱网第 2 次失败：原 100 张、游标 ' + bcur + '、第 5 页都不动，出加载失败（得 ' + e.data.list.length + ' 张，游标 ' + e._cur.id + '，第 ' + e.data.page + ' 页，' + (e.data.error || '无') + '）');
  failNext = false;
  S.orders.push(O(900, { _id: 'NEW', createTime: new Date(T0 + 2000 * 60000) }));
  await back(e);
  ok('w2', e.data.list.length === 101 && idsOf(e.data.list)[0] === 'NEW' && e._cur.id === bcur && !e.data.error,
    '网好了再回来：101 张（含新进）取到原处 ' + bcur + '、状态清掉（得 ' + e.data.list.length + '，' + (e.data.error || '无') + '）');
}

H.run(__filename, '流水返回原地重取：4/10 页、新插入超窗口、尾页删单、弱网', main, {
  M1: { what: '前端不认 reach', want: ['a1', 'b1', 'c1'], patch: [[LIST, 'const reach = res.reach !== false;', 'const reach = true;']] },
  M2: { what: '服务端 reach 恒真', want: ['a1', 'b1'], patch: [[API, 'const reach = !until || !sc.hasMore;', 'const reach = true;']] },
  M3: { what: '失败就回第一页', want: ['w1'], patch: [[LIST, "console.error('原地重取流水失败', err);", 'this.reload(cb); return;']] },
  M4: { what: '截断不留定位', want: ['c2'], patch: [[LIST, "keepCutId: cut && acc.length ? acc[acc.length - 1]._id : ''", "keepCutId: ''"]] }
});
