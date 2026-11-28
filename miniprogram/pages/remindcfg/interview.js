// 2026-10-23 问088 L437（预览 L437-访谈式建规则）：访谈建规则页。问句是写死的选项（不调模型）：选规则、定门槛、认口径、定谁看；
// 结束出规则草稿，「交运维审」才提交（submitRuleDraft），草稿不自动生效。数据：qRemindCfg 现值，生成草稿的纯函数在 rules.js。
const { call, modal, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-10-24 F2-01：写动作走三态（编号防重、结果未明不叫没办成）
const R = require('./rules.js');
const { go } = require('../../utils/go.js');

Page({
  data: { lite: false, rows: [], msgs: [], opts: [], step: 'rule', inp: '', typing: false, draft: null, busy: false, scrollTo: '' },
  onLoad() { try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {} this.start(); },
  start() {
    const me = this;
    call('qRemindCfg', {}).then(function (d) { me._rows = (d && d.rows) || []; me._ans = {}; me.ask('rule'); })
      .catch(function () { modal({ title: '没读到', content: '现在没能读到门槛，稍后再试。', showCancel: false, confirmText: '知道了' }); });
  },
  ask(step) {
    const q = R.question(step, this._rows, this._ans);
    this.setData({ step: step, msgs: this.data.msgs.concat([{ me: false, t: q.text }]), opts: q.opts, typing: !!q.input, scrollTo: 'm' + this.data.msgs.length });
  },
  pick(e) {
    const v = e.currentTarget.dataset.v, t = e.currentTarget.dataset.t;
    if (v === '__own') { this.setData({ typing: true }); return; }
    this.answer(this.data.step, v, t);
  },
  send() { const s = String(this.data.inp || '').trim(); if (!s) return; this.answer(this.data.step, s, s); this.setData({ inp: '' }); },
  onIn(e) { this.setData({ inp: e.detail.value }); },
  answer(step, v, t) {
    const r = R.apply(step, v, this._ans, this._rows);
    if (!r.ok) { modal({ title: '没记上', content: r.msg, showCancel: false, confirmText: '知道了' }); return; }
    this._ans = r.ans;
    const msgs = this.data.msgs.concat([{ me: true, t: t || String(v) }]);
    if (r.next === 'done') { this.setData({ msgs: msgs, opts: [], typing: false, draft: R.draftOf(this._ans, this._rows) }); return; }
    this.setData({ msgs: msgs });
    this.ask(r.next);
  },
  back() { this.setData({ msgs: [], opts: [], draft: null, typing: false, inp: '' }); this.ask0(); },
  ask0() { this._ans = {}; this.ask('rule'); },
  submit() {
    if (this.data.busy || !this.data.draft) return;
    const d = this.data.draft, me = this;
    this.setData({ busy: true });
    submitFlow('submitRuleDraft', { key: d.key, vals: d.vals, caliber: d.caliber, audience: d.audience }).then(function () { me.setData({ busy: false }); go('redirectTo', '/pages/remindcfg/draft', { what: '草稿页' }); })
      .catch(function (err) { me.setData({ busy: false }); alert('没交上', err); });
  }
});
