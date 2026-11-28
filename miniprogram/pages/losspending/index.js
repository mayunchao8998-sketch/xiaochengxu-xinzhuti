// 2026-10-16 G08 亏损单领导确认：业务经理结算算下来账面亏的单送到这里，公司领导看过点「知道亏，照出」才出账，或退回重填。
// 放不放行由服务端定（confirmLossSettle 只认公司领导，带上所见账面盈亏，金额变了再拦）。
const { call, modal } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');
const { go } = require('../../utils/go.js');

function yuan(fen) { const n = Number(fen); if (!Number.isFinite(n)) return '—'; return (n / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
// 问108-P 1／2（P1 定稿）：每个数点开「怎么算」讲解半屏；等式用服务端下发的销售额，没下发就只给大数字
function ex(title, val, eq, src, neg) { return { title: title, val: val, unit: '元', neg: neg !== false, eq: eq || [], src: src || '' }; }
function sgn(fen) { return (fen < 0 ? '-' : '') + yuan(Math.abs(fen)); }
function atText(v) {   // 送审时间：MM-DD HH:mm（北京时间）；认不出就不显示这格
  const raw = v && typeof v === 'object' && v.$date ? v.$date : v;
  const t = raw ? new Date(raw).getTime() : NaN;
  if (!Number.isFinite(t)) return '';
  const b = new Date(t + 8 * 3600 * 1000).toISOString();
  return b.slice(5, 10) + ' ' + b.slice(11, 16);
}
function view(r) {
  const unavail = r.unavail === true || r.bookFen === null || r.bookFen === undefined;   // 问058-6：算不出的待确认没有账面盈亏，不显示 -0.00
  const gross = Number(r.bookFen), lossFen = -gross, w = Number(r.weight);
  const sale = Number.isSafeInteger(r.saleFen) ? r.saleFen : null, canPer = !unavail && w > 0;
  const perFen = canPer ? Math.round(lossFen / w) : 0, minP = r.minPrice > 0 ? Math.round(Number(r.minPrice) * 100) : 0;
  const cost = sale !== null && !unavail ? sale - gross : null;
  const cells = [
    { k: '结算毛利（元）', v: unavail ? '暂不可用' : '-' + yuan(lossFen), c: unavail ? '' : 'dn',
      ex: unavail ? null : ex('结算毛利', '-' + yuan(lossFen), cost === null ? [] : [{ lab: '销售额（元）', v: yuan(sale) }, { op: '−' }, { lab: 'FIFO 成本（元）', v: yuan(cost) }, { op: '=' }, { lab: '结算毛利（元）', v: sgn(gross), res: true }], r.code) },
    { k: '每吨（元/吨）', v: canPer ? '-' + yuan(perFen) : '暂不可用', c: canPer ? 'dn' : '',
      ex: canPer ? ex('每吨', '-' + yuan(perFen), [{ lab: '结算毛利（元）', v: sgn(gross) }, { op: '÷' }, { lab: '吨数（吨）', v: w.toFixed(3) }, { op: '=' }, { lab: '每吨（元/吨）', v: '-' + yuan(perFen), res: true }], r.code) : null },
    { k: '保本价（元/吨）', v: minP > 0 ? yuan(minP) : '暂不可用', c: '',
      ex: minP > 0 && cost !== null && w > 0 ? ex('保本价', yuan(minP), [{ lab: 'FIFO 成本（元）', v: yuan(cost) }, { op: '÷' }, { lab: '吨数（吨）', v: w.toFixed(3) }, { op: '=' }, { lab: '保本价（元/吨）', v: yuan(minP), res: true }], r.code, false) : null } ];
  if (r.date) cells.push({ k: '业务日期', v: String(r.date), c: '', ex: null });
  const at = atText(r.at); if (at) cells.push({ k: '送审时间', v: at, c: '', ex: null });
  return { id: r.id, code: r.code, party: r.party || '', by: r.by || '', weight: w || 0, bookFen: r.bookFen, unavail: unavail, kind: r.kind || '', cells: cells, text: r.text || '' };
}
Page({
  data: { lite: false, loading: true, error: '', list: [], busy: '', cur: 0, notes: {}, exShow: false, ex: null },
  onLoad() { try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {} },
  onShow() { this.load(); },
  load() {
    this.setData({ loading: true, error: '' });
    call('qLossPending', {}).then(d => {
      const rows = Array.isArray(d) ? d : (d && d.data) || [];
      const list = rows.map(view);
      this.setData({ loading: false, list: list, cur: Math.min(Number(this.data.cur) || 0, Math.max(0, list.length - 1)) });
    }).catch(() => this.setData({ loading: false, error: '现在没能读到，稍后再试。', list: [] }));
  },
  // 问1192：页顶统一分段条（components/bookbar）切账后重取；读接口是否带账以 utils/curbook.FOLLOW 为准
  onBookChange() { this.load(); },
  // 2026-10-24 G08 帧②＋L366：底栏作用在选中的那一张（只有一张时就是它）；备注点保存才算，随「知道亏，照出」带 confirmNote
  pick(e) { const i = Number(e.currentTarget.dataset.i); if (Number.isFinite(i) && i !== this.data.cur) this.setData({ cur: i }); },
  note(e) {
    const o = this.data.list[Number(e.currentTarget.dataset.i)];
    const c = this.selectComponent && this.selectComponent('#lossConfirm');
    if (!o || !c || typeof c.askNote !== 'function') return;
    c.askNote(this.data.notes[o.id] || '').then(v => { if (v === null) return; this.setData({ ['notes.' + o.id]: v }); });
  },
  openEx(e) { const o = this.data.list[Number(e.currentTarget.dataset.i)], c = o && o.cells[Number(e.currentTarget.dataset.j)]; if (c && c.ex) this.setData({ ex: c.ex, exShow: true }); },
  closeEx() { this.setData({ exShow: false }); },
  goSrc(e) { const id = e.currentTarget.dataset.id; if (id) go('navigateTo', '/pages/detail/index?id=' + id + '&from=losspending', { what: '出处单据' }); },
  pass(e) {
    const o = this.data.list[Number(e.currentTarget.dataset.i)];
    if (!o || this.data.busy) return;
    modal({ title: o.code + ' 这单亏损', content: o.text || '这单账面亏损', confirmText: '知道亏，照出', cancelText: '取消', success: m => {
      if (!m.confirm) return;
      this.setData({ busy: o.id });
      submitFlow('confirmLossSettle', Object.assign(o.unavail ? { id: o.id } : { id: o.id, confirmLossFen: Number(o.bookFen) }, (this.data.notes || {})[o.id] ? { confirmNote: this.data.notes[o.id] } : {})).then(() => { wx.showToast({ title: o.kind === 'dateChange' ? '已确认' : '已出账', icon: 'none' }); this.setData({ busy: '' }); this.load(); })
        .catch(err => { this.setData({ busy: '' }); modal({ title: '没出成', content: String((err && (err.message || err.errMsg)) || err || ''), showCancel: false, confirmText: '知道了', success: () => this.load() }); });
    } });
  },
  back(e) {
    const o = this.data.list[Number(e.currentTarget.dataset.i)];
    if (!o || this.data.busy) return;
    modal({ title: '退回 ' + o.code + '？', content: '退回后业务经理重新填价。', confirmText: '退回', cancelText: '取消', success: m => {
      if (!m.confirm) return;
      this.setData({ busy: o.id });
      submitFlow('confirmLossSettle', { id: o.id, back: true }).then(() => { wx.showToast({ title: '已退回', icon: 'none' }); this.setData({ busy: '' }); this.load(); })
        .catch(err => { this.setData({ busy: '' }); modal({ title: '没退成', content: String((err && (err.message || err.errMsg)) || err || ''), showCancel: false, confirmText: '知道了' }); });
    } });
  }
});
