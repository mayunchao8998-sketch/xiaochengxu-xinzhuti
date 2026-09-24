// AI 使用统计（领导、运维）：调用次数、识别准确率、风险提示、预判命中率，口径由云函数写死返回。
// 运维另有三个开关（AI 总开关、客户侧开关、每人每日上限）和两个手动操作（自检、立即生成今日批量）。
const { ask, askFull, config } = require('../../utils/ai.js');
const { getRole } = require('../../utils/role.js');
const _api = require('../../utils/api.js');   // 走查 E7
const modal = _api.modal || (o => wx.showModal(o));   // 演练的桩里没有 modal 时退回系统弹窗

const NAMES = { plateCheck: '车牌核对', docShadow: 'AI 校对', sheetKind: '智能导表', specNorm: '需求理解', approveRisk: '审批风险提示',
  assistant: 'AI 助手', daily: '每日批量', ping: '自检', runDaily: '手动批量' };
const d14 = () => { const t = new Date(Date.now() + 8 * 3600000 - 13 * 86400000); return t.toISOString().slice(0, 10); };
const pct = v => (v === null || v === undefined ? '—' : (Math.round(v * 10) / 10) + '%');

Page({
  data: { gx: 0, gy: 0, loading: true, error: '', win: '14', admin: false, kpi: [], rows: [], metrics: [], cfg: null, busy: '',
    auWho: '', auKw: '', auBusy: false, auErr: '', auRows: [], auDone: false,   // 2026-09-23 待办 4.8
    // 岗位额度（2026-09-18）：roles 由服务端 aiStats 给，运维可改、领导只读
    roles: [], qOpen: false, qRole: '', qName: '', qFree: false, qCalls: '', qTokens: '', qSaving: false, qDirty: false },

  // ── 2026-09-23 待办 4.8（L2）AI 查询审计：谁、什么岗、能看的范围、调了什么、查的是谁（参数）。运维和公司领导能查 ──
  onAuWho(e) { this.setData({ auWho: e.detail.value }); },
  onAuKw(e) { this.setData({ auKw: e.detail.value }); },
  runAudit() {
    if (this.data.auBusy) return;
    this.setData({ auBusy: true, auErr: '' });
    const to = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    const from = new Date(Date.now() + 8 * 3600000 - 6 * 86400000).toISOString().slice(0, 10);   // 近 7 天
    ask('aiAudit', { from: from, to: to, who: this.data.auWho, kw: this.data.auKw }).then(d => {
      const rows = ((d && d.rows) || []).map(x => ({ t: String(x.day || ''), who: (x.user || '—') + ' · ' + (x.role || ''), scope: x.dataScope || '',
        tools: (x.tools || []).join('、') || '只聊天', args: (x.args || []).map(a => Object.keys(a || {}).map(k => k + '=' + a[k]).join(' ')).filter(Boolean).join('；'), q: x.q || '' }));
      this.setData({ auBusy: false, auRows: rows, auDone: true });
    }).catch(err => this.setData({ auBusy: false, auErr: String((err && err.message) || err) }));
  },
  onLoad() {
    const r = getRole();
    if (r !== 'boss' && r !== 'admin') {
      wx.showToast({ title: '仅领导和运维可看', icon: 'none' });
      wx.navigateBack({ fail: () => require('../../utils/go.js').goHome() });   // 2026-09-24 C13-3：回不去按岗位回第一个页签，不写死看板（客户、闻喜库没有看板）
      return;
    }
    this.setData({ admin: r === 'admin' });
    this.load();
  },
  onPullDownRefresh() { this.load().then(() => wx.stopPullDownRefresh()); },
  pickWin(e) { this.setData({ win: e.currentTarget.dataset.w }, () => this.load()); },

  load() {
    this.setData({ loading: true, error: '' });
    const from = this.data.win === '14' ? d14() : '0000-00-00';
    return Promise.all([ask('aiStats', { from }), this.data.admin ? config(true) : Promise.resolve(null)]).then(([s, cfg]) => {
      if (!s) { this.setData({ loading: false, error: 'AI 统计暂时读不到，稍后下拉重试' }); return; }
      // 顶层字段缺一个就抛错被吞、永远转圈（走查）：一律给默认值
      const z = { a1: {}, a2: { ai: {}, rule: {} }, b1: {}, b2: {}, l4: {} };
      ['a1', 'a2', 'b1', 'b2', 'l4'].forEach(k => { if (s[k]) z[k] = Object.assign(z[k], s[k]); });
      if (!z.a2.ai) z.a2.ai = {}; if (!z.a2.rule) z.a2.rule = {};
      s = Object.assign({}, s, z);
      const calls = Object.values(s.byAction || {}).reduce((a, x) => a + x.calls, 0);
      const risk = (s.a1.mismatch || 0) + (s.a1.qaFlags || 0) + (s.l4.flagged || 0);
      const kpi = [
        { k: '调用次数', v: calls, sub: '成功 ' + Object.values(s.byAction || {}).reduce((a, x) => a + x.ok, 0) },
        { k: '识别准确率', v: pct(s.a2.ai.rate), sub: '规则 ' + pct(s.a2.rule.rate) + ' · ' + s.a2.ai.total + ' 个字段' },
        { k: '风险提示次数', v: risk, sub: '车牌不符 ' + s.a1.mismatch + ' · 审批 ' + s.l4.flagged },
        { k: '预判命中率', v: pct(s.b1.hitRate), sub: '已到期 ' + s.b1.due + ' / 共 ' + s.b1.predictions }
      ];
      const rows = Object.keys(s.byAction || {}).map(k => ({ k: NAMES[k] || k, n: s.byAction[k].calls,
        ok: s.byAction[k].calls ? Math.round(s.byAction[k].ok / s.byAction[k].calls * 100) + '%' : '—' })).sort((a, b) => b.n - a.n);
      rows.push({ k: '车牌核对（车次）', n: s.a1.checked, ok: '一致 ' + s.a1.match + ' · 待人工 ' + s.a1.manual });
      rows.push({ k: 'AI 校对（张）', n: s.a2.shadowed, ok: '有分歧 ' + s.a2.flagged });
      if (s.b2.matched) rows.push({ k: '参考报价偏差', n: s.b2.matched, ok: '平均 ' + s.b2.meanAbsDev + ' 元/吨' });
      const metrics = Object.keys(s.metrics || {}).map(k => s.metrics[k]);
      this.setData({ loading: false, kpi, rows, metrics, cfg: cfg || null, roles: this.fmtRoles(s.roles) });
    }).catch(err => {
      console.error('AI 统计读取失败', err);
      this.setData({ loading: false, error: 'AI 统计暂时读不到，下拉刷新重试' });
    });
  },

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
        usedText: lim ? (wan(used.tokens).toFixed(1) + '/' + wan(lim.tokens) + ' 万 token') : '',
        pctText: lim ? (Math.round(pct * 100) + '%') : '',
        warn: !!lim && pct >= 0.8 && pct < 1,
        full: !!lim && pct >= 1
      };
    });
  },
  openQuota(e) {
    if (!this.data.admin) return;   // 领导只读
    const r = this.data.roles[e.currentTarget.dataset.i];
    if (!r) return;
    this.setData({ qOpen: true, qRole: r.role, qName: r.name, qDirty: false,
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
      config(true).then(c => this.setData({ cfg: c }));
    });
  },
  runOp(e) {
    const op = e.currentTarget.dataset.op;
    if (this.data.busy) return;
    this.setData({ busy: op });
    askFull(op, {}).then(r => {
      this.setData({ busy: '' });
      const msg = r.ok ? (op === 'ping' ? '模型可用：' + (r.data.model ? r.data.model.model : '') : '今日批量已生成') : ('没成功：' + (r.msg || '') + (r.detail ? '\n原因：' + r.detail : ''));
      modal({ title: op === 'ping' ? 'AI 自检' : '每日批量', content: msg, showCancel: false });
      if (r.ok && op === 'runDaily') this.load();
    });
  }
});
