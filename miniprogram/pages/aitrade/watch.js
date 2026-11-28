// 山晋智能体建议·库存提醒共用逻辑（J05）：设置页只用 loadWatch 判断入口放行，「提醒」页用全部。
// 规则增删都带版本号＋令牌，失败或结果未明不当成功；服务端按岗位拒绝时读不到＝不显示。
const T = require('../../utils/aiTrade.js');
const XW = require('./x088c_watch.js');   // 问088补 L330 盯库存时限、续盯
module.exports = {
  data: { wOn: false, wDone: false, rules: [], wvw: {}, specs: [], sheet: false, pick: '', ton: 50, pendingOn: true, agedOn: true, agedDays: 60, apwHours: 24 },
  methods: {
    loadWatch: function () {
      const self = this;
      T.read('tradeWatchList').then(function (r) {
        if (!self._alive) return;
        if (!r || !r.ok || !r.data) { self._wt = null; self.setData({ wOn: false, wDone: true, rules: [], specs: [] }); return; }
        self._wt = r.data.token || null; self._wrev = r.data.rev;
        self.setData({ wOn: true, wDone: true, rules: r.data.rules || [], wvw: XW.viewMap(r.data.rules, Date.now()), specs: r.data.specs || [], pendingOn: r.data.pendingOn !== false, agedOn: r.data.agedOn !== false, agedDays: Number(r.data.agedDays) || 60, apwHours: Number(r.data.apwHours) || 24 });
      }).catch(function () { if (self._alive) self.setData({ wOn: false, wDone: true }); });
    },
    putWatch: function (rules, flags) {
      const self = this, tk = this._wt;
      if (this.data.busy || !tk) return;
      this.setData({ busy: true, msg: '' });
      T.write('tradeWatchSave', Object.assign({ rules: rules, expectedRev: this._wrev, actionToken: tk.actionToken, bizKey: tk.bizKey }, flags || {}), 'watch|' + this._wrev + '|' + JSON.stringify(rules) + '|' + JSON.stringify(flags || {})).then(function (r) {
        if (!self._alive) return;
        self.setData({ busy: false, sheet: false, msg: r && r.ok ? '' : (r && r.completion === 'unknown' ? '' : ((r && r.msg) || '没有保存成功')) });
        self.loadWatch();
      });
    },
    // L330 续盯：剩余回到 48 小时；服务端没有这个动作或没成＝提示失败，不崩
    renewWatch: function (e) {
      const self = this, k = e.currentTarget.dataset.k, tk = this._wt, r = this.data.rules.filter(function (x) { return x.specKey === k; })[0];
      if (this.data.busy || !tk || !r) return;
      this.setData({ busy: true, msg: '' });
      T.write('tradeWatchRenew', { id: r.id || r.specKey, specKey: r.specKey, expectedRev: this._wrev, actionToken: tk.actionToken, bizKey: tk.bizKey }, 'renew|' + this._wrev + '|' + r.specKey).then(function (res) {
        if (!self._alive) return;
        self.setData({ busy: false, msg: res && res.ok ? '已续盯' : (res && res.completion === 'unknown' ? '' : ((res && res.msg) || '没有续上，再点一次')) });
        self.loadWatch();
      }).catch(function () { if (self._alive) self.setData({ busy: false, msg: '没有续上，再点一次' }); });
    },
    onWatchOff: function (e) { const k = e.currentTarget.dataset.k; this.putWatch(this.data.rules.filter(function (x) { return x.specKey !== k; })); },
    onPendingTap: function () { this.putWatch(this.data.rules, { pendingOn: !this.data.pendingOn }); },
    onAgedTap: function () { this.putWatch(this.data.rules, { agedOn: !this.data.agedOn }); },
    openRule: function (e) { const k = e.currentTarget.dataset.k, r = this.data.rules.filter(function (x) { return x.specKey === k; })[0]; if (!r) return this.openSheet(); this.setData({ sheet: true, pick: k, ton: r.belowTon }); },
    openSheet: function () { const sp = this.data.specs; this.setData({ sheet: true, pick: sp.length ? sp[0].specKey : '', ton: 50 }); },
    closeSheet: function () { this.setData({ sheet: false }); },
    pickSpec: function (e) { this.setData({ pick: e.currentTarget.dataset.k }); },
    stepTon: function (e) { const n = this.data.ton + Number(e.currentTarget.dataset.d); this.setData({ ton: Math.min(100000, Math.max(5, n)) }); },
    saveWatch: function () {
      const d = this.data, sp = d.specs.filter(function (x) { return x.specKey === d.pick; })[0];
      if (!sp) return;
      this.putWatch(d.rules.filter(function (x) { return x.specKey !== sp.specKey; }).concat([{ specKey: sp.specKey, name: sp.name, belowTon: d.ton }]));
    }
  }
};
