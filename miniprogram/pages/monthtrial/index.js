// 2026-10-16 N07 月末试结：三口径（业务发生日 / 资料收到日 / 调整后入账期间）并排看，可反复重算，不锁账、不动周报和看板。
// 能不能看以服务端为准（qMonthTrial 只给公司领导和运维）；本页只是不替他拉数。
const { call, dropCache } = require('../../utils/api.js');
const { fetchMe } = require('../../utils/user.js');
const { fundSeeOk } = require('../../utils/permtable.js');
const { go } = require('../../utils/go.js');
const U = require('./util.js');
const T = require('./trend.js');   // 问088 L428 近 6 个月小图

// 问108-P 6：本月毛利（元）贡献最大／拖累最大各三单；服务端没回或两边都空就整块不显示
function o3Of(o) {
  if (!o) return null;
  const mk = function (k, list) { return { k: k, rows: (Array.isArray(list) ? list : []).filter(function (e) { return e && e.code && Number.isSafeInteger(e.grossFen); }).map(function (e) { return { code: String(e.code), v: require('../../utils/fmt.js').money(e.grossFen / 100), neg: e.grossFen < 0 }; }) }; };
  const g = [mk('贡献最大三单', o.best), mk('拖累最大三单', o.worst)].filter(function (x) { return x.rows.length; });
  return g.length ? g : null;
}
Page({
  data: {
    gx: 0, gy: 0, lite: false,
    loading: true, error: '', month: '', monthText: '', canNext: false,
    head: null, rows: [],
    tr: null, tb: null, tbShow: false
  },
  onLoad() {
    try { wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] }); } catch (e) { /* 旧基础库没有就算了 */ }   // 金额页不许转发（app.js 的 SHARE_HIDE 属冻结树，不往里加）
    const vr = require('../../utils/role.js').getRole();
    if (vr !== 'boss' && vr !== 'admin') { this._no = true; this.setData({ loading: false, error: '无权限' }); return; }
    this.setData({ lite: require('../../utils/lite.js').lite() });
    fetchMe().then(me => { if (me && !fundSeeOk(me)) { this._no = true; this.setData({ loading: false, error: '无权限' }); } }, () => {});
    this.go(U.curMonth());
  },
  onPullDownRefresh() { if (this._no) { wx.stopPullDownRefresh(); return; } dropCache(); this.go(this.data.month).then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  prev() { this.go(U.shiftMonth(this.data.month, -1)); },
  next() { if (this.data.canNext) this.go(U.shiftMonth(this.data.month, 1)); },
  redo() { dropCache(); this.go(this.data.month); },
  go(month) {
    const seq = this._seq = (this._seq || 0) + 1;
    this.setData({ loading: true, error: '', month: month, monthText: U.monthText(month), canNext: month < U.curMonth() });
    return call('qMonthTrial', { month: month }).then(d => {
      if (this._no || seq !== this._seq) return;
      if (!d || !d.head) throw new Error('试结数没读全，下拉重试');   // 问1104：回包缺块时别把 JS 原文报错当提示给人看
      const rows = (d.table || []).map(r => ({ name: r.name, occ: U.yuan(r.occ), recv: U.yuan(r.recv), adj: U.yuan(r.adj), diff: r.occ !== r.adj || r.recv !== r.adj }));
      this._trend = d.trend || null;
      this.setData({ loading: false, head: { count: d.head.count, amount: U.yuan(d.head.amount), late: d.head.lateInvoices }, rows: rows, tr: T.minis(d.trend), o3: o3Of(d.orders3) });
    }).catch(err => {
      if (this._no || seq !== this._seq) return;
      this.setData({ loading: false, error: (err && err.message) || '加载失败，下拉重试' });
    });
  },
  trOpen(e) { const tb = T.big(this._trend, e.currentTarget.dataset.k); if (tb && tb.p) this.setData({ tb: tb, tbShow: true }); },
  trClose() { this.setData({ tbShow: false }); },
  goDiff() { go('navigateTo', '/pages/monthtrial/diff?month=' + this.data.month, { what: '差异清单页' }); }
});
