// d193 · 2026-09-23 返修 B5（线上）：闻喜库郭凯利 09-20 点过「退出登录」，之后登录页点「登录」被弹回、反复进不去（线上库：loggedOut:true、从没有 loginAt）
// 用户定：「闻喜库要彻底解决登录不上去的问题」——
// ① 闻喜库不受退出影响：点退出服务端不记标记；库里残留的 loggedOut:true 也不认 → 再打开小程序启动页直接进提货任务，不经登录页
// ② 其他岗照旧：退出 → 启动页判「已退出」→ 落地页 → 登录页「登录」→ 服务端清标记、**必然**记 loginAt → 进业务页 → 全局闸复检放行
// ③ 加固：login 的改库改到 0 条 → 回失败（登录页弹「登录失败」+ 原因），不再当成功；全局闸刚登录又判「已退出」→ 弹窗带诊断，不静默弹回
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 40));
let WHO = 'o-wx';
const nav = [];
global.wx.cloud.callFunction = async o => { as(WHO); return { result: await api.main(o.data) }; };
global.wx.reLaunch = o => nav.push('reLaunch ' + o.url);
global.wx.switchTab = o => nav.push('switchTab ' + o.url);
global.wx.navigateTo = o => nav.push('navigateTo ' + o.url);
const shown = [];
const H = { call: async (a, d) => { as(WHO); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r.ok) throw new Error(r.msg); return r.data; },
  modal: o => { shown.push(o); if (o.success) o.success({ confirm: true }); }, alert: (t, e) => shown.push({ title: t, content: String(e && e.message || e) }) };
const welcome = async () => { const w = mkPage('pages/welcome/index.js', H); w.enter(); await flush(); await new Promise(r => setTimeout(r, 1300)); return w; };

(async () => {
  console.log('\n【d193】B5 闻喜库登录不上去——彻底解决');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'uw', _openid: 'o-wx', name: '郭演练', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'uk', _openid: 'o-k', name: '库管演练', role: 'keeper', status: 'active', phoneVerified: true, company: '山西建投物资贸易有限公司', orgUnit: '物资贸易总部' }
  ];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];

  console.log('\n① 闻喜库：退出不记、残留标记不认，再打开直接进提货任务');
  let r = await H.call('logout').then(() => ({ ok: true }), e => ({ ok: false, msg: e.message }));
  ok(r.ok && S.users[0].loggedOut !== true, '点退出：服务端不记「已退出」');
  S.users[0].loggedOut = true; S.users[0].logoutAt = new Date('2026-09-20');   // 线上郭凯利那一笔
  nav.length = 0;
  let w = await welcome();
  ok(nav[nav.length - 1] === 'reLaunch /pages/wxtask/index' && !/已退出/.test(w.data.msg), '★ 残留 loggedOut:true 也照样：启动页直接进提货任务，不经登录页（' + nav[nav.length - 1] + '）');
  as('o-wx'); r = await api.main({ action: 'qWenxiTasks' });
  ok(r.ok, '提货任务取数正常');
  for (const fn of ['export', 'settle', 'ai']) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', fn, 'index.js'), 'utf8');
    ok(/loggedOut === true && [_a-z.\[\]0-9]*role !== 'wenxi'/.test(src), fn + ' 云函数的退出闸同口径（闻喜库不认退出标记）');
  }
  console.log('\n①b 闻喜库在登录页点「登录」（老版本页面 / 手动进登录页）：必然落库 loginAt');
  const reg = mkPage('pages/register/index.js', H); reg.okSign = () => {};
  reg.onLoad({}); reg.onShow(); await flush();
  shown.length = 0; nav.length = 0;
  reg.doLogin(); await flush(); await flush();
  ok(!!S.users[0].loginAt && S.users[0].loggedOut === false && shown.length === 0 && nav[nav.length - 1] === 'reLaunch /pages/wxtask/index', '登录记上 loginAt、清掉残留标记、进提货任务、没弹失败');

  console.log('\n② 其他岗（库管）照旧：退出 → 登录 → 进看板');
  WHO = 'o-k';
  as('o-k'); r = await api.main({ action: 'logout' });
  ok(r.ok && S.users[1].loggedOut === true, '库管退出：服务端记上');
  nav.length = 0; w = await welcome();
  ok(/已退出登录/.test(w.data.msg) && nav[nav.length - 1] === 'reLaunch /pages/browse/index', '启动页判「已退出」→ 落地页');
  const reg2 = mkPage('pages/register/index.js', H); reg2.okSign = () => {};
  reg2.onLoad({}); reg2.onShow(); await flush();
  ok(reg2.data.me && reg2.data.me.loggedOut === true, '登录页出「登录」按钮（身份：已启用 · 已退出）');
  shown.length = 0; nav.length = 0;
  reg2.doLogin(); await flush(); await flush();
  ok(!!S.users[1].loginAt && S.users[1].loggedOut === false && shown.length === 0 && nav[nav.length - 1] === 'switchTab /pages/stock/index', '登录必然落库 loginAt、进看板');
  const U = require(path.join(MP, 'utils/user.js'));
  const me = await U.fetchMe(true);
  ok(U.signedIn(me), '全局闸复检：signedIn');

  console.log('\n③ 加固：改库改到 0 条 → 回失败、弹「登录失败」；全局闸刚登录又判退出 → 弹窗');
  // 模拟线上「读得到、改不到」：库里这条的 _id 是 String 对象，查出来（clone）是普通字符串，doc(id).update 严格相等匹配不上 → 改到 0 条
  S.users[1].loggedOut = true; delete S.users[1].loginAt;
  S.users[1]._id = new String('uk');
  const reg3 = mkPage('pages/register/index.js', H); reg3.okSign = () => {};
  shown.length = 0; nav.length = 0;
  reg3.setData({ me: { status: 'active', loggedOut: true, role: 'keeper' } });
  reg3.doLogin(); await flush(); await flush();
  S.users[1]._id = 'uk';
  ok(!S.users[1].loginAt && shown.some(s => s.title === '登录失败' && /登录没记上/.test(s.content || '')) && nav.length === 0, '改到 0 条：弹「登录失败 · 登录没记上…」，不进业务页（' + JSON.stringify(shown.map(s => s.title + '：' + s.content)) + '）');
  const app = fs.readFileSync(path.join(MP, 'app.js'), 'utf8');
  ok(/if \(me && me\.loggedOut === true && U\.justLoggedIn && U\.justLoggedIn\(\)\) \{\s*require\('\.\/utils\/api\.js'\)\.modal\(\{\s*title: '登录没生效'/.test(app), '全局闸：刚登录又判「已退出」→ 弹「登录没生效」带诊断，点了才回启动页（不静默）');
  // 页面里 require 的 user.js 和本文件 require 的不是同一个模块实例（mpload 各自加载），这里直接跑一次 login() 验它
  WHO = 'o-k'; S.users[1].loggedOut = true;
  await U.login();
  ok(typeof U.justLoggedIn === 'function' && U.justLoggedIn() === true, 'user.justLoggedIn：刚登录成功 5 分钟内为真');

  console.log(bad ? ('\n❌ d193 有 ' + bad + ' 处不对') : '\n✅ d193 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
