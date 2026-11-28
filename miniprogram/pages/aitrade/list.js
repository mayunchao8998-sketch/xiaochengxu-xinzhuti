// 山晋智能体建议·列表（T07，规格 22 §1 与预览 22-AI贸易列表）：默认只看当前身份；身份没取到之前不显示任何条目，也不读本地缓存。
// onShow 先取身份与开关（tradeConfig），岗位变了就清空重读。读不到不回空、不写 0；刷新失败但已有内容 → 旧数据条（内容保留）。
const T = require('../../utils/aiTrade.js');
const nav = require('../../utils/aiTradeNav.js');
const TB = require('../../utils/aiTradeTabs.js');
const U = require('../../utils/aiTradeUnk.js');
const RS = require('./aiTradeResults.js');   // 10-04 待办 T07：执行结果块（22 §8）
const OK_TAB = { mine: 1, inbox: 1, following: 1, watch: 1, closed: 1 };
const hhmm = function () { const d = new Date(Date.now() + 8 * 3600e3); const p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()); };
function splitMain(m) {   // "20 吨" → 数 + 单位；"待核" 原样当数
  if (!m || !m.display) return null;
  const i = String(m.display).indexOf(' ');
  let num = i < 0 ? m.display : m.display.slice(0, i), unit = i < 0 ? '' : m.display.slice(i + 1);
  // 2026-10-10 审核裁定（E13c）：主数吨数照定稿预览写三位小数（80.000）；缺口类标签单位写「吨缺口」。服务端 display 是去零的「80 吨」，只在页面换
  if (unit === '吨' && /^\d+(\.\d+)?$/.test(num)) { num = Number(num).toFixed(3); if (/缺口/.test(String(m.label))) unit = '吨缺口'; }
  return { label: m.label, num: num, unit: unit };
}

// 2026-10-10 审核裁定（E13b）：行内数格标签照定稿预览字面——「库龄」「距上次出库」，天数带单位「天」；服务端标签是「最老层库龄(天)」「距上次出库(天)」，只在页面换。只认这两个，其余标签原样
const GL = { '最老层库龄(天)': '库龄', '距上次出库(天)': '距上次出库' };
function gridOf(g) {
  return (g || []).map(function (x) {
    const l = GL[x.label];
    if (!l) return x;
    return { label: l, display: /^\d+$/.test(String(x.display)) ? x.display + ' 天' : x.display };
  });
}

// 问421：同一件事分给几个岗位办，合成一条，数格写「岗位｜办理状态」（标签在上、状态在下）
const PART_ROLE = { boss: '领导', keeper: '库管', sales: '业务经理', purchase: '物采', admin: '运维' };
const PART_DO = { decide: '需要决定', quote: '请核报价', verify: '请核实' };
function partsGrid(parts) {
  return (parts || []).map(function (p) {
    const act = p.taskKind === 'verify' && p.role === 'keeper' ? (p.type === 'MATERIALS_CHECK' ? '核对资料' : '核对数量') : (PART_DO[p.taskKind] || '待办理');
    return { label: PART_ROLE[p.role] || '其他', display: act };
  });
}

Page({
  data: { state: 'wait', failMsg: '', role: '', scopeLabel: '', tabs: [], idx: 0, items: [], firstCount: null, cursor: null, moreFail: false, staleAt: '', lite: false, emptyText: '', exr: null },
  onLoad: function (q) {
    this._wantTab = q && OK_TAB[q.tab] ? q.tab : '';
    try { this._wantSpec = q && q.spec ? decodeURIComponent(q.spec) : ''; } catch (e) { this._wantSpec = ''; }   // 2026-10-19 G20 去补货：缺货规格
    this.setData({ lite: require('../../utils/lite.js').lite() });
  },
  onShow: function () {
    this._alive = true;
    this.setData({ state: 'wait', role: '', scopeLabel: '', tabs: [], idx: 0, items: [], firstCount: null, cursor: null, staleAt: '', exr: null });
    this.reload();
  },
  onHide: function () { this._alive = false; this._seq = (this._seq || 0) + 1; },
  onUnload: function () { this._alive = false; this._seq = (this._seq || 0) + 1; },
  onPullDownRefresh: function () { this.reload().then(function () { wx.stopPullDownRefresh(); }); },
  reload: function () {
    const self = this, seq = (this._seq = (this._seq || 0) + 1);
    return T.read('tradeConfig').then(function (c) {
      if (seq !== self._seq) return;
      if (!c || !c.ok) {
        const off = c && /OFF|DISABLED|NOT_ENABLED|ROLE_OFF/.test(String(c.code || ''));
        return self.fail(off ? 'off' : 'fail', (c && c.msg) || '');
      }
      if (!c.data || c.data.enabled === false || c.data.roleOn === false) return self.fail('off', '');   // 2026-10-05 wfc：开关关着时服务端回 ok:true + enabled:false（aitrade/index.js g.off），出「暂未开放」帧，不落读取失败
      const role = c.data.role, tabs = TB.tabsOf(role);
      if (self.data.role && self.data.role !== role) { self.setData({ items: [], firstCount: null, cursor: null, staleAt: '', exr: null }); }   // 换了岗位：旧条目一概不留
      let idx = self.data.role === role ? self.data.idx : 0;
      if (self._wantTab) { const w = tabs.findIndex(function (t) { return t.tab === self._wantTab; }); if (w >= 0) idx = w; self._wantTab = ''; }
      if (idx >= tabs.length) idx = 0;
      self.setData({ role: role, scopeLabel: c.data.scopeLabel || '', tabs: tabs, idx: idx });
      return self.load(false, seq);
    });
  },
  // 读失败：已有内容就保留并出旧数据条；没有内容就出读取失败（骨架＋淡红行）
  fail: function (kind, msg) {
    if (this.data.exr) this.setData({ exr: null });   // 10-04 审核小退：读不到时不留上一轮（或上一个人）的执行结果
    if (kind === 'off') { this.setData({ state: 'off', items: [], cursor: null, firstCount: null }); return; }
    if (this.data.items.length && this.data.state === 'ok') { this.setData({ staleAt: this.data.staleAt || hhmm() }); return; }
    this.setData({ state: 'fail', failMsg: msg, items: [], cursor: null, firstCount: null });
  },
  load: function (append, seq) {
    const self = this, s = seq || this._seq, t = this.data.tabs[this.data.idx];
    if (!t) { this.fail('fail', ''); return Promise.resolve(); }
    const ask = { tab: t.tab, limit: 20 };
    if (t.type) ask.type = t.type;
    if (append && this.data.cursor) ask.cursor = this.data.cursor;
    if (!append && this.data.exr) this.setData({ exr: null });   // 10-04 审核小退：同岗位换了人，新结果回来前不留上一个人的数
    return T.read('tradeList', ask).then(function (r) {
      if (s !== self._seq) return;
      if (!r || !r.ok) {
        if (append) { self.setData({ moreFail: true }); return; }
        self.fail('fail', (r && r.msg) || ''); return;   // 读不到 ≠ 没有：不回空列表
      }
      if (!r.data || !Array.isArray(r.data.items)) {
        if (append) self.setData({ moreFail: true });
        else self.fail('fail', '建议列表没读完整');
        return;
      }
      const rows = r.data.items.map(function (x) {
        const row = x.row || null;
        return { taskId: x.taskId, unread: !!x.unread, title: row ? row.title : (T.TYPE_NAME[x.type] || '山晋智能体建议'), main: splitMain(row && row.main), grid: x.parts && x.parts.length > 1 ? partsGrid(x.parts) : gridOf(row && row.grid), version: x.version > 1 ? x.version : 0, due: row && /^\d{4}-\d{2}-\d{2}$/.test(String(row.deadline || '')) ? row.deadline.slice(5) + ' 前' : '', unk: U.has(x.taskId) };
      });
      if (self._wantSpec) {   // 标题里带这个规格的建议排到最前（稳定排序，其余保持原序）
        const ws = self._wantSpec, hit = function (x) { return String(x.title || '').indexOf(ws) >= 0 ? 0 : 1; };
        rows.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return hit(a.x) - hit(b.x) || a.i - b.i; }).forEach(function (o, i) { rows[i] = o.x; });
      }
      const cnt = r.data.counts || {};
      self.setData({ state: 'ok', moreFail: false, staleAt: '', items: append ? self.data.items.concat(rows) : rows, cursor: r.data.nextCursor || null,
        firstCount: self.data.idx === 0 && typeof cnt[t.tab] === 'number' ? cnt[t.tab] : null, emptyText: TB.emptyText(t.label) });
      if (!append) self.loadResults(s);
    }).catch(function () {
      if (s !== self._seq) return;
      if (append) self.setData({ moreFail: true });
      else self.fail('fail', '建议列表没读完整');
    });
  },
  // 执行结果（22 §8）：tradeResults 不传 caseId＝按岗位整表，一次取；读不到写「暂不可用」，不当 0。切页签、下拉刷新各取一次
  loadResults: function (seq) {
    const self = this, kind = RS.showKind(this.data.role), role = this.data.role;
    if (!kind) { this.setData({ exr: null }); return Promise.resolve(); }
    return T.read('tradeResults').then(function (res) {
      if (seq !== self._seq || role !== self.data.role) return;
      const v = kind === 'boss' ? RS.boss(res) : RS.mine(res);
      v.kind = kind; v.at = hhmm();
      self.setData({ exr: v });
    });
  },
  pickTab: function (e) {
    const i = Number(e.currentTarget.dataset.i);
    if (i === this.data.idx || !(i >= 0 && i < this.data.tabs.length)) return;
    this._seq = (this._seq || 0) + 1;
    this.setData({ idx: i, items: [], cursor: null, firstCount: null, staleAt: '', state: 'wait' });
    this.load(false);
  },
  more: function () {
    const self = this, seq = this._seq;
    if (!this.data.cursor || this._moreSeq === seq) return;
    this._moreSeq = seq;
    this.setData({ moreFail: false });
    return this.load(true).finally(function () { if (self._moreSeq === seq) self._moreSeq = null; });
  },
  // 10-16 N09：公司领导的二级入口（服务端 tradeOutcomeBook 再核，运维和单位领导进去也是拒）
  goOutcome: function () { require('../../utils/go.js').go('navigateTo', '/pages/aioutcome/index', { what: '建议结果账' }); },
  openItem: function (e) { nav.toDetail(e.currentTarget.dataset.id, e.currentTarget.dataset.unk); }
});
