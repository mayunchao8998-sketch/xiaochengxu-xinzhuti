// 跳转兜底（2026-09-20）。**全项目只留这一份。**
//
// 由来：全项目 90 多处 `wx.navigateTo / switchTab / reLaunch`，原来只有 9 处写了 `fail`。
// 微信这三个 API **失败时不抛异常、不报错、什么都不发生** —— 页面栈满 10 层、目标页 json 写错、
// tabBar 页误用 navigateTo，全是这个样子。人看到的就是「点了没反应」，而他只会以为是自己手机卡。
// 实拍到过一次：落地页「登录 / 注册」点下去，屏幕「动一下、回来了」，此外什么都没有。
//
// ★ 为什么不在 app.js 里 monkey-patch `wx.navigateTo` 统一加一句兜底（审核提过，已否）：
//   **那是把"失败了这个人会怎样"这个判断整个跳过去了。**
//   九十多处里，有的失败了他只是没看成一张报表（说一声就行），
//   有的失败了他就卡在半道上办不成事（必须说清楚 + 给一条退路）。
//   同一句兜底话对这两种都不合适：对前者太吵，对后者太轻。
//   所以判断留在**调用点**，这里只提供两档现成的说法。
//
// 两档怎么分（审核 2026-09-20 定）：
//   · hard（关键入口：登录、注册、审批、结算、开单、改单、详情）→ 弹框说清 + 给退路；
//   · 默认（查看类、统计类：报表、指导价、库存查询、协议）→ 一句 toast 就够。

function fail(hard, what, fn, url, hideUrl) {
  return function (err) {
    console.error('[go] ' + fn + ' 失败', url, err);
    if (!hard) {
      wx.showToast({ title: '没能打开' + (what || '这一页') + '，请重试', icon: 'none', duration: 2500 });
      return;
    }
    const o = {
      title: '没能打开' + (what || '这一页'),
      // 说三件事：发生了什么、现在怎么办、还不行找谁。不说错误码 —— 那是给我们看的。
      // 2026-10-04 夜（V1-4 第 2 件）：待办跳转的提示不带内部地址（hideUrl），地址只进 console
      content: hideUrl ? '请退出小程序重新进入，再点一次。还是不行就找运维。' : '请退出小程序重新进入，再点一次。还是不行就把这句话给运维看：' + fn + ' 失败 · ' + url,
      showCancel: false, confirmText: '知道了', warn: true
    };
    // 弹窗按钮色走 utils/api.js 那一份（preflight 第三十一条）。延迟 require 免得绕回来。
    try { require('./api.js').modal(o); }
    catch (e) { delete o.warn; wx.showModal(o); }
  };
}

// go('navigateTo', '/pages/xxx/index', { what: '结算页', hard: true })
function go(fn, url, opt) {
  const o = opt || {};
  const f0 = fail(!!o.hard, o.what, fn, url, !!o.hideUrl);
  // 2026-10-04 夜（V1-4 第 2 件）：opt.fail = 跳失败（含栈满降级也失败）说完话之后再做的事（todonav 解双击锁）
  const f = function (err) { f0(err); if (typeof o.fail === 'function') { try { o.fail(err); } catch (e) {} } };
  // 2026-09-24 审核（设计预审，myplan 进详情）：navigateTo 因为页面栈满（10 层）失败时，redirectTo 同一页（替换当前页）——
  // 审核定不用 reLaunch（和 R10 冲突：reLaunch 会把整栈连同来源页一起清掉），不弹「退出重进」
  // 2026-09-24 审核：opt.ok = 跳成功后再做的事（连跳时第二跳等第一跳 success，微信连着跳可能拒）
  wx[fn]({ url: url, success: function () { if (typeof o.ok === 'function') o.ok(); }, fail: fn === 'navigateTo' ? function (err) {
    if (/limit exceed|webview count|页面栈/i.test(String((err && err.errMsg) || err))) { wx.redirectTo({ url: url, success: function () { if (typeof o.ok === 'function') o.ok(); }, fail: f }); return; }
    f(err);
  } : f });
}

// 2026-09-24 C13-4/5（地图 R11）：进本岗自己的页签页一律按页签进，和底栏点那一格同一条路——
// 已落成槽内模块的切到槽（switchTab），真页签 switchTab，其余假页签照底栏那样重建（custom-tab-bar 同一判断）。
// 不在本岗页签里的不走这里（那是二级页，go('navigateTo')）。
function goTab(logical) {
  const R = require('./role.js'), S = require('./slot.js');
  const to = S.slotOf(logical, R.getRole());
  const fn = R.isTabBarPage(to) ? 'switchTab' : 'reLaunch';
  wx[fn]({ url: to, fail: fail(true, '这一页', fn, to) });
}
// 回不去时回本岗第一个页签（客户、闻喜库没有看板，不能写死 stock）
function goHome() {
  const R = require('./role.js'), t = R.tabsOf(R.getRole())[0];
  if (R.getRole() === 'wenxi') { goTab('/pages/wxtask/index'); return; }
  goTab((t && t.path) || '/pages/mine/index');
}

// 2026-09-27 T7（61，规格-61-安全退出链 §二）：无权 / 失效 / 回不去时回所属列表。按顺序，每步失败才走下一步，最后一步失败走 hard 档。
// 不许：setTimeout 后再跳；switchTab 去本岗页签以外的页；客户、闻喜库落「我的」；navigateTo 压在无权详情上。
// 本岗允许、但不在 ROLE_TABS 页签里的父页（来源：服务端 BIZ_PARENT 与 detail/request 页写死的父页）
// 2026-10-05 wr1：服务端 BIZ_PARENT 里审批申请 / 注册人的父页是审批页（领导、运维）、核实件是核实页（运维），这里原来漏登，落成了第一个页签
const EXTRA_PARENT = { admin: ['/pages/planapprove/index', '/pages/approve/index', '/pages/reqverify/index'], boss: ['/pages/approve/index'] };
function normParent(p) {
  let s = String(p || '').split('?')[0].trim();
  if (!s) return '';
  if (s.charAt(0) !== '/') s = '/' + s;
  return s.replace(/\/+$/, '') || '';
}
function backToParent(bizType, opt) {
  const R = require('./role.js'), S = require('./slot.js');
  const role = R.getRole(), parent = normParent((opt && opt.parent) || '');
  const hard = function (fn, url) { return fail(true, '所属列表', fn, url); };
  if (role === 'wenxi') { goTab('/pages/wxtask/index'); return; }   // 第 1 步：闻喜库回提货任务（同 goHome）
  // 第 6 步：本岗第一个页签
  const first = function () {
    const t = R.tabsOf(role)[0], to = S.slotOf((t && t.path) || '/pages/mine/index', role);
    const fn = R.isTabBarPage(to) ? 'switchTab' : 'reLaunch';
    wx[fn]({ url: to, fail: hard(fn, to) });
  };
  if (!parent) { first(); return; }
  const ps = typeof getCurrentPages === 'function' ? (getCurrentPages() || []) : [];
  const url = S.slotOf(parent, role);
  const inTabs = R.tabsOf(role).some(function (t) { return t.path === parent || S.slotOf(t.path, role) === url; });
  const steps = [];
  // 2026-10-04 返回父页越岗（d703）：父页是别的岗的逻辑页签、又不在本岗页签里 → 三种跳法（navigateBack／navigateTo／redirectTo）都不许，只落本岗第一个页签。
  //   10-04 改白名单：父页只认本岗页签＋本岗明确允许的非页签父页（EXTRA_PARENT，对应服务端 BIZ_PARENT），其余一律落第一个页签；父页先归一（前导 /、去尾 /、去 ?query）再比
  const allowed = inTabs || (EXTRA_PARENT[role] || []).indexOf(parent) >= 0;
  if (!allowed) { first(); return; }
  // 第 2 步：栈里当前页下面有它 → navigateBack 回它（列表不重建）
  let back = 0;
  for (let i = ps.length - 2; i >= 0; i--) {
    const r = '/' + String((ps[i] && ps[i].route) || '').replace(/^\//, '');
    if (S.logicalOf(r, role) === parent || r === url) { back = ps.length - 1 - i; break; }
  }
  if (back) steps.push(function (next) { wx.navigateBack({ delta: back, fail: next }); });
  if (R.isTabBarPage(url)) {
    // 第 3 步：是页签（且在本岗页签里）→ switchTab
    if (inTabs) steps.push(function (next) { wx.switchTab({ url: url, fail: next }); });
  } else if (ps.length > 1) {
    // 第 4 步：非页签、下面还有页 → redirectTo 替掉当前页
    steps.push(function (next) { wx.redirectTo({ url: url, fail: next }); });
  } else {
    // 第 5 步：非页签、栈深 1 → 先 switchTab 宿主（客户 = 现货槽，其余 = 我的），成功后 navigateTo 它
    const host = role === 'guest' ? S.slotOf('/pages/customer/index', role) : '/pages/mine/index';
    steps.push(function (next) { wx.switchTab({ url: host, success: function () { wx.navigateTo({ url: url, fail: hard('navigateTo', url) }); }, fail: next }); });
  }
  steps.push(function () { first(); });
  let k = 0;
  const run = function () { const f = steps[k++]; if (f) f(function (err) { console.error('[go] backToParent 第 ' + k + ' 步失败', url, err); run(); }); };
  run();
}

// 2026-10-05 wr1（返回恢复，审核定）：要去的页已在栈里——栈顶就地刷新定位（不导航），更下面就退回那一层再刷新定位，都没有才由调用方压栈。
//   重复压一层同一页要按两次返回、还会落到两份不同实例上。页面有 relocate() 的由它取一次性定位钥匙重定位；match(pg) 可再挑实例（如核实页的分组）
function reuseInStack(path, match) {
  let ps = [];
  try { ps = typeof getCurrentPages === 'function' ? getCurrentPages() : []; } catch (e) { return ''; }
  const p = String(path || '').split('?')[0];
  for (let i = ps.length - 1; i >= 0; i--) {
    const pg = ps[i];
    if (!pg || '/' + String(pg.route || '').replace(/^\//, '') !== p || (match && !match(pg))) continue;
    const fire = function () { try { if (typeof pg.relocate === 'function') pg.relocate(); } catch (e) {} };
    if (i === ps.length - 1) { fire(); return 'top'; }
    wx.navigateBack({ delta: ps.length - 1 - i, success: fire, fail: function () { go('navigateTo', path, { what: '这一页', hard: true }); } });
    return 'back';
  }
  return '';
}

// 问353：换视角（代办进出）后整栈重建到该岗第一个页签，不沿用切换前活着的页签页
function goFreshHome(role) {
  const R = require('./role.js'), S = require('./slot.js');
  const first = (R.tabsOf(role)[0] || {}).path;
  if (first) go('reLaunch', S.slotOf(first, role), { what: '首页', hard: true });
}
module.exports = { go: go, goTab: goTab, goHome: goHome, goFreshHome: goFreshHome, backToParent: backToParent, reuseInStack: reuseInStack, EXTRA_PARENT: EXTRA_PARENT };   // 2026-10-04 E10：route.js 按同一份核已知父页
