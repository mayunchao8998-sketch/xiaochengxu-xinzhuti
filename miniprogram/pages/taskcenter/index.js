// 2026-10-12 任务中心（用户令「任务中心，加。用 A 版」；定稿预览 25-任务中心-A「分组卡片流」）。
// 数据：qTaskIndex 一次取五组（mine / waiting / started / exception / completed），每组首批 50 条，余下按组游标续取。
// 只读：不新造办理逻辑，点卡 / 点按钮都走中央路由 route.open——详情页 / 办理页原有权限照旧；没有现成落点的类型落服务端给的父页（parent）。
// 卡面字段只用服务端给的；没给的格不显示，前端不编数。
const { call, dropCache } = require('../../utils/api.js');
const ROUTE = require('../../utils/route.js');
const lite = require('../../utils/lite.js').lite;
const { askFull } = require('../../utils/ai.js');   // 问088 L392/L393：我让 AI 盯的、AI 多步任务卡走 ai 云函数
const JOB = require('./taskjob.js');
const SR = Object.assign({ decorate: j => j }, require('./x088c_sr.js'));   // 问088补 L331 读屏
const { go } = require('../../utils/go.js');
const CURBOOK = require('../../utils/curbook.js');
// 问911 退回三：任务中心请求自己按所选账带 book（自营不带），curbook 的跟账名单里不再放任务索引
const withBk = d => CURBOOK.get() === 'self' ? d : Object.assign({}, d, { book: CURBOOK.get() });
const WATCH_ROLES = ['boss', 'admin', 'sales'];   // 问088 L392：两栏只给业务经理和领导（运维同领导）
const JOB_ROLES = ['boss', 'admin'];             // 问088 L393：AI 多步任务只有领导、运维有

const PAGE = '/pages/taskcenter/index';
const GROUPS = ['mine', 'waiting', 'started', 'exception', 'completed'];
const GROUPS_ = ['该我办', '等别人办', '已开始', '有异常', '已完成'], GHEAD_ = ['该我办的', '等别人办的', '我已开始的', '有异常', '已完成的'];   // 与 GROUPS 同序（组名是接口键，不是状态码表）
const GNAME = {}, GHEAD = {};
GROUPS.forEach((k, i) => { GNAME[k] = GROUPS_[i]; GHEAD[k] = GHEAD_[i]; });
const ROLE = require('../../utils/role.js').ROLE_NAME;   // 岗位名读全站唯一来源，不在页面里另写一张
const TASK_ROLES = ['boss', 'admin', 'keeper', 'sales', 'purchase', 'guest'];   // 与服务端 fieldreg REG.task 的 TASK_ROLES 同；名单外（含无入口的岗位）直进只给「无权限」
// 任务类型 → 路由 bizType（有详情落点的）；其余走服务端给的父页
const BIZ = { plan: 'plan', order: 'order', custstock: 'cs', request: 'request', unit_stock_jobs: 'us', unit_stock_fixes: 'usf', unit_stock_diffs: 'usd' };
// 类型 → [图标, 类型色, 没有 tag 时的类型名]；图标与类型色照定稿图 25-任务中心-A（truck=提货计划、pen=确认、scale=过磅、box=入库、doc=单据、check=审批、tag=其他）
const KIND = {
  plan: ['truck', 'plan', '提货计划'], order: ['scale', 'io', '出入库单'], custstock: ['doc', 'set', '客户存货'], request: ['check', 'app', '申请'],
  user: ['check', 'app', '注册审批'], loss_pending: ['check', 'app', '亏损单'], reqResults: ['check', 'app', '提交结果'], reqVerify: ['check', 'app', '结果核实'],
  unit_stock_jobs: ['box', 'set', '单位寄存货'], unit_stock_fixes: ['pen', 'set', '寄存更正'], unit_stock_diffs: ['scale', 'set', '寄存差异'],
  cust_stock_applies: ['doc', 'set', '存货申请'], diff_cases: ['scale', 'inv', '差异'], inbound_holds: ['box', 'inv', '入库待核'], aijobs: ['doc', 'set', '周报研判'], aiact: ['doc', 'set', 'AI 任务'], pendingReassign: ['pen', 'app', '待转派']
};
// 步骤条：只画代码里有明确环节顺序的三类；认不出的类型 / 状态不画条，不猜。
// 依据（miniprogram/utils/state12.js，前后端镜像）——每步的「下一环」(mk 第三参 / CS_NEXT) 逐个首尾相接：
//   提货计划 ofPlan L68-82：to_submit(L71 下一环领导审批) → pending_approval(L72 下一环库管导出) → keeper_export(L77 下一环出库) → approved(L77 已导出)，4 步。
//   出库单 ofOrder L42-64（tag 为出库单）：keeper_export(L55) → 现场核实(L61/L63) → keeper_confirm(L64) → settle_pending(L59) → completed(L54)，5 步。
//   入库单 / 直发单 ofOrder L48-52（tag 为入库单、直发单）：purchase_settle(L52) → completed(L51)，2 步。
//   客户存货 CS_NEXT L102-103、ofCustStock L106-116：pending_approval → keeper_export → 现场核实 → keeper_confirm → completed，5 步（applying 的下一环随方向变，不入条）。
// 申请、注册审批、提交结果、寄存货三类、差异、入库待核、待转派：state12 没有顺序表，不画条。
const SITE = 'wenxi_pending';   // 状态码字面，显示名「待现场核实」（state12 STATES）；仅作步骤条定位，该岗位无入口、服务端拒
const LADDERS = {
  plan: ['to_submit', 'pending_approval', 'keeper_export', 'approved'],
  out: ['keeper_export', SITE, 'keeper_confirm', 'settle_pending', 'completed'],
  inbound: ['purchase_settle', 'completed'],
  custstock: ['pending_approval', 'keeper_export', SITE, 'keeper_confirm', 'completed']
};
function ladderOf(r) {
  if (r.taskType === 'plan') return LADDERS.plan;
  if (r.taskType === 'custstock') return LADDERS.custstock;
  if (r.taskType === 'order') return r.tag === '出库单' ? LADDERS.out : (r.tag === '入库单' || r.tag === '直发单' ? LADDERS.inbound : null);
  return null;
}
function steps(r) {
  const L = ladderOf(r), k = L ? L.indexOf(r.status) + 1 : 0;
  if (!k) return [];
  return L.map((x, i) => i + 1 < k ? 'dn' : (i + 1 === k ? 'cu' : ''));
}
function waitOf(r) { const n = Number(r && r.waitH); return r && r.waitH !== '' && Number.isInteger(n) && n > 0 ? n : 0; }
function wan(f) { return (f < 0 ? '−' : '') + (Math.abs(f) / 1e6).toFixed(3); }
function cells(r) {
  const c = [];
  if (r.tons !== '' && r.tons !== null && r.tons !== undefined) c.push({ k: '吨数', v: Number(r.tons).toFixed(3), u: '吨' });
  if (r.trucks !== '' && r.trucks !== null && r.trucks !== undefined) c.push({ k: '车数', v: String(r.trucks), u: '' });
  if (Number.isSafeInteger(r.amtFen)) c.push({ k: '金额（万元）', v: wan(r.amtFen), u: '', am: r.amtFen < 0 });   // 问108-27：只两类领导和运维有这个字段
  if (Number.isSafeInteger(r.grossFen)) c.push({ k: '毛利（万元）', v: wan(r.grossFen), u: '', am: r.grossFen < 0 });
  if (r.day) c.push({ k: '日期', v: String(r.day).slice(-5), u: '' });
  if (waitOf(r)) c.push({ k: '已等待（小时）', v: String(waitOf(r)), u: '', am: true });   // 问088 L406-2：待你审批超时的多一格（琥珀数）
  return c.length >= 2 ? c : [];   // 数格至少两格才成行；单格不单独摆
}
// 2026-10-16 N01/N02：运维专属两类卡（定稿 N01b / N02b）——数格编在 spec 一个字段里「标签|值;标签|值」，前端拆开；字段表不加字段
const OPS = { ops_overdue: 1, inv_selfcheck: 1 };
function opsCells(spec) {
  return String(spec || '').split(';').filter(Boolean).map(x => {
    const i = x.indexOf('|'), k = x.slice(0, i), v = x.slice(i + 1), m = /^(\d\d-\d\d) (\d\d:\d\d)$/.exec(v);
    return { k: k, v: m ? m[1] : v, sub: m ? m[2] : '', cls: k === '已超' || (k === '差' && /^[-−]/.test(v)) ? 'ov' : '' };
  });
}
function view(r, group) {
  if (OPS[r.taskType]) {
    return { key: r.taskType + '|' + r.objectId, taskType: r.taskType, objectId: r.objectId, parent: r.parent || '', ops: r.status === 'amber' ? 'am' : 'rd',
      title: r.title || '', foot: r.party || '', time: r.day || '', opsCells: opsCells(r.spec), btn: r.nextLabel || '查看', group: group };
  }
  const k = KIND[r.taskType] || ['tag', 'quo', '任务'];
  const own = r.ownerRole ? (ROLE[r.ownerRole] || '') : '';
  const kind = r.taskType === 'order' && r.tag !== '出库单' ? 'box' : k[0];
  const o = {
    key: r.taskType + '|' + r.objectId, taskType: r.taskType, objectId: r.objectId, parent: r.parent || '',
    icon: kind, tone: k[1], type: r.tag || k[2],
    title: r.spec || r.title || r.statusLabel || '', party: [r.party, r.title && r.spec ? r.title : ''].filter(Boolean).join('　'),
    tons: r.tons === '' || r.tons === undefined || r.tons === null ? '' : Number(r.tons).toFixed(3),
    day: r.day ? String(r.day).slice(-5) : '', cells: cells(r), steps: steps(r),
    reason: r.reason || '', gap: r.gap === '' || r.gap === undefined || r.gap === null ? '' : Number(r.gap).toFixed(3),
    status: r.statusLabel || '', btn: r.nextLabel || '办理', owner: own, group: group,
    bk: require('../../utils/bookunits.js').SHORT[String(r.stockOwner || '')] || ''   // 问1123-11：账标（集采／本部，自营不带）
  };
  if (waitOf(r)) o.waitH = waitOf(r);   // 问088 L406-2：只有待你审批超时的卡带已等待小时数，其他卡键不变
  return o;
}
// 问285／问287-03：优先块——程序从「该我办」里挑当天最要紧 4 条，一句话＝客户＋类型＋状态；超时的排前、其余保持服务端顺序；字段只用现有列表行，不编数
function pickTop(list) {
  const rows = [];
  (list || []).forEach((it, i) => { if (!it.ops) rows.push({ i: i, it: it }); });
  const hot = rows.filter(x => x.it.waitH), rest = rows.filter(x => !x.it.waitH);
  return hot.concat(rest).slice(0, 4).map(x => {
    const it = x.it, who = String(it.party || '').split('　')[0], st = String(it.status || '').replace(/^待你/, '等你');
    const tail = it.type + (it.waitH ? '已等 ' + it.waitH + ' 小时' : st);   // 2026-10-31 问287-03：名称单独省略，类型＋「已等 N 小时」／状态保住不截
    return { i: x.i, icon: it.icon, day: it.day, name: who, bk: it.bk || '', tail: tail, type: it.type, st: st, waitH: it.waitH || '', text: who + tail + (it.bk ? it.bk : '') };   // 问1259-02：两层清单——粗标题＝客户，附注＝类型＋状态＋账标，已等小时进数格
  });
}

Page({
  data: { lite: false, ready: false, err: false, deny: false, cur: 'mine', top: [], tiles: [], head: '', list: [], bars: [], gstate: '', more: false,
    seg: false, tab: 'auto', job: null, jobOpen: false, wReady: false, wErr: false, wTiles: [], wOn: [], wOff: [] },

  onLoad(q) {
    const role = require('../../utils/role.js').getRole();
    this.setData({ lite: lite() });
    if (TASK_ROLES.indexOf(role) < 0) { this.setData({ deny: true, ready: true }); return; }   // 名单外岗位无此页（入口不出，直进也不给）
    const c = ROUTE.takeCtx(PAGE);
    if (c && c.filter && GROUPS.indexOf(c.filter.group) >= 0) this.setData({ cur: c.filter.group });
    else if (q && GROUPS.indexOf(q.g) >= 0) this.setData({ cur: q.g });
    this._rows = {}; this._cursor = {}; this._state = {}; this._count = {};
    this._role = role;
    this.setData({ seg: WATCH_ROLES.indexOf(role) >= 0 });
    this.reload();
  },
  onShow() {
    if (!this._left) return;
    this._left = false;
    this.refresh();
  },
  // 问092 d752：AI 任务卡、我让 AI 盯的两个次要请求挪出 onLoad／onShow（首屏只发 qTaskIndex 一次）：
  // 页面首次画完（onReady）取一次；回页不自动重取，下拉刷新时一并重取
  onReady() { this.loadJob(); },
  onPullDownRefresh() {
    dropCache(['qTaskIndex|']);
    this.loadJob(); if (this.data.tab === 'watch') this.loadWatch();
    this.refresh().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
  },
  onReachBottom() { this.loadMore(); },

  reload() { return this.refresh(true); },
  refresh(first) {
    if (this._busy) return Promise.resolve();
    this._busy = true;
    const seq = this._seq = (this._seq || 0) + 1;
    return call('qTaskIndex', withBk({ limit: 50 })).then(d => {
      this._busy = false;
      if (seq !== this._seq) return;
      const g = (d && d.groups) || {};
      GROUPS.forEach(k => {
        const x = g[k] || {};
        this._state[k] = x.state === 'ready' || x.state === 'empty' ? x.state : 'unknown';
        this._count[k] = this._state[k] === 'unknown' ? null : (Number(x.count) || 0);
        this._rows[k] = this._state[k] === 'unknown' ? [] : (x.rows || []);
        this._cursor[k] = x.nextCursor || '';
      });
      this.paint(true);
    }, e => {
      this._busy = false;
      if (seq !== this._seq) return;
      if (e && e.message === '无权限或不存在') { this.setData({ deny: true, ready: true, err: false }); return; }
      if (first || !this.data.ready) this.setData({ err: true, ready: true });   // 已有内容时静默刷新失败保留原样
    });
  },
  paint(ok) {
    const cur = this.data.cur;
    const tiles = GROUPS.map(k => ({ g: k, name: GNAME[k], n: this._state[k] === 'unknown' ? '未知' : String(this._count[k]), on: k === cur, er: k === 'exception' }));
    const bars = GROUPS.filter(k => k !== cur).map(k => ({ g: k, name: GHEAD[k], n: this._state[k] === 'unknown' ? '未知' : String(this._count[k]), er: k === 'exception' }));
    const lst = (this._rows[cur] || []).map(r => view(r, cur));
    this.setData({
      top: cur === 'mine' ? pickTop(lst) : [],
      ready: true, err: false, deny: false, tiles: tiles, bars: bars, gstate: this._state[cur],
      head: GHEAD[cur] + '', headN: this._state[cur] === 'unknown' ? '未知' : String(this._count[cur] + (cur === 'mine' && this.data.job ? 1 : 0)),
      list: lst, more: !!this._cursor[cur]
    });
  },
  pickGroup(e) {
    const g = String(e.currentTarget.dataset.g || '');
    if (GROUPS.indexOf(g) < 0 || g === this.data.cur) return;
    this.setData({ cur: g }); this.paint();
    try { wx.pageScrollTo({ scrollTop: 0, duration: 0 }); } catch (x) {}
  },
  loadMore() {
    const g = this.data.cur, cursor = this._cursor[g];
    if (!cursor || this._more) return;
    this._more = true;
    call('qTaskIndex', withBk({ limit: 50, group: g, cursor: cursor })).then(d => {
      this._more = false;
      if (g !== this.data.cur) return;
      const x = (d && d.groups && d.groups[g]) || {};
      this._rows[g] = (this._rows[g] || []).concat(x.rows || []);
      this._cursor[g] = x.nextCursor || '';
      this.paint();
    }, () => { this._more = false; });   // 续取失败：保留已有，再触底再试；快照变了的下拉刷新重取
  },
  // 问088 L393：AI 多步任务卡（只给领导、运维；读不到就不出卡，不影响其余任务）
  loadJob() {
    if (JOB_ROLES.indexOf(this._role) < 0) return;
    askFull('aiJobGet', {}).then(r => {
      const job = r && r.ok && r.data ? SR.decorate(JOB.jobCard(r.data.job)) : null;
      this.setData({ job: job });
      if (this.data.ready && !this.data.err && !this.data.deny && this._state.mine) this.paint();   // 整页失败、无权限、首屏未到时不重画，免得盖掉状态
    }, () => {});
  },
  jobToggle() { this.setData({ jobOpen: !this.data.jobOpen }); },
  openJob() {   // 问566：问题按这张 AI 任务卡上的标题、状态、清单数现拼，进 AI 页自动发
    this._left = true;
    const j = this.data.job || {}, AG = require('../../utils/askgo.js'), cs = AG.cellsText(j.cells, 3);
    AG.go(j.title ? 'AI 任务「' + j.title + '」' + (j.status ? '，' + j.status : '') + (cs ? '，' + cs : '') + '，现在进展到哪一步、下一步该我做什么？' : '我现在有哪些 AI 任务在办？', '问 AI');
  },
  // 问088 L392：我让 AI 盯的｜系统自动的
  pickTab(e) {
    const t = String(e.currentTarget.dataset.t || '');
    if ((t !== 'auto' && t !== 'watch') || t === this.data.tab) return;
    this.setData({ tab: t });
    if (t === 'watch') this.loadWatch();
  },
  loadWatch() {
    return askFull('watchList', {}).then(r => {
      if (!r || !r.ok) { this.setData({ wErr: true, wReady: true }); return; }
      this.setData({ wErr: false, wReady: true, wTiles: r.data.tiles || [], wOn: r.data.on || [], wOff: r.data.off || [] });
    }, () => this.setData({ wErr: true, wReady: true }));
  },
  watchPause(e) {
    const id = String(e.currentTarget.dataset.id || ''), pause = String(e.currentTarget.dataset.p) === '1';
    if (!id || this._wBusy) return;
    this._wBusy = true;
    askFull('watchPause', { id: id, pause: pause }).then(r => {
      this._wBusy = false;
      if (!r || !r.ok) { wx.showToast({ title: (r && r.msg) || '没改成', icon: 'none' }); return; }
      this.loadWatch();
    }, () => { this._wBusy = false; wx.showToast({ title: '网络连接失败', icon: 'none' }); });
  },
  goAsk() { this._left = true; require('../../utils/askgo.js').go('我现在有哪些任务在盯着、哪些该我先办？', '问 AI'); },
  retry() { this.setData({ err: false, ready: false }); this.reload(); },
  retryGroup() { dropCache(['qTaskIndex|']); this.refresh(); },
  open(e) {
    const i = Number(e.currentTarget.dataset.i), it = this.data.list[i];
    if (!it || this._opening) return;
    this._opening = true;
    const end = () => { this._opening = false; };
    this._left = true;
    const o = { bizType: BIZ[it.taskType] || '', bizId: it.objectId, route: it.parent, from: 'task', what: '这一项',
      ctx: { page: PAGE, filter: { group: this.data.cur }, scrollTop: 0 } };
    ROUTE.open(o).then(end, end);
  }
});
