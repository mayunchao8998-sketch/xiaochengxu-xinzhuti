// 2026-10-04 待办 T07：山晋智能体建议·详情（规格 22 §2 与预览 22-AI贸易详情-岗位/状态）：本次做领导/单位领导（decide 型）＋六种状态帧；其余岗位另交。
// 先给「需要你做什么」，再依据、方案；来源只认服务端白名单路由；写入走 reqId＋服务端令牌，结果未明只查首次结果、不重复提交。
// 结果展示帧由设计另补，这里只留位置（.res-slot）。
const T = require('../../utils/aiTrade.js');
const nav = require('../../utils/aiTradeNav.js');
const U = require('../../utils/aiTradeUnk.js');
const { go } = require('../../utils/go.js');
const ROUTE_OK = /^\/pages\/(plan|detail)\/index\?id=[A-Za-z0-9_%-]{1,200}$/;
const LETTER = ['A', 'B', 'C', 'D', 'E'];
const TIERS = [{ k: 'd1', t: '明天', n: 1 }, { k: 'd3', t: '三天后', n: 3 }, { k: 'd7', t: '一周后', n: 7 }];
const md = function (ymd) { return String(ymd || '').slice(5); };
const hhmm = function () { const d = new Date(Date.now() + 8 * 3600e3); const p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()); };
const bj = function (add) { const d = new Date(Date.now() + 8 * 3600e3 + add * 86400e3); return d.toISOString().slice(0, 10); };
function dayText(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.slice(5) + ' 前' : ''; }   // 服务端只给日期，没有就不出
// 2026-10-10 审核裁定（E13b）：详情里的金额照定稿预览写「万元」三位小数（所有岗同一口径）。服务端 display 是「304000.00 元」，只在页面换算；只认整串「数.两位 元」，元/吨等单价、吨数、「待核」原样；导出不走这里
function wan(disp, plus) {
  const m = /^(-?)(\d+)\.(\d\d) 元$/.exec(String(disp));
  if (!m) return disp;
  const fen = Number(m[2]) * 100 + Number(m[3]);
  const k = Math.round(fen / 1000);   // 1 万元＝1000000 分；三位小数＝1000 分一档，整数运算不走浮点
  const t = Math.floor(k / 1000) + '.' + ('00' + (k % 1000)).slice(-3);
  return (m[1] && fen > 0 ? '-' : plus && fen > 0 ? '+' : '') + t + ' 万元';
}
function cut(disp) { const i = String(disp).lastIndexOf(' '); return i > 0 && /^[+-]?[\d.]+$/.test(String(disp).slice(0, i)) ? { num: disp.slice(0, i), unit: disp.slice(i + 1) } : { num: disp, unit: '' }; }
function shape(d) {
  d.deadlineText = dayText(d.deadline);   // 方案：前三个事实进数格，其余进胶囊；缺项写「待核」由服务端 display 给，页面不改
  d.why = d.explain && typeof d.explain.summary === 'string' ? d.explain.summary : '';   // 问1259-03：推荐方案块里的理由
  d.whySrc = (d.sources || []).map(function (x) { return x.label; }).filter(Boolean).join('、');   // 来源行
  d.reviewText = d.nextReviewAt ? '复查日 ' + md(d.nextReviewAt) : '';   // 10-04 待办 T07：照定稿图
  d.decisionText = !d.decision ? '' : d.decision.decision === 'defer' ? '已暂缓' : d.decision.decision === 'reject' ? '已拒绝' : '已决定';
  d.scenarios.forEach(function (s, i) {
    (s.facts || []).forEach(function (f) { f.display = wan(f.display, f.label === '毛利'); const c = cut(f.display); f.num = c.num; f.unit = c.unit; });
    s.letter = LETTER[i] || ''; s.grid = (s.facts || []).slice(0, 3); s.chips = (s.facts || []).slice(3); s.note = '';
    // 2026-10-10 审核裁定（E13c）：数格照定稿预览——销售类 数量／收入／毛利＋成本／资金小行；持有类 数量／新增资金／复查日＋小行。按服务端标签取，缺的字段不造：
    // 「回款 账期」（无账期字段）、持有类「累计资金」（服务端只有「累计收益」，口径不同）、持有类「复查日」（方案上无复查日字段）都不出。
    const by = {}; (s.facts || []).forEach(function (f) { by[f.label] = f; });
    const cell = function (label, f, dash) { const x = f || { display: '—' }; const miss = x.display === '—' || x.display === '待核'; return { key: label, label: !miss && x.unit ? label + '（' + x.unit + '）' : label, num: miss ? '—' : x.num, unit: miss ? '' : x.unit, miss: miss }; };
    const small = function (label, f) { return f && f.display !== '—' && f.display !== '待核' ? { key: label, label: label, display: f.display } : null; };
    if (by['预计销售额'] || by['毛利']) {
      const sale = cell('收入', by['预计销售额']);
      const quoteMiss = sale.miss && (s.missing || []).some(function (m) { return /报价/.test(m); });
      if (quoteMiss) sale.num = '缺报价';
      s.grid = [cell('数量', by['方案数量']), sale, cell('毛利', by['毛利'], true)];
      s.chips = [small('成本', by['成本/采购额']), small('资金', by['资金成本'])].filter(Boolean);
      if (quoteMiss) s.note = '缺报价，收入不报';
    } else if (by['累计收益'] || /持有/.test(s.label)) {
      s.grid = [cell('数量', by['方案数量']), cell('新增资金', by['资金成本']), { key: 'rv', label: '复查日', num: '—', unit: '', miss: true }];
      s.chips = []; s.note = '售价或需求变化时复查';
    }
  });
  (d.evidence || []).forEach(function (f) {
    f.display = wan(f.display);
    // 依据行标签照定稿预览：「库龄」「距上次出库」，天数带单位
    if (f.label === '最老层库龄(天)' || f.label === '距上次出库(天)') { f.label = f.label === '距上次出库(天)' ? '距上次出库' : '库龄'; if (/^\d+$/.test(String(f.display))) f.display += ' 天'; }
  });
  return d;
}

// 其余五岗（10-04 待办 T07，22-AI贸易详情-岗位 照图）：块、行、行内按钮、坞按钮都在页内，不收「更多」、不开半屏表单。结果名与字段见后端 writes.js ENUM／DEMAND／QUOTE。
const DOCK = { sales: ['进入原计划', '反馈需求'], purchase: ['暂无货源', '核报价'], keeper: ['报告差异', '核实并反馈'], guest: ['更正需要时间', '补需求'], admin: ['有界重试', '诊断'] };   // 左→右，最后一个是主按钮
const OUT = { 暂无货源: 'supply_unavailable', 核报价: 'quote_confirmed', 报告差异: 'discrepancy', 核实并反馈: 'stock_verified', 更正需要时间: 'demand_changed', 补需求: 'information_provided', 诊断: 'diagnosed', 反馈需求: 'demand_confirmed' };
const SEG = [{ k: 'need', t: '有需求' }, { k: 'none', t: '暂无需求' }, { k: 'other', t: '其他' }];
const OTHER = [{ k: 'price_mismatch', t: '价格对不上' }, { k: 'delivery_mismatch', t: '交期对不上' }, { k: 'unreachable', t: '联系不上' }];
// 2026-10-10 Codex 0003 第 12 项（P049）：四个岗位入口——服务端反馈令牌的 outcomes 里有这个结果才画（writes.js ENUM：物采 need_clarification、库管 materials_pending、客户 no_need、运维 unresolved），不自判岗位
const ROLE_OUT = { clarify: ['need_clarification', '需要说明'], pending: ['materials_pending', '资料待补'], noneed: ['no_need', '不再需要'], unresolved: ['unresolved', '未解决'] };
const QROWS = [{ k: 'src', label: '供应来源', kind: 'text' }, { k: 'price', label: '同规格采购价', kind: 'num', unit: ' 元/吨' }, { k: 'tax', label: '含税运费', kind: 'text' }, { k: 'terms', label: '付款条件', kind: 'int', unit: ' 天' }, { k: 'dlv', label: '交期', kind: 'int', unit: ' 天' }, { k: 'until', label: '报价有效期', kind: 'date' }];
const PEND = { 报告差异: { k: 'diff', label: '差异吨数', kind: 'num', unit: ' 吨' }, 更正需要时间: { k: 'day', label: '需要日期', kind: 'date' } };
const DASH = '—';
function toMilli(v) { const n = Number(v); return isFinite(n) && n > 0 ? Math.round(n * 1000) : 0; }
// 处理结果／已派给：服务端给 handled，这里拼成「标签｜值」行；没有的字段不出行
function handledRows(h) {
  if (!h) return [];
  const rows = [], add = function (k, label, v) { if (v) rows.push({ k: k, label: label, display: v }); };
  if (h.kind === 'dispatched') { add('to', '处理人', h.toName + (h.toRole ? '（' + h.toRole + '）' : '')); add('by', '派单人', h.byName); add('at', '派出时间', h.at); return rows; }
  if (h.kind === 'transferred') { add('to', '已派给', h.toName); add('by', '派单人', h.who); add('at', '派出时间', h.at); return rows; }
  add('who', '处理人', h.who ? h.who + (h.whoRole ? '（' + h.whoRole + '）' : '') : '');
  add('ob', '代为处理', h.onBehalf);
  add('out', '处理结果', h.outcome);
  if (typeof h.diffMilli === 'number') add('diff', '差异吨数', (h.diffMilli > 0 ? '+' : '') + (h.diffMilli / 1000).toFixed(3) + ' 吨');
  add('why', '说明', h.reason);
  add('at', '处理时间', h.at);
  return rows;
}
// 问566：问 AI 的问题按这条建议的标题现拼（不写死答案）
function askQ(d) { const t = String((d && (d.headline || d.title)) || '').trim(); return t ? '关于这条建议「' + t.slice(0, 40) + '」，依据是什么、我该怎么处理？' : '这条建议的依据是什么、我该怎么处理？'; }
function letterOf(d, id) { const x = (d.scenarios || []).filter(function (s) { return s.id === id; })[0]; return x ? x.letter : ''; }
Page({
  data: { vf: null, vok: false, vnote: '', pickLetter: '', state: 'wait', failMsg: '', d: null, scopeLabel: '', pick: '', busy: false, msg: '', saved: false, staleAt: '', lite: false, canAct: false, canFb: false, dtip: '', df: null, finished: false, role: '', dockL: '', dockR: '', showDock: false, dp: null, dpOn: false, hrows: [], rb: null, seg: 'need', sub: '', ei: -1, pend: null, scanOk: false, srcOk: false, verOn: false, others: [] },
  // 身份相关的一切：进页清一次，身份变了（T.reset 加了代次）回到本页也清一次，不先闪上一个身份的内容
  wipe: function () {
    this._tok = null; this._outs = null; this._rv = null; this._vals = {}; this._marked = false; this._body = null; this._hint = ''; this._act = ''; this._flag = ''; this._vnote = '';
    clearTimeout(this._tipT);
    this.setData({ vf: null, vnote: '', vok: false, state: 'wait', d: null, canAct: false, canFb: false, role: '', dockL: '', dockR: '', showDock: false, dp: null, dpOn: false, hrows: [], rb: null, others: [], seg: 'need', sub: '', ei: -1, pend: null, scanOk: false, pick: '', pickLetter: '', scopeLabel: '', finished: false, staleAt: '', saved: false, dtip: '', df: null, msg: '', busy: false });
  },
  onLoad: function (q) {
    this._ep = T.epochOf(); this.wipe();
    this._taskId = q && q.taskId; this._openUnk = !!(q && q.unk);   // 列表上「结果未明」点进来：读到详情后直接出共用半屏
    this.setData({ lite: require('../../utils/lite.js').lite() });
  },
  onShow: function () {
    this._alive = true;
    if (this._ep !== T.epochOf()) { this._ep = T.epochOf(); this.wipe(); }
    this.reload();
  },
  onHide: function () { this._alive = false; this._seq = (this._seq || 0) + 1; },
  onUnload: function () { this._alive = false; this._seq = (this._seq || 0) + 1; clearTimeout(this._tipT); },
  reload: function () {
    const self = this, seq = (this._seq = (this._seq || 0) + 1);
    if (!this._taskId) { this.setData({ state: 'gone', d: null }); return Promise.resolve(); }
    return T.read('tradeDetail', { taskId: this._taskId }).then(function (r) {
      if (seq !== self._seq) return;
      if (!r || !r.ok) {
        self._tok = null;
        self.setData({ canAct: false, canFb: false, scanOk: false });
        const code = String((r && r.code) || '');
        if (code === 'TASK_NOT_FOUND') { self.setData({ state: 'gone', d: null }); return; }          // 失效、无权、旧链接同一屏，不先闪缓存
        if (/OFF|DISABLED|NOT_ENABLED/.test(code)) { self.setData({ state: 'off', d: null }); return; }
        if (self.data.d) { self.setData({ staleAt: hhmm() }); return; }                              // 已有内容：保留，挂旧数据条
        self.setData({ state: 'fail', failMsg: (r && r.msg) || '', d: null }); return;               // 首读失败：不出任何数字
      }
      if (!r.data || !Array.isArray(r.data.scenarios) || !Array.isArray(r.data.allowedActions)) throw new Error('建议没读完整');
      const d = shape(r.data);
      const tok = {}; (d.allowedActions || []).forEach(function (a) { tok[a.action] = a; });
      self._tok = tok;
      self._outs = tok.tradeFeedback && Array.isArray(tok.tradeFeedback.outcomes) ? tok.tradeFeedback.outcomes : null;   // 10-10 Codex 0003 第 12 项：服务端给的本岗能选结果；旧回包没有就是 null
      let pick = self.data.pick;
      if (!d.scenarios.some(function (s) { return s.id === pick; })) pick = d.scenarios.length ? d.scenarios[0].id : '';
      self.setData({ state: 'ok', d: d, scopeLabel: d.scopeLabel || '', pick: pick, pickLetter: letterOf(d, pick), staleAt: '', finished: !!d.finished,
        canAct: !!tok.tradeDecide && !d.finished && !d.stale && !d.signError,
        canFb: !!tok.tradeFeedback && !d.finished && !d.stale && !d.signError, role: d.role || '',
        dpOn: !!tok.tradeAssign && !!(d.dispatch && d.dispatch.targets && d.dispatch.targets.length) && !d.finished && !d.stale && !d.signError,   // 10-29 用户令：领导／运维打开库管核实、采购询价，可派给该岗位在岗的人；令牌与候选都来自服务端
        hrows: handledRows(d.handled),
        vok: !!tok.tradeVerifyOpen && !d.finished && !d.stale && !d.signError,   // 2026-10-09 §三：安排核实只看服务端给没给令牌，页面不自判角色
        verOn: d.viewRole === 'boss' && d.taskKind === 'decide' });   // 10-09 22号定稿：「版本」小签只在公司领导 decide 帧
      self._rv = d.roleView || null; self._vals = {}; self.setData({ seg: 'need', sub: '', ei: -1, pend: null, scanOk: !!tok.tradeRunScan && !d.finished && !d.stale });
      self.dockOf(d); self.paint();
      U.sync(d.taskId, d.taskVersion, d.finished);
      if (self._openUnk) { self._openUnk = false; if (U.has(d.taskId)) self.unknownSheet(); }
      if (tok.tradeMarkRead && !self._marked) { self._marked = true; T.write('tradeMarkRead', { taskId: d.taskId, actionToken: tok.tradeMarkRead.actionToken, bizKey: tok.tradeMarkRead.bizKey }, 'read|' + d.taskId); }
    }).catch(function () {
      if (seq !== self._seq) return;
      self._tok = null;
      self.setData({ canAct: false, canFb: false, scanOk: false });
      if (self.data.d) self.setData({ staleAt: hhmm() });
      else self.setData({ state: 'fail', failMsg: '', d: null });
    });
  },
  pickScn: function (e) { if (!this.data.canAct) return; this.setData({ pick: e.currentTarget.dataset.id, pickLetter: letterOf(this.data.d, e.currentTarget.dataset.id) }); },
  askAdvice: function () { if (this.data.state === 'ok' && this.data.d && this.data.canAct) nav.toAsk(this.data.d.taskId, '', askQ(this.data.d)); },
  showEvidence: function () { wx.pageScrollTo({ selector: '#trade-evidence', duration: 250, fail: function () { wx.showToast({ title: '请向下查看依据', icon: 'none' }); } }); },
  confirm: function () {
    const s = this.data, sc = ((s.d && s.d.scenarios) || []).filter(function (x) { return x.id === s.pick; })[0];   // 10-04 runall：详情没读到时点确认不抛
    if (!sc) return;
    this.send({ decision: 'approve', scenarioId: sc.id, reason: '确认方案 ' + sc.letter + '：' + sc.label }, 'ok');
  },
  // 22 §9.2：拒绝先确认并收原因（系统弹窗，危险色），取消不提交
  reject: function () {
    const self = this;
    if (!this.data.canAct || this.data.busy) return;
    require('../../utils/api.js').modal({ title: '拒绝这条建议', editable: true, placeholderText: '拒绝原因', confirmText: '拒绝', danger: true,
      success: function (m) {
        if (!m || !m.confirm) return;
        const note = String((m.content === undefined ? '' : m.content) || '').trim();
        if (!note) { wx.showToast({ title: '要写原因', icon: 'none' }); return; }
        self.send({ decision: 'reject', reason: note }, 'rej');
      } });
  },
  // 22 §9.1：暂缓一块半屏——复查日四档（默认三天后）＋暂缓原因，一步提交
  defer: function () {
    if (!this.data.canAct || this.data.busy) return;
    this.setData({ df: { tier: 'd3', tiers: TIERS.map(function (x) { return { k: x.k, t: x.t, day: md(bj(x.n)) }; }), min: bj(1), pickDay: '', pickShow: '', reason: '', err: '' } });
  },
  dfTier: function (e) { this.setData({ 'df.tier': e.currentTarget.dataset.k, 'df.err': '' }); },
  dfPick: function (e) {
    const v = String(e.detail.value || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !(v > bj(0))) { this.setData({ 'df.err': '复查日要在今天之后' }); return; }
    this.setData({ 'df.tier': 'pick', 'df.pickDay': v, 'df.pickShow': md(v), 'df.err': '' });
  },
  dfIn: function (e) { this.setData({ 'df.reason': e.detail.value, 'df.err': '' }); },
  dfClose: function () { this.setData({ df: null }); },
  dfOk: function () {
    const df = this.data.df; if (!df || this.data.busy) return;
    let day = '';
    if (df.tier === 'pick') day = df.pickDay;
    else { const x = TIERS.filter(function (t) { return t.k === df.tier; })[0]; day = x ? bj(x.n) : ''; }
    if (!day) { this.setData({ 'df.err': '请选复查日' }); return; }
    if (!(day > bj(0))) { this.setData({ 'df.err': '复查日要在今天之后' }); return; }
    const reason = String(df.reason || '').trim();
    if (!reason) { this.setData({ 'df.err': '要写原因' }); return; }
    this.send({ decision: 'defer', reviewAt: day, reason: reason }, 'defer');
  },
  // 办完的收尾：拒绝回列表（提示一句「已拒绝」）；暂缓留在本页，顶一句「已暂缓，MM-DD 复查」后消失，进度行另出
  leave: function () {
    wx.showToast({ title: '已拒绝', icon: 'none' });
    wx.navigateBack({ fail: function () { nav.toList(); } });
  },
  send: function (part, flag, act, form) {
    act = act || 'tradeDecide';
    const s = this.data, tok = this._tok && this._tok[act], d = s.d, self = this;
    if (s.busy || !tok || !(act === 'tradeDecide' ? s.canAct : s.canFb)) return;
    if (act === 'tradeFeedback' && d.verifyReq) { part = Object.assign({}, part, { reason: String(this._vnote || '').trim() }); if (!part.reason) { this.setData({ msg: '请填写说明' }); return; } }   // 2026-10-09 §三：领导安排的核实，三种结果都要写说明
    const body = Object.assign({ taskId: d.taskId, version: d.version, expectedRev: d.rev, expectedCaseRev: d.caseRev, actionToken: tok.actionToken, bizKey: tok.bizKey }, part);
    const hint = act === 'tradeDecide' ? 'decide|' + d.taskId + '|' + part.decision + '|' + (part.scenarioId || '') + '|' + (part.reviewAt || '')
      : 'fb|' + d.taskId + '|' + part.outcome + '|' + JSON.stringify(part.details || {}) + '|' + (part.reason || '');
    this._hint = hint; this._body = body; this._act = act; this._flag = flag || ''; this._form = !!form;
    this.setData({ busy: true, msg: '' });
    T.write(act, body, hint).then(function (r) {
      if (!self._alive) return;
      if (r && r.ok) { U.clear(d.taskId); self.done(flag, part); return; }
      if (r && r.completion === 'unknown') { U.mark(d.taskId, d.taskVersion, T.reqOf(act, hint), act); self.setData({ busy: false }); self.unknownSheet(); return; }
      U.clear(d.taskId);
      self.setData({ busy: false, msg: (r && r.msg) || '没有成功，请刷新后再试' });
      if (r && /TOKEN|REV|CASE_NOT_PENDING|STALE/.test(String(r.code || ''))) self.reload();
    });
  },
  done: function (flag, part) {
    const self = this;
    if (flag === 'rej') { this.setData({ busy: false, df: null }); this.leave(); return; }
    const upd = { busy: false, saved: flag === 'ok', df: null, pend: null };
    if (flag === 'defer') {
      upd.dtip = '已暂缓，' + md(part.reviewAt) + ' 复查';
      clearTimeout(this._tipT);
      this._tipT = setTimeout(function () { if (self._alive) self.setData({ dtip: '' }); }, 2500);
    }
    this.setData(upd); this.reload();
  },
  unknownSheet: function () {   // 提示语走共用层 api 的 unkAlertText（表单类与按钮类的区别在那里定）
    const self = this;
    wx.showActionSheet({ alertText: require('../../utils/api.js').unkAlertText(self._form), itemList: ['查看这张单现在的状态', '再交一次', '转运维核实'], success: function (r) {
      if (r.tapIndex === 1) { if (!self._body) { self.reload(); return; } if (self._act === 'tradeVerifyOpen') { self.vfSend(self._body); return; } if (self._act === 'tradeAssign') { self.setData({ dp: { pick: self._body.targetUserId, err: '' } }); self.dpOk(); return; } if (self._act === 'tradeFeedback') { self.send({ outcome: self._body.outcome, details: self._body.details }, '', 'tradeFeedback'); return; } self.send({ decision: self._body.decision, scenarioId: self._body.scenarioId, reviewAt: self._body.reviewAt, reason: self._body.reason }, self._flag); return; }
      const rec = U.get(self.data.d && self.data.d.taskId);
      const act = self._act || (rec && rec.ac) || 'tradeDecide', rid = T.reqOf(act, self._hint) || (rec && rec.rq);
      if (r.tapIndex === 2) { self.toOps(self._act || (rec && rec.ac), rid); return; }   // 转核实只认确知的动作名，不按缺省猜
      if (!rid) { self.unknownSheet(); return; }
      T.status(act, rid).then(function (q) {
        if (q && q.ok) { U.clear(self.data.d.taskId); if (self._flag === 'rej') { self.leave(); return; } self.setData({ saved: !!(self._body && self._body.decision === 'approve'), msg: self._body ? '' : '首次提交已处理，请刷新查看结果' }); self.reload(); return; }                  // 冷启动仅有编号，原请求体不强留
        if (q && q.completion !== 'unknown' && q.code !== 'REQUEST_NOT_FOUND') { U.clear(self.data.d.taskId); self.setData({ msg: q.msg || '没有成功，请刷新后再试' }); self.reload(); return; }   // 服务端明确没成
        self.unknownSheet();
      });
    } });
  },
  // 2026-10-09 §三：结果未明 → 转运维核实（服务端只认本人请求日志；原来已成功 / 已拒照原样回；转不上仍是「尚未转出」）
  toOps: function (act, rid) {
    const self = this, d = this.data.d;
    const notYet = function () { wx.showModal({ title: '尚未转出', content: '请联系运维核实。' + (rid ? '\n提交编号：' + rid : ''), showCancel: false }); };
    if (!rid || !d || !act) { notYet(); return; }   // 旧版本留下的记录没有动作名：转不了，照旧「尚未转出」
    Promise.resolve().then(function () { return T.reqVerify(act, rid, d.taskId); }).then(function (q) {
      if (!self._alive) return;
      if (q && q.ok && q.data && q.data.status === 'verify') { wx.showModal({ title: '已转运维核实', content: '核实有结果会通知你。', showCancel: false }); return; }
      if (q && q.ok && q.data && q.data.status === 'done') { U.clear(d.taskId); self.setData({ vf: null, msg: '首次提交已处理，请刷新查看结果' }); self.reload(); return; }
      if (q && q.completion === 'rejected' && q.code !== 'BAD_REQUEST') { U.clear(d.taskId); self.setData({ msg: q.msg || '没有成功，请刷新后再试' }); self.reload(); return; }
      notYet();
    }).catch(notYet);
  },
  // 2026-10-09 §三：安排核实（领导）——半屏照暂缓那一块：单选库管＋核实说明；重新核实多一行原因
  vfOpen: function () {
    const v = this.data.d && this.data.d.verify;
    if (!this.data.vok || this.data.busy || !v) return;
    if (v.noTarget || !(v.targets || []).length) { this.setData({ msg: '现在没有在岗的库管，请先配置库管岗位人员' }); return; }
    this.setData({ vf: { pick: (v.targets.length === 1 ? v.targets[0].id : ''), note: '', reason: '', re: !!v.reverify, err: '' }, msg: '' });
  },
  vfPick: function (e) { this.setData({ 'vf.pick': e.currentTarget.dataset.id, 'vf.err': '' }); },
  vfNote: function (e) { this.setData({ 'vf.note': e.detail.value, 'vf.err': '' }); },
  vfWhy: function (e) { this.setData({ 'vf.reason': e.detail.value, 'vf.err': '' }); },
  vfClose: function () { if (!this.data.busy) this.setData({ vf: null }); },
  vfOk: function () {
    const vf = this.data.vf, v = this.data.d && this.data.d.verify;
    if (!vf || this.data.busy || !v) return;
    const t = (v.targets || []).filter(function (x) { return x.id === vf.pick; })[0];
    if (!t) { this.setData({ 'vf.err': '请选一位库管' }); return; }
    const note = String(vf.note || '').trim(), why = String(vf.reason || '').trim();
    if (!note) { this.setData({ 'vf.err': '要写核实说明' }); return; }
    if (vf.re && !why) { this.setData({ 'vf.err': '要写重新核实的原因' }); return; }
    this.vfSend({ targetUserId: t.id, targetKey: t.tk, note: note, reverify: !!vf.re, reason: vf.re ? why : undefined });
  },
  vfSend: function (part) {
    const self = this, d = this.data.d, tok = this._tok && this._tok.tradeVerifyOpen;
    if (this.data.busy || !tok || !d || !this.data.vok) return;
    const body = Object.assign({ taskId: d.taskId, version: d.version, expectedRev: d.rev, actionToken: tok.actionToken, bizKey: tok.bizKey }, part);
    const hint = 'vo|' + d.taskId + '|' + d.version + '|' + (part.reverify ? 1 : 0);   // 同一意图复用同一编号；目标、说明、重核原因进服务端载荷哈希，结果未明后改了内容再交会被明确拒（10-10 A 路）
    this._hint = hint; this._body = part; this._act = 'tradeVerifyOpen'; this._flag = ''; this._form = true;
    this.setData({ busy: true, 'vf.err': '' });
    T.write('tradeVerifyOpen', body, hint).then(function (r) {
      if (!self._alive) return;
      if (r && r.ok) { U.clear(d.taskId); self.setData({ busy: false, vf: null }); self.reload(); return; }
      if (r && r.completion === 'unknown') { U.mark(d.taskId, d.taskVersion, T.reqOf('tradeVerifyOpen', hint), 'tradeVerifyOpen'); self.setData({ busy: false }); self.unknownSheet(); return; }
      U.clear(d.taskId);
      self.setData({ busy: false, 'vf.err': (r && r.msg) || '没有成功，请刷新后再试' });   // 明确拒绝：表单留着
      if (r && /TOKEN|REV|CASE_NOT_PENDING|STALE|TARGET|ROUND/.test(String(r.code || ''))) self.reload();
    });
  },
  // 10-29 用户令：派人处理——单选在岗的人，提交走 tradeAssign（令牌＋候选来自服务端，岗位闸在服务端）
  dpOpen: function () {
    const v = this.data.d && this.data.d.dispatch;
    if (!this.data.dpOn || this.data.busy || !v) return;
    this.setData({ dp: { pick: v.targets.length === 1 ? v.targets[0].id : '', err: '' }, msg: '' });
  },
  dpPick: function (e) { this.setData({ 'dp.pick': e.currentTarget.dataset.id, 'dp.err': '' }); },
  dpClose: function () { if (!this.data.busy) this.setData({ dp: null }); },
  dpOk: function () {
    const self = this, dp = this.data.dp, d = this.data.d, tok = this._tok && this._tok.tradeAssign;
    if (!dp || this.data.busy || !d || !tok) return;
    if (!dp.pick) { this.setData({ 'dp.err': '请选一位' }); return; }
    const body = { taskId: d.taskId, expectedRev: d.rev, targetUserId: dp.pick, reason: '派人处理', actionToken: tok.actionToken, bizKey: tok.bizKey };
    const hint = 'as|' + d.taskId + '|' + d.rev + '|' + dp.pick;
    this._hint = hint; this._body = { targetUserId: dp.pick }; this._act = 'tradeAssign'; this._flag = ''; this._form = true;
    this.setData({ busy: true, 'dp.err': '' });
    T.write('tradeAssign', body, hint).then(function (r) {
      if (!self._alive) return;
      if (r && r.ok) {
        U.clear(d.taskId);
        const nid = r.data && r.data.taskId;
        self.setData({ busy: false, dp: null });
        if (nid) { self._taskId = nid; }   // 旧任务派出后对运维不再可读，改看新任务（带「已派给」）
        self.reload(); return;
      }
      if (r && r.completion === 'unknown') { U.mark(d.taskId, d.taskVersion, T.reqOf('tradeAssign', hint), 'tradeAssign'); self.setData({ busy: false }); self.unknownSheet(); return; }
      U.clear(d.taskId);
      self.setData({ busy: false, 'dp.err': (r && r.msg) || '没有成功，请刷新后再试' });
      if (r && /TOKEN|REV|CASE_NOT_PENDING|STALE|TARGET/.test(String(r.code || ''))) self.reload();
    });
  },
  noteIn: function (e) { this._vnote = String(e.detail.value || ''); this.setData({ vnote: this._vnote, msg: '' }); },
  // —— 其余五岗（10-04 待办 T07）：块与行都在页内，一次改一项；坞按钮只留预览里的那几个 ——
  dockOf: function (d) {
    const ds = DOCK[d.role];
    if (!ds || d.taskKind === 'decide') { this.setData({ dockL: '', dockR: '', showDock: false }); return; }
    // 已结束的不画灰按钮（改给处理结果）；领导只读看别人的任务（没有反馈令牌）也不画，改给「派人处理」
    this.setData({ dockL: ds.length === 2 ? ds[0] : '', dockR: ds[ds.length - 1], showDock: !d.finished && !(d.dispatch && !this.data.canFb) });
  },
  // 岗位块：数据取服务端 roleView（取不到的写「—」），页面只拼显示；已改的行用改后的值
  paint: function () {
    const rv = this._rv, role = this.data.role, V = this._vals || {}, self = this;
    // 10-09 22号定稿「分公司／科室领导」帧：decide 型只有单位领导有岗位块（本单位汇总、按库龄、进度），不出方案列表与依据
    if (rv && rv.sum && this.data.d && this.data.d.taskKind === 'decide' && role === 'boss') {
      this.setData({ rb: { unit: true, grid: { t: '本单位汇总', items: rv.sum }, rows: { t: '按库龄', items: (rv.bands || []).map(function (r) { return { k: r.k, label: r.label, display: r.display, edit: false, kind: '' }; }) }, progT: '进度', prog: rv.prog || [], btns: [] } });
      return;
    }
    if (!rv || !DOCK[role] || !this.data.d || this.data.d.taskKind === 'decide') { this.setData({ rb: null }); return; }
    const show = function (r) {
      if (V[r.k] === undefined || V[r.k] === '') return r.display;
      if (r.kind === 'cust') { const c = ((rv && rv.custOpts) || []).filter(function (x) { return x.key === V[r.k]; })[0]; return c ? c.name : r.display; }
      return r.kind === 'date' ? md(V[r.k]) : V[r.k] + (r.unit || (r.kind === 'num' && r.k === 'qty' ? ' 吨' : ''));
    };
    const lst = function (a) { return a.map(function (r) { return { k: r.k, label: r.label, display: show(r), edit: !!r.edit, kind: r.kind || '', route: r.route || '' }; }); };
    const route = function (x) { return x && ROUTE_OK.test(String(x.route || '')) ? x.route : ''; };
    const B = function (t, a, on) { return { t: t, a: a, on: on !== false }; };
    const outs = this._outs, has = function (a) { return !!(outs && outs.indexOf(ROLE_OUT[a][0]) >= 0); }, RB = function (a) { return B(ROLE_OUT[a][1], a, has(a)); };   // 岗位入口：服务端没给这个结果就不画
    let rb = null;
    if (role === 'sales') {
      // 10-09 22号定稿：客户行可点、从本人名下客户里选（候选与校验都在服务端）；坞左「进入原计划」，行内「查看自己的单」「问AI」
      const it = rv.rows.map(function (r) { return Object.assign({ kind: r.k === 'qty' ? 'num' : r.k === 'day' ? 'date' : r.k === 'customer' && r.pick === 'cust' ? 'cust' : '' }, r); });
      rb = { grid: { t: '客户', items: rv.cust }, seg: true, rows: { t: '需求', items: lst(it) }, custNames: (rv.custOpts || []).map(function (c) { return c.name; }), btns: [B('查看自己的单', 'src', !!route(rv.plan)), B('问AI', 'ask')] };
      this.setData({ others: outs ? OTHER.filter(function (o) { return outs.indexOf(o.k) >= 0; }) : OTHER });   // 10-10 Codex 0003 第 12 项：「其他」一层原因面板；服务端给了结果表就按它筛（旧回包照原三项）
      this._route = route(rv.plan);
    } else if (role === 'purchase') {
      rb = { grid: { t: '方案内约束', items: rv.limits }, rows: { t: '报价', items: lst(QROWS.map(function (q) { return Object.assign({ display: DASH, edit: true }, q); })) }, btns: [B('条件变化', 'terms'), RB('clarify'), B('进入原采购或结算', 'src', !!route(rv.origin)), B('问AI', 'ask')] };
      this._route = route(rv.origin);
    } else if (role === 'keeper') {
      const ref = rv.rows.filter(function (r) { return r.k === 'ref'; })[0];
      const vq = this.data.d.verifyReq, kr = rv.rows.slice();   // 2026-10-09 §三：领导安排的核实——带上核实说明，多一个「无法核实」
      if (vq && vq.note) kr.push({ k: 'vnote', label: '核实说明', display: vq.note });
      if (vq && vq.reason) kr.push({ k: 'vwhy', label: '重新核实原因', display: vq.reason });
      rb = { rows: { t: '要核实的', items: lst(kr) }, btns: [B('查看原单', 'src', !!route(ref)), B('无法核实', 'unv', !!vq), B('问AI', 'ask')] };   // 10-04 待办 T07 审核裁定：库管照图画「问AI」（后端 tradeAsk 已收 keeper，只答本人任务）
      rb.btns.splice(2, 0, RB('pending'));   // 10-10 Codex 0003 第 12 项：资料待补排在问AI前（核实子任务的结果表没有它，服务端不给就不画）
      this._route = route(ref);
    } else if (role === 'guest') {
      const o = (this.data.d.sources || [])[0];
      rb = { rows: { t: '订单', items: lst(rv.order) }, progT: '进度', prog: rv.progress, btns: [B('查本公司允许订单', 'src', !!route(o)), B('追问状态', 'ask'), RB('noneed')] };
      this._route = route(o);
    } else if (role === 'admin') {
      rb = { rows: { t: '诊断', items: lst(rv.diag) }, btns: [B('查看设置', 'settings'), B('反馈恢复', 'recover'), RB('unresolved')] };
    }
    if (rb) rb.btns = rb.btns.filter(function (b) { return b.on; });
    this.setData({ rb: rb, srcOk: !!this._route });
  },
  // 行：点一行只改这一项（日期用选择器，其余原地输入）
  rowTap: function (e) { if (this.data.canFb && !this.data.busy && e.currentTarget.dataset.e) this.setData({ ei: Number(e.currentTarget.dataset.i) }); },
  rowSet: function (e) {
    const i = this.data.ei, r = i >= 0 && this.data.rb && this.data.rb.rows ? this.data.rb.rows.items[i] : null;
    if (!r) return;
    if (r.kind === 'cust') { const c = ((this._rv && this._rv.custOpts) || [])[Number(e.detail.value)]; if (c) this._vals[r.k] = c.key; this.setData({ ei: -1, msg: '' }); this.paint(); return; }
    this._vals[r.k] = String(e.detail.value == null ? '' : e.detail.value).trim();
    this.setData({ ei: -1, msg: '' }); this.paint();
  },
  pendSet: function (e) { this.setData({ 'pend.val': String(e.detail.value == null ? '' : e.detail.value).trim(), msg: '' }); },
  segTap: function (e) { this.setData({ seg: e.currentTarget.dataset.k, sub: '', msg: '' }); },
  subTap: function (e) { this.setData({ sub: e.currentTarget.dataset.k, msg: '' }); },
  fail: function (m) { this.setData({ msg: m }); },
  // 行内按钮
  rowBtn: function (e) {
    const a = e.currentTarget.dataset.a;
    if (a === 'src') { this.openSource({ currentTarget: { dataset: { r: this._route } } }); return; }
    if (a === 'settings') { this.openSettings(); return; }
    if (a === 'ask') { nav.toAsk(this.data.d.taskId, this.data.role === 'guest' ? 'order' : '', askQ(this.data.d)); return; }   // 问AI：带当前 taskId，客户限这一单（23 问AI页接）
    if (!this.data.canFb || this.data.busy) return;
    if (a === 'terms') { this.send({ outcome: 'terms_changed', details: {} }, '', 'tradeFeedback', false); return; }
    if (a === 'unv') { this.send({ outcome: 'unverifiable', details: {} }, '', 'tradeFeedback', true); return; }
    if (ROLE_OUT[a]) { if (this._outs && this._outs.indexOf(ROLE_OUT[a][0]) >= 0) this.send({ outcome: ROLE_OUT[a][0], details: {} }, '', 'tradeFeedback', false); return; }   // 10-10 Codex 0003 第 12 项：四个岗位入口，按钮类
    if (a === 'recover') {
      const run = ((this._rv && this._rv.diag) || []).filter(function (r) { return r.k === 'run'; })[0];
      if (!run || run.display === DASH) { this.fail('没有可对照的运行记录'); return; }
      this.send({ outcome: 'recovered', details: { evidenceRunId: run.display } }, '', 'tradeFeedback', false);
    }
  },
  // 坞按钮
  dockTap: function (e) {
    const t = e.currentTarget.dataset.t, s = this.data, V = this._vals || {}, rv = this._rv || {}, d = s.d;
    if (s.busy) return;
    if (t === '有界重试') { this.scan(); return; }
    if (t === '进入原计划') { this.openSource({ currentTarget: { dataset: { r: this._route } } }); return; }
    if (!s.canFb) return;
    const go1 = function (self, o, det, form) { self.send({ outcome: o, details: det || {} }, '', 'tradeFeedback', form); };
    if (t === '反馈需求') {
      if (s.seg === 'none') { go1(this, 'no_demand'); return; }
      if (s.seg === 'other') { if (!s.sub) { this.fail('请选一项'); return; } go1(this, s.sub); return; }
      const qty = V.qty || (rv.pre && rv.pre.qty) || '', day = V.day || (rv.pre && rv.pre.day) || '', sk = d.form && d.form.specKey, q = toMilli(qty);
      if (!q || !/^\d{4}-\d{2}-\d{2}$/.test(day)) { this.fail('吨数和需要日期都要有'); return; }
      if (!sk) { this.fail('缺少规格，请刷新'); return; }
      const det = { specKey: sk, quantityMilli: q, neededBy: day };
      if (V.customer) det.customerRef = V.customer;   // 改过客户才带；服务端按本人名下计划重验
      go1(this, 'demand_confirmed', det, true); return;
    }
    if (t === '核报价') {
      const p = Math.round(Number(V.price) * 100), tm = Number(V.terms), dl = Number(V.dlv);
      if (QROWS.some(function (q) { return !V[q.k]; })) { this.fail('六项都要有'); return; }
      if (!(p > 0) || !Number.isInteger(tm) || tm < 0 || tm > 365 || !Number.isInteger(dl) || dl < 0 || dl > 365) { this.fail('数字不对'); return; }
      go1(this, 'quote_confirmed', { amountFenPerTon: p, taxFreight: V.tax, termsDays: tm, deliveryDays: dl, validUntil: V.until, source: V.src }, true); return;
    }
    if (PEND[t]) {   // 要补一项的结果：第一次点出现这一行，填完再点一次提交
      const pd = s.pend;
      if (!pd || pd.t !== t) { this.setData({ pend: Object.assign({ t: t, val: '' }, PEND[t]), msg: '' }); return; }
      if (t === '报告差异' && d.verifyReq && !pd.val) { go1(this, 'discrepancy', {}, true); return; }   // 2026-10-09 §三：库龄 / 资料类差异没有吨数，靠说明
      if (!pd.val) { this.fail('请填写' + pd.label); return; }
      if (t === '报告差异') { const m = Math.round(Number(pd.val) * 1000); if (!Number.isInteger(m) || m === 0) { this.fail('差异吨数不对'); return; } go1(this, 'discrepancy', { diffMilli: m }, true); return; }
      go1(this, 'demand_changed', { neededBy: pd.val }, true); return;
    }
    if (OUT[t]) go1(this, OUT[t]);
  },
  // 有界重试：复用手动扫描通道（令牌＋60 秒间隔都在服务端），被拒绝的原话显示，不新增后端动作
  scan: function () {
    const self = this, tok = this._tok && this._tok.tradeRunScan, d = this.data.d;
    if (!tok || !this.data.scanOk || this.data.busy) return;
    this.setData({ busy: true, msg: '' });
    T.write('tradeRunScan', { mode: 'scan', actionToken: tok.actionToken }, 'scan|' + d.taskId + '|' + Date.now()).then(function (r) {
      if (!self._alive) return;
      self.setData({ busy: false, msg: r && r.ok ? '' : ((r && r.msg) || '没有成功') });
      if (r && r.ok) self.reload();
    });
  },
  openSettings: function () { nav.toSettings && nav.toSettings(); },
  openSource: function (e) {
    const r = e.currentTarget.dataset.r;
    if (!ROUTE_OK.test(String(r || ''))) return;                       // 只放服务端白名单形状的内部页面
    go('navigateTo', r, { what: '来源单据' });
  },
  noop: function () {},
  toList: function () { nav.toList(); },
  refresh: function () { this.reload(); }
});
