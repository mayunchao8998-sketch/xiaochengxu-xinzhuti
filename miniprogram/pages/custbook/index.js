// 问597：客户额度（集采、本部按客户分预付／赊销两本账）。
//   两类领导和运维：可切集采／本部，看全部客户；本单位领导看本单位全部；业务经理只看本人名下客户、不出分段。
//   谁看哪本账以服务端 qCustBooks 为准（传什么单位都按本人身份划），页面只照回包显示。
const { call } = require('../../utils/api.js');
const F = require('./fmt.js');
const UNITS = require('../../utils/bookunits.js').UNITS;

// 问1305-41：报错只给人话——带云函数／接口内部名（qCustBooks 之类）的一律换成「没取到客户额度」，其余业务提示原样
const errText = err => { const m = String((err && err.message) || ''); return m && !/\b(?:q|set|add|del|my|list|submit)[A-Z][A-Za-z0-9]*/.test(m) ? m : '没取到客户额度'; };

Page({
  data: { gx: 0, gy: 0, lite: false, loading: true, error: '', unit: '', unitShort: '', canSwitch: false, mineOnly: false,
    sum: { n: 0, over: 0, near: 0 }, seg: 'all', rows: [], shown: [] },
  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });
    this._unit = q && q.unit ? decodeURIComponent(q.unit) : this._curUnit();   // 问1192：没带单位时跟看板所选
    this.load();
  },
  onShow() { if (this._back) { this._back = false; this.load(); } },
  onPullDownRefresh() { this.load(() => wx.stopPullDownRefresh()); },
  load(done) {
    const u = this._unit || UNITS[0];
    call('qCustBooks', { ownerUnit: u }).then(d => {
      const rows = ((d && d.rows) || []).map(F.row);
      this._unit = d.ownerUnit;
      this.setData({ loading: false, error: '', unit: d.ownerUnit, unitShort: d.selfBook ? '自营' : (F.SHORT[d.ownerUnit] || d.ownerUnit), canSwitch: !!d.canEdit, mineOnly: !!d.mineOnly,
        sum: d.summary || { n: rows.length, over: 0, near: 0 }, rows: rows }, () => this.filt());
    }).catch(err => {
      this.setData({ loading: false, error: errText(err) });
    }).then(() => { if (done) done(); });
  },
  filt() {
    const s = this.data.seg, rows = this.data.rows;
    this.setData({ shown: s === 'all' ? rows : rows.filter(r => r.flag === s) });
  },
  setSeg(e) { this.setData({ seg: e.currentTarget.dataset.s }, () => this.filt()); },
  // 问1192：页顶统一分段条（components/bookbar）跟看板所选单位；问1231-05：自营也有这本账（先款后货，只有预付，无赊销额度），分段条出自营段
  _curUnit() {
    try { const b = require('../../utils/curbook.js').get(), BU = require('../../utils/bookunits.js'); return b; } catch (e) { return ''; }   // 问1231-05：自营传 'self'，服务端 selfBooks（问1231-02）出预付一本账
  },
  onBookChange() {
    this._unit = this._curUnit();
    this.setData({ loading: true, seg: 'all', error: '' });
    this.load();
  },
  noop() {},
  open(e) {
    this._back = true;
    require('../../utils/go.js').go('navigateTo', '/pages/custbook/one?unit=' + encodeURIComponent(this.data.unit) + '&ck=' + encodeURIComponent(e.currentTarget.dataset.k), { what: '客户详情', hard: true });
  }
});
