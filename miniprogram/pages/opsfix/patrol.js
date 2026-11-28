// 2026-10-23 问088 L436（预览 L436-制度偏离扫描）：巡检页，近 7 天出库单对照制度列偏离项；只记不改，没有自动纠正。运维、公司领导；数据来自 qPolicyScan。
const api = require('../../utils/api.js');
const { guardPage } = require('../../utils/role.js');
const U = require('./unitStock.js');
const V = require('./patrolview.js');

Page({
  data: { lite: false, loaded: false, err: '', top: [], cells: [], days: 7, rows: [], none: false, sh: null, shShow: false },
  onLoad() { if (!guardPage(['admin', 'boss'])) return; this.setData({ lite: U.lite() }); },
  onShow() { this.load(); },
  load() {
    const me = this;
    api.call('qPolicyScan', {}).then(function (a) { me._a = a; me.setData(Object.assign({ loaded: true, err: '' }, V.view(a))); })
      .catch(function (err) { me.setData({ loaded: true, err: (err && err.message) || '没读到' }); });
  },
  openOne(e) { const sh = V.sheetOf(this._a, e.currentTarget.dataset.k); if (sh) this.setData({ sh: sh, shShow: true }); },
  closeSh() { this.setData({ shShow: false }); },
  mark(e) {
    if (this._busy || !this.data.sh) return;
    this._busy = true;
    const me = this, to = e.currentTarget.dataset.to;
    api.call('markPolicy', { key: this.data.sh.key, to: to }).then(function () { me._busy = false; me.setData({ shShow: false }); me.load(); })
      .catch(function (err) { me._busy = false; me.setData({ err: (err && err.message) || '没记上' }); });
  }
});
