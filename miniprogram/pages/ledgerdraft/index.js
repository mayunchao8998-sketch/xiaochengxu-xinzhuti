// 2026-10-16 G07 出账稿：给公司领导交财务的账。数只认封存周报快照（ai 云函数 qLedgerDraft），读不到写「暂不可用」；
// 先进先出口径同账本，不含寄存货；先款后货，没有已开票未回款。复制／导出同一份文本。
const { askFull } = require('../../utils/ai.js');
const LD = require('./ledgerdraft.js');
const { go } = require('../../utils/go.js');   // 跳转兜底

Page({
  data: { siOpen: false, siWrite: false, lite: false, loading: true, error: '', v: null, srcOpen: '', diffOpen: false,
    rev: 0, shOpen: false, vers: [], shSel: 0, shLatest: false,             // 问088 L390 版本分享
    notes: { loss: [], drop: [] }, nOpen: '', nTitle: '', nText: '' },      // 问088 L391 批注线程
  onLoad(q) {
    try { this.setData({ lite: require('../../utils/lite.js').lite(), diffOpen: String(q && q.diff) === '1' }); } catch (e) {}
    this._sid = q && q.share ? String(q.share) : '';   // 问088 L390：从分享进来按分享时选的版本出稿
    this.load();
  },
  // 问1192：页顶统一分段条（components/bookbar）切账后重取；读接口是否带账以 utils/curbook.FOLLOW 为准
  onBookChange() { this.load(); this.loadNotes(); },
  // 问092 d752：批注线程是次要内容，页面首次画完（onReady）再取，不占首屏请求
  onReady() { this.loadNotes(); },
  load() {
    this.setData({ loading: true, error: '' });
    askFull(this._sid ? 'ldOpen' : 'qLedgerDraft', this._sid ? { sid: this._sid } : {}).then(r => {   // 问092 d752：一个调用点
      if (!r || !r.ok || !r.data) { this.setData({ loading: false, error: '现在没能读到，稍后再试。', v: null }); return; }
      this.setData({ loading: false, v: LD.view(r.data), rev: Number(r.data.revision) || 0 });
    }).catch(() => this.setData({ loading: false, error: '现在没能读到，稍后再试。', v: null }));
  },
  srcToggle(e) { const k = String(e.currentTarget.dataset.k || ''); this.setData({ srcOpen: this.data.srcOpen === k ? '' : k }); },
  diffToggle() { this.setData({ diffOpen: !this.data.diffOpen }); },
  goBill() { this.openSi(); },
  openSi() { this.setData({ siOpen: true, siWrite: require('../../utils/role.js').isSales() }); },   // G26 去开票：就地开销项发票弹层（和别的页同一个组件）
  closeSi() { this.setData({ siOpen: false }); },
  onSiDone() { this.load(); },   // 开完票重取出账稿（未开票跟着变）
  // 问088 L329：就地改稿——稿按行切成段，进分包页选一段说怎么改
  editIt() {
    if (!this.data.v) return;
    const segs = this.tagged(this.data.v.text).split('\n').filter(x => x.trim()).map((t, i) => ({ id: 's' + i, kind: 'text', text: t }));
    try { wx.setStorageSync('docedit:seed', { title: '出账稿', segs: segs }); } catch (e) { return; }
    go('navigateTo', '/pages/docedit/index', { what: '改稿' });
  },
  // 问1226：复制／导出／分享带账本名（自营／集采／本部），三家各自一份不混；账本名取当前所选账（utils/curbook）
  bookTag() { try { const k = require('../../utils/curbook.js').get(); return k === 'self' ? '自营' : require('../../utils/bookunits.js').short(k); } catch (e) { return ''; } },
  tagged(text) { const t = this.bookTag(), s = String(text || ''); return t && s.indexOf('出账稿') === 0 ? '出账稿（' + t + '）' + s.slice(3) : s; },
  copy() { if (this.data.v) LD.copy(this.tagged(this.data.v.text)); },
  exportIt() { if (this.data.v) LD.exportText(this.tagged(this.data.v.text), '出账稿' + (this.bookTag() ? '-' + this.bookTag() : '') + '-' + String(this.data.v.periodText).replace('/', '').replace('/', '')); },
  // 问088 L390：分享半屏——选版本或始终分享最新；分享卡片的路径带分享号（服务端记下版本）
  openShare() {
    askFull('ldVersions', {}).then(r => {
      if (!r || !r.ok || !r.data || !(r.data.list || []).length) { wx.showToast({ title: '暂不可用', icon: 'none' }); return; }
      const vers = r.data.list.map(x => ({ rev: x.rev, name: '第 ' + x.rev + ' 版', at: x.at, latest: x.latest }));
      this.setData({ shOpen: true, vers: vers, shSel: this.data.rev || vers[0].rev });
    }, () => wx.showToast({ title: '网络连接失败', icon: 'none' }));
  },
  closeShare() { this.setData({ shOpen: false }); },
  pickVer(e) { if (this.data.shLatest) return; this.setData({ shSel: Number(e.currentTarget.dataset.rev) || 0 }); },
  toggleLatest() { this.setData({ shLatest: !this.data.shLatest }); },
  onShareAppMessage() {
    const latest = this.data.shLatest, rev = this.data.shSel, title = '出账稿' + (this.bookTag() ? '（' + this.bookTag() + '）' : '') + ' ' + ((this.data.v && this.data.v.periodText) || '');
    const base = { title: title, path: '/pages/ledgerdraft/index' };
    if (!this.data.shOpen) return base;
    this.setData({ shOpen: false });
    return Object.assign({}, base, { promise: askFull('ldShare', latest ? { latest: true } : { rev: rev }).then(r => (r && r.ok && r.data && r.data.sid ? { title: title, path: '/pages/ledgerdraft/index?share=' + r.data.sid } : base), () => base) });
  },
  // 问088 L391：亏损单、跌价风险两块的批注线程；交给 AI 由服务端按账面成本层核每吨数
  loadNotes() {
    askFull('ldNotes', {}).then(r => { if (r && r.ok && r.data && r.data.status === 'ok') this.setData({ notes: { loss: r.data.loss || [], drop: r.data.drop || [] } }); }, () => {});
  },
  openNotes(e) {
    const b = String(e.currentTarget.dataset.b || '');
    if (b !== 'loss' && b !== 'drop') return;
    this.setData({ nOpen: b, nTitle: (b === 'loss' ? '亏损单' : '跌价风险') + ' 批注 ' + this.data.notes[b].length + ' 条', nText: '' });
  },
  closeNotes() { this.setData({ nOpen: '' }); },
  onNText(e) { this.setData({ nText: e.detail.value }); },
  replyNote(e) { this.setData({ nText: '回复 ' + String(e.currentTarget.dataset.nm || '') + '：' }); },
  sendNote() {
    const b = this.data.nOpen, text = String(this.data.nText || '').trim();
    if (!b || !text || this._nBusy) return;
    this._nBusy = true;
    askFull('ldNoteAdd', { block: b, text: text }).then(r => {
      this._nBusy = false;
      if (!r || !r.ok) { wx.showToast({ title: (r && r.msg) || '没发出去', icon: 'none' }); return; }
      this.setData({ nText: '' });
      this.reNotes();
    }, () => { this._nBusy = false; wx.showToast({ title: '网络连接失败', icon: 'none' }); });
  },
  noteToAi(e) {
    const id = String(e.currentTarget.dataset.id || '');
    if (!id || this._nBusy) return;
    this._nBusy = true;
    askFull('ldNoteToAi', { id: id }).then(r => {
      this._nBusy = false;
      if (!r || !r.ok) { wx.showToast({ title: (r && r.msg) || '没交出去', icon: 'none' }); return; }
      this.reNotes();
    }, () => { this._nBusy = false; wx.showToast({ title: '网络连接失败', icon: 'none' }); });
  },
  reNotes() {
    askFull('ldNotes', {}).then(r => {
      if (!r || !r.ok || !r.data || r.data.status !== 'ok') return;
      const notes = { loss: r.data.loss || [], drop: r.data.drop || [] }, b = this.data.nOpen;
      this.setData({ notes: notes, nTitle: b ? (b === 'loss' ? '亏损单' : '跌价风险') + ' 批注 ' + notes[b].length + ' 条' : '' });
    }, () => {});
  },
  onPullDownRefresh() { this.load(); wx.stopPullDownRefresh && wx.stopPullDownRefresh(); }
});
