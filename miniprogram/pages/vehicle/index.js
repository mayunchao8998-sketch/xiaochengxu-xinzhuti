// 车辆记录（2026-09-23 待办 5.3，规格-车辆时间线与输车号带出 §一）
// 用途：按车号看这辆车的入库、出库、照片、计划 vs 实际件数、当前状态
// 进入来源：业务详情页 ⑥ 车辆半屏「这辆车的全部记录 ›」；AI 回答里的「查看这辆车」
// 返回路径：navigateBack 回来源详情页 / AI 页（来源页滚动位置、展开态保住）
// 当前角色：除闻喜库外全部，范围按各读接口（服务端 qVehicle 只返回看得到的趟，不告诉还有几趟看不到）
// 当前状态：只读页，无状态流转
// 下一节点：点某一趟 → 那笔业务的详情页（正是来源那一笔就 navigateBack，不重复开）
const { call, alert } = require('../../utils/api.js');
const { go } = require('../../utils/go.js');
const { isCoil } = require('../../utils/speckey.js');

Page({
  onBookChange() { this.load(this.data.days); },   // 问1192：全站切换条换了所选账，本页重取
  // 2026-10-15 E04：列表导出（一律走 export 云函数的 listx，范围由服务端按本人身份划）
  exportListX(e) {
    const k = e.currentTarget.dataset.k;
    const ex = { type: 'listx', kind: k };
    ex.truck = this.data.truck; ex.days = this.data.days;
    require('../../utils/xls.js').exportXls(ex);
  },

  data: { lite: false, truck: '', loading: true, error: '', driver: '', phone: '', n: 0, nIn: 0, nOut: 0, days: 90, seg: 'all', trips: [], shown: [], inHidden: false, more: false },
  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });
    this._fromId = String((q && q.fromId) || '');
    this.setData({ truck: decodeURIComponent((q && q.truck) || '') });
    this.load(90);
  },
  load(days) {
    this.setData({ loading: true, error: '' });
    call('qVehicle', { truck: this.data.truck, days: days }).then(d => {
      const trips = (d.trips || []).map(t => Object.assign({}, t, {
        rows: (t.rows || []).map(r => ({ spec: r.spec, coil: isCoil(r.spec), plan: r.plan, act: r.act, diffText: r.diff ? (r.diff > 0 ? '+' + r.diff : '−' + Math.abs(r.diff)) : '' })),
        wText: Number(t.weight || 0).toFixed(3), dirText: t.dir === 'in' ? '入库' : (t.mode === 'direct' ? '直发' : '出库'),
        dot: t.dir === 'in' ? 'in' : (t.mode === 'direct' ? 'direct' : 'out') }));
      this.setData({ loading: false, days: d.days, driver: d.driver, phone: d.phone, n: d.n, nIn: d.nIn, nOut: d.nOut, trips: trips,
        inHidden: !!d.inHidden, more: d.days < 3650 });
      this.applySeg();
    }).catch(() => this.setData({ loading: false, error: '加载失败，重试' }));   // 2026-10-05 wfc 五（规格 27-vehicle 帧 4）：不露服务端原话
  },
  pickSeg(e) { this.setData({ seg: e.currentTarget.dataset.s }); this.applySeg(); },
  applySeg() {
    const s = this.data.seg;
    this.setData({ shown: this.data.trips.filter(t => s === 'all' || t.dir === s) });
  },
  // 显示更早的记录：就地加载（不跳页、不带 ›）
  retry() { this.load(this.data.days); },   // 2026-09-23 设计 6.3 复核 §四-16
  loadMore() { this.load(Math.min(3650, this.data.days + 270)); },
  openTrip(e) {
    const t = this.data.shown[Number(e.currentTarget.dataset.i)];
    if (!t) return;
    // 正是来源那一笔：回去，不重复开（防「详情 → 车 → 详情 → 车」无限叠）
    const url = '/pages/detail/index?' + (t.kind === 'custstock' ? 'cs=' : 'id=') + t.id;
    if (t.id === this._fromId) { wx.navigateBack({ fail: () => go('redirectTo', url, { what: '单据详情', hard: true }) }); return; }   // 2026-09-27 U10（第十一轮落实单；Codex E12）：栈里没有来源页就换成那一笔详情
    // 页面栈 ≥ 8 层改 redirectTo（微信上限 10）
    go(getCurrentPages().length >= 8 ? 'redirectTo' : 'navigateTo', url, { what: '单据详情', hard: true });
  },
  preview(e) {
    const t = this.data.shown[Number(e.currentTarget.dataset.i)];
    if (t) wx.previewImage({ current: e.currentTarget.dataset.src, urls: t.photos });
  }
});
