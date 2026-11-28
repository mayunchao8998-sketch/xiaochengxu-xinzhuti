// C2 外壳页（2026-09-24 C2 批 3-2 / 3-4 / 3-6；审核同意：本岗保留原页、别岗挂模块）。
// 把一个真页签页（add / list / planexport）包成「槽」：本岗照原页跑；别岗（按 utils/slot.js 此刻这个槽代表的逻辑页）挂对应的 pg-* 模块，
// 页面各生命周期第一行就转给模块，原页那一支一行不跑、一个接口不调（同 stock 槽挂 pg-spot 的做法）。
//
// 身份按本机岗位（role.getRole，运维预览时是预览岗位——和底栏同一份）当场定，不等网络：
//   本岗的原页行为和改之前逐帧一样；别岗这一格原来就是 reLaunch 原页，现在是同槽模块。服务端各接口照旧按真身份拦，本机岗位只决定挂哪个界面。
//
// mods：{ '/pages/<逻辑页>/index': '<模块键>' }，wxml 里 <pg-x id="mod" wx:if="{{modKey === '<模块键>'}}" />，原页内容包 wx:if="{{!modKey}}"
const LIFE = ['onShow', 'onHide', 'onUnload', 'onPullDownRefresh', 'onReachBottom', 'onPageScroll'];

module.exports = function slothost(cfg, phys, mods) {
  const orig = {};
  ['onLoad'].concat(LIFE).forEach(k => { orig[k] = cfg[k]; });
  const mod = self => self.selectComponent('#mod');
  cfg.data = Object.assign({ modKey: '' }, cfg.data || {});
  cfg.onLoad = function (q) {
    this._q = q || {};
    const R = require('./role.js'), SLOT = require('./slot.js');
    const role = R.getRole();
    const key = mods[SLOT.logicalOf(phys, role)] || '';
    this._mod = key;
    if (key) {
      this.setData({ modKey: key }, () => {
        const m = mod(this);
        if (m) { m.query(this._q); if (this._visible) m.show(); return; }   // 设计 C2-a：先 query 再 show
        // 问109：模块在分包里（跨分包异步组件）时，此刻还只是占位、取不到实例；到位后再 query / show（最多等 5 秒）
        let n = 0;
        const wait = () => {
          if (this._hostGone) return;
          const mm = mod(this);
          if (mm && typeof mm.query === 'function') { mm.query(this._q); if (this._visible) mm.show(); return; }
          if (++n < 100) setTimeout(wait, 50);
        };
        setTimeout(wait, 50);
      });
      return;
    }
    if (orig.onLoad) return orig.onLoad.call(this, q);
  };
  cfg.onShow = function () {
    this._visible = true;
    // 2026-09-29 审核（体验版真机）：挂哪个界面只在 onLoad 定过一次；之后本机岗位变了（切页签视图、同一台手机换账号），
    // 这一格还活着就沿用旧界面——业务经理的「计划」格显示成库管的计划出库原页。这里每次 onShow 重算，不一样就重开本页
    const R = require('./role.js'), SLOT = require('./slot.js');
    if ((mods[SLOT.logicalOf(phys, R.getRole())] || '') !== this._mod) {
      require('./go.js').go('reLaunch', phys, { what: '这一页', hard: true });
      return;
    }
    if (this._mod) {
      const m = mod(this); if (m) m.show();
      if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
      return;
    }
    if (orig.onShow) return orig.onShow.apply(this, arguments);
  };
  cfg.onHide = function () {
    this._visible = false;
    if (this._mod) { const m = mod(this); if (m) m.hide(); return; }
    if (orig.onHide) return orig.onHide.apply(this, arguments);
  };
  cfg.onUnload = function () {
    this._hostGone = true;
    if (this._mod) { const m = mod(this); if (m) m.unload(); return; }
    if (orig.onUnload) return orig.onUnload.apply(this, arguments);
  };
  cfg.onPullDownRefresh = function () {
    if (this._mod) { const m = mod(this); if (m) m.pullDown(); else wx.stopPullDownRefresh(); return; }
    if (orig.onPullDownRefresh) return orig.onPullDownRefresh.apply(this, arguments);
    wx.stopPullDownRefresh();
  };
  cfg.onReachBottom = function () {
    if (this._mod) { const m = mod(this); if (m) m.reachBottom(); return; }
    if (orig.onReachBottom) return orig.onReachBottom.apply(this, arguments);
  };
  // 2026-09-24 第 1-2 批 F4：底栏切页签前问 canLeave——挂着模块的转给模块（草稿在模块里），本岗原页照旧问原页
  const origLeave = cfg.canLeave;
  cfg.canLeave = function (done) {
    if (this._mod) { const m = mod(this); return m && typeof m.canLeave === 'function' ? m.canLeave(done) : true; }
    return typeof origLeave === 'function' ? origLeave.call(this, done) : true;
  };
  cfg.onPageScroll = function (e) {
    if (this._mod) { const m = mod(this); if (m) m.pageScroll(e); return; }
    if (orig.onPageScroll) return orig.onPageScroll.apply(this, arguments);
  };
  return cfg;
};
