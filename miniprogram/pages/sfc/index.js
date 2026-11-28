// 收发存报表（2026-09-18 马超：库管以后要填这张表，格式照「9月收发存报表.xlsx」）。
// 页面只选统计期间，表由 export 云函数按系统里的入库、出库生成：一车一行、先进先出、出库单价 = 那车进价（不是销售价），
// 一车本期分几次出库合并成一个数（2026-09-18 马超：「那个表上有什么就填什么」），没结算的车按当日指导价暂估（表尾注明）。
const { exportXls } = require('../../utils/xls.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { getRole } = require('../../utils/role.js');
const { today } = require('../../utils/fmt.js');

function pad(n) { return (n < 10 ? '0' : '') + n; }
function monthRange(offset) {
  const t = today();
  const y0 = Number(t.slice(0, 4)), m0 = Number(t.slice(5, 7)) - 1 + offset;
  const y = y0 + Math.floor(m0 / 12), m = ((m0 % 12) + 12) % 12;
  const start = y + '-' + pad(m + 1) + '-01';
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const end = offset === 0 ? t : (y + '-' + pad(m + 1) + '-' + pad(lastDay));
  return { start: start, end: end };
}

Page({
  data: { helpOpen: false, gx: 0, gy: 0, lite: false, canUse: false, start: '', end: '', quick: 'this', fromImport: false, busy: false, bookItems: [], bookIdx: 0 },

  // 说明卡折叠：纯显示态，一个布尔（删啰嗦 2026-09-19）
  toggleHelp() { this.setData({ helpOpen: !this.data.helpOpen }); },

  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });   // 降级帧，同 aitrade/list
    const r = getRole();
    const cur = monthRange(0);
    // 从装订清单跳过来时带了月份（?ym=2026-08），直接对上同一个月，不用再选一遍
    const ym = q && /^\d{4}-(0[1-9]|1[0-2])$/.test(q.ym || '') ? q.ym : '';
    let start = cur.start, end = cur.end, quick = 'this';
    if (ym) {
      const off = (Number(ym.slice(0, 4)) - Number(cur.start.slice(0, 4))) * 12
        + (Number(ym.slice(5, 7)) - Number(cur.start.slice(5, 7)));
      const rg = monthRange(off);
      start = rg.start; end = rg.end;
      quick = off === 0 ? 'this' : (off === -1 ? 'last' : '');
    }
    let bookItems = [];
    try { bookItems = require('../../utils/bookunits.js').pickItems(require('../../utils/user.js').peekMe()); } catch (e) { bookItems = []; }
    let bi = 0;
    try { const b = require('../../utils/curbook.js').get(); bi = Math.max(0, bookItems.findIndex(x => x.book === b)); } catch (e) {}   // 问1192：初始跟看板所选
    this.setData({ bookItems: bookItems, bookIdx: bi, canUse: r === 'keeper' || r === 'boss' || r === 'admin', start: start, end: end, quick: quick,
      fromImport: !!(q && q.from === 'import') });
  },
  // 无权限时回上一页（没有上一页就回「我的」）
  goBinder() { go('navigateTo', '/pages/binder/index', { what: '装订清单页', hard: true }); },
  pickQuick(e) {
    const k = e.currentTarget.dataset.k;
    const rg = monthRange(k === 'last' ? -1 : 0);
    this.setData({ quick: k, start: rg.start, end: rg.end });
  },
  // 问1192：页顶统一分段条（components/bookbar）切账后重取；读接口是否带账以 utils/curbook.FOLLOW 为准
  onBookChange(e) {
    const b = (e && e.detail && e.detail.book) || 'self';
    const i = this.data.bookItems.findIndex(x => x.book === b);
    this.setData({ bookIdx: i < 0 ? 0 : i });
  },
  onStart(e) { this.setData({ start: e.detail.value, quick: '' }); },
  onEnd(e) { this.setData({ end: e.detail.value, quick: '' }); },
  // 问1123：多账才带 unit（单账不传，同现状）
  _ub() { const it = this.data.bookItems[this.data.bookIdx]; return this.data.bookItems.length > 1 && it ? { unit: it.unit } : {}; },
  exportIt() {
    if (!this.data.canUse) return;
    if (this.data.busy) return;
    if (this.data.start > this.data.end) { wx.showToast({ title: '开始日期不能晚于结束日期', icon: 'none' }); return; }
    this.setData({ busy: true });
    Promise.resolve(exportXls(Object.assign({ type: 'sfc', start: this.data.start, end: this.data.end }, this._ub())))
      .then(() => this.setData({ busy: false }), () => this.setData({ busy: false }));
  }
});
