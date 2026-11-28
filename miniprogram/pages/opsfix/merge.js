// 运维乙档②：客户名合并（照 docs/设计/五页预览-20261005/运维乙档-3客户名合并）。
// 先 qMergeCustName 看影响（将改出库单 / 计划 / 跳过及原因），再写原因 mergeCustName；拒的文案一律服务端原文。只运维（服务端再判）。
const api = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');
const { guardPage } = require('../../utils/role.js');
const U = require('./unitStock.js');

// 中途没改的单：服务端回 changedWhy（单号＋原因）；老服务端只回单号数组就只写「没改」
function cmRows(r) {
  if (r && Array.isArray(r.changedWhy) && r.changedWhy.length) return r.changedWhy.map(function (x) { return { code: x.code, tx: (x.why ? x.why + '，' : '') + '没改' }; });
  return ((r && r.changedMeanwhile) || []).map(function (c) { return { code: c, tx: '没改' }; });
}

Page({
  data: { lite: false, from: '', to: '', reason: '', err: '', pv: null, n: 0, res: null, saving: false },
  onLoad() { if (!guardPage(['admin'])) return; this.setData({ lite: U.lite() }); },
  onFrom(e) { this.setData({ from: e.detail.value, err: '', pv: null }); },
  onTo(e) { this.setData({ to: e.detail.value, err: '', pv: null }); },
  onReason(e) { this.setData({ reason: e.detail.value, err: '' }); },
  preview() {
    const me = this, d = this.data;
    api.call('qMergeCustName', { from: String(d.from || '').trim(), to: String(d.to || '').trim() }).then(function (r) {
      const pv = r || { orders: [], plans: [], skipped: [] };
      me.setData({ pv: pv, n: (pv.orders || []).length + (pv.plans || []).length, err: '' });
    }, function (err) { me.setData({ pv: null, err: (err && err.message) || '操作失败' }); });
  },
  confirm() {
    const me = this, d = this.data;
    if (!d.pv || d.saving) return;
    const reason = String(d.reason || '').trim();
    if (!reason) { this.setData({ err: '写一句原因' }); return; }
    this.setData({ saving: true });
    submitFlow('mergeCustName', { from: d.pv.from, to: d.pv.to, reason: reason }).then(function (r) {
      me.setData({ saving: false, res: Object.assign({ orders: 0, plans: 0, skipped: 0 }, r || {}, { cm: cmRows(r) }) });
    }, function (err) { me.setData({ saving: false }); if (err && err.message && !err.unknown) me.setData({ err: err.message }); else api.alert('', err); });
  }
});
