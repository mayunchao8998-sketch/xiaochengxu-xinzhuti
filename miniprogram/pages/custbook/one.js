// 问597：单客户两本账详情——打款批次、占用明细；两类领导和运维可设赊销额度、记打款（服务端同判据，业务经理只看）
const { call } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');
const { today } = require('../../utils/fmt.js');
const F = require('./fmt.js');
const ST = { '待审批': 'pend', '已批未出': 'live', '已出未结': 'ar', '已用': 'used', '已驳回': 'gone', '已撤回': 'gone' };
function fenOf(s) { const n = Number(String(s || '').replace(/[,，\s]/g, '')); return isFinite(n) && n > 0 ? Math.round(n * 100) : 0; }
function fenOfWan(s) { const n = Number(String(s || '').replace(/[,，\s]/g, '')); return isFinite(n) && n >= 0 && String(s).trim() !== '' ? Math.round(n * 1e6) : -1; }

Page({
  data: { gx: 0, gy: 0, lite: false, loading: true, error: '', name: '', tag: '', flag: '', books: [], pays: [], items: [], canEdit: false,
    lim: null, pay: null, saving: false },
  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });
    this._unit = decodeURIComponent((q && q.unit) || ''); this._ck = decodeURIComponent((q && q.ck) || '');
    this.load();
  },
  onPullDownRefresh() { this.load(() => wx.stopPullDownRefresh()); },
  load(done) {
    call('qCustBook', { ownerUnit: this._unit, customerKey: this._ck }).then(d => {
      this._raw = d;
      wx.setNavigationBarTitle({ title: d.customerName || '客户额度' });
      const pays = (d.pays || []).map(p => ({ id: p.id, n: p.n, date: String(p.payDate || '').slice(5), amt: F.w3(p.amountFen) }));
      const items = (d.items || []).map(it => ({ id: it.planId, code: it.code, book: it.book === 'credit' ? '赊销' : '预付', bk: it.book === 'credit' ? 'cr' : 'pp',
        st: it.status, sk: ST[it.status] || '', other: !!it.other, gone: !!it.gone, w: Number(it.weight || 0).toFixed(3), amt: F.w3(it.amountFen) }));
      const r = F.row(d);
      this.setData({ loading: false, error: '', name: d.customerName, tag: r.tag, flag: r.flag, books: r.books, pays: pays, items: items, canEdit: !!d.canEdit });
    }).catch(err => this.setData({ loading: false, error: String((err && err.message) || '没取到这个客户') })).then(() => { if (done) done(); });
  },
  okSign(t) { const c = this.selectComponent('#ok'); if (c) c.play(t); else wx.showToast({ title: t, icon: 'success' }); },

  // 设赊销额度
  openLim() {
    const c = (this._raw && this._raw.credit) || {};
    this.setData({ lim: { cur: F.w3(c.limitFen), occ: F.w3(c.occFen), v: '', after: '' } });
  },
  onLim(e) {
    const v = e.detail.value, c = (this._raw && this._raw.credit) || {}, f = fenOfWan(v);
    this.setData({ 'lim.v': v, 'lim.after': f >= 0 ? F.w3(f - (c.occFen || 0)) : '', 'lim.neg': f >= 0 && f < (c.occFen || 0) });
  },
  saveLim() {
    const L = this.data.lim, f = fenOfWan(L && L.v);
    if (!L || this.data.saving || f < 0) return;
    this.setData({ saving: true });
    submitFlow('setCustLimit', { ownerUnit: this._unit, customerName: this.data.name, limitFen: f }).then(() => {
      this.setData({ saving: false, lim: null }); this.okSign('已保存'); this.load();
    }).catch(err => { this.setData({ saving: false }); require('../../utils/api.js').alert('没保存成功', err, { form: true }); });
  },
  closeLim() { this.setData({ lim: null }); },

  // 记打款（金额按元，提交编号由 submitFlow 带，服务端按编号只记一次）
  openPay() { this.setData({ pay: { amt: '', date: today(), vno: '', paid: '', avail: '' } }); },
  onPayAmt(e) {
    const v = e.detail.value, f = fenOf(v), p = (this._raw && this._raw.prepay) || {};
    this.setData({ 'pay.amt': v, 'pay.paid': f ? F.w3((p.paidFen || 0) + f) : '', 'pay.avail': f ? F.w3((p.availFen || 0) + f) : '' });
  },
  onPayAmtBlur(e) { const f = fenOf(e.detail.value); if (f) this.setData({ 'pay.amt': F.y2(f) }); },
  onPayDate(e) { this.setData({ 'pay.date': e.detail.value }); },
  onPayVno(e) { this.setData({ 'pay.vno': e.detail.value }); },
  savePay() {
    const P = this.data.pay, f = fenOf(P && P.amt);
    if (!P || this.data.saving || !f) return;
    this.setData({ saving: true });
    submitFlow('addCustPay', { ownerUnit: this._unit, customerName: this.data.name, amountFen: f, payDate: P.date, voucherNo: P.vno }).then(() => {
      this.setData({ saving: false, pay: null }); this.okSign('已记上'); this.load();
    }).catch(err => { this.setData({ saving: false }); require('../../utils/api.js').alert('没保存成功', err, { form: true }); });
  },
  closePay() { this.setData({ pay: null }); }
});
