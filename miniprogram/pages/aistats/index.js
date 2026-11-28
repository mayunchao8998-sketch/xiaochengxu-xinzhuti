// AI 使用统计（领导、运维）：调用次数、识别准确率、风险提示、预判命中率，口径由云函数写死返回。
// 运维另有三个开关（AI 总开关、客户侧开关、每人每日上限）和两个手动操作（自检、立即生成今日批量）。
const { ask, askFull, config } = require('../../utils/ai.js');
const { getRole } = require('../../utils/role.js');
// 2026-10-10 P062：查询审计里的岗位、工具名显示成中文（只在页面映射，查不到的原样显示）
const ROLE_ZH = { boss: '领导', keeper: '库管', purchase: '物采', sales: '业务经理', admin: '运维', guest: '客户' };
const TOOL_ZH = { getStock: '库存查询', getMyPlans: '我的计划', getBizSummary: '经营汇总', getMySales: '我的销售', getArrivals: '到货查询', getPrices: '价格查询', draftPlan: '申请草稿', getDaily: '今日提示', getDocStatus: '待办查询', getRunout: '库存可撑天数', getReceivables: '应收查询', getUnbilled: '未开票查询', getCredit: '额度查询', getCustomer: '客户查询', getMyProfit: '名下毛利', getHolding: '库龄资金占用', getBinderStatus: '装订状态', getBreakeven: '保本价', getPriceHistory: '价格走势', getInboundBatches: '入库批次', getOutbound: '出库查询', getMargin: '批次毛利', getSales: '销售查询', getApprovals: '审批查询', getVehicleTrips: '车辆行程', getMillStock: '钢厂库存', getCustOverview: '客户全貌', getPlanProgress: '计划进度' };
const _api = require('../../utils/api.js');   // 走查 E7
const modal = _api.modal || (o => wx.showModal(o));   // 演练的桩里没有 modal 时退回系统弹窗

const NAMES = { plateCheck: '车牌核对', docShadow: 'AI 校对', sheetKind: '智能导表', specNorm: '需求理解', approveRisk: '审批风险提示',
  assistant: 'AI 助手', daily: '每日批量', ping: '自检', runDaily: '手动批量' };
const d14 = () => { const t = new Date(Date.now() + 8 * 3600000 - 13 * 86400000); return t.toISOString().slice(0, 10); };
const sep = v => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? v : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
const nz = v => (v === null || v === undefined ? '—' : v);
const pct = v => (v === null || v === undefined ? '—' : String(Math.round(v * 10) / 10));   // 问282／286：数值不带 %，单位进标签（%）

const eidNew = () => { const c = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += c.charAt(Math.floor(Math.random() * c.length)); return '加载失败 E-' + s; };   // 问205-67b：页面级错误条「加载失败 E-xxxx 重试」同 aiask
Page({
  data: { gx: 0, gy: 0, lite: false, allowed: false, loading: true, error: '', win: '14', admin: false, kpi: [], rows: [], metrics: [], cfg: null, busy: '',
    auWho: '', auKw: '', auBusy: false, auErr: '', auRows: [], auDone: false,   // 2026-09-23 待办 4.8
    // 岗位额度（2026-09-18）：roles 由服务端 aiStats 给，运维可改、领导只读
    runRows: [], runAct: false, rsOpen: false, rsRow: null, rsBtns: [],
    exam: null, exOpen: false, exPick: 'dev', exBusy: false, exInfo: null, exSheet: { total: '—', est: '—', last: '—' },   // 2026-10-17 Q10 模型考试（只运维）
    roles: [], qOpen: false, qRole: '', qName: '', qFree: false, qCalls: '', qTokens: '', qSaving: false, qDirty: false },

  // ── 2026-09-23 待办 4.8（L2）AI 查询审计：谁、什么岗、能看的范围、调了什么、查的是谁（参数）。运维和公司领导能查 ──
  // 2026-10-25 问088补 L317：按错误编号查那一次的步骤、状态码、用时；查不到就写没有查到，不崩
  onEidIn(e) { this.setData({ eidQ: String((e.detail && e.detail.value) || ''), eidRes: null, eidMiss: false }); },
  eidFind() {
    const id = require('./x088b_eid.js').norm(this.data.eidQ);
    if (!id) { this.setData({ eidRes: null, eidMiss: !!String(this.data.eidQ || '').trim() }); return; }
    ask('aiErrByEid', { eid: id }).then(d => { const v = require('./x088b_eid.js').view(d); this.setData({ eidRes: v, eidMiss: !v, eidId: id }); }).catch(() => this.setData({ eidRes: null, eidMiss: true }));
  },
  eidLog() { if (this.data.eidId) { this.setData({ auKw: this.data.eidId, auWho: '' }, () => this.runAudit()); } },
  onAuWho(e) { this.setData({ auWho: e.detail.value }); },
  onAuKw(e) { this.setData({ auKw: e.detail.value }); },
  runAudit() {
    if (this.data.auBusy) return;
    this.setData({ auBusy: true, auErr: '', auDone: false, auRows: [] });
    const to = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    const from = new Date(Date.now() + 8 * 3600000 - 6 * 86400000).toISOString().slice(0, 10);   // 近 7 天
    ask('aiAudit', { from: from, to: to, who: this.data.auWho, kw: this.data.auKw }).then(d => {
      const rows = ((d && d.rows) || []).map(x => ({ t: String(x.day || '').slice(5), who: x.user || '—', role: ROLE_ZH[x.role] || x.role || '', scope: x.dataScope || '',
        tools: (x.tools || []).map(n => TOOL_ZH[n] || n).join('、') || '只聊天', args: (x.args || []).map(a => Object.keys(a || {}).map(k => k + '=' + a[k]).join(' ')).filter(Boolean).join('；'), q: x.q || '' }));
      this.setData({ auBusy: false, auRows: rows, auDone: true });
    }).catch(err => this.setData({ auBusy: false, auErr: '没取到数据，请稍后重试' }));
  },
  onLoad() {
    const r = getRole();
    if (r !== 'boss' && r !== 'admin') {
      wx.showToast({ title: '仅领导和运维可看', icon: 'none' });
      wx.navigateBack({ fail: () => require('../../utils/go.js').goHome() });   // 2026-09-24 C13-3：回不去按岗位回第一个页签，不写死看板（客户、闻喜库没有看板）
      return;
    }
    this.setData({ lite: require('../../utils/lite.js').lite() });   // 降级帧，同 aitrade/list
    this.setData({ allowed: true, admin: r === 'admin' });
    this.load();
  },
  onPullDownRefresh() { this.load().then(() => wx.stopPullDownRefresh()); },
  pickUsage(e) { const m = e.currentTarget.dataset.m === 'page' ? 'page' : 'role'; try { this.setData({ umode: m, uview: require('./x088_usage.js').view(this._usage, m) }); } catch (err) {} },
  pickWin(e) { this.setData({ win: e.currentTarget.dataset.w }, () => this.load()); },

  retry() { this.load(false); },
  load(quiet) {
    this.setData(quiet ? { error: '' } : { loading: true, error: '' });
    const from = this.data.win === '14' ? d14() : '0000-00-00';
    return Promise.all([ask('aiStats', { from }), this.data.admin ? config(true) : Promise.resolve(null)]).then(([s, cfg]) => {
      if (!s) { this.setData({ loading: false, error: eidNew() }); return; }
      // 顶层字段缺一个就抛错被吞、永远转圈（走查）：一律给默认值
      const z = { a1: {}, a2: { ai: {}, rule: {} }, b1: {}, b2: {}, l4: {} };
      ['a1', 'a2', 'b1', 'b2', 'l4'].forEach(k => { if (s[k]) z[k] = Object.assign(z[k], s[k]); });
      if (!z.a2.ai) z.a2.ai = {}; if (!z.a2.rule) z.a2.rule = {};
      s = Object.assign({}, s, z);
      const calls = Object.values(s.byAction || {}).reduce((a, x) => a + x.calls, 0);
      const risk = (s.a1.mismatch || 0) + (s.a1.qaFlags || 0) + (s.l4.flagged || 0);
      const kpi = [
        { k: '调用次数', v: sep(calls), sub: '成功 ' + Object.values(s.byAction || {}).reduce((a, x) => a + x.ok, 0), subs: [{ l: '成功（次）', v: sep(Object.values(s.byAction || {}).reduce((a, x) => a + x.ok, 0)) }] },
        { k: '识别准确率（%）', v: pct(s.a2.ai.rate), sub: '规则 ' + pct(s.a2.rule.rate) + '　' + (s.a2.ai.total == null ? '—' : s.a2.ai.total + ' 个字段'), subs: [{ l: '规则（%）', v: pct(s.a2.rule.rate) }, { l: '字段（个）', v: s.a2.ai.total == null ? '—' : sep(s.a2.ai.total) }] },
        { k: '风险提示次数', v: sep(risk), col: true, sub: '车牌不符 ' + nz(s.a1.mismatch) + '　审批 ' + nz(s.l4.flagged), subs: [{ l: '车牌不符（次）', v: sep(nz(s.a1.mismatch)) }, { l: '审批（次）', v: sep(nz(s.l4.flagged)) }] },
        { k: '预判命中率（%）', v: pct(s.b1.hitRate), sub: '已到期 ' + nz(s.b1.due) + ' / 共 ' + nz(s.b1.predictions), subs: [{ l: '已到期（条）', v: sep(nz(s.b1.due)) }, { l: '共（条）', v: sep(nz(s.b1.predictions)) }] }
      ];
      const rows = Object.keys(s.byAction || {}).map(k => ({ k: NAMES[k] || k, n: sep(s.byAction[k].calls), nraw: s.byAction[k].calls,
        ok: s.byAction[k].calls ? String(Math.round(s.byAction[k].ok / s.byAction[k].calls * 100)) : '—' })).sort((a, b) => b.nraw - a.nraw);
      if (s.a1.checked > 0) rows.push({ k: '车牌核对（车次）', n: sep(s.a1.checked), ok: '一致 ' + sep(s.a1.match) + '　待人工 ' + sep(s.a1.manual), subs: [{ l: '一致', v: sep(s.a1.match) }, { l: '待人工', v: sep(s.a1.manual) }] });
      if (s.a2.shadowed > 0) rows.push({ k: 'AI 校对（张）', n: sep(s.a2.shadowed), ok: '有分歧 ' + sep(s.a2.flagged), subs: [{ l: '有分歧', v: sep(s.a2.flagged) }] });
      if (s.b2.matched) rows.push({ k: '参考报价偏差', n: sep(s.b2.matched), ok: '平均 ' + s.b2.meanAbsDev + ' 元/吨', subs: [{ l: '平均（元/吨）', v: String(s.b2.meanAbsDev) }] });
      const metrics = Object.keys(s.metrics || {}).map(k => s.metrics[k]);
      this.setData({ loading: false, kpi, rows, metrics, cfg: cfg || null, roles: this.fmtRoles(s.roles), costV: costView(s.cost) });
      this.setData({ chip: s.chip ? [{ l: '深一层（次）', v: sep(s.chip.deep) }, { l: '换对象（次）', v: sep(s.chip.swap) }, { l: '去办（次）', v: sep(s.chip.go) }] : null });   // 问629⑤：追问胶囊点击，只运维
      this.setData({ gv: this.fmtGv(s.guide) });   // 问205-48 L247：守则版本
      this._usage = s.usage || null; try { this.setData({ uview: require('./x088_usage.js').view(this._usage, this.data.umode || 'role') }); } catch (e) {}   // 问088 L371
      this.setRun(s.run);
      if (this.data.admin) this.loadExam();
    }).catch(err => {
      console.error('AI 统计读取失败', err);
      this.setData({ loading: false, error: eidNew() });
    });
  },

  // ---- 守则版本灰度与回滚（问205-48 L247）：版本、比例、命中、错误率都由服务端 aiStats.guide 给；扩大和回滚只运维，走 setAiConfig.guideOp ----
  fmtGv(g) {
    if (!g || !g.online) return null;
    const back = g.gray ? g.online : (g.prev || 0);
    return { online: g.online, gray: g.gray || 0, pct: g.pct, hit: g.hit, errRate: g.errRate == null ? '—' : g.errRate.toFixed(1), next: g.next || 0, canRollback: !!g.canRollback,
      rolledText: (g.rolled || []).slice(-3).map(v => 'v' + v).join('、'), now: g.gray || g.online, backTo: back };
  },
  gvOp(op) {
    if (this.data.gvBusy || !this.data.admin) return Promise.resolve();
    this.setData({ gvBusy: true });
    return askFull('setAiConfig', { guideOp: { op } }).then(r => {
      this.setData({ gvBusy: false, gvOpen: false });
      if (!r || !r.ok) { wx.showToast({ title: (r && r.msg) || '没成功，请重试', icon: 'none' }); return; }
      return this.load(true);
    }).catch(() => { this.setData({ gvBusy: false }); wx.showToast({ title: '没成功，请重试', icon: 'none' }); });
  },
  gvExpand() { return this.gvOp('expand'); },
  gvRollOpen() { if (this.data.admin && this.data.gv) this.setData({ gvOpen: true }); },
  gvRollClose() { this.setData({ gvOpen: false }); },
  gvRollDo() { return this.gvOp('rollback'); },

  // ---- 运行状态（E18，设计 2026-10-10 A1–A4/B1–B4）：每项功能一行，状态词、原因码、最后成功时间都由服务端 aiRunStatus 给 ----
  setRun(d) {
    const list = d && Array.isArray(d.rows) ? d.rows : null;
    if (!list) { this.setData({ runRows: [], runAct: false }); return; }
    const act = !!d.canAct && this.data.admin;   // 处理键以服务端为准：领导读得到状态、没有键
    this.setData({ runAct: act, runRows: list.map(r => this.fmtRun(r, act)) });
  },
  fmtRun(r, act) {
    const M = { budget: ['预算用完', 'am', '岗位额度已满', '调额度 ›'], off: ['总开关已关', 'gr', '运维手动关闭', '去开启 ›'],
      sourceUnknown: ['来源不认', 'am', '定时器来源未登记', '查看 ›'], factMissing: ['事实源缺', 'am', '库存快照缺少今日', '查看 ›'],
      timeout: ['超时', 'am', '模型 30 秒无回应', '重试 ›'], notifyFail: ['通知失败', 'am', '订阅消息被拒', '查看 ›'] };
    const m = M[r.code];
    const ok = r.lastOk ? new Date(Number(r.lastOk) + 8 * 3600000).toISOString() : '';
    const last = ok ? ok.slice(5, 10) + ' ' + ok.slice(11, 16) : '—';
    const cells = m ? [{ l: '原因', v: m[2] }, { l: '最后成功', v: last }] : [{ l: '最后成功', v: last }];
    if (m && r.code === 'timeout' && r.fails > 0) cells.push({ l: '已连续失败', v: r.fails + '次', sheet: true });
    return { key: r.key, name: r.name, code: r.code || '', sw: r.sw || '', stateText: m ? m[0] : '正常', cls: m ? m[1] : 'ok', reason: m ? m[2] : '',
      act: m && act ? m[3] : '', cells: cells.filter(c => !c.sheet), sheetCells: cells };
  },
  onRunAct(e) {
    if (!this.data.runAct) return;   // 领导只读
    const r = this.data.runRows[e.currentTarget.dataset.i];
    if (!r || !r.act) return;
    if (r.code === 'budget') {
      const rs = this.data.roles, x = rs.find(q => q.full) || rs[0];
      if (x) this.openQuota({ currentTarget: { dataset: { i: rs.indexOf(x) } } });
      return;
    }
    if (r.code === 'off') { this.toggle({ currentTarget: { dataset: { f: r.sw || 'enabled' } }, detail: { value: true } }); return; }
    this.setData({ rsOpen: true, rsRow: Object.assign({}, r, { cells: r.sheetCells }), rsBtns: r.code === 'timeout' ? ['ping'] : [] });   // 2026-10-10 审核：事实源缺半屏不加「立即生成今日批量」（定稿无此键）
  },
  closeRun() { this.setData({ rsOpen: false }); },

  // ---- 模型考试（Q10，只运维）：服务端 examStatus／examStart／examStep；页面开着就一批一批续，离开页面由定时触发器接着考 ----
  loadExam() {
    return askFull('examStatus', {}).then(r => {
      if (!r || !r.ok || !r.data) { this.setData({ exam: null, exInfo: null }); return; }
      this.setData({ exam: this.fmtExam(r.data), exInfo: r.data }, () => this.examSheet());
      if (r.data.running) this.examLoop();
    }).catch(() => { /* 读不到就不显示，下拉再试 */ });
  },
  fmtExam(st) {
    const wan = n => (Number(n || 0) / 10000).toFixed(3);
    const md = t => (t ? new Date(Number(t) + 8 * 3600000).toISOString().slice(5, 10) : '');
    const run = st.running, last = st.last;
    if (run) {
      return { tag: '考试中', cls: 'am', go: '', cells: [{ l: '题集', v: run.split }, { l: '已考', v: run.done + ' / ' + run.total }, { l: '已过', v: String(run.passed) }], barW: run.total ? Math.min(100, Math.round(run.done / run.total * 100)) : 0, runId: run.runId, running: true };
    }
    if (!last) return { tag: '', cls: 'gr', go: '考一次 ›', cells: [{ l: '题集', v: '—' }, { l: '通过', v: '—' }, { l: '用量', v: '—' }], runId: '', running: false };
    // 2026-10-17 审核：状态词只用定稿预览 A1／A3／A4 的「上次 MM-DD」「考试中」「刚考完」；停考（到上限）按考完显示
    const fresh = Date.now() - Number(last.updatedAt || 0) < 30 * 60000;
    const tag = fresh ? '刚考完' : '上次 ' + md(last.createdAt);
    const cls = fresh ? 'ok' : 'gr';
    const go = last.wrong > 0 && fresh ? '错题 ' + last.wrong + ' ›' : '考一次 ›';
    return { tag, cls, go, goWrong: last.wrong > 0 && fresh, runId: last.runId,
      cells: [{ l: '题集', v: last.split }, { l: '通过', v: last.passed + ' / ' + last.done }, { l: '用量', v: wan(last.tokens) + ' 万 token' }], running: false };
  },
  onExamGo() {
    const e = this.data.exam;
    if (!e || e.running) return;
    if (e.goWrong) { this.openWrong(e.runId); return; }
    this.examSheet();
    this.setData({ exOpen: true });
  },
  openWrong(runId) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(runId || ''))) return;
    require('../../utils/go.js').go('navigateTo', '/pages/aiexam/wrong?runId=' + runId, { what: '错题' });
  },
  closeExam() { if (!this.data.exBusy) this.setData({ exOpen: false }); },
  pickExam(e) { const s = e.currentTarget.dataset.s; if (s === 'dev' || s === 'heldout' || s === 'heldout2') this.setData({ exPick: s }, () => this.examSheet()); },
  examSheet() {
    const st = this.data.exInfo, s = st && st.splits && st.splits[this.data.exPick];
    this.setData({ exSheet: s ? { total: String(s.total), est: '约 ' + (s.est / 10000).toFixed(3) + ' 万 token', last: s.last ? s.last.passed + ' / ' + s.last.done : '—' } : { total: '—', est: '—', last: '—' } });
  },
  startExam() {
    if (this.data.exBusy) return;
    this.setData({ exBusy: true });
    askFull('examStart', { split: this.data.exPick }).then(r => {
      this.setData({ exBusy: false });
      if (!r || !r.ok) { modal({ title: '没开考', content: (r && r.msg) || '请稍后再试', showCancel: false }); this.loadExam(); return; }
      this.setData({ exOpen: false });
      return this.loadExam();
    }).catch(() => { this.setData({ exBusy: false }); modal({ title: '没开考', content: '请稍后再试', showCancel: false }); });
  },
  // 页面开着：一批考完立刻续下一批；别人（定时触发器）正在考这一批就等几秒；页面离开就停（后面交给定时触发器）
  examLoop() {
    if (this._exLoop) return;
    this._exLoop = true;
    const tick = () => {
      const e = this.data.exam;
      if (this._exGone || !e || !e.running || !e.runId) { this._exLoop = false; return; }
      askFull('examStep', { runId: e.runId }).then(r => {
        if (this._exGone) { this._exLoop = false; return; }
        if (!r || !r.ok || !r.data) { this._exLoop = false; return; }
        if (r.data.status !== 'running') { this._exLoop = false; this.loadExam(); return; }
        this.setData({ exam: this.fmtExam({ running: r.data, last: this.data.exInfo && this.data.exInfo.last }) });
        setTimeout(tick, r.data.busy ? 4000 : 0);
      }).catch(() => { this._exLoop = false; });
    };
    tick();
  },
  onHide() { this._exGone = true; },
  onShow() { if (this._exGone) { this._exGone = false; if (this.data.admin && this.data.allowed) this.loadExam(); } },
  onUnload() { this._exGone = true; },

  // ---- 岗位额度 ----
  fmtRoles(list) {
    const wan = n => (Number(n || 0) / 10000);
    return (list || []).map(r => {
      const lim = r.limit, used = r.used || { calls: 0, tokens: 0 };
      const pct = lim ? Math.max(lim.calls ? used.calls / lim.calls : 0, lim.tokens ? used.tokens / lim.tokens : 0) : 0;
      // 版面（设计 2026-09-18）：总额和已用合成分数，一眼看到用了多少、总共多少；
      // 「今日已用」四个字删掉——卡标题已经是「岗位额度」，每行再写一遍是废话
      return {
        role: r.role, name: r.name, limit: lim,
        limitText: lim ? (used.calls + '/' + lim.calls + ' 次') : '—',
        usedText: lim ? (Number(wan(used.tokens)).toFixed(3) + '/' + Number(wan(lim.tokens)).toFixed(3) + ' 万 token') : '',
        pctText: lim ? (Math.round(pct * 100) + '%') : '',
        usedCalls: sep(used.calls), limCalls: lim ? sep(lim.calls) : '', usedTok: Number(wan(used.tokens)).toFixed(3), limTok: lim ? Number(wan(lim.tokens)).toFixed(3) : '', barW: Math.min(100, Math.round(pct * 100)),
        denied: sep(Number(r.denied) || 0), degraded: Number(r.degraded) || 0, nowText: r.limitNow ? (r.limitNow.calls + ' 次，' + (Number(r.limitNow.tokens) / 10000) + ' 万 token') : '',   // 问088 L311
        warn: !!lim && pct >= 0.8 && pct < 1,
        full: !!lim && pct >= 1
      };
    });
  },
  openQuota(e) {
    if (!this.data.admin) return;   // 领导只读
    const r = this.data.roles[e.currentTarget.dataset.i];
    if (!r) return;
    this.setData({ qOpen: true, qRole: r.role, qName: r.name, qDirty: false, qDeg: r.degraded > 0 ? { n: r.degraded, now: r.nowText } : null,
      qCalls: r.limit ? String(r.limit.calls) : '', qTokens: r.limit ? String(Number(r.limit.tokens) / 10000) : '' });
  },
  closeQuota() {
    if (this.data.qSaving) return;
    if (!this.data.qDirty) { this.setData({ qOpen: false }); return; }
    // 2026-09-20：和 components/sheet 的「不保存就关掉？」是**同一件事的两处** ——
    // 点下去就丢他填的东西。两处口径统一：同一句提示、同一组按钮词、同样标红（走 danger）。
    // 一处标红一处不标，就是今天骂了一整天的「同一件事两个样」。
    modal({ title: '不保存就关掉？', content: '这里填的内容不会保存。',
      confirmText: '关掉', cancelText: '继续填', danger: true,
      success: m => { if (m.confirm) this.setData({ qOpen: false, qDirty: false }); } });
  },
  // 问088 L311：恢复原额度（当天不再降档）
  sfRestore() {
    if (this.data.qSaving || !this.data.admin) return;
    const role = this.data.qRole;
    this.setData({ qSaving: true });
    askFull('setAiConfig', { degradeRestore: role }).then(r => {
      this.setData({ qSaving: false });
      if (!r || !r.ok) { modal({ title: '没恢复成功', content: (r && r.msg) || '请稍后再试', showCancel: false }); return; }
      this.setData({ qOpen: false, qDirty: false });
      this.okSign('已恢复');
      this.load();
    }).catch(() => { this.setData({ qSaving: false }); modal({ title: '没恢复成功', content: '请稍后再试', showCancel: false }); });
  },
  qToggleFree(e) { this.setData({ qFree: !!e.detail.value, qDirty: true }); },
  qInCalls(e) { this.setData({ qCalls: e.detail.value, qDirty: true }); },
  qInTokens(e) { this.setData({ qTokens: e.detail.value, qDirty: true }); },
  saveQuota() {
    if (this.data.qSaving) return;
    const role = this.data.qRole;
    // 不限 = 给一个大到用不完的数（服务端上限 2000 次 / 500 万 token）
    const calls = Math.round(Number(this.data.qCalls));
    const tok = Math.round(Number(this.data.qTokens) * 10000);
    if (!(calls > 0) || !(tok > 0)) {
      modal({ title: '填个数', content: '每天次数和 token 都要填（「不限」这一档已经取消，无限额度拦不住失控调用）。', showCancel: false });
      return;
    }
    this.setData({ qSaving: true });
    const roleLimits = {}; roleLimits[role] = { calls: calls, tokens: tok };
    askFull('setAiConfig', { roleLimits: roleLimits }).then(r => {
      this.setData({ qSaving: false });
      if (!r || !r.ok) { modal({ title: '没保存成功', content: (r && r.msg) || '请稍后再试', showCancel: false }); return; }
      this.setData({ qOpen: false, qDirty: false });
      this.okSign('已保存');
      this.load();
    }).catch(() => { this.setData({ qSaving: false }); modal({ title: '没保存成功', content: '请稍后再试', showCancel: false }); });
  },
  okSign(text) { const c = this.selectComponent('#ok'); if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' }); },
  noop() {},

  // ---- 运维 ----
  toggle(e) {
    const f = e.currentTarget.dataset.f;
    const v = !!e.detail.value;
    askFull('setAiConfig', { [f]: v }).then(r => {
      if (!r.ok) { wx.showToast({ title: '没改成功', icon: 'none' }); }
      this.load(true);   // 开关翻了：统计、开关、运行状态一起重读
    });
  },
  runOp(e) {
    const op = e.currentTarget.dataset.op;
    if (!this.data.admin || this.data.busy) return;
    this.setData({ busy: op });
    askFull(op, {}).then(r => {
      this.setData({ busy: '' });
      const msg = r.ok ? (op === 'ping' ? '模型可用：' + (r.data.model ? r.data.model.model : '') : '今日批量已生成') : '没成功，请稍后重试';
      modal({ title: op === 'ping' ? 'AI 自检' : '每日批量', content: msg, showCancel: false });
      if (r.ok) { this.setData({ rsOpen: false }); this.load(true); }
    });
  }
});

// 2026-10-19 问088 L167 token 成本日表：吨／万元类 3 位，元 2 位加千分位；服务端已按日汇总，这里只排版
function costView(c) {
  if (!c || !c.day) return null;
  const w3 = n => Number(n || 0).toFixed(3);
  const y2 = n => Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');
  const vs = c.vsPrev === null || c.vsPrev === undefined ? '—' : (c.vsPrev > 0 ? '+' : '') + c.vsPrev;
  const rows = a => (a || []).map(x => ({ k: x.name, t: w3(x.tokenWan), c: y2(x.cost), ab: !!x.abnormal }));
  return { day: String(c.day).slice(5), cells: [{ l: '今日 token（万）', v: w3(c.tokenWan) }, { l: '今日成本（元）', v: y2(c.cost) }, { l: '较昨日（%）', v: vs }], byAction: rows(c.byAction), byRole: rows(c.byRole).concat([{ k: '合计', t: w3(c.total && c.total.tokenWan), c: y2(c.total && c.total.cost), sum: true }]) };
}
if (typeof module !== 'undefined') module.exports.costView = costView;
