// 问088 L329／L335／L349：就地改稿页（分包）。逻辑全在 doc.js，规则改写，不调模型。
const D = require('./doc.js');

function stamp() { const d = new Date(); const p = n => (n < 10 ? '0' : '') + n; return p(d.getHours()) + ':' + p(d.getMinutes()); }

function view(doc, sel, notes) {
  const t = D.totals(doc);
  const hit = {}; D.diffSegs(doc).forEach(id => { hit[id] = 1; });
  const no = {}; notes.forEach(a => { no[a.segId] = a.n; });
  return {
    segs: doc.segs.map(s => Object.assign({}, s, {
      tonsText: s.kind === 'row' ? s.tons.toFixed(3) : '', priceText: s.kind === 'row' ? D.money(s.price) : '',
      amtText: s.kind === 'row' ? D.money(D.amountOf(s)) : '', hit: !!hit[s.id], sel: s.id === sel, no: no[s.id] || 0
    })),
    totTons: t.tons.toFixed(3), totYuan: D.money(t.yuan), ver: 'V' + doc.cur,
    vers: doc.vers.slice().reverse().map(v => ({ v: v.v, at: v.at, label: v.label, cur: v.v === doc.cur })),
    canBack: doc.cur > 1
  };
}

Page({
  data: { lite: false, title: '', segs: [], sel: '', cmd: '', mode: 'edit', notes: [], noteSheet: false, verSheet: false, nApplied: 0, nPending: 0, ok: '', err: '' },
  onLoad() {
    let seed = null;
    try { seed = wx.getStorageSync('docedit:seed'); } catch (e) {}
    try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {}
    if (!seed || !Array.isArray(seed.segs)) { this.setData({ err: '没有可改的稿' }); return; }
    this._doc = D.make(seed.segs, stamp());
    this._pending = [];
    this.setData(Object.assign({ title: seed.title || '' }, view(this._doc, '', [])));
  },
  noop() {},
  // 2026-10-24 审核：没带稿进来时 _doc 为空，各操作直接返回，不抛错
  refresh(extra) { if (!this._doc) return; this.setData(Object.assign(view(this._doc, this.data.sel, this.data.notes), extra || {})); },
  pick(e) { const id = String(e.currentTarget.dataset.id || ''); this.setData({ sel: this.data.sel === id ? '' : id, cmd: '', ok: '', err: '' }); this.refresh({ sel: this.data.sel === id ? '' : id }); },
  onCmd(e) { this.setData({ cmd: e.detail.value }); },
  // 就地改：选中一段，说怎么改；只动这一段
  apply() {
    const id = this.data.sel, cmd = this.data.cmd;
    if (!id || !cmd || !this._doc) return;
    if (this.data.mode === 'note') {
      const notes = D.annotate(this.data.notes, this._doc, id, cmd);
      this.setData({ notes: notes, cmd: '', sel: '' }); this.refresh({ notes: notes, cmd: '', sel: '' }); return;
    }
    const seg = this._doc.segs.find(s => s.id === id);
    const r = D.edit(this._doc, id, cmd, seg && seg.kind === 'text' ? cmd : null, stamp());
    if (!r.ok) { this.setData({ err: r.msg + (r.bad ? '：' + r.bad.join('、') : '') }); return; }
    this.refresh({ cmd: '', sel: '', ok: '已改 1 处', err: '' });
  },
  undo() { if (!this._doc) return; const r = D.back(this._doc, stamp()); if (r.ok) this.refresh({ ok: '', err: '' }); },
  toggleMode() { this.setData({ mode: this.data.mode === 'edit' ? 'note' : 'edit', sel: '', cmd: '' }); },
  openNotes() { this.setData({ noteSheet: true }); },
  closeNotes() { this.setData({ noteSheet: false }); },
  sendNotes() {
    if (!this._doc) return;
    const r = D.sendAll(this._doc, this.data.notes, (seg, cmd) => (seg.kind === 'text' ? String(cmd) : null), stamp());
    this._pending = r.pending;
    this.setData({ notes: [], noteSheet: false, nApplied: r.applied.length, nPending: r.pending.length });
    this.refresh({ notes: [] });
  },
  confirmMoney() { if (!this._doc) return; const n = D.confirmMoney(this._doc, this._pending, stamp()); this._pending = []; this.setData({ nPending: 0, nApplied: this.data.nApplied + n }); this.refresh(); },
  openVer() { this.setData({ verSheet: true }); },
  closeVer() { this.setData({ verSheet: false }); },
  goVer(e) { if (!this._doc) return; const r = D.restore(this._doc, Number(e.currentTarget.dataset.v), stamp()); if (r.ok) { this.setData({ verSheet: false }); this.refresh(); } }
});
