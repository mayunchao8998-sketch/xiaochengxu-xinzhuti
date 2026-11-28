// 2026-10-16 G08：计划批准遇账面亏的确认卡。open(opt) 返回 Promise<'ok'|'left'>；宿主页放 <loss-confirm id="lossConfirm" lite="{{lite}}" />。
// 数格内容全部来自服务端 loss.grid（毛利、扣利息后两格），这里只做千分位排版，不算数；出处 › 展开 grid.label（与 G01 审批卡同款）。
function fmtFen(fen) {
  const n = Number(fen);
  if (!Number.isFinite(n)) return '';
  const a = Math.round(Math.abs(n) / 100);
  return (n < 0 && a > 0 ? '-' : '') + String(a).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function bodyParts(text) {
  return String(text || '').split(/(\d[\d,]*(?:\.\d+)?)/).filter(function (s) { return s !== ''; })
    .map(function (s, i) { return { i: i, t: s, b: /^\d/.test(s) }; });
}
// 2026-10-24 G08 帧③：领导自己点结算出账后的二次确认，居中小弹层「这单账面亏 X 元」；金额元 2 位加千分位，正文取服务端 loss.text 去掉开头那一句
function fmt2(fen) {
  const n = Number(fen);
  if (!Number.isFinite(n)) return '';
  return (Math.abs(n) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function dialogOf(loss) {
  const l = loss || {}, t = String(l.text || '');
  const m = /^账面亏\s*([\d,]+(?:\.\d+)?)\s*元[，,]?\s*([\s\S]*)$/.exec(t);
  const amt = Number.isFinite(Number(l.bookFen)) ? fmt2(l.bookFen) : (m ? m[1] : '');
  return { title: amt ? '这单账面亏 ' + amt + ' 元' : '这单账面亏损', body: m ? m[2] : (amt ? '' : t) };
}
function cellsOf(loss) {
  const g = loss && loss.grid;
  if (!g) return [];
  const out = [];
  if (g.grossFen !== null && g.grossFen !== undefined) out.push({ l: '毛利', n: fmtFen(g.grossFen), cls: Number(g.grossFen) < 0 ? 'neg' : '' });
  if (g.afterFen !== null && g.afterFen !== undefined) out.push({ l: '扣利息后', n: fmtFen(g.afterFen), cls: Number(g.afterFen) < 0 ? 'neg' : '' });
  return out;
}
Component({
  properties: { lite: { type: Boolean, value: false } },
  data: { noteOn: false, noteIn: '', note: '', vis: false, show: false, sec: '', title: '低于保本价', leftText: '驳回', cells: [], parts: [], label: '', srcOpen: false, nOnly: false, dlg: false, dTitle: '', dBody: '' },
  // 问795：确认卡／弹窗开着就藏页签条和浮动问AI（计数挂在页签条实例上，和 sheet 共用一套，谁最后收起谁放出来）
  observers: { 'vis, nOnly': function (vis, nOnly) { if (vis || nOnly) require('../../utils/tabhold.js').hold(this); else require('../../utils/tabhold.js').release(this); } },
  lifetimes: { detached: function () { require('../../utils/tabhold.js').release(this); } },
  methods: {
    noop: function () {},
    open: function (opt) {
      const o = opt || {}, loss = o.loss || {};
      const self = this;
      return new Promise(function (resolve) {
        self._res = resolve;
        const dg = o.dialog ? dialogOf(loss) : null;
        self.setData({ dlg: !!dg, dTitle: dg ? dg.title : '', dBody: dg ? dg.body : '', vis: true, show: true, sec: o.sec || '', title: o.changed ? '账面盈亏变了，再确认一次' : (o.title || '低于保本价'),
          leftText: o.leftText || '取消', cells: cellsOf(loss), parts: bodyParts(loss.text), label: loss.grid && loss.grid.label ? String(loss.grid.label) : '', srcOpen: false, noteOn: false, noteIn: '', note: '' });
      });
    },
    _end: function (v) {
      const r = this._res; this._res = null;
      this.setData({ vis: false, show: false });
      if (r) r(v);
    },
    // 2026-10-19 问088 L366：加一句备注（纯文本，最多 60 字；点保存才算，取消不留）
    onNote: function () { this.setData({ noteOn: true, noteIn: this.data.note }); },
    onNoteIn(e) { this.setData({ noteIn: e.detail.value }); },
    onNoteCancel: function () { this.setData({ noteOn: false }); if (this._nres) { const r = this._nres; this._nres = null; this.setData({ nOnly: false }); r(null); } },
    onNoteSave: function () {
      const v = String(this.data.noteIn || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      this.setData({ note: v, noteOn: false });
      if (this._nres) { const r = this._nres; this._nres = null; this.setData({ nOnly: false }); r(v); }
    },
    // 2026-10-24 G08 帧②：待我确认页底栏自己有「加一句备注」，只借这块半屏写备注；返回 Promise<string|null>（null＝取消）
    askNote: function (init) {
      const self = this;
      return new Promise(function (resolve) { self._nres = resolve; self.setData({ nOnly: true, noteOn: true, noteIn: String(init || '') }); });
    },
    getNote: function () { return this.data.note || ''; },
    onSrc: function () { this.setData({ srcOpen: !this.data.srcOpen }); },
    // 问1148：右上关闭叉＝只收起、不做任何决定（落到 false＝取消，不是左键动作）；对外抛 close
    onClose: function () { this._end('close'); this.triggerEvent('close'); },
    onOk: function () { this._end('ok'); },
    onLeft: function () { this._end('left'); }
  }
});
