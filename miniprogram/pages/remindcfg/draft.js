// 2026-10-23 问088 L437：规则草稿页。运维对照原值，「通过并生效」才写进提醒门槛、「退回」不动；其余岗位只看本人提交的状态。数据：qRuleDrafts，审：reviewRuleDraft。
const { call, modal, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-10-24 F2-01：写动作走三态（编号防重、结果未明不叫没办成）
function view(r) {
  const k = Object.keys(r.to || {})[0];
  return { id: r.id, name: r.name, unit: r.unit, status: r.status, st: r.stText || '', to: r.to && r.to[k] !== undefined ? String(r.to[k]) : '—', from: r.from && r.from[k] !== undefined ? String(r.from[k]) : '—', pend: r.status === 'pending' };
}
Page({
  data: { lite: false, loading: true, error: '', rows: [], canReview: false, sel: '', busy: false },
  onLoad() { try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {} },
  onShow() { this.load(); },
  load() {
    const me = this;
    call('qRuleDrafts', {}).then(function (d) { const rows = ((d && d.rows) || []).map(view); me.setData({ loading: false, error: '', rows: rows, canReview: !!(d && d.canRuleReview), sel: (rows.filter(function (x) { return x.pend; })[0] || {}).id || '' }); })
      .catch(function () { me.setData({ loading: false, error: '现在没能读到，稍后再试。' }); });
  },
  pick(e) { const id = e.currentTarget.dataset.id; if (this.data.canReview) this.setData({ sel: id }); },
  review(e) {
    if (this.data.busy || !this.data.sel) return;
    const me = this;
    this.setData({ busy: true });
    submitFlow('reviewRuleDraft', { id: this.data.sel, decision: e.currentTarget.dataset.d }).then(function () { me.setData({ busy: false }); me.load(); })
      .catch(function (err) { me.setData({ busy: false }); alert('没办成', err); });
  }
});
