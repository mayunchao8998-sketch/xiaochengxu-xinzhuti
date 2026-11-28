// 2026-10-25 问088补 L401 计划详情「客户话术 AI 起草」：先检索（历史沟通、历史成交），再出草稿；只在站内复制，不外发。
const { call } = require('../../../utils/api.js');

Page({
  data: { lite: false, planId: '', party: '', phase: 'search', error: '', t: null, busy: false, copied: false },
  onLoad(q) {
    this._v = 0;
    this.setData({ lite: require('../../../utils/lite.js').lite(), planId: q.id ? decodeURIComponent(q.id) : '' });
    this.load(0);
  },
  load(v) {
    this.setData({ phase: 'search', busy: true, copied: false, error: '' });
    call('qPlanTalk', { id: this.data.planId, variant: v }).then(d => {
      this.setData({ phase: 'done', busy: false, party: (d && d.party) || '', t: (d && d.talk) || null,
        error: d && d.talk ? '' : '这张计划缺规格、吨数或提货日，起草不了' });
    }).catch(err => this.setData({ phase: 'done', busy: false, t: null, error: String((err && err.message) || '没加载出来，请稍后再试').slice(0, 60) }));
  },
  again() { if (this.data.busy) return; this._v = (this._v + 1) % 2; this.load(this._v); },
  copy() {
    const t = this.data.t; if (!t || !t.checked) return;
    wx.setClipboardData({ data: t.text, success: () => this.setData({ copied: true }) });
  }
});
