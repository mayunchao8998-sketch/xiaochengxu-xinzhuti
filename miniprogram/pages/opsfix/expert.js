// 问981（定稿图 F／G）：运维只看、只下架的专家观点列表。数据由 Muse 推送、hy4 提炼、程序自动上架（见 cloudfunctions/expertIngest）；
// 这里没有新增和编辑入口；下架只许运维（服务端再判一遍），下架后前端专家观点块不再出。
const { askFull } = require('../../utils/ai.js');
const { guardPage } = require('../../utils/role.js');

Page({
  data: { loaded: false, err: '', live: [], expired: [], sheet: null, busy: false },
  onLoad() { guardPage(['admin']); },
  onShow() { this.load(); },
  load() {
    askFull('expertAdminList', {}).then(r => {
      if (!r || !r.ok || !r.data) { this.setData({ loaded: true, err: (r && r.msg) || '没读到' }); return; }
      this.setData({ loaded: true, err: '', live: r.data.live || [], expired: r.data.expired || [] });
    }).catch(() => this.setData({ loaded: true, err: '没读到' }));
  },
  openOff(e) {
    const g = e.currentTarget.dataset.g === 'e' ? this.data.expired : this.data.live;
    const it = g[Number(e.currentTarget.dataset.i)];
    if (it) this.setData({ sheet: it });
  },
  closeOff() { if (!this.data.busy) this.setData({ sheet: null }); },
  noop() {},
  off() {
    const it = this.data.sheet;
    if (!it || this.data.busy) return;
    this.setData({ busy: true });
    askFull('expertOff', { id: it.id }).then(r => {
      this.setData({ busy: false });
      if (!r || !r.ok) { wx.showToast({ title: (r && r.msg) || '没下架成功，请稍后再试', icon: 'none' }); return; }
      this.setData({ sheet: null });
      wx.showToast({ title: '已下架', icon: 'none' });
      this.load();
    }).catch(() => { this.setData({ busy: false }); wx.showToast({ title: '没下架成功，请稍后再试', icon: 'none' }); });
  }
});
