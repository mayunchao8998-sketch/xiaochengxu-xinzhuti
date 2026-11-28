// ★ 本文件由 lab/pgmod.py 从 index.js 生成，别手改——改 index.js 后重跑 `python3 lab/pgmod.py`（preflight【四十九】核一致）
// 业务经理 · 计划页：三段式。
//   ① 计划池（客户提交的待认领）
//   ② 我的计划（节点卡 + 当前步骤操作按钮）
//   ③ 底部录入计划入口
//
// 流程链：客户提 → 确认 → 审批 → 提货 → 出库 → 结算 → 开票
// 「卡在 X 这一环」那句就是按钮名。
//
// 非 tabBar 页面，手动引入 custom-tab-bar。

var _require = require('../../utils/api.js');
var call = _require.call;
var dropCache = _require.dropCache;
var alert = _require.alert;
var askNotice = _require.askNotice;
var modal = _require.modal;
var specShort = require('../../utils/specs.js').specShort;
var _fmt = require('../../utils/fmt.js');
var stamp = _fmt.stamp;
var today = _fmt.today;
var live = require('../../utils/live.js');
const CUSTN = require('../../utils/custname.js');   // 2026-09-23 待办 1.8：客户只显示公司名，全项目一份

// ── 节点链定义 ──────────────────────────────────────────
// 与需求文档一致：客户提 → 认领 → 领导批 → 补司机 → 导出 → 出库 → 结算 → 开票
// 简化为业务经理视角的六步（补司机/导出/出库合并为"提货"，业务经理不直接操作那一段）
var CHAIN_KEYS = ['提交', '确认', '审批', '提货', '结算', '开票'];

// 根据计划状态和标志位，算出 nodecard 需要的 steps + 当前步骤的按钮文字
function buildChain(p) {
  // 2026-10-24 F2-03：当前状态读服务端 st.code（state12 同一张映射，planapprove 列表的 STV.label 也读它），不再各自按 p.status 推；
  // 没有 st（老服务端 / 取数失败）才退回 p.status。后面「已批准」之后的结算、开票两环仍看单据标志位（state12 的计划口径管不到出库单）
  var CODE_STATUS = { to_submit: 'customer_submitted', pending_approval: 'pending', rejected: 'rejected', canceled: 'canceled', keeper_export: 'approved', approved: p.status === 'locked' ? 'locked' : 'approved' };
  var status = (p.st && p.st.code && CODE_STATUS[p.st.code]) || p.status;
  // 判断走到哪一步
  // phase = 卡在第几环（下标）。客户一提交「提交」就走完了，待确认卡在下标 1「确认」。
  // 2026-09-11：原来是 0，客户提交的单显示卡在「提交」，跟详情页同一个少数一环的毛病。
  var phase = 1; // 1=待确认
  if (status === 'pending') phase = 2;          // 领导审批中
  else if (status === 'approved') {
    // 2026-09-11 审计：开票环按出库单真实的销项票状态（服务端回填 saleInvoiced）——计划没有 invoiced 这个状态，
    // 原来永远卡在「开票」；等结算环按库管确认（wbConfirmed），跟提货页开单同一个闸，
    // 原来用 wbDone（传齐就算）会在库管还没确认时就亮「开结算单」
    if (p.saleSettled) phase = p.saleInvoiced ? 6 : 5;   // 已结算：开了票就整条走完，没开卡在「开票」
    else if (p.wbConfirmed) phase = 4;             // 库管确认过，等结算
    else phase = 3;                                // 提货阶段（含传齐待库管确认）
  } else if (status === 'locked') phase = 3;    // 锁货锁价：已批，等出提货单
  else if (status === 'rejected') phase = 2;    // 领导驳回，停在审批
  // 客户提交待确认 phase=1 / 已确认待审 phase=2

  // ══ 第四态「停住了」（2026-09-20，规格 docs/规格-节点链出事了那一态-20260920.md）══
  // 这一页原来有两个毛病，第二个比第一个糟：
  //   ① 被驳回的单和正在等审批的单画得一模一样（链子说"审批中"，其实已经停住）；
  //   ② **整个函数没有 canceled 分支** —— 撤回的单掉进默认 phase=1，屏幕上写着「卡在确认」。
  //      那不是"看不出出事了"，那是**明确地说了一件不成立的事**：它在等业务经理确认，
  //      而这张单已经没了。比不画还糟。
  // 依据：蚂蚁 Steps 的 wait/process/finish/**error**；官方 2.3「告知解决方案，使其有路可退」。
  var errAt = -1, errTone = '';
  if (status === 'rejected') {
    errAt = 2; errTone = '';                       // 红：领导驳回了，要他去改
  } else if (status === 'canceled') {
    // 只画确定的事实，不画推出来的（同 myplan）：出过提货申请单是硬事实；
    // withdrawn 说明过了"确认"；直接撤只可能发生在客户提交那一环。
    phase = p.exported ? 3 : (p.withdrawn ? 2 : 1);   // 环名：0提交 1确认 2审批 3提货
    errAt = phase;
    errTone = p.lockExpired ? 'soft' : 'mute';     // 到期退回是琥珀（不是他的错）；他自己撤是灰
  }

  var steps = CHAIN_KEYS.map(function (k, i) {
    var s = 'pending';
    if (i < phase) s = 'done';
    else if (i === phase) s = 'now';
    if (i === errAt) s = 'error' + (errTone ? ' ' + errTone : '');
    return { k: k, s: s };
  });

  // 按钮文字：只在 now 步骤出现一个
  var action = '';
  // 停住的三种态都要有一条出路——光说「已驳回」不算有路（官方 2.3）
  if (status === 'rejected') action = '修改单据';
  else if (status === 'canceled') action = '';   // 撤回的单业务经理这边不给"重新提"，那是客户的动作
  else if (status === 'customer_submitted') action = '确认报领导';
  else if (status === 'approved' && !p.wbConfirmed) action = '';  // 提货段由库管操作，业务经理只看
  else if (status === 'approved' && p.wbConfirmed && !p.saleSettled) action = '开结算单';
  // 「标记已开票」原来点了只弹「待上线」、什么也不写（2026-09-11 审计）：去掉假按钮，开票走「销项发票」页
  // 审批中、已驳回、锁货、已结算：无按钮

  return { steps: steps, action: action, phase: phase };
}

// 业务经理这一侧的「下一步等谁」（2026-09-20 用户定：六个角色一视同仁）。
// 病根：buildChain 的 action 在 approved && !wbConfirmed 那一档是空字符串——
// 业务经理看到一串灯，没有一个字告诉他在等库管；而客户的 myplan 早就有这句话（myplan:50 nextText）。
// 规矩（设计定，审核认）：**只在没有按钮的那几档出现** —— 有按钮时按钮已经说了该干什么，再说一遍是啰嗦。
// 字段没下来就是空串，wxml 那边 wx:if 不显示，不留半截。
// 2026-09-24 C6（清单 A9）：改读服务端 st——「状态 · 等谁」和详情页状态行同一个拼法（utils/stview.js），驳回写「已驳回 · 驳回原因」；
// 「改好可以重提」这类说明句删掉（1.16）。开销项发票不在 13 态里（计划导出后跟着出库单走），那一句照旧，是附加标记
function nextTextSales(p, action) {
  if (action) return '';                                   // 有按钮的档一律不给（不跟按钮重复）
  var st = p.st;
  if (st && st.code === 'rejected') return st.label + (st.reason ? '　' + st.reason : '');
  if (st && !st.done && st.role) return STV.line(st);
  if (p.saleSettled && !p.saleInvoiced) return '已结算，等开销项发票';
  return '';
}

function fmtRow(r) {
  return {
    spec: r.spec || '',
    disp: specShort(r.spec || ''),
    grade: r.grade || '',
    wText: Number(r.weight || 0).toFixed(3),
    quoteText: Number(r.quotePrice || 0) > 0 ? String(Number(r.quotePrice)) : ''
  };
}

// openWas：上一次哪些卡是展开的（2026-09-20）。onShow 会无条件 load()，
// 写死 open:false 的话，业务经理从计划页返回、或实时推送刷新一次，展开的卡全部合上。
function shapePlan(p, openWas) {
  var chain = buildChain(p);
  var rows = (p.rows || []).map(fmtRow);
  var w = rows.reduce(function (s, r) { return s + Number(r.wText); }, 0).toFixed(3);
  return {
    _id: p._id, rev: p.rev,   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
    // 走查 H24：开结算单跳到提货页要定位那张出库单，带上它的 orderId
    orderId: (Array.isArray(p.orderIds) && p.orderIds[0]) || p.orderId || '',
    code: p.code || p.schemeCode || '',
    schemeCode: p.schemeCode || '',   // 2026-09-23 待办 2.3：通知定位按计划编号也认得出
    customerName: CUSTN.custOf(p),
    salesManager: p.salesManager || '',
    status: p.status || '',
    rejected: p.status === 'rejected',
    rejNote: p.reviewNote || '',
    t: stamp(p.createTime),
    w: w,
    rows: rows,
    open: !!(openWas && openWas[p._id]),
    // nodecard 数据
    chain: chain.steps,
    action: chain.action,
    nextText: nextTextSales(p, chain.action),
    phase: chain.phase,
    // 标志位
    wbDone: !!p.wbDone,
    wbConfirmed: !!p.wbConfirmed,
    saleSettled: !!p.saleSettled,
    // 计划没有 invoiced 状态；按服务端回填的出库单销项票状态
    invoiced: !!p.saleInvoiced,
    locked: p.status === 'locked',
    exported: !!p.exported,
    payModeText: require('../../utils/arpay.js').planPayText(p),
    credit: require('../../utils/arpay.js').planIsCredit(p)
  };
}

const R = require('../../utils/role.js');
const PA = require('../../utils/planActs.js');   // 2026-09-23 待办 C1：计划动作全项目一份（详情钉底栏同一个函数）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const TC = require('../../utils/todaycard.js');   // 2026-10-05 甲-2 D09
const STV = require('../../utils/stview.js');   // 2026-09-24 C6

module.exports = function () { return {
  data: {
    aip: [],   // 问138 AI 主动提醒条（D）
    siOpen: false, siWrite: false,
    lite: require('../../utils/lite.js').lite(),
    gx: 0, gy: 0,
    loading: true,
    // 计划池（待认领）
    pool: [],
    // 我的计划
    mine: [],
    mineLive: 0,
    busyId: '',
    error: false,
    todayCells: [], todayOk: false, todayRow: null, greet: ''   // 2026-10-05 甲-2 D09
  },

  // ── 2026-10-05 甲-2 D09（定稿 各岗首屏化.png）：首屏「今天要处理」——格子按本岗 qTodo mine 实际有的项（utils/todaycard.js），没取到不画 ──
  loadToday() {
    call('qTodo', R.todoArg()).then(d => {
      this.setData({ todayCells: TC.cellsOf('salesplan', (d && d.mine) || []), todayOk: true });
      this._todayRow();
    }).catch(() => {});
  },
  // 只有一行：「客户计划待审核」那一格在时，取计划池第一张（定稿只画一行；车数不在数据里，不写）
  _todayRow() {
    const has = (this.data.todayCells || []).some(x => x.go === 'plan');
    const p = (this.data.pool || [])[0];
    const row = has && p ? { title: (p.code ? p.code + ' ' : '') + p.customerName, sub: '', tag: '待审核', id: p._id } : null;
    this.setData({ todayRow: row });
  },
  // 点格：同「我的待办」那一行（utils/todonav.js，只放本页那几种去向）；目标就是本页的不跳
  onTodayCell(e) {
    const c = (this.data.todayCells || [])[Number(e.detail && e.detail.i)];
    if (c) TC.jump('salesplan', c);
  },
  onTodayRow() {
    const r = this.data.todayRow;
    if (r && r.id) this.openFullDoc({ currentTarget: { dataset: { id: r.id } } });
  },

  // 2026-09-23 待办 3.3（规格-统一详情页模板 §六之二）：卡片最底「查看完整单据 ›」→ 详情页一页走到底（已出单落出库单，未出看计划版）。
  // navigateTo 保留本页，返回时滚动位置和展开态都还在（铁律二）；高频动作一步不变
  openFullDoc(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    go('navigateTo', '/pages/detail/index?plan=' + id + '&from=salesplan', { what: '单据详情', hard: true });
  },
  onLoad: function (q) {
    wx.setNavigationBarTitle({ title: '计划' });   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    // 走查 ⑫-1：非页签页也自己判一次岗位（分享卡片、小程序码、手打 URL 都能绕过入口）
    if (!R.guardPage(['sales'])) return;
    try { this.setData({ greet: require('../../utils/greet.js').greetOf(R.getRole(), require('../../utils/user.js').getName()) }); } catch (e) {}   // 问112-L03
    require('../../utils/todolocate.js').locateFromQuery('salesplan', q);   // 2026-09-23 待办 2.3：服务通知 ?locate=单号
    this.load(); },
  onShow: function () {
    require('../../utils/route.js').restoreCtx(this, '/pages/salesplan/index');   // 2026-10-04 乙组 E10：父页被重建时恢复筛选 / 滚动 / 定位（一次性钥匙）
    this._loc = require('../../utils/todolocate.js').takeLocate('salesplan') || this._loc;
    if (this._loaded && (!live.fresh(this) || this._loc)) this.load(null, 'show');   // 2026-10-16 R14：已有数据静默刷新，15 秒内刚成功读过不重拉（10-17 审核：带回程定位钥匙时照拉，d462）
    live.stop(this._live);
    this._live = live.start(function () { this.load(null, true); }.bind(this));
    // 非 tabBar 页面，手动刷 tab 高亮
    var tb = this.selectComponent('#tabbar');
    if (tb && tb.refresh) tb.refresh();
  },
  onHide: function () { live.stop(this._live); this._live = null; },
  onUnload: function () { live.stop(this._live); this._live = null; },
  onPullDownRefresh: function () { dropCache(); this.load(function () { wx.stopPullDownRefresh(); }); },

  retry: function () { this.load(); },

  // 问138 D：业务经理名下已出库超 7 天未开销售发票；用本页已取的已批计划（服务端带出库日 outDate），不另发请求
  aipSales: function (cards) {
    var AIP = require('../../utils/aiproactive.js'), now = Date.now();
    AIP.present(this, 'aip', ['sales'], function () { return [AIP.buildD(cards, now)]; });
  },
  onAip: function (e) {
    var d = e.detail || {};
    if (d.id === 'aip-D') { this.setData({ siOpen: true, siWrite: require('../../utils/role.js').isSales() }); this._tabHide(true); }   // 就地开销项发票弹层，不另跳老页
  },
  closeSi: function () { this.setData({ siOpen: false }); this._tabHide(false); },
  _tabHide: function (on) { var tb = (this.selectComponent && this.selectComponent('#tabbar')) || (typeof this.getTabBar === 'function' && this.getTabBar()); if (tb && tb.setData) tb.setData({ hide: !!on }); },
  onSiDone: function () { this.load(null, true); },   // 开完票重取；弹层关闭走 closeSi
  load: function (done, silent) {
    var q = live.quiet(this, silent);   // 2026-10-16 R14：已有数据时静默——不置 loading:true，失败保留旧数据
    if (!q) this.setData({ loading: true });
    if (silent !== true) this.loadToday();   // 2026-10-05 甲-2 D09：轮询不重取待办
    var self = this;
    var failed = false;   // 走查 V8：任一请求失败就标出错，别显示成「暂无计划」
    function miss() { failed = true; return []; }
    // 两个请求并行：池子（customer_submitted）+ 自己的（全状态）
    Promise.all([
      call('qPlans', { status: 'customer_submitted' }).catch(miss),
      // pending / approved / rejected 分别拉，拼成"我的"列表
      call('qPlans', { status: 'pending' }).catch(miss),
      call('qPlans', { status: 'approved' }).catch(miss),
      call('qPlans', { status: 'rejected' }).catch(miss),
      // 锁货锁价批准后是 locked：原来不拉，锁货计划从「我的计划」里消失（2026-09-11 审计）
      call('qPlans', { status: 'locked' }).catch(miss)
    ]).then(function (res) {
      if (q && failed) { self.setData({ loading: false }); done && done(); return; }   // 静默刷新有请求失败：不拿半截数覆盖旧列表
      self._loaded = true; live.ok(self);
      // 重建两段列表前，先记住上次各自展开了哪几张（依据：微信官方《设计指南》2.1「……如何回去」；
      // "大厂列表返回停在原位"是行业通行惯例，未能对实物核验，不作依据）
      var poolOpen = {}, mineOpen = {};
      (self.data.pool || []).forEach(function (x) { if (x.open) poolOpen[x._id] = 1; });
      (self.data.mine || []).forEach(function (x) { if (x.open) mineOpen[x._id] = 1; });
      var poolRaw = res[0] || [];
      var mineRaw = (res[1] || []).concat(res[2] || []).concat(res[3] || []).concat(res[4] || []);

      // 池子：只显示没有业务经理的（或虽有但不是自己的——qPlans 已过滤，customer_submitted 全显示）
      var pool = poolRaw.map(function (p) {
        var rows = (p.rows || []).map(fmtRow);
        return {
          _id: p._id, rev: p.rev,   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
          raw: p,   // 认领时要把原始计划原样交回（confirmPlan 要品类/吨数/单价/车辆），显示用的 rows 不够
          code: p.schemeCode || '', schemeCode: p.schemeCode || '',   // 2026-09-23 待办 2.3：通知定位用
          customerName: CUSTN.custOf(p),
          t: stamp(p.createTime),
          w: rows.reduce(function (s, r) { return s + Number(r.wText); }, 0).toFixed(3),
          rows: rows,
          open: !!poolOpen[p._id],
          payModeText: require('../../utils/arpay.js').planPayText(p),
          credit: require('../../utils/arpay.js').planIsCredit(p),
          needQuote: PA.quoteMissing(p),   // 2026-09-23 待办 C1：报价没填齐，按钮变「填报价再报」
          canClaim: (p.acts || []).indexOf('confirmPlan') >= 0, canRejectPool: (p.acts || []).indexOf('rejectCustomerPlan') >= 0   // 2026-09-23 待办 3.4：按钮取自服务端给的 acts（权限状态表），页面不自己判谁能点
        };
      });

      // 2026-09-23 审核定（用户原话「立马刷新」）：报完领导的卡当场移出计划池，不再原地留着

      // 我的计划：按创建时间倒序
      var mine = mineRaw
        .sort(function (a, b) { return String(b.createTime || '') < String(a.createTime || '') ? -1 : 1; })
        .map(function (p) { return shapePlan(p, mineOpen); });
      var mineLive = mine.filter(function (p) { return p.status !== 'rejected' && !p.invoiced; }).length;

      self.setData({ loading: false, error: failed, pool: pool, mine: mine, mineLive: mineLive });
      self._todayRow();   // 2026-10-05 甲-2 D09
      if (!failed) self.aipSales(res[2] || []);   // 问138 D：取数有失败就不出条（宁缺勿假）
      // 2026-09-23 待办 2.3：定位到通知里那一张——滚过去、柔光高亮（同待办卡定位那一套）
      var loc = self._loc;
      if (loc) {
        self._loc = null;
        var c0 = loc.codes[0];
        var hit = pool.concat(mine).filter(function (x) { return x.code === c0 || x.schemeCode === c0; })[0];
        if (hit) {
          self.setData({ focusCode: c0 }); wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
          require('../../utils/todolocate.js').openAfterFocus('salesplan', loc, c0, '/pages/detail/index?plan=' + hit._id + '&from=salesplan');   // C3
        }
        else wx.showToast({ title: '这一笔已处理或不在列表里', icon: 'none' });
      }
      done && done();
    }).catch(function (err) {
      if (q) { self.setData({ loading: false }); done && done(); return; }
      self.setData({ loading: false, error: true });
      if (!silent) alert('读取失败', err);
      done && done();
    });
  },

  // ── 计划池操作 ──────────────────────────────────────────

  togglePool: function (e) {
    var id = e.currentTarget.dataset.id;
    var pool = this.data.pool.map(function (p) {
      return p._id === id ? Object.assign({}, p, { open: !p.open }) : p;
    });
    this.setData({ pool: pool });
  },

  // 认领：业务经理确认客户计划，改状态到 pending 送审领导。
  // 2026-09-23 待办 C1：动作搬进 utils/planActs.js（载荷原样：原始计划的品类/吨数/单价/车辆一个字段不少）；
  // 2026-09-23 审核定：办完卡当场移出计划池，对勾下面带「已转到已处理」；「退回客户」要写原因，挪进详情里办
  claim: function (e) {
    var id = e.currentTarget.dataset.id;
    var p = this.data.pool.filter(function (x) { return x._id === id; })[0];
    if (!p) return;
    if (p.needQuote) { go('navigateTo', '/pages/plan/index?edit=' + id + '&mode=confirm&from=salesplan', { what: '提计划页', hard: true }); return; }   // 2026-09-24 C2 口径审核 5：带 from=
    var self = this;
    var h = PA.hostOf(this, function () {
      self.setData({ pool: self.data.pool.filter(function (x) { return x._id !== id; }) });   // 先当场拿掉，不等回读
      self.load(null, true); self.loadToday();   // 2026-10-05 甲-2 D09：办完连「今天要处理」一起刷
    });
    h.ok = function (t) { var tx = (t ? t + '　' : '') + '已转到已处理'; var c = self.selectComponent && self.selectComponent('#ok'); if (c) c.play(tx); else wx.showToast({ title: tx, icon: 'none' }); };
    PA.confirm(p.raw || {}, h);
  },

  // ── 我的计划操作 ──────────────────────────────────────────

  toggleMine: function (e) {
    var id = e.currentTarget.dataset.id;
    var mine = this.data.mine.map(function (p) {
      return p._id === id ? Object.assign({}, p, { open: !p.open }) : p;
    });
    this.setData({ mine: mine });
  },

  // nodecard 按钮点击：根据当前步骤分发
  onCardAction: function (e) {
    var id = e.currentTarget.dataset.id;
    var p = this.data.mine.filter(function (x) { return x._id === id; })[0];
    if (!p) return;
    if (p.status === 'customer_submitted') {
      // 确认报领导（同 claim，但从"我的"列表触发）
      this.claim({ currentTarget: { dataset: { id: id } } });
    } else if (p.action === '开结算单') {
      // 跳到待导出页（planexport）开销售结算单。走查 H24：原来跳到页顶、要自己翻找那张卡。
      // switchTab 带不了参数，用本地钥匙 planexportFocus 让目标页 onShow 滚过去定位（同 list 页那套）。
      try { if (p.orderId) wx.setStorageSync('planexportFocus', String(p.orderId)); } catch (e) {}
      go('navigateTo', '/pages/pickup-tool/index?from=salesplan', { what: '提货开单页', hard: true });   // 2026-09-24 C2 R12（地图 G10 / G11）：提货不是业务经理的页签——进非页签工具页 pickup-tool，返回落回来
    }
    // 2026-09-20 删：「标记已开票」那一支和 markInvoiced 整个方法都已不可达——
    // buildChain（:54-59）从 2026-09-11 审计起就不再产 action='标记已开票'（那是个点了只弹「待上线」的假按钮）。
    // wxml 里也没有对应的东西，删了界面不变。开票走「销项发票」页。
  },

  // ── 底部入口 ──────────────────────────────────────────

  // 出库清单导入：照 add:399 一行（outimport 不是 tabBar 页，navigateTo 打得开）
  goOutImport: function () { go('navigateTo', '/pages/outimport/index', { what: '出库导入页', hard: true }); },
  // 直发录入：add 那边是**本页就地开表单**，不是跳转，照搬不了。
  // add 在 tabBar.list 里 → navigateTo 打不开、只能 switchTab，而 switchTab 不能带参数。
  // 照 openDocRange 那个现成套路：先写一次性存储标记，add 的 onShow 读到就把直发表单展开。不新造模式。
  goDirect: function () {
    try { wx.setStorageSync('openDirect', 1); } catch (e) {}
    // 2026-09-24 C2（存疑定，R9 / R12）：入库不是业务经理的页签——进非页签工具页 add-tool（同一份入库逻辑，openDirect 钥匙照样取），不 switchTab
    go('navigateTo', '/pages/add-tool/index?from=salesplan', { what: '入库页', hard: true });
  },
  goPlan: function () {
    go('navigateTo', '/pages/plan/index?from=salesplan', { what: '提计划页', hard: true });   // 2026-09-24 C2 口径审核 5
  }
}; };
