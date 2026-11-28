// -*- coding: utf-8 -*-
// 问795：非 sheet 的弹窗／确认卡开着时，藏当前页的页签条和浮动问AI（sheet 组件自己有同一套计数，这里与它共用 tb.__sheetN）。
// 用法：owner 是组件实例；开 → hold(owner)，收 → release(owner)；重复调用安全，组件卸载也要 release。
function find() {
  try {
    const ps = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    const pg = ps && ps.length ? ps[ps.length - 1] : null;
    if (!pg) return null;
    const tb = (typeof pg.getTabBar === 'function' && pg.getTabBar()) || (typeof pg.selectComponent === 'function' && pg.selectComponent('#tabbar'));
    return tb && typeof tb.setData === 'function' ? tb : null;
  } catch (e) { return null; }
}
function hold(owner) {
  if (owner._tbHeld) return;
  const tb = find();
  if (!tb) return;
  owner._tbHeld = tb;
  tb.__sheetN = (tb.__sheetN || 0) + 1;
  try { tb.setData({ hide: true }); } catch (e) { /* 页签条取不到就算了 */ }
}
function release(owner) {
  const tb = owner._tbHeld;
  if (!tb) return;
  owner._tbHeld = null;
  tb.__sheetN = Math.max(0, (tb.__sheetN || 0) - 1);
  if (tb.__sheetN === 0) { try { tb.setData({ hide: false }); } catch (e) { /* 同上 */ } }
}
module.exports = { hold: hold, release: release };
