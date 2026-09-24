// 人员信息：注册后存在云端，姓名不可自行修改
const db = wx.cloud.database();

let cache = null;   // 本次启动缓存，减少查询

// 身份一律走云函数 me（服务端按 openid 过滤、用管理端权限）。
// 绝不能在前端 db.collection('users').limit(1).get()——users 是「所有用户可读」，
// 那样每个人都读到集合里的第一条（负责人），身份全串了。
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
const SESSION_KEYS = ['user_role', 'role_preview', 'operator_name', 'boardSnap', 'boardPrev', 'boardMPrev'];

function logout() {
  return wx.cloud.callFunction({ name: 'api', data: { action: 'logout', _fv: 2 } })   // E8 §十五：_fv 标明新前端
    .then(res => {
      const r = res && res.result;
      if (!r || !r.ok) throw new Error((r && r.msg) || '退出失败');
      cache = null;
      require('./api.js').dropCache();
      SESSION_KEYS.forEach(k => { try { wx.removeStorageSync(k); } catch (e) {} });
      try { require('./draft.js').purgeOthers(null); } catch (e) {}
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
function justLoggedIn() { return loginOkAt > 0 && Date.now() - loginOkAt < 5 * 60 * 1000; }
function login() {
  return wx.cloud.callFunction({ name: 'api', data: { action: 'login', _fv: 2 } })
    .then(res => {
      const r = res && res.result;
      if (!r || !r.ok) throw new Error((r && r.msg) || '登录失败');
      require('./api.js').dropCache();
      cache = r.data.user;
      loginOkAt = Date.now();
      try { require('./draft.js').purgeOthers(cache); } catch (e) {}   // 2026-09-23 F4 先修：登录，只留本人的草稿
      return cache;
    });
}

// 上级角色：领导或运维（和云函数口径一致）。审批中心、我的页都依赖它
function isBoss(u) {
  return !!u && (u.role === 'boss' || u.role === 'admin');
}

// 这张出库/直发单归不归当前业务经理（口径同云函数 ownsSales）。流水全看，但只能动自己的单。
// 非业务经理一律 true（岗位能不能动另有判断）；身份还没取到时也放行，服务端兜底。
function ownsSale(o) {
  if (!cache || cache.role !== 'sales' || !o) return true;
  const oid = String(o.salesOpenid || ''), nm = String(o.salesManager || '').trim();
  if (oid) return oid === cache._openid || (!!cache.oldOpenid && oid === cache.oldOpenid);
  if (nm) return nm === String(cache.name || '').trim();
  return true;
}

module.exports = { justLoggedIn: justLoggedIn, fetchMe, peekMe, clearCache, getName, setLocalName, isActive, signedIn, needPhone, isBoss, ownsSale, logout, login, askLogout };
