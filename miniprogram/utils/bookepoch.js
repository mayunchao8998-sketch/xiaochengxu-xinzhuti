// 问1300-06（用户：看板首页一切换其他单位，小程序所有数据、功能立马切换到对应的单位）：
// 账本版本 curbook.epoch() 换账加一。每个页面第一次 onShow 记下版本，之后再 onShow 发现版本变了＝换过账：
//   作废本页「刚读过」标记（live.fresh 不再跳过）→ 页面自己的 onBookSwitch（清搜索、分页游标、草稿、半屏选项）→ 没有就走 load／refresh 重取。
// 在 app.js 的 Page 外壳里统一挂，不分散到各页；提货任务页不挂（冻结）。
const CURBOOK = require('./curbook.js');
const SKIP = { 'pages/wxtask/index': 1, 'pages/welcome/index': 1, 'pages/agreement/index': 1, 'pages/aiask/index': 1, 'pages/aiask/snap/index': 1 };   // 提货任务页冻结；欢迎、协议页不含账本数据；问AI 页外观冻结（账本由 AI 取数带）
function onShow(page, route) {
  if (!page || SKIP[route]) return false;
  // 问1300-15：看板自己带账分段（bookSel），别的页的 bookbar 换了全局账再回到看板，看板自己的 onShow 会把全局账改回 bookSel——
  // 在它之前先让看板认全局账（只认本人账本清单里有的），下面版本一变就走看板自己的 load 重取
  if (typeof page.pickBook === 'function' && page.data && page.data.bookSel && page.data.bookTabs && page.data.bookTabs.length) {
    const cur = CURBOOK.get();
    if (cur !== page.data.bookSel && page.data.bookTabs.some(function (t) { return t.k === cur; })) {
      page._heroDone = false; page._ringDrawn = false;
      page.setData({ bookSel: cur });
      page._useBookCache = !!(page._bootBooks && page._bootBooks[cur]);
    }
  }
  const ep = CURBOOK.epoch();
  if (page._bookEp === undefined) { page._bookEp = ep; return false; }
  if (page._bookEp === ep) return false;
  page._bookEp = ep;
  page._liveOkAt = 0; page._okAt = 0; page._bkLoaded = undefined;
  if (typeof page.onBookSwitch === 'function') { page.onBookSwitch(); return true; }
  const f = ['load', 'refresh', 'reload'].filter(function (n) { return typeof page[n] === 'function'; })[0];
  if (f) page[f]();
  else if (typeof page.onLoad === 'function') page.onLoad(page.options || {});   // 问1300-09：没有 load／refresh／reload 的页（结算、月末试结、计划、应收等）按进页时的参数重新进一遍，不留旧账数
  return true;
}
// 页面自己就是换账的那一页（看板、带分段条的页）：它已经按新账重取过，别再被外壳重取一遍
function stamp(page) { if (page) page._bookEp = CURBOOK.epoch(); }
module.exports = { onShow, stamp };
