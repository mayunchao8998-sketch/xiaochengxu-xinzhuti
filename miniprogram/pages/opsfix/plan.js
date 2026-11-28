// 运维乙档①：修计划状态（照 docs/设计/五页预览-20261005/运维乙档-2修计划状态）。
// 去向由服务端 qPlanRepair 算出唯一一个，前端不给选；不能修只显示服务端原因、没有按钮；原因必填；只运维（服务端再判）。
const api = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');
const { guardPage } = require('../../utils/role.js');
const { specShort } = require('../../utils/specs.js');
const U = require('./unitStock.js');
const SV = require('../../utils/stview.js');

const HOW = { clearIssuing: { t: '清掉出单中标记', tag: '状态不变' }, backLocked: { t: '放回已锁', tag: '已锁' }, backPending: { t: '退回待审批', tag: '待审批' } };
// 多车次计划摊成一车一张卡，卡的 _id 是出库单号，计划号在 _planId（qPlans）；qPlanRepair 收的是计划号
function pid(p) { return String((p && (p._planId || p._id)) || ''); }
function stuck(p) {
  if (!p || !pid(p)) return false;
  if (p.issuing === true || p.ovHold) return true;
  return p.status === 'approved' && !p.orderId && !(Array.isArray(p.orderIds) && p.orderIds.length);
}
// 列表标签照定稿（五页预览-20261005/运维乙档-2修计划状态）：出单中｜已锁｜待审批｜库存占用
// 出单中且已有单号＝出单中；出单中没有单＝按服务端会放回的去向显示「已锁」；已批没出单＝「待审批」（锁价转来的「已锁」）
function tagOf(p) {
  if (p.issuing === true && (p.orderId || (Array.isArray(p.orderIds) && p.orderIds.length))) return '出单中';
  if (p.ovHold) return '库存占用';
  if (p.issuing === true) return '已锁';
  if (p.status === 'locked') return '已锁';
  if (p.status === 'pending') return '待审批';
  if (p.status === 'approved') return (p.lockPlanDate || p.issuingPrev) ? '已锁' : '待审批';
  return SV.short(p.st);
}
function card(p) {
  const tag = tagOf(p);
  return { id: pid(p), code: String(p.schemeCode || ''), tag: tag, am: tag === '出单中' || tag === '待审批',
    specs: (p.rows || []).map(function (r) { return specShort(String(r.spec || '')); }).join('、'),
    w: Number(p.totalWeight || 0).toFixed(3), done: false };
}

Page({
  data: { lite: false, list: [], loaded: false, err: '', open: false, rp: null, go: null, reason: '', rerr: '', saving: false },
  onLoad() { if (!guardPage(['admin'])) return; this.setData({ lite: U.lite() }); this.load(); },
  load() {
    const me = this;
    Promise.all(['pending', 'locked', 'approved'].map(function (s) { return api.call('qPlans', { status: s }); })).then(function (rs) {
      const seen = {}, out = [];
      rs.forEach(function (a) { (Array.isArray(a) ? a : []).forEach(function (p) { if (stuck(p) && !seen[pid(p)]) { seen[pid(p)] = 1; out.push(card(p)); } }); });
      // 定稿帧 7：没卡住的已锁计划也进列表（排在卡住的后面），点开服务端回「这张计划状态正常，没有可修的」、没有按钮
      (Array.isArray(rs[1]) ? rs[1] : []).forEach(function (p) { if (p && pid(p) && !seen[pid(p)] && p.status === 'locked') { seen[pid(p)] = 1; out.push(card(p)); } });
      me.setData({ list: out, loaded: true, err: '' });
    }, function (e) { me.setData({ loaded: true, err: (e && e.message) || '没读到' }); });
  },
  pick(e) {
    const me = this, i = e.currentTarget.dataset.i, it = this.data.list[i];
    if (!it || it.done) return;
    api.call('qPlanRepair', { planId: it.id }).then(function (r) {
      me._i = i;
      me.setData({ open: true, rp: r || null, go: (r && HOW[r.how]) || null, reason: '', rerr: '' });
    }, function (err) { api.alert('', err); });
  },
  close() { this.setData({ open: false }); },
  onReason(e) { this.setData({ reason: e.detail.value, rerr: '' }); },
  confirm() {
    const me = this, d = this.data, r = d.rp;
    if (!r || !r.how || d.saving) return;
    const reason = String(d.reason || '').trim();
    if (!reason) { this.setData({ rerr: '写一句原因' }); return; }
    this.setData({ saving: true });
    submitFlow('repairPlanState', { planId: r.planId, reason: reason, seenRev: Number(r.rev) || 0 })   /* 2026-10-05 终版合并：F12 所见版本老单没 rev 按 0（d248） */.then(function () {
      const k = 'list[' + me._i + '].done';
      me.setData({ saving: false, open: false, [k]: true });
    }, function (err) { me.setData({ saving: false }); if (err && err.message && !err.unknown) me.setData({ rerr: err.message }); else api.alert('', err); });
  }
});
