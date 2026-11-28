// 2026-10-05 E13 统一搜索页（分包；照 docs/设计/五页预览-20261005「搜索-2搜索页」）：
//   顶上搜索框＋取消、类别切换（单号 / 车号 / 客户 / 规格）、一块玻璃结果列表（类型标 · 单号 · 两格数格 · 状态），
//   搜索中骨架、空结果「没有找到」（无权与不存在同一画面）、.lite 实色降级。
// 读权全在服务端 qSearch（两道：下推 + 逐行再判）；本页不判权、不写状态表（状态色按 stview.tone）。
const { call, humanErr } = require('../../utils/api.js');
const { go, goHome } = require('../../utils/go.js');
const ROUTE = require('../../utils/route.js');
const SV = require('../../utils/stview.js');
const U = require('./unitStock.js');

const KINDS = [{ k: 'no', t: '单号' }, { k: 'truck', t: '车号' }, { k: 'cust', t: '客户' }, { k: 'spec', t: '规格' }];
const MIN = { no: 4, truck: 5, cust: 2, spec: 2 };   // 同服务端 SEARCH_MIN；不够长不发请求
const TONE = { amber: '', green: 'g', gray: 'n', red: 'r' };
const DETAIL_KEY = { order: 'id', plan: 'plan', cs: 'cs', settle: 'settle' };
const SEP = /[\s·.．\-]/;

function norm(s) { return String(s || '').replace(/[\s·.．\-]/g, '').toUpperCase(); }
function effLen(kind, q) { return kind === 'truck' ? norm(q).length : String(q || '').trim().length; }
// 命中那一段切出来高亮：车号按去分隔、不分大小写对（同服务端 plateKey），其余不分大小写
function seg(text, q, kind) {
  const s = String(text || ''), k = String(q || '').trim();
  if (!s || !k) return [{ t: s, h: false }];
  let a = -1, b = -1;
  if (kind === 'truck') {
    const nk = norm(k);
    const idx = [];
    let ns = '';
    for (let i = 0; i < s.length; i++) if (!SEP.test(s.charAt(i))) { idx.push(i); ns += s.charAt(i).toUpperCase(); }
    const p = nk ? ns.indexOf(nk) : -1;
    if (p >= 0) { a = idx[p]; b = idx[p + nk.length - 1] + 1; }
  } else {
    a = s.toUpperCase().indexOf(k.toUpperCase());
    if (a >= 0) b = a + k.length;
  }
  if (a < 0) return [{ t: s, h: false }];
  return [{ t: s.slice(0, a), h: false }, { t: s.slice(a, b), h: true }, { t: s.slice(b), h: false }].filter(x => x.t);
}
function rowOf(r, q, kind) {
  return {
    key: r.bizType + '|' + r.bizId, bizType: r.bizType, bizId: r.bizId, parent: r.parent || '',
    tag: r.tag || '', title: seg(r.title, q, kind), status: r.status || '',
    tone: TONE[SV.tone({ code: r.stCode })] || '',
    cells: (r.cells || []).slice(0, 2).map(c => ({ k: c.k, v: seg(c.v, q, kind) }))
  };
}

Page({
  onBookChange() { if (this.run && this.data.q) this.run(); },   // 问1192：全站切换条换了所选账，本页重取
  data: { lite: false, kinds: KINDS, kind: 'no', q: '', focus: true, state: 'idle', rows: [], cursor: '' },
  onLoad(o) {
    const k = o && o.kind && MIN[o.kind] ? o.kind : 'no';
    this.setData({ lite: U.lite(), kind: k });
    this._seq = 0;
  },
  onShow() {
    const restored = ROUTE.restoreCtx(this, '/pages/search/index');
    if (restored && MIN[this.data.kind] && effLen(this.data.kind, this.data.q) >= MIN[this.data.kind]) this.run();
  },
  onBookSwitch() { clearTimeout(this._t); this._seq++; this.setData({ q: '', rows: [], cursor: '', state: 'idle' }); },   // 问1300-06：换账清搜索词、结果、游标，别账的行不留
  onPageScroll(e) { this._top = (e && e.scrollTop) || 0; },
  onUnload() { clearTimeout(this._t); this._seq++; },
  onInput(e) {
    const q = String((e.detail && e.detail.value) || '').slice(0, 40);
    this.setData({ q: q });
    this._schedule();
  },
  onConfirm() { clearTimeout(this._t); this.run(); },
  clear() { clearTimeout(this._t); this._seq++; this.setData({ q: '', rows: [], cursor: '', state: 'idle', focus: true }); },
  pickKind(e) {
    const k = e.currentTarget.dataset.k;
    if (!MIN[k] || k === this.data.kind) return;
    this.setData({ kind: k });
    clearTimeout(this._t); this.run();
  },
  cancel() {
    wx.navigateBack({ fail: () => goHome() });
  },
  _schedule() { clearTimeout(this._t); this._t = setTimeout(() => this.run(), 300); },
  run(more) {
    const q = this.data.q, kind = this.data.kind;
    if (effLen(kind, q) < MIN[kind]) { this._seq++; this.setData({ rows: [], cursor: '', state: 'idle' }); return; }
    const seq = ++this._seq;
    const cursor = more ? this.data.cursor : '';
    if (!more) this.setData({ state: 'loading', rows: [], cursor: '' });
    else this.setData({ moreBusy: true });
    call('qSearch', { q: q, kind: kind, cursor: cursor, limit: 20 }).then(d => {
      if (seq !== this._seq) return;
      const add = ((d && d.rows) || []).map(r => rowOf(r, q, kind));
      const rows = more ? this.data.rows.concat(add) : add;
      this.setData({ rows: rows, cursor: (d && d.cursor) || '', state: rows.length ? 'ok' : 'empty', moreBusy: false });
    }).catch(err => {
      if (seq !== this._seq) return;
      this.setData({ state: more ? 'ok' : 'idle', moreBusy: false });
      wx.showToast({ title: humanErr(err, '没能搜索，请重试'), icon: 'none' });
    });
  },
  onReachBottom() { if (this.data.cursor && !this.data.moreBusy && this.data.state === 'ok') this.run(true); },
  open(e) {
    const r = this.data.rows[Number(e.currentTarget.dataset.i)];
    if (r) this.openBiz(r);
  },
  openBiz(r) {
    if (!DETAIL_KEY[r.bizType]) return Promise.resolve({ ok: false, how: 'unknown' });
    if (this._opening) return;
    this._opening = true; setTimeout(() => { this._opening = false; }, 800);
    return ROUTE.open({ bizType: r.bizType, bizId: r.bizId, from: 'search', what: '搜索结果', ctx: {
      page: '/pages/search/index', filter: { q: this.data.q, kind: this.data.kind }, scrollTop: this._top || 0
    } });
  }
});
