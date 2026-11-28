// 2026-10-15 G04 先处理哪个规格：只给规格级建议（规格、建议吨、库龄档、每日利息）。数全由服务端 qPriority 算好。
// 公司领导可展开「账面成本层」（页面不再显示「账面成本层，不是实物批次」说明字，10-24 审核裁定）；分公司／部门领导服务端只给规格和库龄档，这里不藏、不补。
const { askFull } = require('../../utils/ai.js');
const blank = n => n === null || n === undefined || n === '' || isNaN(Number(n));
// 定位小数后加千分位：元 2 位、吨 3 位（CLAUDE.md 小数位口径，10-24 问085 乙3 核图补）
const dec = (n, d) => { const v = Number(n), s = Math.abs(v).toFixed(d), i = s.indexOf('.'); const g = (i < 0 ? s : s.slice(0, i)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (v < 0 && Number(s) !== 0 ? '−' : '') + g + (i < 0 ? '' : s.slice(i)); };
const f = n => (blank(n) ? '' : dec(n, 2));
const ft = n => (blank(n) ? '' : dec(n, 3));

function shapePrio(pr) {
  if (!pr || pr.status !== 'ok') return { ok: false, rows: [], unit: !!(pr && pr.unit) };
  const rows = (pr.rows || []).map((x, i) => ({
    i: i, spec: x.spec, tons: ft(x.tons), band: x.band, daily: f(x.daily), quoted: x.pnl !== undefined && x.pnl !== null,
    basis: x.basis === 'quote' ? '按报价' : '按库龄档',
    layers: (x.layers || []).map(l => ({ k: '层 ' + l.no, id: l.id || '', price: f(l.price), tons: ft(l.tons) })) }));
  return { ok: true, rows, unit: !!pr.unit, layerLabel: pr.layerLabel || '' };
}

Page({
  data: { lite: false, loading: true, error: '', ok: false, rows: [], unit: false, layerLabel: '', open: -1, hasQuote: false, srcOpen: false },
  onLoad() {
    try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {}
    this.load();
  },
  retry() { this.load(); },
  load() {
    this.setData({ loading: true, error: '' });
    askFull('qPriority', {}).then(r => {
      if (!r || !r.ok || !r.data) { this.setData({ loading: false, error: '现在没能读到，稍后再试。' }); return; }
      const v = shapePrio(r.data.priority);
      this.setData({ loading: false, ok: v.ok, rows: v.rows, unit: v.unit, layerLabel: v.layerLabel, hasQuote: v.rows.some(x => x.quoted) });
    }).catch(() => this.setData({ loading: false, error: '现在没能读到，稍后再试。' }));
  },
  toggleSrc() { this.setData({ srcOpen: !this.data.srcOpen }); },
  toggle(e) {
    const i = Number(e.currentTarget.dataset.i);
    this.setData({ open: this.data.open === i ? -1 : i });
  },
  onPullDownRefresh() { this.load(); wx.stopPullDownRefresh && wx.stopPullDownRefresh(); }
});
