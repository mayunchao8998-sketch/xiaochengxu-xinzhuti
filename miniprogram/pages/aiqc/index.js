// 问088 L245／L266／L267 AI 质检（只运维）：预演｜分诊｜采纳 三个页签；数据全由云函数 ai 的 qc* 动作给，页面只排版
const { ask } = require('../../utils/ai.js');
const { getRole } = require('../../utils/role.js');
const ROLES = [{ k: 'sales', n: '业务经理' }, { k: 'purchase', n: '物采' }, { k: 'keeper', n: '库管' }, { k: 'guest', n: '客户' }];
const ST = { 通过: 'ok', 成功: 'ok', 拒绝: 'am' };
const QUEUES = ['意图分类', '取数', '表述'];

function viewRehearse(d) {
  if (!d || !Array.isArray(d.steps)) return null;
  return { cells: [{ l: '步数（步）', v: String(d.count) }, { l: '耗时（秒）', v: Number(d.sec).toFixed(1) }], steps: d.steps.map((x, i) => ({ i: i + 1, n: String(x.n), st: String(x.st), cls: ST[x.st] || 'ok' })) };
}
function viewTriage(d, f) {
  if (!d || !Array.isArray(d.rows)) return null;
  const rows = d.rows.map(r => ({ id: r.id, q: r.q || '（无文字）', tag: r.tag || r.guess })).filter(r => !f || r.tag === f);
  const cnt = d.cnt || {};
  return { rows, chips: [{ k: '', n: '全部 ' + (d.total || 0) }].concat(QUEUES.map(k => ({ k, n: k + ' ' + (cnt[k] || 0) }))), cells: [{ l: '已分诊（条）', v: String(d.done || 0) }, { l: '待分诊（条）', v: String(d.todo || 0) }] };
}
// 问089-5-07 缺口：数格三个＋四列表（问句、岗位、次数、末次）；「草稿」只看已起草的行
function viewGap(d, k) {
  if (!d || !Array.isArray(d.rows)) return null;
  const rows = d.rows.filter(r => k !== 'draft' || r.draft);
  return { cells: [{ l: '缺口（条）', v: String(d.cnt || 0) }, { l: '近 7 日新增（条）', v: String(d.new7 || 0) }, { l: '已起草（条）', v: String(d.drafted || 0) }], rows };
}
function viewAdopt(d) {
  return ((d && d.rows) || []).map(r => ({ role: r.role, give: r.give, adopt: r.adopt, rewrite: r.rewrite, abandon: r.abandon }));
}

Page({
  data: { allowed: false, lite: false, tab: 'rehearse', roleK: 'sales', roles: ROLES, q: '', busy: false, err: '', res: null,
    tri: null, triF: '', triBusy: false, kind: 'draft', ad: [], adSel: -1, adCells: [], gapK: 'gap', gp: null, gpSel: -1, gpCells: [], gpDr: [] },
  onLoad() {
    if (getRole() !== 'admin') { wx.showToast({ title: '仅运维可看', icon: 'none' }); wx.navigateBack({ fail: () => require('../../utils/go.js').goHome() }); return; }
    this.setData({ allowed: true, lite: require('../../utils/lite.js').lite() });
  },
  pickTab(e) {
    const tab = e.currentTarget.dataset.t;
    this.setData({ tab, err: '' });
    if (tab === 'triage' && !this.data.tri) this.loadTri();
    if (tab === 'adopt') this.loadAdopt();
    if (tab === 'gap') this.loadGap();
  },
  pickRole(e) { this.setData({ roleK: e.currentTarget.dataset.k, res: null }); },
  onQ(e) { this.setData({ q: e.detail.value }); },
  run() {
    const q = String(this.data.q || '').trim();
    if (this.data.busy || !q) return;
    this.setData({ busy: true, err: '' });
    ask('qcRehearse', { role: this.data.roleK, q }).then(d => this.setData({ busy: false, res: viewRehearse(d) })).catch(e => this.setData({ busy: false, err: '没取到数据，请稍后重试' }));
  },
  loadTri() { return ask('qcTriage', {}).then(d => this.setData({ tri: viewTriage(d, this.data.triF), triRaw: d })).catch(e => this.setData({ err: '没取到数据，请稍后重试' })); },
  retry() {
    this.setData({ err: '' });
    const t = this.data.tab;
    if (t === 'triage') this.loadTri(); else if (t === 'adopt') this.loadAdopt(); else if (t === 'gap') this.loadGap(); else this.run();
  },
  pickF(e) { const f = e.currentTarget.dataset.k; this.setData({ triF: f, tri: viewTriage(this.data.triRaw, f) }); },
  runTri() {
    if (this.data.triBusy) return;
    this.setData({ triBusy: true });
    ask('qcTriageRun', {}).then(d => this.setData({ triBusy: false, triRaw: d, tri: viewTriage(d, this.data.triF) })).catch(e => this.setData({ triBusy: false, err: '没取到数据，请稍后重试' }));
  },
  loadGap() { return ask('qcGap', {}).then(d => this.setData({ gpRaw: d, gp: viewGap(d, this.data.gapK), gpSel: -1, gpCells: [] })).catch(e => this.setData({ err: '没取到数据，请稍后重试' })); },
  pickGapK(e) { const k = e.currentTarget.dataset.k; this.setData({ gapK: k, gp: viewGap(this.data.gpRaw, k), gpSel: -1, gpCells: [] }); },
  pickGp(e) {
    const i = Number(e.currentTarget.dataset.i), r = this.data.gp && this.data.gp.rows[i];
    if (!r) return;
    this.setData({ gpSel: i, gpCells: [{ l: '草稿名', v: r.draft ? r.draft.name : '—' }, { l: '最接近的指标', v: r.draft && r.draft.near ? r.draft.near : '—' }] });
  },
  pickKind(e) { this.setData({ kind: e.currentTarget.dataset.k, adSel: -1 }, () => this.loadAdopt()); },
  loadAdopt() { return ask('qcAdopt', { kind: this.data.kind }).then(d => this.setData({ ad: viewAdopt(d), adSel: -1, adCells: [] })).catch(e => this.setData({ err: '没取到数据，请稍后重试' })); },
  pickAd(e) {
    const i = Number(e.currentTarget.dataset.i), r = this.data.ad[i];
    if (!r) return;
    this.setData({ adSel: i, adCells: [{ l: '给出（条）', v: String(r.give) }, { l: '采纳（条）', v: String(r.adopt) }, { l: '改写（条）', v: String(r.rewrite) }, { l: '放弃（条）', v: String(r.abandon) }] });
  },
});
if (typeof module !== 'undefined') Object.assign(module.exports, { viewRehearse, viewTriage, viewAdopt, viewGap });
