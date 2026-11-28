// 山晋智能体建议·设置（T07，规格 22 §3 与预览 22-AI贸易设置）：个人偏好（微信通知；免打扰时段只读）；运维另有技术配置（模型方式、手动扫描）。
// 开关点一下即存（带 expectedRev＋令牌），失败或结果未明回弹；读不到不当默认值。不写「怎么用」说明字。
const T = require('../../utils/aiTrade.js');
const WATCH = require('./watch.js');
const MODE = [{ v: 'rules_only', t: '仅规则' }, { v: 'model_assist', t: '规则＋模型' }];
const modeName = function (v) { const m = MODE.filter(function (x) { return x.v === v; })[0]; return m ? m.t : '待核'; };
// 身份相关字段的空白（换身份、读失败、关着：不留上一次读来的东西）
const BLANK = { role: '', ext: false, rev: 0, quiet: '—', isAdmin: false, mode: '', modeText: '', cfgRev: 0, authed: true };
// 10-04 待办 T07 原用「～」；落地B2 行299／312：定稿写「至」
const quietText = function (q) { return q ? String(q).replace(/\s*[～~\-–—]\s*/, ' 至 ') : '—'; };

Page({
  data: { state: 'wait', failMsg: '', role: '', ext: false, authed: true, rev: 0, quiet: '—', isAdmin: false, mode: '', modeText: '', cfgRev: 0, busy: false, msg: '', lite: false, wOn: false },
  wipe: function () { this._pt = null; this._ct = null; this._st = null; this._tm = []; this.setData(Object.assign({ state: 'wait', failMsg: '', busy: false, msg: '' }, BLANK)); },
  onLoad: function () {
    this._ep = T.epochOf(); this.wipe();
    this.setData({ lite: require('../../utils/lite.js').lite() });
  },
  onShow: function () {
    this._alive = true;
    if (this._ep !== T.epochOf()) { this._ep = T.epochOf(); this.wipe(); }
    this.reload();
  },
  onHide: function () { this._alive = false; this._seq = (this._seq || 0) + 1; },
  onUnload: function () { this._alive = false; this._seq = (this._seq || 0) + 1; },
  reload: function () {
    const self = this, seq = (this._seq = (this._seq || 0) + 1);
    return T.read('tradeConfig').then(function (r) {
      if (seq !== self._seq) return;
      if (!r || !r.ok) {
        const off = r && /OFF|DISABLED|NOT_ENABLED|ROLE_OFF/.test(String(r.code || ''));
        self._pt = null; self._ct = null; self._st = null;
        self.setData(Object.assign({ state: off ? 'off' : 'fail', failMsg: (r && r.msg) || '' }, BLANK)); return;
      }
      const data = r.data || {};
      const pf = data.preference, tk = data.preferenceToken;
      if (!pf || !tk) { self._pt = null; self._ct = null; self._st = null; self.setData(Object.assign({ state: 'fail', failMsg: '' }, BLANK)); return; }    // 读不到不当默认值
      self._pt = tk; self._ct = r.data.configToken || null; self._tm = Array.isArray(data.notifyTmplIds) ? data.notifyTmplIds.filter(function (x) { return typeof x === 'string' && x; }) : []; self._st = r.data.scanToken || null;
      const cfg = r.data.config || {};
      self.setData({ state: 'ok', msg: '', role: r.data.role, ext: pf.externalOptIn === true, rev: pf.rev, quiet: quietText(r.data.quietHours), isAdmin: r.data.role === 'admin',
        mode: r.data.executionMode || '', modeText: modeName(r.data.executionMode), cfgRev: cfg.rev || 0 });
      self.checkAuth();
      self.loadWatch();
    }).catch(function () {
      if (seq !== self._seq) return;
      self._pt = null; self._ct = null; self._st = null;
      self.setData(Object.assign({ state: 'fail', failMsg: '' }, BLANK));
    });
  },
  checkAuth: function () {   // 微信通知未授权：右侧「去开启 ›」
    const self = this;
    if (!wx.getSetting) return;
    wx.getSetting({ withSubscriptions: true, success: function (r) {
      const sub = r && r.subscriptionsSetting;
      if (self._alive && sub && sub.mainSwitch === false) self.setData({ authed: false });
      else if (self._alive) self.setData({ authed: true });
    }, fail: function () { /* 取不到不显示去开启 */ } });
  },
  loadWatch: WATCH.methods.loadWatch,
  goRemind: function () { require('../../utils/go.js').go('navigateTo', '/pages/aitrade/remind', { what: '提醒' }); },
  openAuth: function () { if (wx.openSetting) wx.openSetting({}); },
  // 打开微信通知：先向微信要订阅授权（模板 id 由后端 tradeConfig 下发，前端不写死），全部同意才保存开启；拒绝或调不起来＝开关不置开。关闭不用授权。
  onExt: function (e) {
    const s = this.data, v = !s.ext, tk = this._pt, self = this, tm = this._tm || [];
    if (s.busy || !tk) { this.setData({ ext: s.ext }); return; }
    this.setData({ ext: v, busy: true, msg: '' });
    const save = function () {
      const body = { externalOptIn: v, expectedRev: s.rev, actionToken: tk.actionToken || tk, bizKey: tk.bizKey || null };
      T.write('tradeSavePreference', body, 'pref|' + s.rev + '|' + v).then(function (r) {
        if (!self._alive) return;
        if (r && r.ok) { self.setData({ busy: false }); self.reload(); return; }
        self.setData({ ext: !v, busy: false, msg: r && r.completion === 'unknown' ? '' : ((r && r.msg) || '没有保存成功') });    // 回弹；结果未明时重读才知真值
        if (r && (r.completion === 'unknown' || /TOKEN|REV/.test(String(r.code || '')))) self.reload();
      });
    };
    if (!v || !tm.length || !wx.requestSubscribeMessage) { save(); return; }   // 后端没下发模板（外发未配齐）时只存偏好，后端照样会挡发送
    wx.requestSubscribeMessage({
      tmplIds: tm,
      success: function (res) {
        if (!self._alive) return;
        if (tm.every(function (id) { return res && res[id] === 'accept'; })) { save(); return; }
        self.setData({ ext: false, busy: false, msg: '没有开启微信通知授权' });
      },
      fail: function () { if (self._alive) self.setData({ ext: false, busy: false, msg: '没有开启微信通知授权' }); }
    });
  },
  pickMode: function () {
    const self = this, ct = this._ct;
    if (!ct || this.data.busy) return;
    wx.showActionSheet({ itemList: MODE.map(function (m) { return m.t; }), success: function (r) {
      const m = MODE[r.tapIndex]; if (!m || m.v === self.data.mode) return;
      self.setData({ busy: true, msg: '' });
      T.write('tradeSaveConfig', { patch: { executionMode: m.v }, expectedRev: self.data.cfgRev, actionToken: ct.actionToken, bizKey: ct.bizKey }, 'cfg|' + self.data.cfgRev + '|' + m.v).then(function (x) {
        if (!self._alive) return;
        self.setData({ busy: false, msg: x && x.ok ? '' : (x && x.completion === 'unknown' ? '' : ((x && x.msg) || '没有保存成功')) });
        self.reload();
      });
    } });
  },
  scan: function () {
    const self = this;
    const st = this._st;
    if (this.data.busy || !st) return;
    this.setData({ busy: true, msg: '' });
    T.write('tradeRunScan', { mode: 'scan', actionToken: st.actionToken }, 'scan|' + Date.now()).then(function (r) {
      if (!self._alive) return;
      self.setData({ busy: false, msg: r && r.ok ? '' : ((r && r.msg) || '没有成功') });
    });
  }
});
