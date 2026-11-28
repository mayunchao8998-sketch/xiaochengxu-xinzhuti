// 问088 L396 AI 授权：已放行的类别（放行日期、已用次数、最近使用）和放行历史；撤销走半屏确认。
// 只读本人的（服务端按 userId 隔离）；类别只有三个：起草提货计划、设置提醒、发送站内通知。不读密钥。
const { askFull } = require('../../utils/ai.js');

Page({
  data: { lite: false, loading: true, error: '', tab: 'on', on: [], hist: [], rvCat: '', busy: false },
  onLoad() {
    try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {}
    this.load();
  },
  retry() { this.load(); },
  load() {
    this.setData({ loading: true, error: '' });
    return askFull('grantList', {}).then(r => {
      if (!r || !r.ok || !r.data) { this.setData({ loading: false, error: '现在没能读到，稍后再试。' }); return; }
      this.setData({ loading: false, on: r.data.on || [], hist: r.data.hist || [] });
    }, () => this.setData({ loading: false, error: '现在没能读到，稍后再试。' }));
  },
  pickTab(e) { const t = String(e.currentTarget.dataset.t || ''); if (t === 'on' || t === 'hist') this.setData({ tab: t }); },
  askRevoke(e) { this.setData({ rvCat: String(e.currentTarget.dataset.cat || '') }); },
  cancelRevoke() { this.setData({ rvCat: '' }); },
  doRevoke() {
    const cat = this.data.rvCat;
    if (!cat || this.data.busy) return;
    this.setData({ busy: true });
    askFull('grantRevoke', { cat: cat }).then(r => {
      this.setData({ busy: false, rvCat: '' });
      if (!r || !r.ok) { wx.showToast({ title: (r && r.msg) || '没撤成', icon: 'none' }); return; }
      wx.showToast({ title: '已撤销', icon: 'none' });
      this.load();
    }, () => { this.setData({ busy: false }); wx.showToast({ title: '网络连接失败', icon: 'none' }); });
  },
  onPullDownRefresh() { this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); }
});
