// 问088 L397 月度回顾：本人这个月问了几次、AI 帮了几件、导出几张；只出次数不出钱数，仅本人可见。
// 要先开「AI 记住」（服务端 recapOn 标记）；没开就只给「去开启」。可翻最近 12 个月，本月右箭头置灰。
const { askFull } = require('../../utils/ai.js');

Page({
  data: { lite: false, loading: true, error: '', off: false, label: '', ym: '', canPrev: false, canNext: false, cells: [], top: [], did: [] },
  onLoad() {
    try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {}
    this.load('');
  },
  load(ym) {
    this.setData({ loading: true, error: '' });
    return askFull('recap', ym ? { ym: ym } : {}).then(r => {
      if (!r || !r.ok || !r.data) { this.setData({ loading: false, error: (r && r.msg) || '现在没能读到，稍后再试。' }); return; }
      const d = r.data;
      this.setData({ loading: false, off: d.off === true, label: d.label, ym: d.ym, canPrev: !!d.canPrev, canNext: !!d.canNext, cells: d.cells || [], top: d.top || [], did: d.did || [] });
    }, () => this.setData({ loading: false, error: '现在没能读到，稍后再试。' }));
  },
  // 问1192：页顶统一分段条（components/bookbar）切账后重取；读接口是否带账以 utils/curbook.FOLLOW 为准
  onBookChange() { this.load(this.data.ym || ''); },
  shift(n) {
    const m = /^(\d{4})-(\d{2})$/.exec(this.data.ym || '');
    if (!m) return;
    const v = Number(m[1]) * 12 + Number(m[2]) - 1 + n, y = Math.floor(v / 12), mo = v % 12 + 1;
    this.load(y + '-' + (mo < 10 ? '0' : '') + mo);
  },
  prev() { if (this.data.canPrev && !this.data.loading) this.shift(-1); },
  next() { if (this.data.canNext && !this.data.loading) this.shift(1); },
  turnOn() {
    if (this._busy) return;
    this._busy = true;
    askFull('recapMemOn', {}).then(r => {
      this._busy = false;
      if (!r || !r.ok) { wx.showToast({ title: (r && r.msg) || '没开成', icon: 'none' }); return; }
      this.load(this.data.ym);
    }, () => { this._busy = false; wx.showToast({ title: '网络连接失败', icon: 'none' }); });
  },
  onPullDownRefresh() { this.load(this.data.ym).then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); }
});
