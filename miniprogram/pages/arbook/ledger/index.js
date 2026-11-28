// -*- coding: utf-8 -*-
// 问499 应收·记账（预览 ar-ledger-750 / ar-ledger-end-750）：应收余额、逾期、近月发货回款、欠款客户，按客户列出，底部「记一笔回款」。
// 数据 qArList；金额服务端是分，这里换成万元 3 位／元 2 位千分位。没有「新增应收」：应收由出库自动记，回款靠人补记（事后只能记）。
const C = require('../common.js'), AP = C.AP;
const { go } = require('../../../utils/go.js');
const { exportXls } = require('../../../utils/xls.js');

Page(Object.assign({
  data: { tab: 'ledger', unit: AP.AR_UNITS[0], ready: false, err: '', canPay: false, canExport: false, s: null, rows: [] },
  onLoad(q) { this.setData({ unit: AP.AR_UNITS.indexOf(q && q.unit) >= 0 ? q.unit : C.lastUnit() }); },
  onShow() { this.load(); },
  onPullDownRefresh() { this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  load() {
    return C.pickUnitFor(this.data.unit, u => C.call('qArList', { ownerUnit: u })).then(r => {
      if (!r) { this.setData({ ready: true, err: '无权限或不存在', rows: [], s: null }); return; }
      C.saveUnit(r.unit);
      this.setData(this.view(r.unit, r.data));
    }, e => this.setData({ ready: true, err: C.errText(e) }));
  },
  view(unit, d) {
    const sm = d.summary || {};
    return { unit: unit, ready: true, err: '', canPay: !!d.canPay, canExport: !!d.canAdjust,
      s: { bal: AP.wan(sm.balanceFen), over: AP.wan(sm.overdueFen), ship: AP.wan(sm.recentShipFen), pay: AP.wan(sm.recentPayFen), owing: sm.owingCustomers || 0, tot: AP.wan(sm.totalArFen), totPay: AP.wan(sm.totalPayFen) },
      rows: (d.rows || []).map(r => ({ key: r.customerKey, name: r.customerName, tag: AP.overdueTag(r.maxOverdueDays), days: r.maxOverdueDays, n: (r.planCodes || []).length,
        ship: AP.yuan(r.recentShipFen), pay: AP.yuan(r.recentPayFen), bal: AP.yuan(r.balanceFen), tot: AP.wan(r.totalArFen), totPay: AP.wan(r.totalPayFen) })) };
  },
  onRow(e) { wx.redirectTo({ url: '/pages/arbook/statement/index?' + C.qs({ unit: this.data.unit, ck: e.currentTarget.dataset.k }), fail: this.onBackFail }); },
  onPay() { if (!this.data.canPay) return; go('navigateTo', '/pages/arbook/pay/index?' + C.qs({ unit: this.data.unit }), { what: '记一笔回款', hard: true }); },
  onExport() { exportXls({ type: 'ar', kind: 'ledger', ownerUnit: this.data.unit }); }
}, C.methods));
