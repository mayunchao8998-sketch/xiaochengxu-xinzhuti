// 2026-10-17 Q10 错题详情（只运维）：问、混元答、没过的原因。
const { askFull } = require('../../utils/ai.js');

Page({
  data: { gx: 0, gy: 0, lite: false, loading: true, error: '', canRetry: false, vm: null },
  onLoad(q) {
    try { wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] }); } catch (e) { /* 旧基础库没有就算了 */ }
    this._id = q && q.runId; this._item = q && q.id;
    const ok = /^[A-Za-z0-9_-]{1,64}$/;
    if (require('../../utils/role.js').getRole() !== 'admin' || !ok.test(String(this._id || '')) || !ok.test(String(this._item || ''))) { this._no = true; this.setData({ loading: false, error: '无权限' }); return; }
    this.setData({ lite: require('../../utils/lite.js').lite() });
    try { wx.setNavigationBarTitle({ title: this._item }); } catch (e) { /* 标题只是方便看 */ }
    this.load();
  },
  load() {
    this.setData({ loading: true, error: '', canRetry: false });
    return askFull('examItem', { runId: this._id, id: this._item }).then(r => {
      if (!r || !r.ok || !r.data) { this.setData({ loading: false, error: (r && r.msg) || '没读到这道题，请重试', canRetry: true }); return; }
      this.setData({ loading: false, vm: r.data });
    }).catch(() => this.setData({ loading: false, error: '没读到这道题，请重试', canRetry: true }));
  },
  retry() { if (!this._no) this.load(); }
});
