// 问1253：新闻大卡片。接口：item＝newsView 条目（含 cat／img）；事件 close（点空白、下滑）、more（查看详情）。复制链接在组件内做。
Component({
  properties: { item: { type: Object, value: null } },
  methods: {
    noop() {},
    onClose() { this.triggerEvent('close'); },
    onMore() { this.triggerEvent('more'); },
    onCopy() {
      const u = this.data.item && this.data.item.url;
      if (u) wx.setClipboardData({ data: u, success: () => wx.showToast({ title: '链接已复制', icon: 'success' }) });
    },
    onImgErr() { this.setData({ 'item.img': '' }); },   // 真图加载失败＝整块图区撤掉，不留空框
    pStart(e) { this._y0 = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : null; },
    pEnd(e) { const y = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : null; if (this._y0 !== null && y !== null && y - this._y0 > 40) this.onClose(); }
  }
});
