// 2026-10-19 问088 CD 组（g1）：问 AI 页输入栏与额度（L322 剩余次数小标、L338 额度重置时刻、L323 限流与额度用完、
//  L324 @ 引用、L325 斜杠动作、L357 直查开关、L362 稿件药丸、L367 按住说话、L340 下一问）。
//  纯函数＋一组页面方法（mix 并进 Page），index.* 里只留挂钩。
const MIC = require('../../utils/micguard.js');   // 问871：麦克风授权闸
const RESET_TEXT = '明早 0:00';

// 额度用完：只说一句小程序里的话（问444：不说额度、上限、已用这类系统层的数）
function camView(used, cap) {
  const u = Number(used), c = Number(cap);
  if (!(c > 0) || !isFinite(u)) return null;
  return { tt: '今天的提问次数用完了，明天再问', cells: [] };
}
// 混元限流行（问385 N2）：一行「请求太多，30 秒后可重试」＋编号＋重试，不出标题和数格
function rateView(r) {
  if (!r || r.hyRate !== true) return null;
  return { line: '请求太多，30 秒后可重试' };
}
// 斜杠动作：按岗位；每项一句完整的话，点了等于自己发这句（权限、额度照常走服务端）
const ACT = {
  stock: { key: 'stock', label: '查库存', ask: '查一下库存', ic: 'box' },
  plan: { key: 'plan', label: '提计划', ask: '帮我提个计划', ic: 'doc' },
  bill: { key: 'bill', label: '待开票', ask: '有哪些待开票的', ic: 'yen' },
  exp: { key: 'exp', label: '导出', ask: '把上面的结果导出成表', ic: 'dl' },
  week: { key: 'week', label: '做周报', ask: '做本周周报', ic: 'bar' },
  appr: { key: 'appr', label: '看待批', ask: '有哪些待批的', ic: 'list' }
};
const ACTS_BY_ROLE = { boss: ['stock', 'week', 'exp', 'appr'], admin: ['stock', 'week', 'exp', 'appr'], sales: ['stock', 'plan', 'bill', 'exp'], keeper: ['stock', 'exp'], purchase: ['stock', 'exp'], guest: ['plan'] };
function slashActs(role) { return (ACTS_BY_ROLE[role] || ['stock']).map(k => ACT[k]); }

// 输入框里该弹什么：整段只有「/」弹动作；末尾「@」带最多 12 个非空白字符弹引用；其余不弹
function popOf(text) {
  const t = String(text || '');
  if (t === '/') return { kind: 'slash' };
  const m = /(?:^|\s)@([^\s@]{0,12})$/.exec(t);
  if (m) return { kind: 'ref', q: m[1] };
  return null;
}
const REF_TABS = [{ k: 'plan', t: '单号' }, { k: 'cust', t: '客户' }, { k: 'spec', t: '规格' }];
function refTabsOf(role) { return role === 'guest' ? REF_TABS.filter(x => x.k !== 'cust') : REF_TABS; }
function refFilter(list, q) { const s = String(q || ''); return (Array.isArray(list) ? list : []).filter(x => !s || String(x.label).indexOf(s) >= 0); }
// 选中后：把末尾的「@…」去掉，引用变成输入框里的芯片；发出时芯片文字排在问句前
function refPick(input, refs, label) {
  const rest = String(input || '').replace(/(^|\s)@[^\s@]{0,12}$/, '$1').replace(/\s+$/, '');
  const arr = (Array.isArray(refs) ? refs : []).filter(x => x !== label).concat([String(label)]).slice(-3);
  return { input: rest, refs: arr };
}
function compose(refs, text) { return (Array.isArray(refs) ? refs : []).concat([String(text || '').trim()]).filter(Boolean).join(' '); }

// 稿件药丸：本会话里生成的计划草稿
function draftList(msgs) {
  return (Array.isArray(msgs) ? msgs : []).filter(m => m && m.kind === 'draft' && m.draft).map(m => ({ id: m.id, name: '提货申请', who: String((m.draft && m.draft.customerName) || '').slice(0, 20), at: m.at || '' }));
}
function pillText(n) { return n > 0 ? '本会话已生成 ' + n + ' 份稿件' : ''; }
const p2 = n => (n < 10 ? '0' : '') + n;
function hm(ms) { const d = new Date(ms + 8 * 3600000); return p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); }
// 录音时长 0:04
function durText(sec) { const s = Math.max(0, Math.floor(Number(sec) || 0)); return Math.floor(s / 60) + ':' + p2(s % 60); }

// 下一问：用户连着不点就少出（连忽略 3 次后每 3 条出 1 次），点过一次重新计
function showNext(ign, n) { return ign < 3 || (Number(n) || 0) % 3 === 0; }

const methods = {
  // 输入变化：弹出 @／斜杠选择器
  cdInput(v) {
    const pp = popOf(v);
    if (!pp) { if (this.data.cdPop) this.setData({ cdPop: null }); return; }
    if (pp.kind === 'slash') { this.setData({ cdPop: { kind: 'slash', acts: slashActs(this._cdRole()) } }); return; }
    const tabs = refTabsOf(this._cdRole()), cur = this.data.cdPop && this.data.cdPop.kind === 'ref' ? this.data.cdPop.tab : tabs[0].k;
    this.setData({ cdPop: { kind: 'ref', tab: cur, tabs, q: pp.q, list: refFilter(this._cdRefs && this._cdRefs[cur], pp.q) } });
    this.cdLoadRef(cur);
  },
  _cdRole() { try { return require('../../utils/role.js').getRole(); } catch (e) { return ''; } },
  cdLoadRef(kind) {
    this._cdRefs = this._cdRefs || {};
    if (this._cdRefs[kind]) return;
    require('../../utils/ai.js').askFull('refList', { kind }).then(r => {
      this._cdRefs[kind] = r && r.ok && r.data && Array.isArray(r.data.list) ? r.data.list : [];
      const p = this.data.cdPop;
      if (p && p.kind === 'ref' && p.tab === kind) this.setData({ ['cdPop.list']: refFilter(this._cdRefs[kind], p.q) });
    }).catch(() => { this._cdRefs[kind] = []; });
  },
  cdTab(e) {
    const k = e.currentTarget.dataset.k, p = this.data.cdPop;
    if (!p || p.kind !== 'ref') return;
    this.setData({ cdPop: Object.assign({}, p, { tab: k, list: refFilter(this._cdRefs && this._cdRefs[k], p.q) }) });
    this.cdLoadRef(k);
  },
  cdPickRef(e) {
    const r = refPick(this.data.input, this.data.cdRefs, e.currentTarget.dataset.l);
    this.setData({ input: r.input, cdRefs: r.refs, cdPop: null });
  },
  cdDropRef(e) { this.setData({ cdRefs: (this.data.cdRefs || []).filter(x => x !== e.currentTarget.dataset.l) }); },
  cdPickAct(e) {
    const a = slashActs(this._cdRole()).find(x => x.key === e.currentTarget.dataset.k);
    this.setData({ cdPop: null, input: '' });
    if (a && !this.data.thinking && !this.data.typing && !this.data.usedUp) this.run({ question: a.ask }, a.ask);
  },
  cdToggleDirect() { this.setData({ cdDirect: !this.data.cdDirect }); },
  // 稿件药丸
  cdOpenDrafts() { const l = draftList(this.data.msgs); this.setData({ cdDl: l, cdDsheet: l.length > 0 }); },
  cdCloseDrafts() { this.setData({ cdDsheet: false }); },
  cdGoDraft(e) { const id = e.currentTarget.dataset.id; this.setData({ cdDsheet: false, scrollTo: id }); },
  // 按住说话：微信同声传译插件；松手即结束并发出，不做停顿自动识别
  cdVoiceMode() { this.setData({ cdVoice: !this.data.cdVoice, cdPop: null }); },
  cdVoiceStart() {
    if (this.data.thinking || this.data.typing || this.data.usedUp || this.data.down) return;
    if (this.data.cdRec || this._cdAuthing) return;
    this._cdDown = true; this._cdAuthing = true;
    MIC.ensure(() => {
      this._cdAuthing = false;
      if (this._cdDown && !this.data.cdRec) this.cdVoiceGo();
      else MIC.toast(MIC.HINT_HOLD);   // 问871：手指已抬起也要有交代
    });
    setTimeout(() => { this._cdAuthing = false; }, 1500);
  },
  cdVoiceGo() {
    let mgr;
    try { mgr = requirePlugin('WechatSI').getRecordRecognitionManager(); } catch (e) { wx.showToast({ title: '语音暂不可用', icon: 'none' }); return; }
    this._cdMgr = mgr; this._cdText = ''; this._cdT0 = Date.now();
    mgr.onRecognize = r => { this._cdText = String((r && r.result) || ''); };
    mgr.onStop = r => { const t = String((r && r.result) || this._cdText || '').trim(); this.cdVoiceDone(t); };
    mgr.onError = () => { this.cdVoiceDone(''); };
    try { mgr.start({ lang: 'zh_CN' }); } catch (e) { wx.showToast({ title: '语音暂不可用', icon: 'none' }); return; }
    this.setData({ cdRec: true, cdSec: durText(0) });
    clearInterval(this._cdTm);
    this._cdTm = setInterval(() => { this.setData({ cdSec: durText((Date.now() - this._cdT0) / 1000) }); }, 1000);
  },
  cdVoiceEnd() {
    this._cdDown = false;
    if (!this.data.cdRec) return;
    if (Date.now() - (this._cdT0 || 0) < 300) { this._cdShort = true; MIC.toast(MIC.HINT_HOLD); }   // 问871：轻点不到 300ms 不识别，提示按住说话
    try { this._cdMgr && this._cdMgr.stop(); } catch (e) { this.cdVoiceDone(''); } },
  cdVoiceDone(t) {
    clearInterval(this._cdTm); this._cdTm = 0;
    if (!this.data.cdRec) return;
    const short = this._cdShort; this._cdShort = false;
    this.setData({ cdRec: false, cdVoice: short ? this.data.cdVoice : false });   // 轻点取消：留在语音态，等用户再按住
    if (short) return;
    if (t) this.run({ question: t }, t);
    else MIC.toast('没听清，请再说一次');   // 问871：空结果以前静默收回
  }
};

// 并进 Page：只加不覆盖
function mix(base) {
  const out = Object.assign({}, methods, base), old = base.onInput;
  // 输入变化时顺带判断要不要弹 @／斜杠（页面原有的输入处理照旧先走）
  out.onInput = function (e) { if (old) old.apply(this, arguments); this.cdInput(e && e.detail ? e.detail.value : ''); };
  return out;
}

module.exports = { RESET_TEXT, camView, rateView, slashActs, popOf, refTabsOf, refFilter, refPick, compose, draftList, pillText, durText, showNext, hm, mix, methods };
