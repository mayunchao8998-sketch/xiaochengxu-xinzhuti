// 2026-10-16 N07 差异清单：试结页的下一页，同一个接口、同一个月；只列，不改单、不锁账。
const { call, dropCache } = require('../../utils/api.js');
const { fetchMe } = require('../../utils/user.js');
const { fundSeeOk } = require('../../utils/permtable.js');
const U = require('./util.js');
const XL = require('./xlsxlocal.js');
const RC = require('./recon.js');

Page({
  data: { gx: 0, gy: 0, lite: false, loading: true, error: '', monthText: '', list: [], foot: null, fxName: '', fx: null, fxLimit: null, fxErr: '', fxBusy: false },
  onLoad(q) {
    try { wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] }); } catch (e) { /* 旧基础库没有就算了 */ }   // 金额页不许转发（app.js 的 SHARE_HIDE 属冻结树，不往里加）
    const vr = require('../../utils/role.js').getRole();
    if (vr !== 'boss' && vr !== 'admin') { this._no = true; this.setData({ loading: false, error: '无权限' }); return; }
    this.setData({ lite: require('../../utils/lite.js').lite() });
    const m = q && /^\d{4}-\d{2}$/.test(q.month || '') ? q.month : U.curMonth();
    this._m = m;
    this.setData({ monthText: U.monthText(m) });
    fetchMe().then(me => { if (me && !fundSeeOk(me)) { this._no = true; this.setData({ loading: false, error: '无权限' }); } }, () => {});
    this.load();
  },
  // 2026-10-23 问088 L434（预览 L434-对账Excel本机差异看板）：选财务 Excel，在手机里和系统货款对一遍；文件不上传、不入库，大小上限 5MB
  pickFx() {
    if (this.data.fxBusy) return;
    const me = this;
    wx.chooseMessageFile({ count: 1, type: 'file', extension: ['xlsx'], success: function (res) {
      const f = res.tempFiles[0];
      if (!f) return;
      if (Number(f.size) > RC.MAX_MB * 1048576) { me.setData({ fxName: f.name, fx: null, fxLimit: RC.limitView(f.size), fxErr: '' }); return; }
      me.setData({ fxBusy: true, fxName: f.name, fx: null, fxLimit: null, fxErr: '' });
      let rows;
      try { rows = XL.rowsOf(new Uint8Array(wx.getFileSystemManager().readFileSync(f.path))); } catch (e) { me.setData({ fxBusy: false, fxErr: '读不了这份表' }); return; }
      call('qReconAmounts', {}).then(function (d) {
        const r = RC.compare(rows, (d && d.rows) || []);
        if (!r.ok) { me.setData({ fxBusy: false, fxErr: r.msg }); return; }
        me._fx = r;
        me.setData({ fxBusy: false, fx: RC.view(r) });
      }).catch(function () { me.setData({ fxBusy: false, fxErr: '没读到系统数据，稍后再试' }); });
    } });
  },
  askFx() {
    const r = this._fx; if (!r) return;
    const q = '财务对账差异 ' + r.diffN + ' 项，差异金额 ' + RC.yuan(r.sumFen) + ' 元，对平 ' + r.okN + ' 项，帮我看哪些先核';   // 只带汇总数字，不带文件内容
    require('../../utils/askgo.js').go(q, '问 AI');
  },
  onPullDownRefresh() { if (this._no) { wx.stopPullDownRefresh(); return; } dropCache(); this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  load() {
    this.setData({ loading: true, error: '' });
    return call('qMonthTrial', { month: this._m }).then(d => {
      if (this._no) return;
      if (!d || !d.foot) throw new Error('差异清单没读全，下拉重试');   // 问1104：同上
      const list = (d.diffs || []).map(x => ({ tag: x.tag, doc: x.doc, occ: U.dayText(x.occ), recv: x.recv ? U.dayText(x.recv) : '', adj: Number(x.adjMonth.slice(5, 7)) + ' 月', amount: U.yuan(x.amount) }));
      this.setData({ loading: false, list: list, foot: { amount: U.yuan(d.foot.amount), late: d.foot.lateInvoices, missing: d.foot.missing } });
    }).catch(err => { if (!this._no) this.setData({ loading: false, error: (err && err.message) || '加载失败，下拉重试' }); });
  }
});
