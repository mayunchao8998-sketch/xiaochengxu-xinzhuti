// navsim · 2026-09-27 T7（62，Codex 第十轮 §三「同一对象能走通」）：照微信真规则的页面栈模拟，给导航演练断「最终栈」用。
// 只断言「调过 navigateTo」不算过——这里跳失败了栈就不动，演练按最终栈断言，真故障自然变红。
// 规则（基础库文档原文口径）：
//   navigateTo  目标是 tabBar 页 → fail；栈满 10 层 → fail；否则压栈
//   redirectTo  目标是 tabBar 页 → fail；否则替掉栈顶
//   switchTab   目标不是 tabBar 页 → fail；否则关掉所有非 tabBar 页，栈只剩这一格
//   reLaunch    任何页都行，栈只剩这一页
//   navigateBack 栈深 1 → fail；delta 超过栈深按栈底停
// 回调走微任务（真机是异步），settle() 只等微任务不等定时器——在 setTimeout 里跳页的，settle 完栈还没变，演练照样红。
// 故障注入：sim.breakNext(fn, n) 让接下来 n 次 fn 失败；sim.breakAll(fn) 一直失败；sim.heal() 全恢复。
const TABS = { '/pages/stock/index': 1, '/pages/add/index': 1, '/pages/list/index': 1, '/pages/planexport/index': 1, '/pages/mine/index': 1 };
const norm = u => '/' + String(u || '').split('?')[0].replace(/^\//, '');
let uid = 0;
function install(wx) {
  const sim = { stack: [], log: [], broken: {}, modals: [], sheets: [] };
  const entry = url => ({ route: norm(url).slice(1), url: String(url), uid: ++uid });
  const settleCb = (o, ok, errMsg) => Promise.resolve().then(() => {
    if (ok) { if (o && typeof o.success === 'function') o.success({ errMsg: 'ok' }); }
    else if (o && typeof o.fail === 'function') o.fail({ errMsg: errMsg });
    if (o && typeof o.complete === 'function') o.complete();
  });
  const hit = fn => { const b = sim.broken[fn]; if (!b) return false; if (b === Infinity) return true; sim.broken[fn] = b - 1; return true; };
  function api(fn, rule) {
    return function (o) {
      const url = o && o.url, rec = { fn: fn, url: url ? norm(url) : '', delta: o && o.delta, ok: false };
      sim.log.push(rec);
      if (hit(fn)) return settleCb(o, false, fn + ':fail 注入故障');
      const err = rule(o);
      rec.ok = !err;
      return settleCb(o, !err, err);
    };
  }
  wx.navigateTo = api('navigateTo', o => {
    const u = norm(o.url);
    if (TABS[u]) return 'navigateTo:fail can not navigateTo a tabbar page';
    if (sim.stack.length >= 10) return 'navigateTo:fail webview count limit exceed';
    sim.stack.push(entry(o.url)); return '';
  });
  wx.redirectTo = api('redirectTo', o => {
    const u = norm(o.url);
    if (TABS[u]) return 'redirectTo:fail can not redirectTo a tabbar page';
    sim.stack.splice(sim.stack.length - 1, 1, entry(o.url)); return '';
  });
  wx.switchTab = api('switchTab', o => {
    const u = norm(o.url);
    if (!TABS[u]) return 'switchTab:fail can not switch to no-tabBar page';
    if (String(o.url).indexOf('?') >= 0) return 'switchTab:fail url 不许带参数';
    sim.stack = [entry(o.url)]; return '';
  });
  wx.reLaunch = api('reLaunch', o => { sim.stack = [entry(o.url)]; return ''; });
  wx.navigateBack = api('navigateBack', o => {
    if (sim.stack.length <= 1) return 'navigateBack:fail cannot navigate back at first page.';
    const d = Math.max(1, Number((o && o.delta) || 1));
    sim.stack.splice(Math.max(1, sim.stack.length - d)); return '';
  });
  wx.showModal = o => { sim.modals.push(o); if (o && typeof o.success === 'function') Promise.resolve().then(() => o.success({ confirm: true, cancel: false })); };
  // 动作表：演练先 sim.sheetPick = n 定点哪一格；没定就当他没点（不回调）
  wx.showActionSheet = o => { sim.sheets.push(o); const n = sim.sheetPick; if (n != null && o && typeof o.success === 'function') Promise.resolve().then(() => o.success({ tapIndex: n })); };
  globalThis.getCurrentPages = () => sim.stack.slice();
  sim.set = urls => { sim.stack = urls.map(entry); sim.log = []; sim.modals = []; sim.sheets = []; sim.sheetPick = null; return sim.stack; };
  sim.routes = () => sim.stack.map(p => '/' + p.route);
  sim.top = () => { const p = sim.stack[sim.stack.length - 1]; return p ? '/' + p.route : ''; };
  sim.breakNext = (fn, n) => { sim.broken[fn] = n || 1; };
  sim.breakAll = fn => { sim.broken[fn] = Infinity; };
  sim.heal = () => { sim.broken = {}; };
  sim.fns = () => sim.log.map(r => r.fn + (r.ok ? '' : '✗') + (r.url ? ' ' + r.url : ''));
  sim.settle = async () => { for (let i = 0; i < 60; i++) await null; };
  return sim;
}
module.exports = { install: install, TABS: TABS, norm: norm };
