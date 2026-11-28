// -*- coding: utf-8 -*-
// 问499 应收·记一笔回款（预览 ar-pay-750）：半屏，客户、金额（元）、到账日期、方式、冲哪张、回单。
// addArPay：金额按整数分；默认先到期的先冲（allocTo 为空）。服务端按提交编号防重，重复提交回 duplicate。
const C = require('../common.js'), AP = C.AP;
const { submitFlow } = require('../../../utils/submitFlow.js');
const UP = require('../../../utils/upimg.js');
const { modal } = require('../../../utils/api.js');
const todayYMD = () => { const d = new Date(), m = d.getMonth() + 1, x = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (x < 10 ? '0' + x : x); };

Page({
  data: { unit: AP.AR_UNITS[0], rows: [], names: [], ci: -1, amt: '', date: todayYMD(), ways: AP.WAYS, way: '转账', voucher: '', busy: false, err: '', ready: false, items: [], anyOn: false },
  onLoad(q) {
    const unit = AP.AR_UNITS.indexOf(q && q.unit) >= 0 ? q.unit : C.lastUnit(); this._ck = (q && q.ck) || '';
    this.setData({ unit: unit });
    C.call('qArList', { ownerUnit: unit }).then(d => {
      const rows = d.rows || [], names = rows.map(r => r.customerName);
      let ci = -1; rows.forEach((r, i) => { if (r.customerKey === this._ck) ci = i; });
      this.setData({ rows: rows, names: names, ci: ci, ready: true, err: d.canPay ? '' : '没有记账权限' }); this.loadItems();
    }, e => this.setData({ ready: true, err: C.errText(e) }));
  },
  close() { if (getCurrentPages().length > 1) wx.navigateBack(); else wx.redirectTo({ url: '/pages/arbook/ledger/index', fail: () => wx.showToast({ title: '没能打开，请重试', icon: 'none' }) }); },
  noop() {},
  onCust(e) { this.setData({ ci: Number(e.detail.value) || 0, err: '', items: [], anyOn: false }, () => this.loadItems()); },
  // 冲哪张：qArOpenItems 回该客户未结清的出库项（按到期日升序）；一张都不点＝先到期的先冲（allocTo 为空），点了就只冲点的这几张
  loadItems() {
    const D = this.data, r = D.rows[D.ci]; if (!r) return;
    const k = r.customerKey;
    C.call('qArOpenItems', { ownerUnit: D.unit, customerKey: k }).then(d => {
      const cur = this.data.rows[this.data.ci]; if (!cur || cur.customerKey !== k) return;
      this.setData({ items: ((d && d.items) || []).map(x => ({ id: x.allocId, t: (x.outCode || x.planCode || '待开票') + '　' + AP.yuan(x.leftFen), late: x.overdueDays > 0, on: false })), anyOn: false });
    }, () => {});
  },
  onItem(e) { const i = Number(e.currentTarget.dataset.i), it = this.data.items[i]; if (!it) return; const items = this.data.items.map((x, j) => j === i ? Object.assign({}, x, { on: !x.on }) : x); this.setData({ items: items, anyOn: items.some(x => x.on) }); },
  onAuto() { this.setData({ items: this.data.items.map(x => Object.assign({}, x, { on: false })), anyOn: false }); },
  onAmt(e) { this.setData({ amt: String(e.detail.value || '').replace(/[^\d.,]/g, '').slice(0, 15), err: '' }); },
  onDate(e) { this.setData({ date: e.detail.value }); },
  onWay(e) { this.setData({ way: e.currentTarget.dataset.w }); },
  pickPhoto() {
    if (this.data.voucher) { this.setData({ voucher: '' }); return; }
    wx.chooseMedia({ count: 1, mediaType: ['image'], sizeType: ['compressed'], success: res => {
      const fp = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath; if (!fp) return;
      UP.prep(fp).then(p => { if (!p) return; wx.showLoading({ title: '上传中', mask: true });
        return wx.cloud.uploadFile({ cloudPath: 'arpay/' + Date.now() + '.jpg', filePath: p }).then(r => { wx.hideLoading(); this.setData({ voucher: r.fileID }); },
          err => { wx.hideLoading(); modal({ title: '上传失败', content: String((err && err.errMsg) || err), showCancel: false }); }); });
    }, fail: () => {} });
  },
  submit() {
    const D = this.data; if (D.busy) return;
    const r = D.rows[D.ci], fen = AP.fenOf(D.amt);
    if (!r) { this.setData({ err: '请选客户' }); return; }
    if (!fen) { this.setData({ err: '金额要大于 0，最多两位小数' }); return; }
    this.setData({ busy: true, err: '' });
    submitFlow('addArPay', { ownerUnit: D.unit, customerKey: r.customerKey, amountFen: fen, payDate: D.date, way: D.way, allocTo: D.items.filter(x => x.on).map(x => x.id), voucherFileID: D.voucher || '' }).then(res => {
      wx.showToast({ title: res && res.duplicate ? '这笔已记过' : '已记上', icon: 'success' });
      setTimeout(() => this.close(), 500);
    }).catch(C.formFail(this, 'err'));
  }
});
