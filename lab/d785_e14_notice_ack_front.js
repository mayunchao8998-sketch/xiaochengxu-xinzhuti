// d785 · 2026-10-05 E14 返修（Codex 0002 信第一节 C1、C6、第 5 项）——前端独立反例，分四节
// 甲 C1：点通知不标已读；详情真正取回来、摆上屏之后才请求 markNoticeRead，服务端回成功才灭红点、减数；
//        详情无权 / 断网 / 取单失败 / 标已读失败 / 跳过去没等详情读完就回来，一律不标、不减
// 乙 两格读失败写「未知」，不把上次的数当新数；恢复后照常
// 丙 C6 字面：第二格不叫「待办」（只数通知里的事项，不是全部待办）
// 丁 第 5 项：环节已变（changed=true）不出「已办」；详情失败 / 失效 / 无权三种反馈各有一块；路由抛错回首页时通知页明说
// 通知页、详情页用同一份 utils（mpload handlers.cache），notice.js 的「等回执」状态在两页间真实传递
const path = require('path'), fs = require('fs'), vm = require('vm'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { setClock } = require('./fixclock');
setClock('2026-10-05T04:00:00Z');
const { mkPage } = require('./mpload');
const { load, S, as } = require('./load');
const stub = require('wx-server-sdk');
const ROOT = path.join(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const sec = {};
const ok = (s, c, m) => { n++; sec[s] = sec[s] || [0, 0]; sec[s][0]++; if (!c) { sec[s][1]++; bad++; } console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };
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
const qs = url => { const o = {}; String(url || '').split('?')[1].split('&').forEach(kv => { const [k, v] = kv.split('='); o[k] = decodeURIComponent(v || ''); }); return o; };

(async () => {
  console.log('\n【d785】E14 返修前端：详情回执后才标已读、两格未知、第二格字面、环节已变与三种反馈');
  const api = load('cloudfunctions/api/index.js');
  const T = loadNotify();
  const ME = U('b', 'boss');
  async function seed() {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.__missing = []; S.users = [ME];
    S.plans = [{ _id: 'P1', code: 'FAKE_P1', status: 'pending', rev: 1, orgUnit: '' }, { _id: 'P2', code: 'FAKE_P2', status: 'pending', rev: 1, orgUnit: '' }];
    S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = [];
    await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-b' }], { result: '待审批', title: 'FAKE_计划一待审批' });
    await T.notify({ t: 'plan', id: 'P2' }, [{ openid: 'o-b' }], { result: '待审批', title: 'FAKE_计划二待审批' });
    S.notices[0].createdAt = 1791172800000 + 1000; S.notices[1].createdAt = 1791172800000;
  }
  const PLAN = id => ({ plan: { _id: id, schemeCode: 'FAKE_' + id, status: 'pending', st: { code: 'pending_approval', label: '待审批' }, acts: [], orderIds: [], logs: [] } });
  // 一轮：通知页 → 点第 i 条 → 详情（可选）→ 回通知页
  async function round(over, opts) {
    opts = opts || {};
    await seed();
    global.wx._store = {}; global.wx.setStorageSync('user_role', 'boss');
    global.getCurrentPages = () => [];
    const calls = [], navs = [], toasts = [];
    global.wx.showToast = o => toasts.push(o.title);
    global.wx.navigateTo = o => { if (opts.navThrow) throw new Error('FAKE_nav'); navs.push(o.url); if (o.success) o.success(); };
    const call = async (a, d) => {
      calls.push([a, d]);
      if (over && over[a]) return over[a](d);
      as('o-b'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r || !r.ok) throw new Error((r && r.msg) || 'x'); return r.data;
    };
    const cache = {};
    const np = mkPage('pages/notices/index.js', { call: call, me: ME, cache: cache });
    np.onLoad({}); await settle();
    const before = { unread: np.data.unread, read: np.data.list.map(x => x.read).join() };
    const nid = np.data.list[0] && np.data.list[0].id;
    calls.length = 0;
    np.open({ currentTarget: { dataset: { i: 0 } } }); await settle();
    const atClick = calls.map(c => c[0]);
    let dp = null;
    const mkDetail = () => { dp = mkPage('pages/detail/index.js', { call: call, me: ME, cache: cache }); dp.onLoad(qs(navs[0])); dp.onShow(); };
    if (navs.length && !opts.backFirst) { mkDetail(); await settle(); }
    np.onShow(); await settle();
    if (navs.length && opts.backFirst) { mkDetail(); await settle(); }   // 回来以后再随便开一次同一张（不是从通知点的）
    const marks = calls.filter(c => c[0] === 'markNoticeRead');
    return { np, dp, calls, atClick, navs, toasts, marks, nid, before, dbRead: (S.notices.find(x => x._id === nid) || {}).readAt || 0 };
  }

  console.log('\n甲 C1 详情回执后才标已读');
  let r = await round({ qPlanDoc: async d => PLAN(d.id) });
  ok('甲', r.atClick.indexOf('markNoticeRead') < 0 && r.navs.length === 1 && /plan=P1&from=notice/.test(r.navs[0]), '★ 785-1 点一行：跳详情，点击当下不调 markNoticeRead（点击时调了：' + r.atClick.join('、') + '）');
  ok('甲', r.dp && r.dp.data.plan && r.marks.length === 1 && JSON.stringify(r.marks[0][1].ids) === JSON.stringify([r.nid]) && r.dbRead > 0, '★ 785-2 详情取回、摆上屏之后：调一次 markNoticeRead（就这一条），库里已读');
  ok('甲', r.np.data.list[0].read === true && r.np.data.unread === 1 && r.before.unread === 2, '785-3 回到通知页：这一行红点灭、未读 2→' + r.np.data.unread + '（服务端回成功之后才动）');
  r = await round({ qPlanDoc: async () => { throw Object.assign(new Error('cloud.callFunction:fail'), { kind: 'net' }); } });
  ok('甲', r.dp && r.dp.data.netFail === true && r.marks.length === 0 && r.dbRead === 0 && r.np.data.list[0].read === false && r.np.data.unread === 2, '★ 785-4 详情断网（出「网络不通」）：不标已读、红点不灭、未读不减（标已读调用 ' + r.marks.length + ' 次）');
  r = await round({ resolveBiz: async () => ({ ok: false, reason: '无权限或不存在', parent: '/pages/planapprove/index' }) });
  ok('甲', r.dp && r.dp.data.denied === true && r.marks.length === 0 && r.dbRead === 0 && r.np.data.unread === 2, '★ 785-5 详情核权不过（出「这一单你看不到」）：不标、不减');
  r = await round({ qPlanDoc: async () => { throw new Error('无权限或不存在'); } });
  ok('甲', r.dp && r.dp.data.denied === true && r.marks.length === 0 && r.dbRead === 0, '785-6 取单时才发现无权：不标');
  r = await round({ qPlanDoc: async d => PLAN(d.id), markNoticeRead: async () => { throw new Error('FAKE_服务暂不可用'); } });
  ok('甲', r.dp && r.dp.data.plan && r.marks.length === 1 && r.dbRead === 0 && r.np.data.list[0].read === false && r.np.data.unread === 2, '★ 785-7 详情摆上屏、但标已读服务端失败：红点不灭、未读不减（不先减后补）');
  r = await round({ qPlanDoc: async d => PLAN(d.id) }, { backFirst: true });
  ok('甲', r.marks.length === 0 && r.dbRead === 0 && r.np.data.list[0].read === false, '785-8 跳过去没等详情读完就回来：等回执作废，之后从别处再开同一张也不替通知标已读');
  r = await round({ qPlanDoc: async d => PLAN(d.id) });
  const n2 = r.np.data.list[1].id;
  ok('甲', r.marks.length === 1 && r.marks[0][1].ids.indexOf(n2) < 0 && (S.notices.find(x => x._id === n2) || {}).readAt === 0, '785-9 只标点进去那一条，另一条不动');

  console.log('\n乙 两格读失败写「未知」');
  r = await round({ qPlanDoc: async d => PLAN(d.id), qNoticeCount: async () => { throw new Error('FAKE_x'); } });
  const wx = rd('pages/notices/index.wxml');
  ok('乙', r.np.data.cnt === 'unk' && !/未知/.test(wx.replace(/<!--[\s\S]*?-->/g, '')), '★ 785-10 计数读失败：cnt=unk（' + r.np.data.cnt + '），页上不出「未知」字样（问330-3 整词去掉），也不拿上次的数冒充（见 785-11）');
  ok('乙', (wx.match(/cnt === 'ok' && unread/g) || []).length === 1 && /cnt === 'ok' && !unread \? 'dis'/.test(wx), '785-11 未读数只在读成功时才出；「全部已读」只在读成功且 0 条时灰掉（读失败仍可点）');
  r = await round({ qPlanDoc: async d => PLAN(d.id) });
  ok('乙', r.np.data.cnt === 'ok', '785-12 读成功：cnt=ok 出数');

  console.log('\n丙 C6 第二格字面');
  const labels = (wx.replace(/<!--[\s\S]*?-->/g, '').match(/class="segi[^"]*"[^>]*>([^<]+)</g) || []).map(s => s.replace(/^[^>]*>/, '').replace(/<$/, ''));
  ok('丙', labels.join('、') === '全部、未读' && />全部已读</.test(wx) && !/待办（条）/.test(wx), '★ 785-13 顶栏：分段「' + labels.join('、') + '」＋「全部已读」（问330 改版取代两数格；待办数落在「优先」块标题）');
  const sv = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const cnt = sv.slice(sv.indexOf('async function actQNoticeCount('), sv.indexOf('async function actMarkNoticeRead('));
  ok('丙', !/limit\(100\)/.test(cnt) && /readAll\(NOTICES, \{ to: _\.in\(idsOf\(me\)\) \}\)/.test(cnt), '785-14 第二格不再拿「最近 100 条」做样本：取本人全部能看的行');

  console.log('\n丁 环节已变不冒充已办；三种反馈');
  await seed(); S.plans[0].status = 'approved';
  global.wx._store = {}; global.wx.setStorageSync('user_role', 'boss');
  const pc = mkPage('pages/notices/index.js', { call: async (a, d) => { as('o-b'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; }, me: ME });
  pc.onLoad({}); await settle();
  const rowP1 = pc.data.list.find(x => x.title === 'FAKE_计划一待审批') || {};
  const js = rd('pages/notices/index.js');
  // 2026-11-15 问1081-45（二类）：问330 补3（6f779bad1）起消息页状态字照定稿改「已处理」（d4012 同批换字面，判据同）；仍断言环节已变出胶囊、且不再出旧字「已办」
  ok('丁', rowP1.st === '已处理' && /wx:if="\{\{r\.st\}\}"/.test(wx) && /'已处理'/.test(js.replace(/\/\/.*$/gm, '')) && !/'已办'/.test(js.replace(/\/\/.*$/gm, '')), '★ 785-15 环节已变（changed=true）：照定稿出「已处理」胶囊、不出旧字「已办」（实得胶囊「' + rowP1.st + '」）');
  const pend = pc.data.list.find(x => x.title === 'FAKE_计划二待审批') || {};
  ok('丁', pend.todo === true && pc.data.pri.some(x => x.id === pend.id), '785-16 环节没变且未读：进「优先」块（待办）');
  const dw = rd('pages/detail/index.wxml');
  ok('丁', /网络不通/.test(dw) && /看不到/.test(dw) && /定位已失效/.test(dw), '785-17 详情三种反馈各有一块：失败「网络不通」、无权「这一单你看不到」、失效「这次定位已失效」（785-4 / 785-5 已实跑前两种）');
  r = await round({ qPlanDoc: async d => PLAN(d.id) }, { navThrow: true });
  ok('丁', r.toasts.indexOf('没能打开这一条') >= 0 && r.marks.length === 0, '★ 785-18 已接入的业务跳转抛错、路由回首页：通知页明说「没能打开这一条」，不静默、不标已读（toast：' + (r.toasts.join('、') || '无') + '）');

  console.log('\n【d785】分节：' + Object.keys(sec).map(k => k + ' ' + (sec[k][0] - sec[k][1]) + '/' + sec[k][0]).join('，'));
  console.log('【d785】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全部通过') + '（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('d785 异常', e); process.exit(2); });
