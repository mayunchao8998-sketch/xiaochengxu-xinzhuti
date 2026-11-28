// 2026-10-19 问088 L424 客户详情＋跟进话术草稿：成交规格、上次价、上次时间由服务端按本人名下订单现算；草稿过自检（不带进价），只在站内复制，不外发。
const { call } = require('../../../utils/api.js');

Page({
  data: { lite: false, party: '', loaded: false, error: '', f: null, show: false, busy: false, copied: false },
  onLoad(q) {
    const party = q.party ? decodeURIComponent(q.party) : '';
    this._v = 0;
    this.setData({ lite: require('../../../utils/lite.js').lite(), party });
    this.load(0, false);
  },
  load(v, open) {
    call('qCustFollow', { party: this.data.party, variant: v }).then(d => {
      this.setData({ loaded: true, error: '', f: (d && d.follow) || null, copied: false, show: open ? true : this.data.show, busy: false });
    }).catch(err => this.setData({ loaded: true, busy: false, error: String((err && err.message) || '没加载出来，请稍后再试').slice(0, 60) }));
  },
  open() { if (this.data.f) this.setData({ show: true, copied: false }); },
  close() { this.setData({ show: false }); },
  another() { if (this.data.busy) return; this._v = (this._v + 1) % 2; this.setData({ busy: true }); this.load(this._v, true); },
  copy() {
    const f = this.data.f; if (!f || !f.checked) return;
    wx.setClipboardData({ data: f.text, success: () => this.setData({ copied: true }) });
  }
});
