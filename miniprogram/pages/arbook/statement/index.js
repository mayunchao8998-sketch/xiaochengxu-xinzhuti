// -*- coding: utf-8 -*-
// 问499 应收·对账（预览 ar-statement-750）：客户 + 月份，期初／本期发货／本期回款／期末，明细按日期滚动余额，底部「导出对账单」。
// 数据 qArStatement{customerKey, month}；业务经理只看自己的客户（服务端按客户隔离）。
const C = require('../common.js'), AP = C.AP;
const { exportXls } = require('../../../utils/xls.js');
const { submitFlow } = require('../../../utils/submitFlow.js');

Page(Object.assign({
  data: { tab: 'statement', unit: AP.AR_UNITS[0], ck: '', month: AP.monthNow(), names: [], keys: [], ci: -1, ready: false, err: '', st: null, tb: [], canExport: false, canConfirm: false, cf: null, sheet: false, ways: ['电话', '微信', '盖章回执', '当面'], way: '电话', contact: '', note: '', busy: false, serr: '' },
  onLoad(q) { this.setData({ unit: AP.AR_UNITS.indexOf(q && q.unit) >= 0 ? q.unit : C.lastUnit(), ck: (q && q.ck) || '' }); },
  onShow() { this.load(); },
  onPullDownRefresh() { this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  load() {
    return C.pickUnitFor(this.data.unit, u => C.call('qArList', { ownerUnit: u })).then(r => {
      if (!r) { this.setData({ ready: true, err: '无权限或不存在' }); return null; }
      C.saveUnit(r.unit);
      const rows = r.data.rows || [], keys = rows.map(x => x.customerKey), names = rows.map(x => x.customerName);
      let ck = this.data.ck; if (keys.indexOf(ck) < 0) ck = keys[0] || '';
      this.setData({ unit: r.unit, keys: keys, names: names, ck: ck, ci: keys.indexOf(ck), canExport: !!ck, canConfirm: !!r.data.canPay });
      return ck ? C.call('qArStatement', { ownerUnit: r.unit, customerKey: ck, month: this.data.month }) : null;
    }).then(st => {
      if (!st) { if (!this.data.err) this.setData({ ready: true, err: '', st: null, tb: [] }); return; }
      this.setData({ ready: true, err: '', st: { open: AP.yuan(st.openingFen), ship: AP.yuan(st.shipFen), pay: AP.yuan(st.payFen), close: AP.yuan(st.closingFen) }, tb: AP.stmtRows(st), cf: AP.confirmView(st.confirm) });
    }).catch(e => this.setData({ ready: true, err: C.errText(e) }));
  },
  onCust(e) { const i = Number(e.detail.value) || 0; this.setData({ ci: i, ck: this.data.keys[i] || '' }, () => this.load()); },
  onMonth(e) { this.setData({ month: e.detail.value }, () => this.load()); },
  openSheet() { if (!this.data.ck) return; this.setData({ sheet: true, way: '电话', contact: '', note: '', serr: '' }); },
  closeSheet() { this.setData({ sheet: false }); },
  noop() {},
  onWay(e) { this.setData({ way: e.currentTarget.dataset.w }); },
  onContact(e) { this.setData({ contact: String(e.detail.value || '').slice(0, 30), serr: '' }); },
  onNote(e) { this.setData({ note: String(e.detail.value || '').slice(0, 200) }); },
  // 客户确认对账单：只记一条（客户方确认人、方式、备注），不改账；服务端按（客户、月份、期末余额、提交编号）防重
  submit() {
    const D = this.data; if (D.busy) return;
    if (!String(D.contact).trim()) { this.setData({ serr: '请填客户方确认人' }); return; }
    this.setData({ busy: true, serr: '' });
    submitFlow('confirmArStatement', { ownerUnit: D.unit, customerKey: D.ck, month: D.month, contact: String(D.contact).trim(), way: D.way, note: D.note }).then(res => {
      wx.showToast({ title: res && res.duplicate ? '这份已确认过' : '已记上', icon: 'success' }); this.setData({ sheet: false, busy: false }); this.load();
    }).catch(C.formFail(this, 'serr'));
  },
  onExport() { if (!this.data.ck) return; exportXls({ type: 'ar', kind: 'statement', ownerUnit: this.data.unit, customerKey: this.data.ck, month: this.data.month }); }
}, C.methods));
