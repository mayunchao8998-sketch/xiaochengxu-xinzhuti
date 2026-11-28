// 问1253：新闻详情页（热点、政策）。数据由大卡片「查看详情」经 globalData.newsDet 交来：{ list: 同类全部条目, i: 当前序 }；
// 没有交接（直接打开、重进）＝退回上一页。阅读原文只对公众号链接给（openOfficialAccountArticle），其余链接只给复制。
const EXP = require('./expert.js');
// 返回圆钮和胶囊都是 88rpx（44pt），跟系统胶囊中线对齐
function sysTop() {
  let sb = 20, top = 44, h = 32;
  try { const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); sb = w.statusBarHeight || 20; } catch (e) {}
  try { const m = wx.getMenuButtonBoundingClientRect(); if (m && m.height) { top = m.top + m.height / 2 - 22; h = m.height; } else { top = sb + 4; } } catch (e) { top = sb + 4; }
  return { top: top, h: h };
}
Page({
  data: { it: null, rel: [], menu: false, navTop: 44, navH: 32 },
  onLoad() {
    const g = (getApp() || {}).globalData || {}, d = g.newsDet;
    const t = sysTop(); this.setData({ navTop: t.top, navH: t.h });
    if (!d || !Array.isArray(d.list) || !d.list[d.i]) { this._back(); return; }
    this._list = d.list; this._show(d.i);
  },
  _show(i) {
    const it = this._list[i];
    this.setData({ it: it, rel: this._list.filter((x, j) => j !== i).slice(0, 3), menu: false });
    this._cur = i;
  },
  _back() {
    if (typeof getCurrentPages === 'function' && getCurrentPages().length > 1) wx.navigateBack({ delta: 1, fail: () => require('../../utils/go.js').goHome() }); else require('../../utils/go.js').goHome();   // 回不去时回本岗第一个页签（preflight 32/34/48：不裸 reLaunch）
  },
  onBack() { this._back(); },
  onRel(e) { const k = Number(e.currentTarget.dataset.k), j = this._list.findIndex(x => x.k === k); if (j >= 0) this._show(j); },
  onCopy() { const u = this.data.it && this.data.it.url; if (u) wx.setClipboardData({ data: u, success: () => wx.showToast({ title: '链接已复制', icon: 'success' }) }); },
  onOpen() { const u = this.data.it && this.data.it.url; if (u && this.data.it.oa) EXP.openOa(u); },
  onMenu() { this.setData({ menu: !this.data.menu }); },
  noop() {}
});
