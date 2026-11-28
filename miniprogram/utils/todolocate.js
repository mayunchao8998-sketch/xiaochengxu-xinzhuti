// 待办卡「点了直接定位到那一笔」：全项目一份（2026-09-19 马超实机反馈）。
// 分工：goTodo（todonav.js）跳转前把这批待办的单号落进本地钥匙 todoLocate；
//       目标页 onShow 用 takeLocate(go) 取自己那份，取完即删（一次性，跟 openDocFilter 同套路）。
// 口径（aa审核 2026-09-19 定）：
//   n===1 —— 滚到那一张卡 + 外层包一层 .todofocus-wrap 柔光高亮（样式在 app.wxss，设计线资产，别动）；
//   n>1  —— 目标页筛成只剩这几笔 + 顶部吸顶一条 <todobar n>「看全部」出口（设计线资产）。
// 显示样式（高亮/吸顶条）全在设计线；这里只管把单号送到、把匹配算出来。

// 跳转时落钥匙：go=待办的 go 值，items=那张卡的 item 列表（[{code,date,party}]），n=总笔数。
// 当前岗位视角（岗位＋是否运维预览）；取不到就返回空串（不拦）
function _who() {
  try { var R = require('./role.js'); return String(R.getRole() || '') + (R.isPreview() ? '#p' : ''); } catch (e) { return ''; }
}
function dropLocate(go, items, n, open) {
  // items 正常是 [{code,date,party}]；但 data-items 绑串了、或被异常调用时可能不是数组，先兜住别抛
  var codes = (Array.isArray(items) ? items : []).map(function (x) { return x && x.code; })
    .filter(function (c) { return c && typeof c === 'string'; });
  if (!codes.length) return;                     // 没单号可定位（改单/注册审批那种）就不落，页面照旧跳顶部
  try {
    var v = { go: String(go || ''), codes: codes, n: Number(n) || codes.length };
    if (open) v.open = 1;   // C3：服务通知来的，高亮后接着进详情
    v.who = _who();   // 2026-10-04 夜（V1-4 第 2 件）：记落钥匙时的岗位视角，换身份 / 换预览岗位后旧钥匙作废
    wx.setStorageSync('todoLocate', v);
  } catch (e) {}
}

// 目标页取自己那份，取完即删；go 对不上返回 null（别的待办留下的钥匙不误伤本页）。
function takeLocate(go) {
  try {
    var v = wx.getStorageSync('todoLocate');
    if (v && v.who && v.who !== _who()) { wx.removeStorageSync('todoLocate'); return null; }   // 别的身份 / 视角落的，清掉不用
    if (v && v.go === go && Array.isArray(v.codes) && v.codes.length) {
      wx.removeStorageSync('todoLocate');
      return { codes: v.codes.slice(), n: Number(v.n) || v.codes.length, open: !!v.open };
    }
  } catch (e) {}
  return null;
}

// 2026-09-23 待办 2.3（审5）：从服务通知点进来带 ?locate=单号 —— 页面 onLoad 调这一句，
// 把它落成和待办卡同一把钥匙，onShow 里原来的 takeLocate 就会接住、滚过去、高亮。一个样子，不另造。
function locateFromQuery(go, q) {
  var c = q && q.locate ? String(q.locate) : '';
  try { c = decodeURIComponent(c); } catch (e) {}
  if (c) dropLocate(go, [{ code: c }], 1, true);
}

// 2026-09-28 C3（路由表-C2-v2-代码补充 §6.4，十三.2）：服务通知直达那一笔的详情——两步式。
// 父列表 onShow 接住钥匙、高亮那一张之后调这一句：navigateTo 详情（带 from=父列表），栈 = [父列表, 详情]；
// 进详情前给本页再落一把不带 open 的钥匙，返回时 onShow 接住，那一单还高亮。待办卡落的钥匙没有 open，照旧只高亮。
// 2026-09-28 d465（d 类演练）查出两处，审核定改：
//   ① 窗口里 onShow 再来一次，会把先落的回程钥匙提前取走，返回后不滚、不高亮 → 回程钥匙改到跳之前才落；
//   ② 窗口里又点了一次通知（本页被重开）或点去了别处，旧定时器照跳 → 到点先看本页还在不在栈顶，不在就不跳、也不落钥匙。
// 已知边界（和改前一样，不算失败）：getCurrentPages 拿不到时照旧跳；350ms 内离开又回到同一个实例，照旧跳一次（本来就该进的那一单）；
//   navigateTo 失败时回程钥匙留在本机，下次进这一页多高亮一次。
function openAfterFocus(go, loc, code, url) {
  if (!loc || !loc.open || loc.n !== 1 || !code || !url) return false;
  var ps = typeof getCurrentPages === 'function' ? getCurrentPages() : [], top = ps[ps.length - 1];
  setTimeout(function () {
    var now = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    if (top && now[now.length - 1] !== top) return;   // 这 350ms 里本页已不在栈顶（又点了一次通知被重开、或点去了别处）：不跳
    dropLocate(go, [{ code: code }], 1);   // 回程钥匙跳之前才落：窗口里 onShow 再来一次不会把它提前取走
    require('./go.js').go('navigateTo', url, { what: '单据详情', hard: true });
  }, 350);
  return true;
}

module.exports = { dropLocate: dropLocate, takeLocate: takeLocate, locateFromQuery: locateFromQuery, openAfterFocus: openAfterFocus };
