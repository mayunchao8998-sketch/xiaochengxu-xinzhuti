// 运维乙档②b：转交归属（照 docs/设计/五页预览-20261005/运维乙档-4转交归属）。
// 原业务经理候选＝qGoneSales（不在职的）＋在职的（定稿帧 4：选了在职的，服务端回「原业务经理还在职，走人员交接」，页面照实显示）；接手人从 qSalesNames people（在职的）里选；只传 users _id，不碰微信身份。
// 先 qTransferOwner 看影响，再写原因 transferSalesOwner；拒的文案一律服务端原文。只运维（服务端再判）。
const api = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');
const { guardPage } = require('../../utils/role.js');
const { whoLabel } = require('../../utils/custname.js');
const U = require('./unitStock.js');
const OU = require('../../utils/orgunits.js');

// 中途没转的单：服务端回 changedWhy（单号＋原因）；老服务端只回单号数组就只写「没转」
function cmRows(r) {
  if (r && Array.isArray(r.changedWhy) && r.changedWhy.length) return r.changedWhy.map(function (x) { return { code: x.code, tx: (x.why ? x.why + '，' : '') + '没转' }; });
  return ((r && r.changedMeanwhile) || []).map(function (c) { return { code: c, tx: '没转' }; });
}

Page({
  data: { lite: false, gone: [], live: [], allLive: [], froms: [], fi: -1, ti: -1, reason: '', err: '', pv: null, n: 0, res: null, saving: false },
  onLoad() {
    if (!guardPage(['admin'])) return;
    const me = this;
    this.setData({ lite: U.lite() });
    api.call('qGoneSales', {}).then(function (a) { me.setData({ gone: Array.isArray(a) ? a : [] }); me.mixFroms(); }, function (err) { me.setData({ err: (err && err.message) || '没读到' }); });
    api.call('qSalesNames', { people: true }).then(function (r) {
      const ps = (r && Array.isArray(r.people)) ? r.people : [];
      const lv = me.mapLive(ps);
      me.setData({ live: lv, allLive: lv }); me.mixFroms();
    }, function (err) { me.setData({ err: (err && err.message) || '没读到' }); });
  },
  mixFroms() {
    const d = this.data, seen = {}, out = [];
    d.gone.concat(d.live).forEach(function (x) { if (x && x.uid && !seen[x.uid]) { seen[x.uid] = 1; out.push(x); } });
    this.setData({ froms: out });
  },
  // 问1173-02：选了原业务经理，接手人名单按他所在的账取（在职的带 owner：集采／本部传单位名、其余传空串＝自营账）；离职的查不到所在账，保持全员名单
  onFrom(e) {
    const me = this, fi = Number(e.detail.value), a = (this.data.froms || [])[fi];
    this.setData({ fi: fi, err: '', pv: null });
    const who = a && (this.data.allLive || []).filter(function (x) { return x.uid === a.uid; })[0];
    const seq = this._tsq = (this._tsq || 0) + 1;
    const arg = who ? { people: true, owner: OU.isConsignUnit(who.unit) ? who.unit : '' } : { people: true };
    api.call('qSalesNames', arg).then(function (r) {
      if (seq !== me._tsq) return;
      const ps = (r && Array.isArray(r.people)) ? r.people : [];
      me.setData({ live: me.mapLive(ps), ti: -1 });
    }, function (err) { me.setData({ err: (err && err.message) || '没读到' }); });
  },
  mapLive(ps) { return ps.map(function (p) { return { uid: p.uid, unit: p.unit || '', who: whoLabel(p.name, 'sales', '', p.unit) }; }); },
  onTo(e) { this.setData({ ti: Number(e.detail.value), err: '', pv: null }); },
  onReason(e) { this.setData({ reason: e.detail.value, err: '' }); },
  pair() {
    const d = this.data, a = d.froms[d.fi], b = d.live[d.ti];
    return a && b ? { from: a.uid, to: b.uid } : null;
  },
  preview() {
    const me = this, p = this.pair();
    if (!p) return;
    api.call('qTransferOwner', p).then(function (r) {
      const pv = r || { orders: [], plans: [] };
      me.setData({ pv: pv, n: (pv.orders || []).length + (pv.plans || []).length, err: '' });
    }, function (err) { me.setData({ pv: null, err: (err && err.message) || '操作失败' }); });
  },
  confirm() {
    const me = this, d = this.data, p = this.pair();
    if (!d.pv || !p || d.saving) return;
    const reason = String(d.reason || '').trim();
    if (!reason) { this.setData({ err: '写一句原因' }); return; }
    this.setData({ saving: true });
    submitFlow('transferSalesOwner', { from: p.from, to: p.to, reason: reason }).then(function (r) {
      me.setData({ saving: false, res: Object.assign({ orders: 0, plans: 0 }, r || {}, { cm: cmRows(r) }) });
    }, function (err) { me.setData({ saving: false }); if (err && err.message && !err.unknown) me.setData({ err: err.message }); else api.alert('', err); });
  }
});
