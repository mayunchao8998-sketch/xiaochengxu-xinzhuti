// 键盘弹起时让页底固定浮条让位（2026-09-23 返修 B2，用户真机连报「和键盘打架」）。
// 原来 plan / detail 各自只挂 wx.onKeyboardHeightChange 一路：这个事件有的机型不来，浮条就一直盖在正在填的那一格上。
// 现在两路一起认，谁先到算谁：
//   ① 键盘高度事件（height > 0 = 弹起，0 = 收起）；
//   ② 输入框 focus / blur 兜底：focus 立刻藏；blur 后 150ms 才放回来——期间点了下一个输入框（先 blur 后 focus）就一直藏着，不闪。
// 放回来这一路是保险：**哪怕高度事件永远不来，失焦后浮条也一定回来**，不会把「提交」永久藏掉。
// 页面只认 data.kb（true = 藏）；wxml 给浮条加 {{kb ? 'kbhide' : ''}}。
function set(page, on) { if (!!page.data.kb !== !!on) page.setData({ kb: !!on }); }

function attach(page) {
  page._kb = function (res) { clearTimeout(page._kbT); set(page, !!(res && res.height > 0)); };
  if (wx.onKeyboardHeightChange) wx.onKeyboardHeightChange(page._kb);
}
function detach(page) {
  clearTimeout(page._kbT);
  if (page._kb && wx.offKeyboardHeightChange) wx.offKeyboardHeightChange(page._kb);
  page._kb = null;
}
function focus(page) { clearTimeout(page._kbT); set(page, true); }
function blur(page) {
  clearTimeout(page._kbT);
  page._kbT = setTimeout(function () { set(page, false); }, 150);
}

module.exports = { attach: attach, detach: detach, focus: focus, blur: blur };
