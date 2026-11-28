// 2026-10-16 N09 建议结果详情：五步链路＋费用。毛利待核或费用不全时净收益不出。
const T = require('../../utils/aiTrade.js');
const O = require('./aiOutcome.js');

const eidNew = () => { const c = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += c.charAt(Math.floor(Math.random() * c.length)); return '加载失败 E-' + s; };   // 问205-67b：页面级错误条「加载失败 E-xxxx 重试」同 aiask
Page({
  data: { gx: 0, gy: 0, lite: false, loading: true, error: '', vm: null },
  onLoad(q) {
    try { wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] }); } catch (e) { /* 旧基础库没有就算了 */ }
    this._id = q && q.caseId;
    if (['boss', 'admin'].indexOf(require('../../utils/role.js').getRole()) < 0 || !/^[A-Za-z0-9_-]{1,64}$/.test(String(this._id || ''))) { this._no = true; this.setData({ loading: false, error: '无权限' }); return; }
    this.setData({ lite: require('../../utils/lite.js').lite() });
    this.load();
  },
  onPullDownRefresh() { if (this._no) { wx.stopPullDownRefresh(); return; } this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  retry() { this.load(); },
  load() {
    this.setData({ loading: true, error: '' });
    return T.read('tradeOutcomeDetail', { caseId: this._id }).then(res => {
      if (!res || !res.ok) { this.setData({ loading: false, error: (res && res.msg === '无权限') ? '无权限' : eidNew() }); return; }
      this.setData({ loading: false, vm: O.detailVM(res.data) });
    });
  }
});
