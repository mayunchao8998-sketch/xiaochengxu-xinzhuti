// 2026-10-16 N09 建议结果账：AI 建议 → 领导决定 → 单据 → 回款 → 账本毛利。只给公司领导（服务端 tradeOutcomeBook 再核）；本页只读。
const T = require('../../utils/aiTrade.js');
const O = require('./aiOutcome.js');
const { go } = require('../../utils/go.js');

const eidNew = () => { const c = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += c.charAt(Math.floor(Math.random() * c.length)); return '加载失败 E-' + s; };   // 问205-67b：页面级错误条「加载失败 E-xxxx 重试」同 aiask
Page({
  data: { gx: 0, gy: 0, lite: false, loading: true, error: '', period: 'month', head: null, items: [] },
  onLoad() {
    try { wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] }); } catch (e) { /* 旧基础库没有就算了 */ }   // 金额页不许转发（app.js 属冻结树，不往里加）
    if (['boss', 'admin'].indexOf(require('../../utils/role.js').getRole()) < 0) { this._no = true; this.setData({ loading: false, error: '无权限' }); return; }
    this.setData({ lite: require('../../utils/lite.js').lite() });
    this.load();
  },
  onPullDownRefresh() { if (this._no) { wx.stopPullDownRefresh(); return; } this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  pick(e) { const p = e.currentTarget.dataset.p; if (this._no || (p !== 'month' && p !== 'quarter') || p === this.data.period) return; this.setData({ period: p }); this.load(); },
  retry() { this.load(); },
  load() {
    const seq = this._seq = (this._seq || 0) + 1;
    this.setData({ loading: true, error: '' });
    return T.read('tradeOutcomeBook', { period: this.data.period }).then(res => {
      if (this._no || seq !== this._seq) return;
      if (!res || !res.ok) { this.setData({ loading: false, error: (res && res.msg === '无权限') ? '无权限' : eidNew() }); return; }
      const vm = O.bookVM(res.data);
      this.setData({ loading: false, head: vm.head, items: vm.items });
    });
  },
  open(e) { const id = e.currentTarget.dataset.id; if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(id || ''))) return; go('navigateTo', '/pages/aioutcome/detail?caseId=' + id, { what: '建议结果详情' }); }
});
