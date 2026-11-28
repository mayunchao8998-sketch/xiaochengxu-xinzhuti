// d786 · 2026-10-05 E14 返修第 6 项（Codex 0002 信第一节；用户 10-05「具体事项直达、返回恢复」）——审批申请通知直达、返回恢复，分三节
// 甲 直达：挂单的申请进那张单的详情（单摆上屏才回执）；没挂单的落审批页按申请 _id 高亮（摆上屏才回执）
// 乙 失效：已不在待审批的明说「这条申请已不在待审批」，不当成办完；审批页列表里已找不到那一条的同样明说、不回执
// 丙 返回恢复：本页被页签切换收掉后重进，原分类、原条数、原位置恢复；还在栈里就地重取，原分类、原条数不变
// 通知页、详情页、审批页用同一份 utils（mpload handlers.cache）
const path = require('path'), fs = require('fs'), vm = require('vm'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { setClock } = require('./fixclock');
setClock('2026-10-05T04:00:00Z');
const { mkPage } = require('./mpload');
const { load, S, as } = require('./load');
const stub = require('wx-server-sdk');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0;
const sec = {};
const ok = (s, c, m) => { n++; sec[s] = sec[s] || [0, 0]; sec[s][0]++; if (!c) { sec[s][1]++; bad++; } console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 16; i++) await tick(); };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function loadNotify() {
  const file = path.join(ROOT, 'cloudfunctions/api/index.js');
  const src = fs.readFileSync(file, 'utf8') + '\n;module.exports.__T = { notify: notify };\n';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports.__T;
}
const qs = url => { const o = {}; if (!url || String(url).indexOf('?') < 0) return o; String(url || '').split('?')[1].split('&').forEach(kv => { const [k, v] = kv.split('='); o[k] = decodeURIComponent(v || ''); }); return o; };

(async () => {
  console.log('\n【d786】E14 返修第 6 项：审批申请通知直达、失效明说、返回恢复');
  const api = load('cloudfunctions/api/index.js');
  const T = loadNotify();
  const ME = U('b', 'boss');
  async function seed(reqs, extra) {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.__missing = []; S.users = [ME, U('s', 'sales')];
    S.plans = []; S.oplogs = []; S.counters = []; S.reqResults = [];
    S.orders = [{ _id: 'O1', code: 'FAKE_O1', mode: 'out', status: 'normal', salesOpenid: 'o-s', orgUnit: '', items: [], totalWeight: 1 }];
    S.requests = reqs.map(r => Object.assign({ _openid: 'o-s', orgUnit: '', applicant: 'FAKE_人s', createTime: 1791172800000, signers: [] }, r));
    S.notices = [];
    for (const r of reqs) await T.notify({ t: 'request', id: r._id, round: 'FAKE_1' }, [{ openid: 'o-b' }], { result: '待审批', title: 'FAKE_申请' + r._id + '待审批' });
    S.notices.forEach((x, i) => { x.createdAt = 1791172800000 - i * 1000; });
    if (extra) await extra();
  }
  function env() {
    global.wx._store = {}; global.wx.setStorageSync('user_role', 'boss');
    global.getCurrentPages = () => [];
    const e = { calls: [], navs: [], tabs: [], toasts: [], scrolls: [], cache: {} };
    global.wx.showToast = o => e.toasts.push(o.title);
    global.wx.navigateTo = o => { e.navs.push(o.url); if (o.success) o.success(); };
    global.wx.switchTab = o => { e.tabs.push(o.url); if (o.success) o.success(); };
    global.wx.reLaunch = o => { e.tabs.push('reLaunch:' + o.url); if (o.success) o.success(); };
    global.wx.pageScrollTo = o => e.scrolls.push(o.scrollTop !== undefined ? o.scrollTop : o.selector);
    e.call = async (a, d) => {
      e.calls.push([a, d]);
      if (a === 'qOrderDoc') return { order: { _id: d.id, code: 'FAKE_O1', mode: 'out', items: [], acts: [], st: { code: 'normal', label: '正常' }, logs: [], wbTrucks: [], wbMissing: [], wbBills: [], carTrucks: [], carMedia: {} } };
      as('o-b'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r || !r.ok) throw new Error((r && r.msg) || 'x'); return r.data;
    };
    e.page = rel => mkPage(rel, { call: e.call, me: ME, fetchMe: async () => ME, cache: e.cache });
    e.marks = () => e.calls.filter(c => c[0] === 'markNoticeRead');
    return e;
  }
  const readAt = id => (S.notices.find(x => x.bizId === id) || {}).readAt || 0;
  const rowOf = (pg, id) => pg.data.list.findIndex(x => x.bizId === id);

  const guard = async (sname, f) => { try { await f(); } catch (err) { ok(sname, false, sname + ' 节跑到一半抛错（' + (err && err.message) + '），后面的本节断言没跑到'); } };
  let e, np, dp, ap;
  await guard('甲', async () => {
  console.log('\n甲 直达那一条');
  await seed([{ _id: 'R1', code: 'FAKE_R1', type: 'void', status: 'pending', orderId: 'O1' }]);
  e = env();
  np = e.page('pages/notices/index.js'); np.onLoad({}); await settle();
  np.open({ currentTarget: { dataset: { i: rowOf(np, 'R1') } } }); await settle();
  ok('甲', e.navs.length === 1 && /^\/pages\/detail\/index\?id=O1&from=notice$/.test(e.navs[0]) && e.tabs.length === 0, '★ 786-1 挂单的申请：直达那张单的详情（' + (e.navs[0] || e.tabs[0] || '没跳') + '），不落列表顶部');
  ok('甲', e.marks().length === 0 && readAt('R1') === 0, '786-2 跳过去时还没标已读');
  dp = e.page('pages/detail/index.js'); dp.onLoad(qs(e.navs[0])); dp.onShow(); await settle();
  ok('甲', dp.data.o && e.marks().length === 1 && readAt('R1') > 0, '★ 786-3 那张单摆上屏（详情里就是这条申请的批准 / 驳回）才回执：标已读 1 次，库里已读');
  np.onShow(); await settle();
  ok('甲', np.data.list[rowOf(np, 'R1')].read === true, '786-4 回通知页：这一行红点灭');

  await seed([{ _id: 'R2', code: '', type: 'profile', status: 'pending' }, { _id: 'R5', code: '', type: 'profile', status: 'pending' }]);
  e = env();
  np = e.page('pages/notices/index.js'); np.onLoad({}); await settle();
  np.open({ currentTarget: { dataset: { i: rowOf(np, 'R2') } } }); await settle();
  ok('甲', e.navs.length === 1 && e.navs[0] === '/pages/approve/index' && e.tabs.length === 0, '★ 786-5 没挂单的（资料修改）：压栈进审批页（' + (e.navs.concat(e.tabs).join('、') || '没跳') + '），不落领导第一个页签（计划审批）');
  ok('甲', e.marks().length === 0 && readAt('R2') === 0, '786-6 落审批页前不标已读');
  ap = e.page('pages/approve/index.js'); ap.onLoad({}); ap.onShow(); await settle();
  const fr = (ap.data.reqs || []).find(r => r._id === 'R2') || {};
  const lit = (ap.data.reqs || []).filter(it => ap.data.focusId ? ap.data.focusId === it._id : ap.data.focusCode === it.code).map(it => it._id);
  ok('甲', (ap.data.reqs || []).length === 2 && lit.join() === 'R2' && e.scrolls.indexOf('.todofocus-wrap') >= 0, '★ 786-7 审批页按申请 _id 认出那一条、只亮它一张并滚过去（同一人两条资料修改显示名相同；亮的：' + (lit.join('、') || '无') + '）');
  ok('甲', /focusId \? focusId === item\._id : focusCode === item\.code/.test(fs.readFileSync(path.join(ROOT, 'miniprogram/pages/approve/index.wxml'), 'utf8')), '786-7b 审批页高亮条件与上面同一判法（按 _id 认到的按 _id 亮）');
  ok('甲', e.marks().length === 1 && JSON.stringify(e.marks()[0][1].ids) === JSON.stringify([S.notices.find(x => x.bizId === 'R2')._id]) && readAt('R2') > 0 && readAt('R5') === 0, '786-8 那一条摆上屏才回执：只标 R2，R5 不动');

  });
  await guard('乙', async () => {
  console.log('\n乙 失效明说');
  await seed([{ _id: 'R3', code: 'FAKE_R3', type: 'profile', status: 'approved' }]);
  e = env();
  np = e.page('pages/notices/index.js'); np.onLoad({}); await settle();
  np.open({ currentTarget: { dataset: { i: 0 } } }); await settle();
  ok('乙', e.toasts.indexOf('这条申请已不在待审批') >= 0, '★ 786-9 已批过的申请：明说「这条申请已不在待审批」（toast：' + (e.toasts.join('、') || '无') + '），不当成办完');
  ok('乙', np.data.list[0].st !== '已办' && !/已办/.test(JSON.stringify(np.data)), '786-10 页面上不出「已办」');
  await seed([{ _id: 'R4', code: 'FAKE_R4', type: 'void', status: 'approved', orderId: 'O1' }]);
  e = env();
  np = e.page('pages/notices/index.js'); np.onLoad({}); await settle();
  np.open({ currentTarget: { dataset: { i: 0 } } }); await settle();
  ok('乙', e.toasts.indexOf('这条申请已不在待审批') >= 0 && /id=O1/.test(e.navs[0] || ''), '786-11 已批、挂单的：明说之后仍直达那张单（看结果）');
  // 点的时候还在待审批，落到审批页之前被别人批了
  await seed([{ _id: 'R6', code: '', type: 'profile', status: 'pending' }]);
  e = env();
  np = e.page('pages/notices/index.js'); np.onLoad({}); await settle();
  np.open({ currentTarget: { dataset: { i: 0 } } }); await settle();
  S.requests[0].status = 'approved';
  ap = e.page('pages/approve/index.js'); ap.onLoad({}); ap.onShow(); await settle();
  ok('乙', e.toasts.indexOf('这条申请已不在待审批') >= 0 && e.marks().length === 0 && readAt('R6') === 0, '★ 786-12 落审批页时那一条已被别人批走：明说「这条申请已不在待审批」，不回执、不标已读');

  });
  await guard('丙', async () => {
  console.log('\n丙 返回恢复');
  const many = Array.from({ length: 26 }, (_, i) => ({ _id: 'Q' + String(i).padStart(2, '0'), code: '', type: 'profile', status: 'pending' }));
  await seed(many);
  S.notices.slice(0, 3).forEach(x => { x.readAt = 1; });   // 三条已读，只看未读剩 23
  e = env();
  np = e.page('pages/notices/index.js'); np.onLoad({}); await settle();
  np.pick({ currentTarget: { dataset: { v: 'unread' } } }); await settle();
  np.loadMore(); await settle();
  const n0 = np.data.list.length;
  np.onPageScroll({ scrollTop: 480 });
  const tgt = np.data.list[21];
  np.open({ currentTarget: { dataset: { i: 21 } } }); await settle();
  const saved = (global.wx.getStorageSync('routeCtx') || {})['/pages/notices/index'] || {};
  ok('丙', n0 === 23 && saved.filter && saved.filter.only === 'unread' && saved.filter.n === 23 && saved.scrollTop === 480, '786-13 离开时记下原分类（只看未读）、原条数（23）、原位置（480）');
  // 通知页被收掉（切页签 switchTab / reLaunch 重建，如业务经理的申请父页「我的」是页签）后再进是新实例
  e.scrolls.length = 0;
  const np2 = e.page('pages/notices/index.js'); np2.onLoad({}); await settle(); await new Promise(r => setTimeout(r, 80));
  ok('丙', np2.data.only === 'unread' && np2.data.list.length >= 23 && np2.data.list.some(x => x.id === tgt.id) && e.scrolls.indexOf(480) >= 0, '★ 786-14 通知页被收掉（切页签 / 重建）后重进：原分类「只看未读」、原条数 ' + np2.data.list.length + '、回到原位置（滚动 ' + e.scrolls.join('/') + '）');
  const np3 = e.page('pages/notices/index.js'); np3.onLoad({}); await settle();
  ok('丙', np3.data.only === '' && np3.data.list.length === 20, '786-15 钥匙一次性：再进一次就是默认（全部、首页 20 条）');
  // 还在栈里：就地重取，不回顶部、不丢分类
  np.onShow(); await settle();
  ok('丙', np.data.only === 'unread' && np.data.list.length === 23, '786-16 通知页还在栈里返回：就地重取，原分类、原条数不变（' + np.data.list.length + '）');

  });
  await guard('丁', async () => {
  console.log('\n丁 审批页已在栈里（10-05 审核定）：不再压一层，栈深、实例都不变，按 _id 高亮照旧');
  // 页面栈：每项挂真页面实例的 route / relocate / data，等同 getCurrentPages() 拿到的实例；navigateBack 按 delta 退栈并回调 success
  const mkStack = (e, items) => {
    let uid = 0; const st = items.map(([route, pg]) => ({ route: route, uid: ++uid, relocate: pg && pg.relocate ? () => pg.relocate() : undefined, get data() { return pg ? pg.data : {}; } }));
    global.getCurrentPages = () => st.slice();
    e.backs = [];
    global.wx.navigateBack = o => { const d = (o && o.delta) || 1; e.backs.push(d); st.splice(st.length - d, d); if (o && o.success) o.success(); };
    return st;
  };
  const litOf = pg => (pg.data.reqs || []).filter(it => pg.data.focusId ? pg.data.focusId === it._id : pg.data.focusCode === it.code).map(it => it._id);
  for (const where of ['below', 'top']) {
    await seed([{ _id: 'R2', code: '', type: 'profile', status: 'pending' }, { _id: 'R5', code: '', type: 'profile', status: 'pending' }]);
    e = env();
    ap = e.page('pages/approve/index.js'); ap.onLoad({}); ap.onShow(); await settle();
    np = e.page('pages/notices/index.js'); np.onLoad({}); await settle();
    const st = mkStack(e, where === 'below' ? [['pages/mine/index'], ['pages/approve/index', ap], ['pages/notices/index', np]] : [['pages/mine/index'], ['pages/notices/index', np], ['pages/approve/index', ap]]);
    const u0 = st.map(x => x.uid);
    np.open({ currentTarget: { dataset: { i: rowOf(np, 'R2') } } }); await settle();
    if (where === 'below') { ap.onShow(); await settle(); }
    const u1 = getCurrentPages().map(x => x.uid), lit = litOf(ap);
    if (where === 'below')
      ok('丁', JSON.stringify(u1) === JSON.stringify(u0.slice(0, 2)) && JSON.stringify(e.backs) === '[1]' && !e.navs.length && !e.tabs.length && lit.join() === 'R2' && e.marks().length === 1,
        '★ 786-17 审批页在栈下：退回那一层（navigateBack ' + JSON.stringify(e.backs) + '，栈深 ' + u1.length + '、审批页仍是原实例），不再压栈；原实例只亮 R2、摆上屏才回执 1 次（亮：' + (lit.join('、') || '无') + '）');
    else
      ok('丁', JSON.stringify(u1) === JSON.stringify(u0) && !e.backs.length && !e.navs.length && !e.tabs.length && lit.join() === 'R2' && e.marks().length === 1,
        '★ 786-18 审批页在栈顶：不导航（栈深 ' + u1.length + '、实例不变），原实例就地只亮 R2、回执 1 次（亮：' + (lit.join('、') || '无') + '）');
  }
  });
  console.log('\n【d786】分节：' + Object.keys(sec).map(k => k + ' ' + (sec[k][0] - sec[k][1]) + '/' + sec[k][0]).join('，'));
  console.log('【d786】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全部通过') + '（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('d786 异常', e); process.exit(2); });
