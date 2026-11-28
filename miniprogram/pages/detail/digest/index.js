const { call } = require('../../../utils/api.js');
// 2026-10-19 问088 L419 往来摘要：定了什么（数量／单价／提货日期，各带出处）、待谁办。点出处看原文行，数由程序回查原文，一致才标「已回查　一致」。
Component({
  properties: { planId: { type: String, value: '' }, lite: { type: Boolean, value: false } },
  data: { d: null, show: false, cur: null },
  lifetimes: { attached() { this.fetch(); } },
  observers: { planId() { this.fetch(); } },
  methods: {
    fetch() {
      if (!this.data.planId) return;
      call('qPlanDigest', { id: this.data.planId }).then(r => this.setData({ d: (r && r.digest) || null })).catch(() => this.setData({ d: null }));
    },
    src(e) { const f = (this.data.d.facts || [])[e.currentTarget.dataset.i]; if (f) this.setData({ cur: f, show: true }); },
    close() { this.setData({ show: false }); }
  }
});
