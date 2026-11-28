// 装订清单（2026-09-19 用户拍板：出库单、提货单分开装两本）。
// 页面选月份 → 两本各自看齐/缺、各自导清单、各自标「已装订」（库管/运维能标，领导只读）。
const { exportXls } = require('../../utils/xls.js');
const { call, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { getRole } = require('../../utils/role.js');
const { today } = require('../../utils/fmt.js');
const { takeLocate } = require('../../utils/todolocate.js');

function pad(n) { return (n < 10 ? '0' : '') + n; }
function monthOf(offset) {
  const t = today();
  const m0 = Number(t.slice(5, 7)) - 1 + offset;
  const y = Number(t.slice(0, 4)) + Math.floor(m0 / 12), m = ((m0 % 12) + 12) % 12;
  return y + '-' + pad(m + 1);
}
function cn(ym) { return Number(ym.slice(0, 4)) + ' 年 ' + Number(ym.slice(5, 7)) + ' 月'; }

Page({
  data: { lite: false, helpOpen: false, gx: 0, gy: 0, canUse: false, canMark: false, ym: '', ymText: '', thisMonth: '', quick: 'this',
    busy: '', marking: '', loading: false, stat: null, err: '',
    // 收发存报表弹层（2026-09-19 设计把 sfc 并进本页）：同一个月、同一批人、同一件事（月度归档导出），
    // 原来两页互相跳。pages/sfc 整页保留不删，回退＝把入口的 openSfc 改回 goSfc。
    bookItems: [], bookIdx: 0, bkOpen: false, bkBook: 'out', sfcOpen: false, sfcBusy: false, sfcStart: '', sfcEnd: '', bkStart: '', bkEnd: '', calcOpen: false },

  // 说明卡折叠：纯显示态，一个布尔（删啰嗦 2026-09-19）
  toggleHelp() { this.setData({ helpOpen: !this.data.helpOpen }); },

  // q.ym（2026-09-20）：别处指过来时可以带月份（?ym=2026-08），进来就对准同一个月，不用再选一遍。
  // 带不到、或格式不对，一律退回当月——调用方拿不到期间是常事（import 的 sniff 就认不出月份）。
  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });
    const r = getRole();
    const cur = monthOf(0);
    const ym = (q && /^\d{4}-(0[1-9]|1[0-2])$/.test(String(q.ym || ''))) ? String(q.ym) : cur;
    let bookItems = [];
    try { bookItems = require('../../utils/bookunits.js').pickItems(require('../../utils/user.js').peekMe()); } catch (e) { bookItems = []; }
    let bi = 0; try { const cur = require('../../utils/curbook.js').get(), ix = bookItems.findIndex(x => x.book === cur); bi = ix < 0 ? 0 : ix; } catch (e) { bi = 0; }   // 问1192：页顶分段条跟看板所选单位
    this.setData({ bookIdx: bi, bookItems: bookItems, canUse: r === 'keeper' || r === 'boss' || r === 'admin',
      canMark: r === 'keeper' || r === 'admin',        // 装订是库管的活；领导只读
      ym: ym, ymText: cn(ym), thisMonth: cur, quick: ym === cur ? 'this' : (ym === monthOf(-1) ? 'last' : '') });
    takeLocate('binder');
    if (r === 'keeper' || r === 'boss' || r === 'admin') this.load();
    // ★ 精确落点（2026-09-20）：从「我的」页「收发存报表」那个入口进来时带 sfc=1，
    // 进来直接开收发存弹层，不让他落在装订清单上自己找。
    // 权限跟本页一致（库管/领导/运维），别的岗位即便手拼了这个参数也开不出来。
    if (q && q.sfc === '1' && (r === 'keeper' || r === 'boss' || r === 'admin')) this.openSfc();
  },
  goBack() { wx.navigateBack({ fail: () => wx.switchTab({ url: '/pages/mine/index' }) }); },   // 2026-09-23 待办 2.2：回不去就去「我的」页签——真页签只许 switchTab
  // 收发存报表：本页就地开弹层（原 goSfc 跳 pages/sfc 整页已撤，那条路只剩 pages/sfc 自己保留备回退）
  // 打开时按当前选中的月份算出首末日——合并的意义就是"同一个月一次归档"，不该让人再选一遍月份。
  // 末日口径跟 pages/sfc 的 monthRange 一致：当月到今天为止，往月到月末。
  openSfc() {
    const ym = this.data.ym || this.data.thisMonth;
    const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    const start = ym + '-01';
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const end = ym === this.data.thisMonth ? today() : (ym + '-' + pad(lastDay));
    this.setData({ sfcOpen: true, sfcBusy: false, calcOpen: false, sfcStart: start, sfcEnd: end });
  },
  // 问1123：账分段（页内与收发存半屏共用一份状态）；多账才带 unit／book，单账不传
  _ub() { const it = this.data.bookItems[this.data.bookIdx]; return this.data.bookItems.length > 1 && it ? { unit: it.unit } : {}; },
  _bk() { const it = this.data.bookItems[this.data.bookIdx]; return this.data.bookItems.length > 1 && it ? { book: it.book } : {}; },
  onBookChange(e) { const b = e.detail && e.detail.book, i = this.data.bookItems.findIndex(x => x.book === b); if (i < 0 || i === this.data.bookIdx) return; this.setData({ bookIdx: i }); this.load(); },   // 问1192：页顶统一分段条（components/bookbar）选账后走原读法
  closeSfc() { if (this.data.sfcBusy) return; this.setData({ sfcOpen: false }); },
  onSfcStart(e) { this.setData({ sfcStart: e.detail.value }); },
  onSfcEnd(e) { this.setData({ sfcEnd: e.detail.value }); },
  toggleCalc() { this.setData({ calcOpen: !this.data.calcOpen }); },
  // 原样搬 pages/sfc 的 exportIt，只把参数换成弹层自己的起止日期（服务端一个字不改）
  exportSfc() {
    if (this.data.sfcBusy) return;
    if (this.data.sfcStart > this.data.sfcEnd) { wx.showToast({ title: '开始日期不能晚于结束日期', icon: 'none' }); return; }
    this.setData({ sfcBusy: true });
    Promise.resolve(exportXls(Object.assign({ type: 'sfc', start: this.data.sfcStart, end: this.data.sfcEnd }, this._ub())))
      .then(() => this.setData({ sfcBusy: false }), () => this.setData({ sfcBusy: false }));
  },

  pickQuick(e) {
    const k = e.currentTarget.dataset.k;
    const ym = monthOf(k === 'last' ? -1 : 0);
    this.setData({ quick: k, ym: ym, ymText: cn(ym) });
    this.load();
  },
  onMonth(e) {
    const ym = String(e.detail.value || '').slice(0, 7);
    if (!ym) return;
    this.setData({ ym: ym, ymText: cn(ym), quick: ym === monthOf(0) ? 'this' : (ym === monthOf(-1) ? 'last' : '') });
    this.load();
  },
  // 这个月几张单、两本各自齐/缺 + 装订标记
  load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    this.setData({ loading: true, err: '', stat: null });
    call('qBinder', Object.assign({ ym: this.data.ym }, this._bk()))
      .then(d => { if (seq === this._loadSeq) this.setData({ loading: false, stat: d || null }); })
      .catch(() => { if (seq === this._loadSeq) this.setData({ loading: false, stat: null, err: '加载失败，重试' }); });
  },
  onPullDownRefresh() { this.load(); setTimeout(() => wx.stopPullDownRefresh(), 400); },

  // 导出半屏（问1123-10）：先点哪一本，再在半屏里选账、导出
  // 问1152：半屏带「开始／结束」两行，默认＝所选月份 1 日到今天（往月到月末），口径同 openSfc
  openBk(e) {
    const ym = this.data.ym || this.data.thisMonth;
    const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    this.setData({ bkOpen: true, bkBook: e.currentTarget.dataset.book === 'pickup' ? 'pickup' : 'out',
      bkStart: ym + '-01', bkEnd: ym === this.data.thisMonth ? today() : (ym + '-' + pad(lastDay)) });
  },
  onBkStart(e) { this.setData({ bkStart: e.detail.value }); },
  onBkEnd(e) { this.setData({ bkEnd: e.detail.value }); },
  closeBk() { if (this.data.busy) return; this.setData({ bkOpen: false }); },
  // 导出某一本（out=出库单、pickup=提货单）
  exportBook(e) {
    const book = e.currentTarget.dataset.book === 'pickup' ? 'pickup' : 'out';
    if (this.data.busy) return;
    if (this.data.bkStart > this.data.bkEnd) { wx.showToast({ title: '开始日期不能晚于结束日期', icon: 'none' }); return; }
    this.setData({ busy: book });
    Promise.resolve(exportXls(Object.assign({ type: 'binder', ym: this.data.ym, start: this.data.bkStart, end: this.data.bkEnd, book: book }, this._ub())))
      .then(() => this.setData({ busy: '', bkOpen: false }), () => this.setData({ busy: '' }));
  },
  // 标「已装订」
  markBook(e) {
    if (!this.data.canMark) return;
    const book = e.currentTarget.dataset.book === 'pickup' ? 'pickup' : 'out';
    if (this.data.marking) return;
    const st = this.data.stat && this.data.stat[book];
    if (st && st.miss) return;   // 2026-10-05 wfc 五：还有没传齐的，「标记为已装订」置灰不响应
    this.setData({ marking: book });
    submitFlow('markBinder', Object.assign({ ym: this.data.ym, type: book }, this._bk()))
      .then(() => { wx.showToast({ title: '已标记装订', icon: 'success' }); this.load(); })
      .catch(err => { if (err && err.unknown) { alert('', err); return; }   /* 2026-10-05 wsf ⑥补：结果未明走共用三条出路，不再另弹 toast */ wx.showToast({ title: (err && (err.message || err.msg)) || '标记失败', icon: 'none' /* 2026-09-24 F11；10-05 wsf：真机拒绝原话在 message */ }); })
      .then(() => this.setData({ marking: '' }));
  },
  // 撤销装订标记（留痕）
  unmarkBook(e) {
    if (!this.data.canMark || this.data.marking) return;
    const book = e.currentTarget.dataset.book === 'pickup' ? 'pickup' : 'out';
    const name = book === 'pickup' ? '提货单' : '出库单';
    wx.showModal({ title: '撤销装订标记', content: '撤销「' + name + '已装订」？撤销会留痕。', confirmText: '撤销',
      success: res => {
        if (!res.confirm) return;
        this.setData({ marking: book });
        submitFlow('unmarkBinder', Object.assign({ ym: this.data.ym, type: book }, this._bk()))
          .then(() => { wx.showToast({ title: '已撤销', icon: 'success' }); this.load(); })
          .catch(err => { if (err && err.unknown) { alert('', err); return; }   /* 2026-10-05 wsf ⑥补：结果未明走共用三条出路，不再另弹 toast */ wx.showToast({ title: (err && (err.message || err.msg)) || '撤销失败', icon: 'none' /* 2026-09-24 F11；10-05 wsf：真机拒绝原话在 message */ }); })
          .then(() => this.setData({ marking: '' }));
      } });
  }
});
