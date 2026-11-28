// 2026-10-18 问085 AI 页第二批（第二帧）：自定时提醒——开关、每天最多几条、不打扰时段。默认沿用 3 条/天、22 点到次日 7 点不推。
// 服务端只认「收紧」：每天最多 1～3 条，不打扰起 18～22 点、止 7～10 点（不比全局规则宽）；这里的选项范围与服务端一致，真正拦在服务端。
const { call, modal, alert } = require('../../utils/api.js');
const FROM = [18, 19, 20, 21, 22], TO = [7, 8, 9, 10];
const MY = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];   // 问088 L372 个人静音：白天一段，起止都在 8～21 点
const { submitFlow } = require('../../utils/submitFlow.js');
const { go } = require('../../utils/go.js');
const T = require('../../utils/aiTrade.js');
const mt = require('../../utils/mineTools.js');
// 问205-65（问193）：提醒三处并一页两段——我的（本页原内容＋微信通知）｜规则门槛（原 remindcfg 页内容）。谁能看照原入口旗标（aiRows 的 remind／cfg），不放宽；读写仍全走服务端。
const CFG_IC = { lowProfit: 'yen', lowPrice: 'yen', spread: 'chart', freightShare: 'truck', scaleLoss: 'list', holdA: 'box', idle: 'box', credit: 'doc', marginDrop: 'chart' };
function cfgText(r) { return r.vals.map(function (v) { return String(v.v); }).join(' / ') + ' ' + r.unit; }
function cfgView(r) { return { ic: CFG_IC[r.key] || 'check', key: r.key, name: r.name, sub: r.sub, on: r.on, vals: r.vals, text: cfgText(r), keys: r.keys }; }
const hh = n => (n < 10 ? '0' : '') + n + ':00';
Page({
  data: { lite: false, loading: true, error: '', on: true, dailyMax: 3, quietFrom: 22, quietTo: 7, fromText: '22:00', toText: '07:00',
    fromRange: FROM.map(hh), toRange: TO.map(hh), fromIdx: 4, toIdx: 0, saving: false,
    paused: false, my: null,
    tab: 'mine', canMine: true, canCfg: false, cfgLoading: false, cfgError: '', rows: [], edit: '', ev: [],
    wxOk: false, wxOn: false, wxAuthed: true, wxRev: 0, myRange: MY.map(hh), myFromText: '12:00', myToText: '14:00', myFromIdx: 4, myToIdx: 6 },
  onLoad() {
    try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {}
    const f = mt.get(), r = f ? mt.aiRows(f) : null;
    const canMine = r ? !!r.remind : true, canCfg = r ? !!r.cfg : false;
    this.setData({ canMine: canMine, canCfg: canCfg, tab: canMine ? 'mine' : 'cfg', loading: canMine });
  },
  onShow() { this._alive = true; if (this.data.canMine) { this.load(); this.loadWx(); } if (this.data.canCfg) this.loadCfg(); },
  onHide() { this._alive = false; },
  onUnload() { this._alive = false; },
  pickTab(e) { const t = e.currentTarget.dataset.t === 'cfg' ? 'cfg' : 'mine'; if (t !== this.data.tab) this.setData({ tab: t, edit: '' }); },
  // 微信通知：沿用建议设置页那份偏好（tradeConfig.preference.externalOptIn），不新增字段；读不到（未开放、无权）就不显示这一行
  loadWx() {
    const self = this;
    return T.read('tradeConfig').then(function (r) {
      const d = r && r.ok && r.data, pf = d && d.preference, tk = d && d.preferenceToken;
      if (!self._alive) return;
      if (!pf || !tk) { self._pt = null; self.setData({ wxOk: false }); return; }
      self._pt = tk; self._tm = Array.isArray(d.notifyTmplIds) ? d.notifyTmplIds.filter(function (x) { return typeof x === 'string' && x; }) : [];
      self.setData({ wxOk: true, wxOn: pf.externalOptIn === true, wxRev: pf.rev });
      if (wx.getSetting) wx.getSetting({ withSubscriptions: true, success: function (g) { const sub = g && g.subscriptionsSetting; if (self._alive) self.setData({ wxAuthed: !(sub && sub.mainSwitch === false) }); }, fail: function () {} });
    }).catch(function () { if (self._alive) self.setData({ wxOk: false }); });
  },
  wxAuth() { if (wx.openSetting) wx.openSetting({}); },
  wxToggle() {
    const s = this.data, v = !s.wxOn, tk = this._pt, self = this, tm = this._tm || [];
    if (s.wxBusy || !tk) return;
    this.setData({ wxOn: v, wxBusy: true });
    const back = function () { if (self._alive) self.setData({ wxOn: !v, wxBusy: false }); };
    const save = function () {
      T.write('tradeSavePreference', { externalOptIn: v, expectedRev: s.wxRev, actionToken: tk.actionToken || tk, bizKey: tk.bizKey || null }, 'pref|' + s.wxRev + '|' + v).then(function (r) {
        if (!self._alive) return;
        self.setData({ wxBusy: false });
        if (r && r.ok) { self.loadWx(); return; }
        if (r && r.completion === 'unknown') { self.loadWx(); return; }
        back(); modal({ title: '没改成', content: String((r && r.msg) || '没有保存成功'), showCancel: false, confirmText: '知道了' });
      });
    };
    if (!v || !tm.length || !wx.requestSubscribeMessage) { save(); return; }
    wx.requestSubscribeMessage({ tmplIds: tm,
      success: function (res) { if (tm.every(function (id) { return res && res[id] === 'accept'; })) { save(); return; } back(); },
      fail: back });
  },
  loadCfg() {
    this.setData({ cfgLoading: true, cfgError: '' });
    call('qRemindCfg', {}).then(d => { this.setData({ cfgLoading: false, rows: ((d && d.rows) || []).map(cfgView), edit: '' }); })
      .catch(() => this.setData({ cfgLoading: false, cfgError: '现在没能读到，稍后再试。', rows: [] }));
  },
  saveCfg(patch) {
    return submitFlow('setRemindCfg', { patch: patch }).then(d => { this.setData({ rows: ((d && d.rows) || []).map(cfgView), edit: '' }); })
      .catch(err => { alert('没改成', err); this.loadCfg(); });
  },
  toggleCfg(e) {
    const r = this.data.rows[Number(e.currentTarget.dataset.i)]; if (!r) return;
    const off = {}; off[r.key] = r.on;
    this.saveCfg({ off: off });
  },
  openEdit(e) { const r = this.data.rows[Number(e.currentTarget.dataset.i)]; if (!r) return; this.setData({ edit: r.key, ev: r.vals.map(v => String(v.v)) }); },
  onIn(e) { const ev = this.data.ev.slice(); ev[Number(e.currentTarget.dataset.j)] = e.detail.value; this.setData({ ev: ev }); },
  goInterview() { go('navigateTo', '/pages/remindcfg/interview', { what: '访谈页' }); },
  goDraft() { go('navigateTo', '/pages/remindcfg/draft', { what: '草稿页' }); },
  cancel() { this.setData({ edit: '' }); },
  commit() {
    const r = this.data.rows.find(x => x.key === this.data.edit); if (!r) return;
    const patch = {};
    for (let j = 0; j < r.keys.length; j++) { const n = Number(this.data.ev[j]); if (!Number.isFinite(n)) { modal({ title: '没改成', content: '请填数字', showCancel: false, confirmText: '知道了' }); return; } patch[r.keys[j]] = n; }
    this.saveCfg(patch);
  },
  apply(p) {
    this.setData({ on: p.on, dailyMax: p.dailyMax, quietFrom: p.quietFrom, quietTo: p.quietTo, fromText: hh(p.quietFrom), toText: hh(p.quietTo),
      fromIdx: Math.max(0, FROM.indexOf(p.quietFrom)), toIdx: Math.max(0, TO.indexOf(p.quietTo)),
      paused: p.paused === true, my: p.quietMy || null,
      myFromText: p.quietMy ? hh(p.quietMy.from) : '12:00', myToText: p.quietMy ? hh(p.quietMy.to) : '14:00',
      myFromIdx: p.quietMy ? Math.max(0, MY.indexOf(p.quietMy.from)) : 4, myToIdx: p.quietMy ? Math.max(0, MY.indexOf(p.quietMy.to)) : 6 });
  },
  retry() { this.load(); },
  load() {
    this.setData({ loading: true, error: '' });
    call('qAiRemindPref', {}).then(d => { this.apply((d && d.pref) || { on: true, dailyMax: 3, quietFrom: 22, quietTo: 7 }); this.setData({ loading: false }); })
      .catch(() => this.setData({ loading: false, error: '现在没能读到，稍后再试。' }));
  },
  save(patch) {
    const cur = { on: this.data.on, dailyMax: this.data.dailyMax, quietFrom: this.data.quietFrom, quietTo: this.data.quietTo, paused: this.data.paused, quietMy: this.data.my };
    const next = Object.assign({}, cur, patch);
    this.apply(next);
    return call('setAiRemindPref', { pref: next }).then(d => { if (d && d.pref) this.apply(d.pref); })
      .catch(err => { modal({ title: '没改成', content: String((err && err.message) || '稍后再试'), showCancel: false, confirmText: '知道了' }); this.load(); });
  },
  togglePause() {   // 问088 L364：暂停后记一个标记，用户下次发消息自动恢复（aiask 发送处挂钩）
    const v = !this.data.paused;
    try { wx.setStorageSync('x088_remindPaused', v ? 1 : 0); } catch (e) {}
    this.save({ paused: v });
  },
  addMy() { this.save({ quietMy: { from: 12, to: 14 } }); },
  delMy() { this.save({ quietMy: null }); },
  pickMyFrom(e) { const v = MY[Number(e.detail.value)]; const m = this.data.my; if (v !== undefined && m && v < m.to) this.save({ quietMy: { from: v, to: m.to } }); },
  pickMyTo(e) { const v = MY[Number(e.detail.value)]; const m = this.data.my; if (v !== undefined && m && v > m.from) this.save({ quietMy: { from: m.from, to: v } }); },
  toggle() { this.save({ on: !this.data.on }); },
  less() { if (this.data.dailyMax > 1) this.save({ dailyMax: this.data.dailyMax - 1 }); },
  more() { if (this.data.dailyMax < 3) this.save({ dailyMax: this.data.dailyMax + 1 }); },
  pickFrom(e) { const v = FROM[Number(e.detail.value)]; if (v !== undefined) this.save({ quietFrom: v }); },
  pickTo(e) { const v = TO[Number(e.detail.value)]; if (v !== undefined) this.save({ quietTo: v }); }
});
