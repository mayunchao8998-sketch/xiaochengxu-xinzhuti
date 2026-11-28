// 全局底部渐进模糊（设计 26）：带上沿＝悬浮元素上沿（不再往上伸）、带高＝anchor＋安全区、带内自上而下半径 0→16（5 层叠加）、悬浮元素保持清晰；只在底下还有可滚内容时出现。
// anchor＝本页最高悬浮元素上沿到屏底的距离（rpx，不含安全区）。lite 由 app.js 注入 data.lite，降级用同高度底色渐变。
// after＝页面滚过多少 px 才出层（客户静止首屏的「现货在库」大数卡不被糊）；
// bar＝不画层，只把 anchor 告诉宿主页的页签条里那一层（plan／salesplan 的提交条比页签条高）；本标记被卸下时页签条回到默认 156。
const gate = require('../../utils/sheetgate.js');   // 问142：半屏开着不出层
const DEF = 156;
function tabBarOf() {
  try {
    const ps = getCurrentPages(); const pg = ps && ps[ps.length - 1];
    return pg && ((typeof pg.getTabBar === 'function' && pg.getTabBar()) || (typeof pg.selectComponent === 'function' && pg.selectComponent('#tabbar'))) || null;
  } catch (e) { return null; }
}
Component({
  properties: { anchor: { type: Number, value: DEF }, after: { type: Number, value: 0 }, bar: { type: Boolean, value: false }, show: { type: Boolean, value: true } },
  data: { on: false, kb: false },
  lifetimes: {
    attached() {
      if (this.data.bar) { this._tell(this.data.anchor, this.data.after); return; }
      this._kb = res => { const k = !!(res && res.height > 0); if (k !== this.data.kb) this.setData({ kb: k }); };
      if (wx.onKeyboardHeightChange) wx.onKeyboardHeightChange(this._kb);
      this._go();
    },
    detached() {
      if (this.data.bar) { this._tell(DEF, 0, true); return; }
      if (this._kb && wx.offKeyboardHeightChange) wx.offKeyboardHeightChange(this._kb);
      this._stop();
    }
  },
  pageLifetimes: {
    show() { if (!this.data.bar) this._go(); },
    hide() { this._stop(); }
  },
  methods: {
    _tell(n, after, quiet) {
      const set = () => { const tb = tabBarOf(); if (tb && tb.setData) { tb.setData({ fadeAnchor: n, fadeAfter: after }); return true; } return false; };
      if (!set() && !quiet) setTimeout(set, 120);
    },
    _go() {
      this._stop();
      try { const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); this._h = w.windowHeight; } catch (e) { this._h = 0; }
      this._m(); this._t = setInterval(() => this._m(), 400);
    },
    _stop() { if (this._t) { clearInterval(this._t); this._t = null; } },
    _m() {
      try {
        wx.createSelectorQuery().selectViewport().scrollOffset(r => {
          if (!r || !this._t || !this.data.show) return;
          const on = gate.n === 0 && r.scrollHeight - r.scrollTop - this._h > 2 && r.scrollTop > this.data.after;
          if (on !== this.data.on) this.setData({ on: on });
        }).exec();
      } catch (e) {}
    }
  }
});
