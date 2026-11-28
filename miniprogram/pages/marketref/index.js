// 问088 L427／L430：内部行情详情。行情来源三要素（站名、标题、页龄）；页龄＝现在－抓取时刻，没有抓取时刻写「页龄未知」，不写「最新」。
// 抓不到明说，给「拍行情截图」：识别结果先给人核，点「采用」才写参考行情（不碰指导价）。客户的 pages/market 不动。
const { askFull, upPath } = require('../../utils/ai.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默

const money = n => (Math.round(Number(n) * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const signed = n => (n > 0 ? '+' : '') + money(n);
const p2 = n => ('0' + n).slice(-2);
const mdhm = ms => { const d = new Date(ms + 8 * 3600000); return p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };

function viewOf(r, spec) {
  const rows = (r.rows || []).map(x => Object.assign({}, x, { priceText: money(x.price), deltaText: x.delta === null ? '—' : signed(x.delta), deltaUp: x.delta > 0, deltaDn: x.delta < 0 }));
  const one = spec ? rows.filter(x => x.spec === spec)[0] || null : null;
  return { rows: rows, one: one };
}

Page({
  data: { lite: false, loading: true, error: '', spec: '', rows: [], one: null, fetch: null, bar: '', barTag: false, shot: null, shotBusy: false, adopting: false },
  onLoad(q) {
    try { this.setData({ lite: require('../../utils/lite.js').lite(), spec: decodeURIComponent(String((q && q.spec) || '')) }); } catch (e) { this.setData({ spec: '' }); }
    this.load(true);
  },
  onPullDownRefresh() { this.load(true); wx.stopPullDownRefresh && wx.stopPullDownRefresh(); },
  load(fresh) {
    this.setData({ loading: true, error: '' });
    askFull('marketRefList', { fresh: !!fresh }).then(r => {
      if (!r || !r.ok || !r.data) { this.setData({ loading: false, error: '现在没能读到，稍后再试。' }); return; }
      const f = r.data.fetch || {}, v = viewOf(r.data, this.data.spec);
      const failed = f.state === 'fail';
      this.setData({ loading: false, rows: v.rows, one: v.one, fetch: f, bar: failed ? '这个网页抓不到' : '', barTag: !!f.dynamic, shot: failed || this.data.shot ? this.data.shot : null });
    }).catch(() => this.setData({ loading: false, error: '现在没能读到，稍后再试。' }));
  },
  openSpec(e) { go('navigateTo', '/pages/marketref/index?spec=' + encodeURIComponent(String(e.currentTarget.dataset.spec || '')), { what: '行情详情' }); },
  skip() { this.setData({ bar: '', shot: null }); },
  snap() {
    if (this.data.shotBusy) return;
    wx.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], success: res => {
      const f = res && res.tempFiles && res.tempFiles[0];
      if (!f) return;
      const ext = (String(f.tempFilePath || '').split('.').pop() || 'jpg').toLowerCase();
      this.setData({ shotBusy: true });
      upPath('marketshot/', ext).then(path => wx.cloud.uploadFile({ cloudPath: path, filePath: f.tempFilePath })).then(up => askFull('marketShot', { fileID: up.fileID })).then(r => {
        if (!r || !r.ok || !r.data || !(r.data.rows || []).length) { this.setData({ shotBusy: false, shot: { fail: true } }); return; }
        const rows = r.data.rows.map(x => ({ spec: x.spec, price: x.price, priceText: money(x.price) }));
        this.setData({ shotBusy: false, shot: { rows: rows, shotAt: r.data.shotAt, shotAtText: mdhm(r.data.shotAt), site: (this.data.fetch && this.data.fetch.site) || '' } });
      }).catch(() => this.setData({ shotBusy: false, shot: { fail: true } }));
    } });
  },
  adopt() {
    const s = this.data.shot;
    if (!s || !s.rows || this.data.adopting) return;
    this.setData({ adopting: true });
    askFull('marketRefAdopt', { rows: s.rows.map(x => ({ spec: x.spec, price: x.price })), shotAt: s.shotAt }).then(r => {
      this.setData({ adopting: false });
      if (!r || !r.ok) { wx.showToast({ title: '没能采用，稍后再试', icon: 'none' }); return; }
      this.setData({ shot: null, bar: '' });
      this.load(false);
    }).catch(() => { this.setData({ adopting: false }); wx.showToast({ title: '没能采用，稍后再试', icon: 'none' }); });
  }
});
