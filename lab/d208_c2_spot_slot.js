// d208 · 2026-09-24 C2 第 3 块：客户现货挂进 stock 槽（路由表-C2-v2 §一-①②③，开工前须知 §一-2/3/7、§四）
// ① slot：客户「现货」逻辑页 ↔ stock 槽；别的岗 / 没落地的原样
// ② stock 外壳冷启动：身份核准前 pin 带 preready、看板取数 0 次；缓存是客户时最早就设「现货一览」
// ③ 核准是客户：spotmode、挂 pg-spot，先 query（带 locate 等参数）再 show；onShow / onHide / 下拉 / 卸载都转给它，看板一行不跑
// ④ 核准是内部岗：去掉 preready，看板照原样取数（和现在一样）
// ⑤ 底栏：客户在 stock 槽时高亮「现货」；点「现货」switchTab 到 stock（不再 reLaunch 清栈）
// ⑥ 守卫 / 落地点按逻辑页（静态）
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 20));
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
(async () => {
  console.log('\n【d208】C2 客户现货进 stock 槽');
  console.log('\n① slot');
  const SL = require('../miniprogram/utils/slot.js');
  ok(SL.slotOf('/pages/customer/index', 'guest') === '/pages/stock/index' && SL.logicalOf('pages/stock/index', 'guest') === '/pages/customer/index', '客户：现货 ↔ stock 槽');
  ok(SL.logicalOf('/pages/stock/index', 'keeper') === '/pages/stock/index' && SL.slotOf('/pages/plan/index', 'guest') === '/pages/add/index', '内部岗 stock 就是看板；客户「提计划」已落地 → add 槽（2026-09-24 C2 3-7 开 LIVE）');
  ok(SL.slotOf('/pages/planapprove/index', 'boss') === '/pages/planexport/index', '领导「审批」已落地 → planexport 槽（外观不变，走法改 switchTab；2026-09-24 C2 3-7）');

  console.log('\n② / ③ 客户冷启动');
  const calls = []; let meResolve;
  const titles = [];
  global.wx.setNavigationBarTitle = o => titles.push(o.title);
  global.wx.setStorageSync('user_role', 'guest');
  const pg = mkPage('pages/stock/index.js', { call: (a) => { calls.push(a); if (a === 'me') return new Promise(r => { meResolve = r; }); return Promise.resolve({}); } });
  const spotCalls = [];
  const spot = { query: q => spotCalls.push('query:' + JSON.stringify(q)), show: () => spotCalls.push('show'), hide: () => spotCalls.push('hide'), pullDown: () => spotCalls.push('pullDown'), unload: () => spotCalls.push('unload') };
  pg.selectComponent = sel => (sel === '#spot' && pg.data.spotMode ? spot : null);
  pg.onLoad({ locate: 'SH-9' });
  ok(titles[0] === '现货一览', '缓存是客户：onLoad 最早就设「现货一览」（只允许 json 标题那一帧）');
  ok(/preready/.test(pg.data.pin), '身份没核准：pin 带 preready（只出 brandload）');
  pg.onShow(); await flush();
  const boardCalls = calls.filter(a => a !== 'me');
  ok(boardCalls.length === 0, '★ 核准前看板取数 0 次（' + (boardCalls.join(',') || '无') + '）');
  meResolve && meResolve({ user: { _id: 'u-g', _openid: 'o-g', role: 'guest', status: 'active', name: '客户', company: '甲', phoneVerified: true } });
  await flush(); await flush();
  ok(pg.data.spotMode === true && /spotmode/.test(pg.data.pin) && !/preready/.test(pg.data.pin), '核准是客户：spotmode、挂 pg-spot（pin「' + pg.data.pin + '」）');
  ok(spotCalls[0] === 'query:{"locate":"SH-9"}' && spotCalls[1] === 'show', '★ 设计 C2-a：先 query（带 locate）再 show（' + spotCalls.join(' → ') + '）');
  pg.onHide(); pg.onShow(); pg.onPullDownRefresh(); pg.onUnload();
  ok(spotCalls.slice(2).join(',') === 'hide,show,pullDown,unload', '生命周期都转给 pg-spot（' + spotCalls.slice(2).join(',') + '）');
  ok(calls.filter(a => a !== 'me').length === 0, '★ 客户视角整个过程看板取数 0 次');

  console.log('\n④ 内部岗（本次运行已核过身份）');
  const calls2 = [];
  global.wx.setStorageSync('user_role', 'keeper');
  const pk = mkPage('pages/stock/index.js', { call: (a) => { calls2.push(a); return Promise.resolve({}); }, me: { _id: 'u-k', role: 'keeper', status: 'active', name: '库管' } });
  pk.selectComponent = () => null;
  pk.onLoad({}); pk.onShow(); await flush();
  ok(!pk.data.spotMode && !/preready|spotmode/.test(pk.data.pin) && calls2.length > 0, '库管：去掉 preready、看板照原样取数（' + calls2.slice(0, 4).join(',') + '…）');

  console.log('\n⑤ 底栏');
  global.getCurrentPages = () => [{ route: 'pages/stock/index' }];
  global.wx.setStorageSync('user_role', 'guest');
  const nav = [];
  global.wx.switchTab = o => nav.push('switchTab:' + o.url); global.wx.reLaunch = o => nav.push('reLaunch:' + o.url);
  const tb = mkPage('custom-tab-bar/index.js', { call: async () => ({}) });
  const M = tb.methods || {}; Object.keys(M).forEach(k => { tb[k] = M[k].bind(tb); }); tb.setData = tb.setData.bind(tb);
  tb.refresh(); await flush();
  const spotIdx = tb.data.list.findIndex(t => t.path === '/pages/customer/index');
  ok(tb.data.selected === spotIdx && spotIdx === 0, '客户停在 stock 槽：底栏高亮「现货」（selected=' + tb.data.selected + '）');
  ok(tb.data.list.map(t => t.text).join('·') === '现货·提计划·我的计划', '客户底栏外观不变（' + tb.data.list.map(t => t.text).join('·') + '）');
  tb.data.selected = 1;
  tb.onTap({ currentTarget: { dataset: { i: 0 } } });
  ok(nav[nav.length - 1] === 'switchTab:/pages/stock/index', '★ 点「现货」：switchTab 到 stock 槽，不再 reLaunch 清栈（' + nav[nav.length - 1] + '）');
  tb.onTap({ currentTarget: { dataset: { i: 1 } } });
  ok(nav[nav.length - 1] === 'switchTab:/pages/add/index', '点「提计划」（已落地）：switchTab 到 add 槽（' + nav[nav.length - 1] + '；2026-09-24 C2 3-7）');

  console.log('\n⑥ 守卫 / 落地点 / 模板（静态）');
  const APP = R('app.js');
  ok(/SLT\.resolve\(/.test(APP) && /const lroute = SLT\.logicalOf\('\/' \+ route\)/.test(APP) && /allow\.indexOf\(lroute\) < 0 && GUEST_SUB\.indexOf\(lroute\) < 0/.test(APP), '守卫：服务端核准后 slot.resolve，再按逻辑页判（客户在 stock 槽不被弹）');
  ok((APP.match(/SLT\.slotOf\('\/' \+ allow\[0\]\)/g) || []).length === 3 && /SHARE_HIDE\[lroute0\]/.test(APP), '踢回首页签按槽走；分享菜单按逻辑页');
  // 行情页出错时那条自拼的「返回现货行情」按设计 6.3 第二轮 19 删了（走原生返回），落地点剩三个
  ok(['pages/welcome/index.js', 'pages/register/index.js', 'pages/mine/index.js'].every(f => /slotOf\('\/pages\/customer\/index', 'guest'\)/.test(R(f))) && !/goBack/.test(R('pages/market/index.js')), '客户的三个落地点（启动、注册、我的）都经 slot；行情页不再自拼返回');
  const SW = R('pages/stock/index.wxml'), SS = R('pages/stock/index.wxss'), SJ = JSON.parse(R('pages/stock/index.json'));
  ok(/<pg-spot wx:if="\{\{spotMode\}\}" id="spot" gx="\{\{gx\}\}" gy="\{\{gy\}\}" \/>/.test(SW) && SW.indexOf('class="spot-host"') > SW.indexOf('走查 G9') && SJ.usingComponents['pg-spot'] === '/components/pg-spot/index', 'pg-spot 挂在首屏结束标记之后、注册了');
  ok(/\.page\.preready > view/.test(SS) && /\.page\.spotmode > view:not\(\.spot-host\)/.test(SS), 'wxss：preready 只留 brandload、spotmode 只留 pg-spot');
  console.log(bad ? ('\n❌ d208 有 ' + bad + ' 处不对') : '\n✅ d208 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
