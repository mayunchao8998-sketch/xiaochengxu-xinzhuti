// 人员信息：注册后存在云端，姓名不可自行修改
// 2026-09-27 第 69 条（审核 5by）：删掉没人用的数据库句柄——小程序端一律不直接读库（preflight【七十一】）

let cache = null;   // 本次启动缓存，减少查询

// 2026-09-27 U7（第十一轮落实单；Codex E15）同一微信账号换了岗位 / 单位 / 公司（调岗、交接）：看板快照只校时间不校人、读缓存按接口名存，
// 都是旧身份的——身份键变了就清看板三份快照和读缓存
// 2026-10-10 E9（总清单九「授权撤销后全出口」）：身份被服务端明确回了「不在职 / 没有这个人」（停用、移除、驳回、交接后退役）也要清——原来只有「在职且身份键变了」才清，
// 被撤销的人本机还留着看板三份快照、待办定位、问 AI 的好回答和报告下钻筛选；换单位 / 换岗也只清了看板，问 AI 的好回答、AI 计划草稿、报告下钻筛选没清。
// answered：服务端有应答（网络不通、取不到身份不算，不拿来清）
// 问1004-49：AI 见过的客户名、跨页一次性传参这 9 个键同机换账号、调岗、撤销后都清；
// 最近往来单位、最近业务经理是输入习惯（审核代定 E9：退出登录／撤销不清），只在换了另一个身份时清（SWITCH_WIPE）
const SESS_WIPE = ['boardSnap', 'boardPrev', 'boardMPrev', 'todoLocate', 'aiGoodMsgs', 'aiPlanDraft', 'rpFilter',
  'x088_parties', 'x088_remindPaused', 'aisnap_carry', 'openDocFilter', 'openDocRange', 'planexportFocus', 'ar_terms_out', 'ar_terms_back', 'docedit:seed'];
const SWITCH_WIPE = ['recentParties', 'mruSalesManager'];
function sessWipe(switched) {
  if (switched) SWITCH_WIPE.forEach(x => { try { wx.removeStorageSync(x); } catch (e) {} });
  SESS_WIPE.forEach(x => { try { wx.removeStorageSync(x); } catch (e) {} });
  require('./api.js').dropCache();
}
function sessGuard(u, answered) {
  try {
    if (!(u && u._openid && u.status === 'active')) {
      if (answered) { sessWipe(); wx.removeStorageSync('sess_key'); }
      return;
    }
    const k = require('./draft.js').ownerOf(u) + '|' + String(u.role || '') + '|' + String(u.orgUnit || '');
    const old = wx.getStorageSync('sess_key');
    if (old === k) return;
    sessWipe(!!old && old.split('|')[0] !== k.split('|')[0]);   // 换了另一个人才清输入习惯；同人调岗不清
    wx.setStorageSync('sess_key', k);
  } catch (e) {}
}

// 身份一律走云函数 me（服务端按 openid 过滤、用管理端权限）。
// 绝不能在前端直接读 users 集合——身份全串。
// 2026-09-26 审核 5ei ④：users 线上已设为所有用户不可读写（09-25 用户已改）。
function fetchMe(force) {
  if (cache && !force) return Promise.resolve(cache);
  // 云调用偶发网络抖动会误判成「未注册」。这里把两种结果分清楚，登录闸才不会误判：
  //   · 服务端有应答 → 有这个人就返回用户对象，没有就返回 null（确定未注册/未审批）；
  //   · 网络/云端不可达（重试若干次仍失败）→ 返回 undefined（无法判定，区别于 null）。
  // 登录闸据此处理：null 或待审批一律踢回闸口；undefined 时保持现状——
  // 既不把已启用用户误踢去注册页，也不放行未注册的人。
  const run = (tries) => wx.cloud.callFunction({ name: 'api', data: { action: 'me', _fv: 2 } })
    .then(res => {
      const r = res && res.result;
      cache = (r && r.ok && r.data && r.data.user) || null;
      sessGuard(cache, !!(r && r.ok));   // 2026-09-27 U7（第十一轮落实单；Codex E15）
      // 2026-09-23 F4 先修（隐私）：身份取到了、和上次存草稿的身份不一样 → 清掉别人的草稿
      try {
        const D = require('./draft.js');
        if (cache && cache._openid && cache.status === 'active' && wx.getStorageSync('draft_owner') !== D.ownerOf(cache)) D.purgeOthers(cache);
        // 返修 9：身份没了 / 不再在职（员工被主账号移除、停用、注册被驳回）→ 本机草稿和快照全清
        else if ((!cache || cache.status !== 'active') && wx.getStorageSync('draft_owner')) D.purgeOthers(null);
      } catch (e) {}
      return cache;
    })
    .catch(err => {
      if (tries > 0) return new Promise(rs => setTimeout(rs, 400)).then(() => run(tries - 1));
      console.error('读取人员信息失败', err);
      return undefined;   // 网络未知：不落缓存，下次再试
    });
  return run(2);
}

function clearCache() { cache = null; }
// 同步窥一眼本次启动已取到的身份：页面可以先拿它把界面画出来，
// 再去后台核对，不必空着等一次云函数
function peekMe() { return cache; }

// 兼容旧代码：同步取姓名（从本地缓存）
function getName() {
  return (cache && cache.name) || wx.getStorageSync('operator_name') || '';
}

function setLocalName(n) {
  wx.setStorageSync('operator_name', n || '');
}

// 已注册且已通过审批
function isActive(u) {
  return !!u && u.status === 'active';
}
// 能进系统：已启用且没退出登录（退出状态记在服务端，见云函数 logout）
// 手机号还没经微信核验（运维除外）：服务端除查身份/验证外一概不给，前端先送去注册页补验（2026-09-17）
function needPhone(u) {
  return isActive(u) && u.loggedOut !== true && u.role !== 'admin' && u.phoneVerified !== true;
}
function signedIn(u) {
  return isActive(u) && u.loggedOut !== true && !needPhone(u);
}

// 退出后要清掉的本机数据：身份、岗位、看板快照。
// 「最近客户」「常用业务经理」「导单日期」是本人的输入习惯，重新登录还要用，不清。
const SESSION_KEYS = ['user_role', 'role_preview', 'operator_name', 'boardSnap', 'boardPrev', 'boardMPrev', 'todoLocate', 'proxy_as'];   // 2026-10-04 夜：待办定位钥匙随身份清

function logout() {
  return wx.cloud.callFunction({ name: 'api', data: { action: 'logout', _fv: 2 } })   // E8 §十五：_fv 标明新前端
    .then(res => {
      const r = res && res.result;
      if (!r || !r.ok) throw new Error((r && r.msg) || '退出失败');
      cache = null;
      outLocal = true;
      require('./api.js').dropCache();
      SESSION_KEYS.forEach(k => { try { wx.removeStorageSync(k); } catch (e) {} });
      try { require('./draft.js').purgeOthers(null); } catch (e) {}
      try { require('./aiTrade.js').reset(); require('./aiTradeUnk.js').purge(); } catch (e) {}   // 2026-10-04 待办 T07：山晋智能体建议的提交编号和「结果未明」本地记录一并清
      try { require('./submitFlow.js').clearFlow(); require('./intent.js').clearAll(); } catch (e) {}   // 2026-09-24 隔离复核：退出登录清提交编号和本机意图   // 2026-09-23 F4 先修：退出登录，本机草稿全清（下一个登录的人看不到）
    });
}

// 「退出登录」按钮统一走这里：确认 → 服务端标记 → 清本机 → 回落地页
function askLogout() {
  // 2026-09-20：原来这儿自己写死 '#B24A38'/'#766F65' —— **绕开了 09-18 就立好的那套约定**，
  // 等于第三套颜色。两套长得一模一样，看不出来，直到有人要调色。改走统一的 modal（danger → 红）。
  // 懒 require：api.js 和本文件互相引用，顶层 require 会成环（本文件别处也是这么写的）。
  require('./api.js').modal({
    title: '退出登录',
    content: '退出后本机不再显示任何业务数据，重新登录后一切照旧。',
    confirmText: '退出', danger: true,
    success: m => {
      if (!m.confirm) return;
      wx.showLoading({ title: '退出中', mask: true });
      logout().then(() => {
        wx.hideLoading();
        wx.reLaunch({ url: '/pages/browse/index' });
      }).catch(err => {
        wx.hideLoading();
        wx.showModal({ title: '退出失败', content: String((err && err.message) || err), showCancel: false });
      });
    }
  });
}

// 2026-09-23 返修 B5：记下本次启动「刚登录成功」的时刻——全局闸若随后又判出「已退出」，
// 说明登录那一笔没落到服务端（线上闻喜库就是这样静默循环的），要弹出来说清，不能再静默弹回启动页
let loginOkAt = 0;
// 问1120：本机已退出（退出成功后置位、登录成功后清）——底栏等后台轮询据此停发，不再把「已退出登录」撞回来
let outLocal = false;
function loggedOutLocal() { return outLocal === true || !!(cache && cache.loggedOut === true); }
function justLoggedIn() { return loginOkAt > 0 && Date.now() - loginOkAt < 5 * 60 * 1000; }
function login() {
  return wx.cloud.callFunction({ name: 'api', data: { action: 'login', _fv: 2 } })
    .then(res => {
      const r = res && res.result;
      if (!r || !r.ok) throw new Error((r && r.msg) || '登录失败');
      require('./api.js').dropCache();
      cache = r.data.user;
      sessGuard(cache, !!(r && r.ok));   // 2026-09-27 U7（第十一轮落实单；Codex E15）
      loginOkAt = Date.now();
      outLocal = false;
      try { require('./draft.js').purgeOthers(cache); } catch (e) {}   // 2026-09-23 F4 先修：登录，只留本人的草稿
      return cache;
    });
}

// 上级角色：领导或运维（和云函数口径一致）。审批中心、我的页都依赖它
function isBoss(u) {
  return !!u && (u.role === 'boss' || u.role === 'admin');
}

// 这张出库/直发单归不归当前业务经理（口径同云函数 ownsSales：只认 salesOpenid，不按名字认）。流水全看，但只能动自己的单。
// 非业务经理一律 true（岗位能不能动另有判断）；身份还没取到时也放行，服务端兜底。
// 2026-10-28 隔离审查：单上没有 salesOpenid（含出口已不下发它）一律 false，不再按 salesManager 名字回退、也不兜底 true；调用方先看服务端回的 mine。
function ownsSale(o) {
  if (!cache || cache.role !== 'sales' || !o) return true;
  const oid = String(o.salesOpenid || '');
  if (!oid) return false;
  return oid === cache._openid || (!!cache.oldOpenid && oid === cache.oldOpenid);
}

module.exports = { loggedOutLocal: loggedOutLocal, justLoggedIn: justLoggedIn, fetchMe, peekMe, clearCache, getName, setLocalName, isActive, signedIn, needPhone, isBoss, ownsSale, logout, login, askLogout };
