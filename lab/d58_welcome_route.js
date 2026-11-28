// d58 · 启动页按岗位送进第一个页签：每个岗位都真的跳得出去（2026-09-11 杨晓锋注册领导后卡在启动画面）
// 根因：领导第一个页签是 planapprove，不在 app.json tabBar.list；welcome 用 switchTab 跳它会静默失败。
// 这里用真本 welcome 页 + 桩，逐个岗位喂一个「已启用」的人，看它最后调的是哪个导航、去哪。
const path = require('path'), fs = require('fs');
console.log('读的根路径：' + path.join(__dirname, '..'));
const { mkPage, ROOT } = require('./mpload');

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };

const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const TABBAR = (app.tabBar && app.tabBar.list || []).map(x => '/' + x.pagePath);
const PAGES = require('./apppages.js')(app).map(p => '/' + p);   // 含分包（09-28）

let nav = null;
wx.switchTab = function (o) { nav = { how: 'switchTab', url: o.url }; };
wx.reLaunch = function (o) { nav = { how: 'reLaunch', url: o.url }; };
wx.setStorageSync = function () {};

const realTimeout = global.setTimeout;
global.setTimeout = function (fn) { fn(); return 0; };   // decide 里等开屏动画的 2.8 秒，演练里直接跑

(async () => {
  console.log('\n【d58】启动页按岗位跳第一个页签');
  const { ROLE_TABS } = require(path.join(ROOT, 'utils', 'role.js'));
  const page = mkPage('pages/welcome/index.js', { call: async () => ({}) });

  Object.keys(ROLE_TABS).forEach(function (role) {
    nav = null;
    page.decide({ status: 'active', role: role, name: '演练', phoneVerified: true }, Date.now());
    const first = ROLE_TABS[role][0].path;
    // 2026-09-24 C2 第 3 块：客户现货挂进 stock 槽——客户落地是 slot.slotOf('/pages/customer/index') = /pages/stock/index（原 customer 页留作兜底）
    const want = (role === 'guest') ? require('../miniprogram/utils/slot.js').slotOf('/pages/customer/index', 'guest') : (role === 'wenxi' ? '/pages/wxtask/index' : first);
    ok(!!nav, role + '：有导航动作');
    if (!nav) return;
    ok(nav.url === want, role + '：去 ' + want + '　得 ' + nav.url);
    ok(PAGES.indexOf(nav.url) >= 0, role + '：目标页在 app.json pages 里');
    if (nav.how === 'switchTab') ok(TABBAR.indexOf(nav.url) >= 0, role + '：switchTab 只跳 tabBar 页（' + nav.url + '）');
    else ok(TABBAR.indexOf(nav.url) < 0 || role === 'guest' || role === 'wenxi', role + '：非 tabBar 页走 reLaunch');
  });

  // 2026-09-17：手机号没补验的老账号 → 直接送注册页验证；运维不强制
  for (const role of Object.keys(ROLE_TABS)) {
    nav = null;
    page.decide({ status: 'active', role: role, name: '演练', phoneVerified: false }, Date.now());
    const want = role === 'admin' ? '/pages/stock/index' : '/pages/register/index';
    ok(nav && nav.url === want, role + '（未补验手机号）：去 ' + want + '　得 ' + (nav && nav.url));
  }

  ok(ROLE_TABS.boss[0].path === '/pages/planapprove/index' && TABBAR.indexOf('/pages/planapprove/index') < 0,
     '领导首页签确实不在 tabBar（这就是这次卡住的那条路）');

  global.setTimeout = realTimeout;
  console.log(FAIL ? `\nd58 不通过：${FAIL} 项` : '\nd58 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
