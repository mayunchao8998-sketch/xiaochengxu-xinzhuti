// C2（2026-09-24，路由表-C2-v2 主稿 §一-④）：把一份 Page 选项做成槽内模块（Component），逻辑一份、两处用。
// 原页 `pages/x/index.js` 照旧 `Page(require('./logic.js'))`（兜底、深链、演练都还走它）；槽位里挂 `components/pg-x`，
// 它的 JS 是 `Component(pagecomp(require('../../pages/x/logic.js'), '/pages/x/index'))`。
//
// 外壳 → 模块的转发接口（主稿 §一-④）：show / hide / unload / pullDown / reachBottom / pageScroll(scrollTop) / query(options) / canLeave()
// 模块里页面级能力的替身：this.route（逻辑页）、this.getTabBar()（宿主页的底栏）、this.options（query 参数）。
// setData 在模块卸下后调用会被吞掉（同 app.js 给 Page 包的 _alive 保护）。
const LIFE = { onLoad: 1, onShow: 1, onHide: 1, onUnload: 1, onReady: 1, onPullDownRefresh: 1, onReachBottom: 1, onPageScroll: 1, onShareAppMessage: 1, onShareTimeline: 1 };

function hostPage() {
  try { const ps = getCurrentPages(); return ps && ps.length ? ps[ps.length - 1] : null; } catch (e) { return null; }
}

// 2026-09-24 口径审查 4（审核定，C2 接线前置）：模块样式隔离——addGlobalClass 会把宿主页（stock）的同名类（page、card、srow…14 个）
// 也放进来。一律 styleIsolation:'isolated'；模块要用的全局样式在它自己的 wxss 头一行 @import app.wxss
module.exports = function pagecomp(opts, logicalRoute) {
  const methods = {};
  Object.keys(opts).forEach(function (k) {
    if (k === 'data' || LIFE[k]) return;
    if (typeof opts[k] === 'function') methods[k] = opts[k];
  });
  const call = function (self, name, args) { const f = opts[name]; if (typeof f === 'function') return f.apply(self, args || []); };
  Object.assign(methods, {
    // —— 外壳调这些 ——
    query: function (options) {
      this.options = options || {};
      if (this._loaded) return;
      this._loaded = true; call(this, 'onLoad', [this.options]); call(this, 'onReady');
      if (this._pendingShow) { this._pendingShow = false; this.show(); }
    },
    // 设计 C2-a（2026-09-24）：show 不自己补 query——原来没加载时先拿空参数跑 onLoad，外壳随后传进来的 locate 等定位参数就丢了。
    // 外壳保证先 query(options) 再 show()；还没 query 就 show 的，这一次不跑（等 query）
    show: function () { if (!this._loaded) { this._pendingShow = true; return; } this._shown = true; call(this, 'onShow'); },
    hide: function () { this._shown = false; call(this, 'onHide'); },
    unload: function () { if (this._unloaded) return; this._unloaded = true; call(this, 'onUnload'); },
    pullDown: function () { if (typeof opts.onPullDownRefresh === 'function') call(this, 'onPullDownRefresh'); else wx.stopPullDownRefresh(); },
    reachBottom: function () { call(this, 'onReachBottom'); },
    pageScroll: function (e) { call(this, 'onPageScroll', [e]); },
    canLeave: function (done) { return typeof opts.canLeave === 'function' ? opts.canLeave.call(this, done) : true; },   // 2026-09-24 第 1-2 批 F4：带上「选完再走」的回调
    // —— 页面级能力的替身 ——
    getTabBar: function () { const h = hostPage(); return h && typeof h.getTabBar === 'function' ? h.getTabBar() : null; }
  });
  return {
    options: { styleIsolation: 'isolated', multipleSlots: true },
    data: JSON.parse(JSON.stringify(opts.data || {})),
    lifetimes: {
      created: function () {
        this.route = String(logicalRoute || '').replace(/^\//, '');
        // 2026-10-06 修件 wff：非函数的顶层键（如 plan 的 _draftKeys）Component 不收，照 Page 的样子深拷挂到实例上——缺了它 plan onLoad 末行 DB.attach 抛错，「提计划」一直「正在载入计划…」
        Object.keys(opts).forEach(k => { if (k !== 'data' && !LIFE[k] && typeof opts[k] !== 'function' && opts[k] !== undefined) this[k] = JSON.parse(JSON.stringify(opts[k])); });
        const raw = this.setData;
        const self = this;
        this.setData = function (d, cb) { if (self._unloaded) return; return raw.call(self, d, cb); };
      },
      detached: function () { this.unload(); }
    },
    methods: methods
  };
};
