// 2026-10-18 问085 AI 页第二批（定稿预览 第二三批预览.png 第一帧）：「我的」里「AI 记住的」列表，每条右侧 ✕ 删除。
// 列表与删除全在服务端（api qAiMem／delAiMem，只认本人），这里不判断、不改别人的。
// 2026-10-19 问088 L188～L196：分区页签（主流程／单位寄存货）、AI 记忆开关与「管理」（暂停／重置）、保留期、数格、按主题分组；带 t 参数进来是某主题的条目页（改／✕就地编辑）。
const { call, modal, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-10-24 F2-01：写动作走三态（编号防重、结果未明不叫没办成）
const { askFull } = require('../../utils/ai.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const TAG = { ask: '常问', do: '常办', watch: '关注', dflt: '默认' };
const IC = { ask: 'box', do: 'doc', watch: 'yen', dflt: 'truck' };   // 重做-23b：行首图标（常问＝箱、常办＝单、关注＝票、默认＝车）
const GATE = [{ k: 'sales', name: '业务经理' }, { k: 'purchase', name: '物采' }, { k: 'keeper', name: '库管' }, { k: 'boss', name: '领导' }];   // 问205-65：原「AI 记忆开关」页并入管理半屏，只运维可见（读写仍走 aiMemOp gateGet／gate，服务端只认运维）
const TOPICS = ['偏好', '客户', '提醒'];
function view(r) { return { id: r.id, tag: TAG[r.tag] || TAG.ask, ic: IC[r.tag] || IC.ask, text: r.text, topic: r.topic || '偏好', zone: r.zone || 'main', src: r.src || 'user', upd: r.upd || '', used: r.used || '', soon: !!r.soon, hot: r.hot || '' }; }
Page({
  data: { lite: false, loading: true, error: '', all: [], rows: [], view: [], topics: [], topic: '', pref: { on: false, paused: false, keepDays: 60 }, cap: 50, cleared: 0, total: 0, soonN: 0,
    isAdmin: false, gateItems: [], gateBusy: false, clrArm: false, swOn: false, listDim: false, paused: false, legacy: false, roleOk: true, sheet: false, dlg: false, editId: '', draft: '', busy: '' },
  onLoad(q) {
    try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {}
    try { const f = require('../../utils/mineTools.js').get(); this.setData({ isAdmin: !!(f && f.isAdmin) }); } catch (e) {}
    const t = q && q.t ? decodeURIComponent(q.t) : '';
    this.setData({ topic: TOPICS.indexOf(t) >= 0 ? t : '' });
    if (TOPICS.indexOf(t) >= 0) { try { wx.setNavigationBarTitle({ title: t }); } catch (e) {} }
  },
  onShow() { if (!this._shown) { this._shown = true; this.load(); return; } this.load(true); },   // 问194：再次显示静默刷新，不闪骨架
  retry() { this.load(); },
  load(quiet) {
    this.setData(quiet === true ? { error: '' } : { loading: true, error: '' });
    call('qAiMem', {}).then(d => {
      this.setData({ loading: false, all: ((d && d.rows) || []).map(view), pref: (d && d.pref) || this.data.pref, cap: (d && d.cap) || 50, cleared: (d && d.cleared) || 0, legacy: !!(d && d.legacy), roleOk: !d || d.roleOk !== false });
      this.recalc();
    }).catch(() => this.setData({ loading: false, error: '现在没能读到，稍后再试。', all: [], rows: [], view: [] }));
  },
  recalc() {
    const d = this.data, pref = d.pref;
    const inZone = d.all.filter(r => r.zone === 'main');   // 问1184-04：单位寄存货记忆区已去，只留主流程
    const names = TOPICS.map(n => ({ name: n, n: inZone.filter(r => r.topic === n).length })).filter(x => x.n > 0);
    const swOn = !d.legacy ? (pref.on && !pref.paused && d.roleOk) : true;
    const dim = !swOn;
    this.setData({ rows: inZone, topics: names, view: d.topic ? inZone.filter(r => r.topic === d.topic) : inZone, total: d.all.length, soonN: d.all.filter(r => r.soon).length, swOn, listDim: dim, paused: !!pref.paused });
  },
  openTopic(e) { const t = String(e.currentTarget.dataset.t || ''); if (!t) return; go('navigateTo', '/pages/aimem/index?t=' + encodeURIComponent(t), { what: '这一页' }); },
  // 偏好写服务端（api aiMemOp pref），成功后以服务端回的为准
  setPref(patch) {
    if (this.data.busy) return Promise.resolve();
    this.setData({ busy: 'pref' });
    return submitFlow('aiMemOp', { op: 'pref', patch }).then(d => { this.setData({ busy: '', pref: (d && d.pref) || this.data.pref }); this.recalc(); })
      .catch(err => { this.setData({ busy: '' }); alert('没存上', err); });
  },
  toggleMain() { if (this.data.legacy || !this.data.roleOk) return; const p = this.data.pref; this.setPref(p.on && !p.paused ? { on: false } : { on: true, paused: false }); },
  pickKeep(e) { const n = Number(e.currentTarget.dataset.d); if (n === this.data.pref.keepDays) return; this.setPref({ keepDays: n }).then(() => this.load()); },
  openManage() {
    this.setData({ sheet: true });
    if (!this.data.isAdmin) return;
    submitFlow('aiMemOp', { op: 'gateGet' }).then(d => this.paintGate(d && d.gate)).catch(() => this.setData({ gateItems: [] }));
  },
  paintGate(g) { this.setData({ gateItems: GATE.map(x => ({ k: x.k, name: x.name, on: !!(g && g[x.k]) })) }); },
  toggleGate(e) {
    const k = String(e.currentTarget.dataset.k || ''), cur = this.data.gateItems.filter(x => x.k === k)[0];
    if (!k || !cur || this.data.gateBusy) return;
    this.setData({ gateBusy: true });
    const patch = {}; patch[k] = !cur.on;
    submitFlow('aiMemOp', { op: 'gate', patch }).then(d => { this.setData({ gateBusy: false }); this.paintGate(d && d.gate); })
      .catch(err => { this.setData({ gateBusy: false }); alert('没存上', err); });
  },
  closeAll() { this.setData({ sheet: false, dlg: false }); },
  doPause() { this.setData({ sheet: false }); this.setPref({ paused: true }); },
  askReset() { this.setData({ sheet: false, dlg: true }); },
  doReset() {
    this.setData({ dlg: false });
    submitFlow('aiMemOp', { op: 'reset' }).then(() => this.setPref({ on: false })).then(() => { this.setData({ all: [], cleared: 0 }); this.recalc(); })
      .catch(err => alert('没重置', err));
  },
  startEdit(e) { this.setData({ editId: String(e.currentTarget.dataset.id || ''), draft: String(e.currentTarget.dataset.text || '') }); },
  onDraft(e) { this.setData({ draft: String((e.detail && e.detail.value) || '') }); },
  cancelEdit() { this.setData({ editId: '', draft: '' }); },
  saveEdit() {
    const id = this.data.editId, text = this.data.draft.trim(); if (!id || !text || this.data.busy) return;
    this.setData({ busy: id });
    askFull('memEdit', { id, text }).then(r => {
      if (r && r.ok) { this.setData({ busy: '', editId: '', draft: '' }); this.load(); return; }
      this.setData({ busy: '' }); modal({ title: '没改成', content: String((r && r.msg) || '稍后再试'), showCancel: false, confirmText: '知道了' });
    });
  },
  // 问088 L352：清空记忆——第一次点变红并倒数 3 秒，3 秒内再点一次才清；不弹窗。逐条走 delAiMem（只认本人）
  clearTap() { require.async('../aiask/hist/x088_hist.js').then(m => m.armTap(this, 'clrArm', () => this.clearDo())).catch(e => { console.error('[问1094] 加载清空记忆倒数模块失败', e); try { wx.showToast({ title: '没能清空，请重试', icon: 'none', duration: 2500 }); } catch (_) { /* 提示失败不挡主流程 */ } }); },   // 问1094-05：跨分包只许异步加载
  clearDo() {
    const ids = this.data.rows.map(r => r.id);
    let failed = 0;
    Promise.all(ids.map(id => submitFlow('delAiMem', { id: id }).catch(() => { failed++; return null; }))).then(() => {
      if (failed) { try { wx.showToast({ title: '没清掉，请重试', icon: 'none' }); } catch (e) { /* 提示失败不挡刷新 */ } }
      this.load(true);
    });
  },
  del(e) {
    const id = String(e.currentTarget.dataset.id || ''); if (!id || this.data.busy) return;
    this.setData({ busy: id });
    submitFlow('delAiMem', { id: id }).then(() => {
      this.setData({ busy: '', all: this.data.all.filter(r => r.id !== id) }); this.recalc();
    }).catch(err => {
      this.setData({ busy: '' });
      alert('没删成', err);
      this.load();
    });
  }
});
