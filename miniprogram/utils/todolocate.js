// 待办卡「点了直接定位到那一笔」：全项目一份（2026-09-19 马超实机反馈）。
// 分工：goTodo（todonav.js）跳转前把这批待办的单号落进本地钥匙 todoLocate；
//       目标页 onShow 用 takeLocate(go) 取自己那份，取完即删（一次性，跟 openDocFilter 同套路）。
// 口径（aa审核 2026-09-19 定）：
//   n===1 —— 滚到那一张卡 + 外层包一层 .todofocus-wrap 柔光高亮（样式在 app.wxss，设计线资产，别动）；
//   n>1  —— 目标页筛成只剩这几笔 + 顶部吸顶一条 <todobar n>「看全部」出口（设计线资产）。
// 显示样式（高亮/吸顶条）全在设计线；这里只管把单号送到、把匹配算出来。

// 跳转时落钥匙：go=待办的 go 值，items=那张卡的 item 列表（[{code,date,party}]），n=总笔数。
function dropLocate(go, items, n) {
  // items 正常是 [{code,date,party}]；但 data-items 绑串了、或被异常调用时可能不是数组，先兜住别抛
  var codes = (Array.isArray(items) ? items : []).map(function (x) { return x && x.code; })
    .filter(function (c) { return c && typeof c === 'string'; });
  if (!codes.length) return;                     // 没单号可定位（改单/注册审批那种）就不落，页面照旧跳顶部
  try {
    wx.setStorageSync('todoLocate', { go: String(go || ''), codes: codes, n: Number(n) || codes.length });
  } catch (e) {}
}

// 目标页取自己那份，取完即删；go 对不上返回 null（别的待办留下的钥匙不误伤本页）。
function takeLocate(go) {
  try {
    var v = wx.getStorageSync('todoLocate');
    if (v && v.go === go && Array.isArray(v.codes) && v.codes.length) {
      wx.removeStorageSync('todoLocate');
      return { codes: v.codes.slice(), n: Number(v.n) || v.codes.length };
    }
  } catch (e) {}
  return null;
}

// 2026-09-23 待办 2.3（审5）：从服务通知点进来带 ?locate=单号 —— 页面 onLoad 调这一句，
// 把它落成和待办卡同一把钥匙，onShow 里原来的 takeLocate 就会接住、滚过去、高亮。一个样子，不另造。
function locateFromQuery(go, q) {
  var c = q && q.locate ? String(q.locate) : '';
  try { c = decodeURIComponent(c); } catch (e) {}
  if (c) dropLocate(go, [{ code: c }], 1);
}

module.exports = { dropLocate: dropLocate, takeLocate: takeLocate, locateFromQuery: locateFromQuery };
