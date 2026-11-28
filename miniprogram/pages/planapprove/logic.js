// 审批逻辑：问1009 壳化后唯一一份真本（手改这里；页签页 pages/planapprove 只是壳，components/pg-approve 挂它；不再由 index.js 生成）
// 领导 · 审批需用计划：补齐标黄行 → 批准(后台生成提货单+销售单并入账)或驳回
const AI = require('../../utils/ai.js');   // AI 审批风险提示：只提示，不影响批准/驳回（2026-09-17）
const { call, dropCache, alert, askNotice, modal } = require('../../utils/api.js');
// askNotice：领导每批一张顺手攒一条通知额度，后面「计划提交待审」的服务通知才发得到他（2026-09-09 第 1/4 条）。
const { stamp, mdOf, today } = require('../../utils/fmt.js');
// 取价一律走这一份公共模块——看板、库存台账、周报用的是同一个 priceOf/millOf。
// 不在这里另写一套「当日建龙价」，否则同一个毛利会长出第二种算法（2026-08-28 车数那次的教训）。
const { fetchPricesFor, holdDaysOf } = require('../../utils/price.js');
const { takeLocate } = require('../../utils/todolocate.js');

const LEN_OPTS = ['9 米', '12 米'];
const live = require('../../utils/live.js');
const CUSTN = require('../../utils/custname.js');   // 2026-09-23 待办 1.8：客户只显示公司名，全项目一份

var CHAIN_KEYS = ['提交', '确认', '审批', '提货', '结算', '开票'];
// ★ 恒定 phase=2（「审批」）是对的，但**它靠的是一个前提**（2026-09-20 记下来）：
// 这一页只列**待审**的计划，进得来的必然就在审批那一环，所以不看状态也画不错。
// **哪天这一页开始列已驳回/已撤回的单，它就会照样画「正在审批」** —— 和 myplan/salesplan
// 今天修掉的那个病一模一样。真要列，先给这里补 error 态（组件已经有了）。
function buildChainApprove() {
  var steps = CHAIN_KEYS.map(function (k, i) {
    return { k: k, s: i < 2 ? 'done' : (i === 2 ? 'now' : '') };
  });
  return { steps: steps, action: '' };
}



function dispRow(r) {
  const q = Number(r.quotePrice) || 0;
  return Object.assign({}, r, {
    disp: specDisp(r),   // 2026-09-29 写法搬进 utils/planpl.js，详情规格三价同一份
    quoteText: q > 0 ? money(q) : '',
    amtText: amtText(quoteLineCents(r)),   // 2026-10-03 A2-5：行金额按行到分（planpl 一份），合计＝行分之和
    wText: Number(r.weight) > 0 ? Number(r.weight).toFixed(3) : '',   // 走查 C8：吨数 3 位
    needLen: r.cat === '螺纹钢' && !/×\d{4,5}$/.test(String(r.spec || '')),
    needW: !(Number(r.weight) > 0)
  });
}
// 本单盈亏 calcPL、缺报价行数 noQuoteN：2026-09-23 待办 C1 搬进 utils/planpl.js（详情页服务端同一份）
const PLPL_ = require('../../utils/planpl.js');
const { calcPL, money, specDisp, quoteLineCents, quoteSumCents, amtText } = PLPL_;
function noQuoteN(rows) { return PLPL_.noQuoteN(rows); }
// 待补 = 缺定尺 + 缺吨数 + 缺报价，三样任一没齐都不许批
function badNOf(rows) {
  return (rows || []).filter(function (r) { return r.needLen || r.needW; }).length + noQuoteN(rows);
}

// 问1009：「单位 · 姓名」拆成两格；问1009-R1：扣减来源（FIFO 案逐批）——吨 3 位、元 2 位千分位，合计不另取服务端串，按批累加
// 问1081-26：分隔符取 custname 的 DOT（服务端 whoLabel 拼「单位 · 姓名」用的同一个），页面代码里不再手写间隔点串
function mgrOf(v) { const a = String(v || '').split(CUSTN.DOT); return a[0] ? { n: a[a.length - 1], u: a.length > 1 ? a[0] : '' } : null; }
function fxOf(k) {
  const T = x => (x / 1000).toFixed(3), Y = x => { const a = Math.abs(x), f = (a / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ','); return (x < 0 ? '-' : '') + f; };
  const gs = ((k && k.specs) || []).map(s => { const al = (s.fifo && s.fifo.allocs) || []; return al.length ? { s: s.spec, a: al, m: al.reduce((t, a) => t + a.milli, 0), y: al.reduce((t, a) => t + a.interestFen, 0) } : null; }).filter(Boolean);
  return gs.length ? { g: gs.map(g => ({ s: g.s, m: T(g.m), y: Y(g.y), a: g.a.map(a => ({ code: a.code, d: a.inDate, u: a.unitText, m: a.milliText, y: a.interestText })) })), m: T(gs.reduce((t, g) => t + g.m, 0)), y: Y(gs.reduce((t, g) => t + g.y, 0)), n: gs.length > 1 } : null;
}

function fmtPlan(p, prices, day, hold) {
  const rows = (p.rows || []).map(dispRow);
  const badN = badNOf(rows);
  return {
    _id: p._id, rev: p.rev, schemeCode: p.schemeCode || '（无编号）',   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
    customerName: CUSTN.custOf(p),
    // 提交人＝库管（代客户录入的人），与客户方联系人是两个人，之前只显示了后者，
    // 领导看不出这单是谁报上来的
    byName: p.byLabel || p.byName || '',   // 2026-09-23 待办 1.8：客户提的显示公司名（服务端 qPlans 给 byLabel）
    unitTag: p.unitTag || '', noUnitBoss: p.noUnitBoss === true, unitFull: p.orgUnit || p.unitTag || '',   // 返修 W6：回落整句放得下全称   // 2026-09-23 待办 1.7 U4/U5：服务端只给公司领导/运维
    contact: (p.contactor ? p.contactor + ' ' : '') + (p.contactorPhone || ''),
    // 业务经理（谁的业务）与回款方式。回款方式不是文案，是账：credit 批下去就按未回款建单、
    // 整笔销售额进应收，所以卡上单独盖一枚印戳，领导扫一眼就知道这单是赊的。
    // 领导只能看不能改——这是库管跟客户谈定的商务条件，要改就驳回让库管重报，责任才清楚。
    pl: fifoPl(p, withShort(calcPL(p, prices, day, hold))),   // 问108-37：服务端下发 FIFO 毛利就用它，指导价暂估只兜底
    ppRow: ppRowOf(p), availRow: availRowOf(p), availList: availListOf(p),   // 问108-P 3：预付余数格，只显示服务端已按岗位下发的（ppNum 仅公司领导与运维，g01 仅能批的人）
    short: p.short || '', ppLeft: p.ppLeft || '',   // 问108-02：库存不够（服务端同详情口径）；问108-10：批准后余预付（服务端只给公司领导与运维）
    // delivery / freight 要原样带出来：领导就地改米数或吨数后会用这个对象重算盈亏，
    // 少了这两个字段，规则价会一律按自提算，送货那一档的运费和 15 元加价就丢了
    delivery: p.delivery || 'self',
    freight: Number(p.freight || 0),
    salesManager: p.salesLabel || p.salesManager || '', mgr: mgrOf(p.salesLabel || p.salesManager), fx: fxOf(p.pick),   // 2026-09-23 待办 1.10（D13）：显示「单位 · 姓名」（服务端给的 salesLabel）
    credit: p.arPay ? p.arPay.payTerm === 'credit' : p.payMode === 'credit',   // 问499：集采计划以服务端 arPay 的付款方式为准（赊销／现金），其余照旧
    arTxt: p.arPay ? (p.arPay.payTerm === 'credit' ? '赊销' : '预付') : '',   // 问597：现金改叫预付
    lockMode: !!p.lockMode,
    priceConfirm: p.priceState === 'confirming',   // 问734：先锁量后补价，补完等领导确认价（点进详情是确认价那一屏）
    prepayShort: p.prepayShort === true,
    payModeText: p.payMode === 'credit' ? '先货后款' : '先款后货',
    // 切 ISO 串切出来的是 UTC，比北京时间早 8 小时；走 fmt.stamp 按 UTC+8 折算
    t: stamp(p.createTime),
    rows: rows, badN: badN, canPass: badN === 0, noQuoteN: noQuoteN(rows),
    canReview: (p.acts || []).indexOf('reviewPlan') >= 0,   // 2026-09-23 待办 3.4：按钮取自服务端给的 acts（权限状态表），页面不自己判谁能点
    // 2026-09-29 领导审批规格价第一步（B6）：卡上内联前 2 个规格＋销售单价，其余「另 N 个规格 ›」进详情；单价只给能批的人（canReview）
    sp2: rows.filter(function (r) { return Number(r.weight) > 0; }).slice(0, 2),
    spMore: Math.max(0, rows.filter(function (r) { return Number(r.weight) > 0; }).length - 2),
    w: rows.reduce((s, r) => s + (Number(r.weight) || 0), 0).toFixed(3),
    // 领导批的不该是一张没有金额的单子：报价、金额、提货方式都摆出来
    deliverText: p.delivery === 'ship' ? ('我方送货' + (p.region ? '　' + p.region : '')) : '自提',
    amt: (function () {   // 2026-10-03 A2-5：总额＝行分之和（原来未取整的金额加总后再取整，跟行金额对不上）
      const n = rows.filter(function (r) { return (Number(r.quotePrice) || 0) > 0; }).length;   // 有报价的行（同服务端 qPlanDoc 的 nq）
      return n > 0 ? amtText(quoteSumCents(rows).c) : '';
    })(),
    chain: buildChainApprove().steps,
    action: buildChainApprove().action
  };
}

// 2026-09-23 待办 C1：列表卡只留一行毛利——算不出时一句短话（原因在右边琥珀字：N 行没有单价 / 规格或吨数不全），长解释在详情小票里
function fifoPl(p, pl) { const q = p.pl4; if (!q || q.status !== 'ok' || !Number.isSafeInteger(q.fifoGrossFen)) return pl; return Object.assign({}, pl || {}, { has: true, fifo: true, estText: pl && pl.has ? pl.grossText : '', grossText: q.fifoGrossText, neg: q.fifoGrossFen < 0, rateText: q.saleFen > 0 ? (q.fifoGrossFen / q.saleFen * 100).toFixed(2) + '%' : '—', rateNum: q.saleFen > 0 ? (q.fifoGrossFen / q.saleFen * 100).toFixed(2) : '—', perTonText: (Number(p.w || p.totalWeight) > 0 ? ((q.fifoGrossFen < 0 ? '−' : '') + Math.abs(q.fifoGrossFen / 100 / Number(p.w || p.totalWeight)).toFixed(2)) : '—') }); }   // 问734：每吨毛利（毛利÷吨数，FIFO），不叫价差   // 问108-37
function ppRowOf(p) { const n = p && p.ppNum; if (!Array.isArray(n) || n.length !== 2 || !Number.isSafeInteger(n[0]) || !Number.isSafeInteger(n[1])) return null; const rest = n[1] - n[0]; return { text: (rest < 0 ? '−' : '') + (Math.abs(rest) / 1000000).toFixed(3), neg: rest < 0 }; }   // 问108-P 3：批准后余预付（万元 3 位），负数标红
function availRowOf(p) { const a = p && p.availN; if (!a) return null; if (a.gap) return { lab: '缺口（吨）', text: a.gap, neg: true }; return a.have ? { lab: '可售（吨）', text: a.have, neg: false } : null; }   // 问108-P 6：服务端按能批的人下发
function availListOf(p) { const a = p && p.availN; if (!a || !Array.isArray(a.list) || !a.list.length) return null; return a.list.map(function (x) { return x.gap ? { lab: x.spec + ' 缺口（吨）', text: x.gap, neg: true } : { lab: x.spec + ' 可售（吨）', text: x.have, neg: false }; }); }   // 问108-P 6：多规格每个规格一格
function withShort(pl) { if (pl) pl.rateNum = String(pl.rateText || '').replace(/%/g, ''); if (pl && !pl.has) pl.missShort = pl.miss === '库龄未取到' ? '库龄未取到' : (/报价/.test(pl.miss || '') ? '毛利算不出' : '取不到当日指导价'); return pl; }   // 2026-10-02 待办 1.7 A1
const PA = require('../../utils/planActs.js');   // 2026-09-23 待办 C1：计划动作全项目一份（详情钉底栏同一个函数）
// 列表上办完：卡当场移出「待审」、落到「已处理」，对勾下面「真实结果 · 已转到已处理」（2026-09-23 审核定，规格-C1 §三之3 原「原地留着」作废）

const R = require('../../utils/role.js');

const { go } = require('../../utils/go.js');   // 2026-09-23 待办 3.3：跳转兜底（全项目一份）
const TC = require('../../utils/todaycard.js');   // 2026-10-05 甲-2 D09
const STV = require('../../utils/stview.js');   // 2026-09-24 C6
const AIP = require('../../utils/aiproactive.js');   // 问138 AI 主动介入 E、F
const LD = require('../../utils/aipleader.js');   // 问141-01／02／08 审批页领导 AI 条与每日简报
const ABN = require('../../utils/abnflag.js');   // 问088 L433：异常单置顶、正常单折叠

const goPlan = ref => go('navigateTo', '/pages/detail/index?plan=' + ref + '&from=planapprove', { what: '计划详情' });
const focusScroll = () => wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
module.exports = function () { return {
  data: {
    aip: [],   // 问138 AI 主动提醒条（E、F）
    ldr: [], brief: null, briefShow: false,   // 问141：亏损与卖低了条、额度快满条、每日开工简报半屏
    withdraws: [],   // 规格①：计划撤回申请（客户或业务经理提的，领导在这一页批）
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,
 seg: 'todo', doneOpen: false, segs: [], sbH: 20, navH: 64, segH: 48,
 rpTag: '', rpGone: false, lenOpts: LEN_OPTS, loading: true, error: false, list: [], done: [], busyId: '', focusCode: '',
    todayCells: [], peOn: false, todayOk: false, todayRow: null, topCells: [], greet: '',
    abnN: 0, normN: 0, normOpen: false },   // 问088 L433   // 2026-10-05 甲-2 D09

  // ── 2026-10-05 甲-2 D09（定稿 各岗首屏化.png）：首屏「今天要处理」——格子按本岗 qTodo mine 实际有的项（utils/todaycard.js），没取到不画 ──
  loadToday() {
    call('qTodo', Object.assign({ lead: 1 }, R.todoArg())).then(d => {
      this._lead = (d && d.lead && typeof d.lead === 'object') ? d.lead : null; this._leadDone = true;   // 问141-08：简报要的库存页／指导价页条、压库个数、额度快用满卡随待办回
      this.setData({ todayCells: TC.cellsOf('planapprove', (d && d.mine) || []), todayOk: true });
      this._todayRow();
      this.ldrBuild();
    }).catch(() => { this._leadDone = true; this.ldrBuild(); });
  },
  // 只有一行：「需用计划」那一格在时，取本页待审第一张（合计吨数同卡上）
  // 问112-L01：今天要处理四格——待批／异常／正常／撤回申请（本页数据直出，替掉原来重复的第二排数格），其余今日待办格（如注册申请）接在后面，点格仍走 todonav
  _topCells() {
    const d = this.data, out = [];
    const nList = (d.list || []).length;
    if (nList) { out.push({ label: '待批（张）', n: nList }); out.push({ label: '异常（张）', n: d.abnN || 0, bad: (d.abnN || 0) > 0 }); out.push({ label: '正常（张）', n: d.normN || 0 }); }
    const nw = (d.withdraws || []).length;
    if (nw) out.push({ label: '撤回申请（张）', n: nw });
    // 问1004-69（预览：需用计划按账本分格＋各账本待批金额）：本页没有待批张数格时，需用计划格连金额一起进数格；有张数格时仍不重复
    (d.todayCells || []).forEach(function (c, i) { if (c.go !== 'planapprove' || !nList) out.push(c.amt ? { label: c.label, n: c.n, amt: c.amt, ti: i } : { label: c.label, n: c.n, ti: i }); });
    this.setData({ topCells: out });
  },
  _greet() {
    let name = '';
    try { name = require('../../utils/user.js').getName(); } catch (e) {}
    this.setData({ greet: require('../../utils/greet.js').greetOf(R.getRole(), name) });
  },
  // 问873：卡上三个按钮都要有看得见的结果——done／plans（看已处理、看计划单）＝切到「已完成」并展开、滚到列表（本页已处理的都是计划单）；out（看出库）＝去那张计划的详情（带出库进度），老服务端没回单号就退回「已完成」列表；pe＝上周报告
  sugAct(e) {
    const d = (e && e.detail) || {}, a = d.act;
    if (a === 'done' || a === 'plans') this.sugDone();
    else if (a === 'out') { if (d.planId) go('navigateTo', '/pages/detail/index?plan=' + d.planId + '&from=planapprove', { what: '单据详情', hard: true }); else this.sugDone(); }
    else if (a === 'report') go('navigateTo', '/pages/report/index?kind=' + (d.kind === 'lastWeek' ? 'lastWeek' : 'week'), { what: '经营报告' });
    else if (a === 'pe') go('navigateTo', '/pages/report/index?kind=lastWeek', { what: '经营报告' });
  },
  sugDone() {
    this.setData({ seg: 'done', doneOpen: true }, () => {
      const q = this.createSelectorQuery ? this.createSelectorQuery() : wx.createSelectorQuery();   // 壳化后列表在组件里，选择器要用组件自己的查询才进得去
      q.select(this.data.done.length ? '.dn' : '.seg5-wrap').boundingClientRect();
      q.selectViewport().scrollOffset();
      q.exec(r => {
        const b = r && r[0], v = r && r[1]; if (!b || !v) return;
        const top = Math.max(0, Math.round(b.top + (v.scrollTop || 0) - (this.data.navH || 64) - (this.data.segH || 48) - 8));
        wx.pageScrollTo({ scrollTop: top, duration: 300 });
      });
    });
  },
  onSugPe(e) { this.setData({ peOn: !!(e && e.detail && e.detail.on) }); },
  sugRow(e) { this.onBriefRow({ currentTarget: { dataset: { i: e.detail && e.detail.i } } }); },
  _todayRow() {
    const has = (this.data.todayCells || []).some(x => x.go === 'planapprove');
    const p = (this.data.list || []).filter(x => !x.done)[0];
    const row = has && p ? { title: p.schemeCode + ' ' + p.customerName, sub: '合计 ' + p.w + ' 吨', tag: '待批', id: p._id } : null;
    this.setData({ todayRow: row });
    this._topCells();
  },
  // 点格：同「我的待办」那一行（utils/todonav.js，只放本页那几种去向）；目标就是本页的不跳
  onTodayCell(e) {
    const t = (this.data.topCells || [])[Number(e.detail && e.detail.i)];
    const c = t && t.ti !== undefined ? (this.data.todayCells || [])[t.ti] : null;
    if (c) TC.jump('planapprove', c);
  },
  onTodayRow() {
    const r = this.data.todayRow;
    if (r && r.id) this.openFullDoc({ currentTarget: { dataset: { id: r.id } } });
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  // 2026-09-23 待办 2.3：服务通知 ?locate=单号 → 同待办卡那把钥匙，onShow 接住定位
  // 2026-09-23 待办 3.3（规格-统一详情页模板 §六之二）：卡片最底「查看完整单据 ›」→ 详情页一页走到底（已出单落出库单，未出看计划版）。
  // navigateTo 保留本页，返回时滚动位置和展开态都还在（铁律二）；高频动作一步不变
  openFullDoc(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    // 2026-10-04 V2 01（逐页规格 01 §3.3）：卡上看详情 / 驳回 / 批准都进详情，驳回、批准带 act，详情数据就绪后弹一次对应确认层；未知值当看详情
    const act = e.currentTarget.dataset.act;
    go('navigateTo', '/pages/detail/index?plan=' + id + '&from=planapprove' + (act === 'approve' || act === 'reject' ? '&act=' + act : ''), { what: '单据详情', hard: true });
  },
  // 分段：待我办 = list + withdraws；已完成 = done；异常只在读取失败时出现，计数「未知」不显示 0
  // 2026-10-06 用户原话「领导审批怎么还有我发起，等别人，他就是审批」：去掉「等别人」「我发起」两段，只留 待我办 / 已完成（+异常）
  _segs(d) {
    d = d || this.data;
    const bad = d.error === true, nTodo = (d.list || []).length + (d.withdraws || []).length;
    const segs = [
      { k: 'todo', t: '待我办', n: bad ? '未知' : nTodo, red: !bad && nTodo > 0 },
      { k: 'done', t: '已完成', n: bad ? '' : (d.done || []).length || '' }
    ];
    if (bad) segs.push({ k: 'err', t: '异常', n: '未知' });
    return segs;
  },
  pickSeg(e) {
    const k = e.currentTarget.dataset.k;
    if (k === 'err') { this.retry(); return; }
    this.setData({ seg: k });
  },
  toggleDone() { this.setData({ doneOpen: !this.data.doneOpen }); },
  // 问088 L433：正常单折叠 / 展开；「逐张看」从第一张（异常在前）进详情
  toggleNorm() { this.setData({ normOpen: !this.data.normOpen }); },
  oneByOne() { const p = (this.data.list || []).filter(x => !x.done)[0]; if (p) this.openFullDoc({ currentTarget: { dataset: { id: p._id } } }); },
  _syncSegs() { this.setData({ segs: this._segs() }); },
  // 顶栏：状态栏高度 + 胶囊避让；取不到胶囊回退 状态栏 + 44px
  _calcNav() {
    let sb = 20, w = 375, nav = 0;
    try { const wi = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); sb = wi.statusBarHeight || 20; w = wi.windowWidth || 375; } catch (e) {}
    try { const m = wx.getMenuButtonBoundingClientRect(); if (m && m.height) nav = m.height + (m.top - sb) * 2 + sb; } catch (e) {}
    if (!(nav > sb)) nav = sb + 44;
    // 2026-10-11 用户真机：嵌在槽位页里时外壳已有原生标题栏，再留状态栏高度就多出一条空带；这时只留标题胶囊自己的 44px
    try { const ps = getCurrentPages(); const r = ps.length ? ps[ps.length - 1].route : ''; if (r && r !== 'pages/planapprove/index') { sb = 0; nav = 44; } } catch (e) {}
    this.setData({ sbH: sb, navH: nav, segH: Math.round(96 * w / 750) });
  },
  onLoad(q) {
    this._calcNav();
    this._greet();
    this._syncSegs();
    wx.setNavigationBarTitle({ title: '审批' });   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    require('../../utils/todolocate.js').locateFromQuery('planapprove', q);
    // 2026-09-23 待办 1.7 U4/U5：分公司领导的空态写「{单位}暂无待审批」
    try { this.setData({ scopeTag: require('../../utils/orgunits.js').scopeTag(require('../../utils/user.js').peekMe()) }); } catch (e) {}
    // 2026-09-23 返修 F7：从通知冷启动时 peekMe 还是空的——身份取回来再设一次（同看板兜底）
    require('../../utils/user.js').fetchMe().then(me => {
      const t = require('../../utils/orgunits.js').scopeTag(me);
      if (t !== this.data.scopeTag) this.setData({ scopeTag: t });
    }).catch(() => {});
  },

  onShow() {
    require('../../utils/route.js').restoreCtx(this, '/pages/planapprove/index');   // 2026-10-04 乙组 E10：父页被重建时恢复筛选 / 滚动 / 定位（一次性钥匙）
    // 走查 ⑫-1：非页签页也自己判一次岗位（分享卡片、小程序码、手打 URL 都能绕过入口）
    if (!R.guardPage(['boss'])) return;
    this._greet();
    var tb = this.selectComponent('#tabbar'); if (tb && tb.refresh) tb.refresh();
    this._loc = takeLocate('planapprove') || this._loc;
    // 2026-10-09 周报 E：从经营报告「等审批超过 N 小时」跳来（一次性钥匙）：待审只留报告点的那几张，按等待从久到短
    try {
      const rf = require('../../utils/reportjump.js').take('/pages/planapprove/index');
      if (rf) { this._rp = require('../../utils/reportjump.js').setOf(rf); this.setData({ rpTag: '等审批超 ' + (rf.hours || 24) + ' 小时 ' + rf.total + ' 张', seg: 'todo' }); }
    } catch (e) {}
    if (!live.fresh(this) || this._loc) this.load(null, 'show');   // 2026-10-16 R14：已有数据静默刷新，15 秒内刚成功读过不重拉（10-17 审核：带回程定位钥匙时照拉，d462）
    live.stop(this._live);
    this._live = live.start(() => this.load(null, true));
  },
  onHide() { live.stop(this._live); this._live = null; },
  onUnload() { live.stop(this._live); this._live = null; },
  // 2026-09-28 C3 验收（审核定）：focusCode 只在用户主动刷新时清（下拉刷新、点重试）；onShow 自动重载、轮询、办完刷新都不清
  onPullDownRefresh() { this.setData({ focusCode: '' }); dropCache(); this.load(() => wx.stopPullDownRefresh()); },
  // 2026-09-23 审核定（用户原话「立马刷新」，改规格-C1 第 70 行「原地留着」）：办完卡片当场移出「待审」，
  // 对勾下面带一句「已转到已处理」；不再留原地卡、不等下拉刷新
  _movedHost() {
    const h = PA.hostOf(this, () => { this.load(null, true); this.loadToday(); });   // 2026-10-05 甲-2 D09：办完连「今天要处理」一起刷
    h.ok = t => this.okSign((t ? t + '　' : '') + '已转到已处理');
    return h;
  },

  // 撤回申请：批准＝计划撤掉、随行提货单一并作废（2026-09-23 待办 C1：动作搬进 utils/planActs.js；「不同意」要写原因，只在详情里办）
  passWithdraw(e) {
    const wi = Number(e.currentTarget.dataset.i), w = this.data.withdraws[wi];
    if (!w) return;
    PA.passWithdraw(w, this._movedHost());
  },

  load(cb, silent) {
    const q = live.quiet(this, silent);   // 2026-10-16 R14：已有数据时静默——不置 loading:true，失败保留旧数据
    if (!q) this.setData({ loading: true });
    if (silent !== true) this.loadToday();   // 2026-10-05 甲-2 D09：轮询不重取待办
    // 指导价跟三份计划一起拉：少一次串行等待，且失败要浮出来——
    // 空价目表会让每一单都显示「取不到指导价」，那是假象，不是真没价。
    Promise.all([
      call('qPlans', { status: 'pending' }),
      call('qPlans', { status: 'approved' }).catch(() => []),
      call('qPlans', { status: 'rejected' }).catch(() => []),
      // 2026-09-24 定价技术修正 9（Y33）：取价、取单据失败不再吞成空——空价表会出「取不到指导价」、库龄算成 0，都是假象；失败走页面现成的「没加载出来，点此重试」
      fetchPricesFor(),
      call('qOrders', {}),
      // 锁货批准后是 locked：原来历史里看不到领导批过的锁货单（2026-09-11 审计）
      call('qPlans', { status: 'locked' }).catch(() => []),
      // 规格① 第七节：计划撤回申请也在这一页批（客户或业务经理提的）
      call('listRequests', { status: 'pending' }).catch(() => [])
    ]).then(([pend, ap, rj, prices, orders, lk, reqs]) => {
      // 2026-10-02 待办 1.7 补丁乙（隔离审查越5，审核 10-02）：分公司/科室领导拿到的入库单没有日期（_trim），库龄向服务端要按规格算好的
      // 2026-10-02 待办 1.7 A1（审核 10-02 清单 187）：服务端那份没取到给 null（不吞成 {} 按 0 天算），也不退回拿裁过的单子算 holdDaysOf——审批卡写「库龄未取到」
      if (!(Array.isArray(orders) && orders.some(o => o && o._trim))) return [pend, ap, rj, prices, orders, lk, reqs, undefined];
      return call('qUnitCost', { hold: true }).catch(() => null).then(uc => [pend, ap, rj, prices, orders, lk, reqs, (uc && uc.hold && typeof uc.hold === 'object') ? uc.hold : null]);
    }).then(([pend, ap, rj, prices, orders, lk, reqs, ucHold]) => {
      const day = today();
      const px = prices || [];
      const hold = ucHold === undefined ? holdDaysOf(orders || []) : ucHold;
      // 存下来：领导在这一页就地改米数、吨数之后，盈亏要跟着重算，不能还挂着改之前的数
      this._px = px; this._day = day; this._hold = hold;
      // 撤回申请卡：只挑计划撤回那一类。已出提货申请单的要加警示——库房那时可能已经在备货了。
      const retBy = {}; (ap || []).concat(lk || []).forEach(function (x) { if (x && x._id && x.retN) retBy[String(x._id)] = x.retN; });   // 问108-P 6：撤回卡回池数，服务端只给能批的人
      const withdraws = ((reqs || []).filter ? reqs : []).filter(function (r) {
        return r && r.kind === 'plan' && r.type === 'withdraw' && r.status === 'pending';
      }).map(function (r) {
        return {
          _id: r._id, rev: r.rev, code: r.planCode || r.orderCode || '（无编号）', planId: r.planId || '',   // 2026-09-23 待办 C1：卡身进详情
          byName: r.byLabel || r.byName || '', byRole: r.byRole === 'guest' ? '客户' : (r.byRole === 'sales' ? '业务经理' : ''),   // 2026-09-23 待办 1.8
          t: stamp(r.createTime), reason: r.reason || '',
          diffs: r.diffs || [],
          exported: r.exported === true,
          retTons: retBy[String(r.planId || '')] ? retBy[String(r.planId)].tons : '',
          retPre: retBy[String(r.planId || '')] && Number.isSafeInteger(retBy[String(r.planId)].preFen) ? (retBy[String(r.planId)].preFen / 1000000).toFixed(3) : ''
        };
      });
      this.setData({ withdraws: withdraws });

      // 问734：待确认价的锁价计划是领导的待办（点进详情确认价），不放「已完成」
      const lkAll = Array.isArray(lk) ? lk : [];
      const lkConfirm = lkAll.filter(x => x && x.priceState === 'confirming' && (x.acts || []).indexOf('confirmPlanPrice') >= 0);
      const lkDone = lkAll.filter(x => !(x && x.priceState === 'confirming'));
      const hist = (ap || []).concat(rj || []).concat(lkDone)
        .sort((a, b) => String(b.reviewTime || '') < String(a.reviewTime || '') ? -1 : 1)
        .slice(0, 10)
        .map(p => ({
          _id: p._id, rev: p.rev, schemeCode: p.schemeCode || '（无编号）',   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
          customerName: CUSTN.custOf(p),
          ok: p.status === 'approved' || p.status === 'locked',
          // 同理：slice(5,10) 切的是 UTC 日期，晚上八点以后办的事会记成前一天
          // 2026-09-24 C6（清单 A8）：状态词读 st.label（已批准 / 已批准（锁货待提）/ 已驳回），日期、单号、原因照旧拼
          meta: [mdOf(p.reviewTime), STV.label(p.st), p.status === 'approved' ? [p.code, p.saleCode].filter(Boolean).join('　') : (p.status === 'rejected' ? (p.reviewNote || '') : '')].filter(Boolean).join('　'),
          dot: p.status === 'locked' ? 'da' : (p.status === 'approved' ? 'dg' : 'dr'),   // 走查 C6：锁货用琥珀点
          w: Number(p.totalWeight || 0).toFixed(3),
          // 问112-L04／问113-P4：已完成裸行——第二行「单号 提交人 提交时间」，右端结论词（已通过／已驳回／锁货待提）
          who: p.byLabel || p.byName || '',
          at: require('../../utils/fmt.js').stampShort(p.createTime),
          ct: p.status === 'rejected' ? '已驳回' : (p.status === 'locked' ? '锁货待提' : '已通过'),
          bad: p.status === 'rejected',
          // 问108-P 6：已完成行加金额（万元）、毛利（元）；金额＝行分之和，毛利只用服务端 FIFO 算好的，没有就不出
          amtW: (function () { const rs = Array.isArray(p.rows) ? p.rows : []; return rs.some(function (r) { return (Number(r.quotePrice) || 0) > 0; }) ? (quoteSumCents(rs).c / 1000000).toFixed(3) : ''; })(),
          grossT: Number.isSafeInteger(p.doneGrossFen) ? (p.doneGrossFen < 0 ? '−' : '') + Math.abs(p.doneGrossFen / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '',
          grossNeg: Number.isSafeInteger(p.doneGrossFen) && p.doneGrossFen < 0
        }));
      // 2026-09-23 审核定：办完的不再原地留卡——服务端不在待审里的，当场就只在「已处理」里
      let pendRows = (pend || []).concat(lkConfirm);
      if (this._rp) {
        // 报告带来的筛选：只留编号在集合里的，等得最久的排前面；一张都不剩＝已处理或已无权（明说）
        pendRows = pendRows.filter(x => x && this._rp[x._id] === true).sort((a, b) => new Date(a.createTime).getTime() - new Date(b.createTime).getTime());
      }
      const sp = ABN.split(pendRows.map(function (x) { return fmtPlan(x, px, day, hold); }));   // 问088 L433：异常在前，计数给数格
      // 问1015／问1018 审批卡：公司领导、运维看多家时按单位分组，组头写单位名（不合计）；卡上不再重复写单位，每张卡各写自己的业务经理
      const BU = require('../../utils/bookunits.js'), N0 = BU.outUnit('').name, N1 = BU.outUnit(BU.HQ).name, N2 = BU.outUnit(BU.CS).name;   // 单位名取自 bookunits，不手写
      const UN = function (u) { u = String(u || ''); return /总部|本部/.test(u) ? N1 : (/集采/.test(u) ? N2 : (/贸易/.test(u) ? N0 : u)); };
      const RK = { [N0]: 0, [N1]: 1, [N2]: 2 };
      const rk = function (x) { const n = UN(x.unitTag); return n in RK ? RK[n] : 3; };
      const byUnit = function (arr) { return arr.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return (rk(a.x) - rk(b.x)) || (a.i - b.i); }).map(function (o) { return o.x; }); };
      const lAbn = byUnit(sp.list.slice(0, sp.abnN)), lNorm = byUnit(sp.list.slice(sp.abnN));
      const list = lAbn.concat(lNorm).map(function (x, i, a) {
        const n = x.unitTag ? UN(x.unitTag) : '';
        const prev = i > 0 && i !== sp.abnN ? (a[i - 1].unitTag ? UN(a[i - 1].unitTag) : '') : null;
        return Object.assign({}, x, { grpHead: n && n !== prev ? n : '', grpTone: n in RK ? ['a', 'b', 'c'][RK[n]] : 'a' });
      });
      live.ok(this);
      this.setData({ loading: false, error: false, list: list, done: hist, abnN: sp.abnN, normN: sp.normN, rpGone: !!this._rp && !list.length });
      this._syncSegs();
      this._todayRow();   // 2026-10-05 甲-2 D09
      this.aipApprove(pend || []);   // 问138 E、F
      this.ldrApprove(pend || []);   // 问141-01／02／08
      this.applyTodoLocate();
      this.aiRisk();
      cb && cb();
    }).catch(err => { if (q) { this.setData({ loading: false }); cb && cb(); return; } this.setData({ loading: false, error: true }); this._syncSegs(); if (!silent) alert('读取失败', err); cb && cb(); });   // 走查 V8
  },
  // 问138 E（贸易分公司领导：先批哪张）、F（公司领导：预付不足）；用本页已取的待审批计划，不另发请求。能批的才算，闸见 utils/aiproactive.js
  aipApprove(pend) {
    const mine = (Array.isArray(pend) ? pend : []).filter(p => p && (p.acts || []).indexOf('reviewPlan') >= 0);
    const now = Date.now();
    AIP.present(this, 'aip', ['tradeBoss', 'topBoss'], (me, who) => who === 'tradeBoss' ? [AIP.buildE(mine, now)] : [AIP.buildF(mine)]);
  },
  // 问141-01／02／08：亏损与卖低了（待审卡随卡带 ldr，服务端只给公司领导与运维）、客户预付额度快用满、库存页／指导价页条、每日开工简报。
  // 额度、库存、指导价三类都随本页取待办（qTodo，带 lead:1）一并回，不另发请求；取不到就只不出对应的条和格，其余照出，不造数。
  // 待批列表与待办两路谁后到谁触发汇总；自动弹等两路都有结果（待办失败也算有结果）再弹，免得弹出残缺的简报。
  ldrApprove(pend) {
    this._ldrPend = Array.isArray(pend) ? pend : [];
    this.ldrBuild();
  },
  ldrBuild() {
    if (!this._ldrPend) return;
    const pend = this._ldrPend, seq = (this._ldrSeq = (this._ldrSeq || 0) + 1);
    let P;
    try { P = require('../../utils/user.js').fetchMe(); } catch (e) { return; }
    Promise.resolve(P).then(me => {
      if (seq !== this._ldrSeq) return;
      if (!LD.seeOk(me)) { this.setData({ ldr: [], brief: null }); return; }
      const lead = this._lead || null;
      const s1 = LD.ldrStrip(pend);
      const cards = lead && lead.g25 && lead.g25.status === 'ok' ? LD.creditCards(lead.g25) : null;
      const s2 = LD.creditStrip(cards);
      const mine = pend.filter(p => p && (p.acts || []).indexOf('reviewPlan') >= 0);
      const br = LD.brief({ pendN: mine.length, abnN: this.data.abnN || 0, ldr: s1, cards: cards, strips: lead ? lead.strips : null, agedN: lead ? lead.agedN : null });
      this.setData({ ldr: [s1, s2].filter(Boolean), brief: br.rows.length ? br : null });
      if (br.rows.length && this._leadDone && !this._ldrTried) {
        this._ldrTried = true;
        if (LD.popClaim(Date.now(), me._openid || me.openid || me._id || me.role)) { this.setData({ briefShow: true }); this._tabHide(true); }
      }
    }).catch(() => {});
  },
  onLdr(e) {
    const d = e.detail || {}, it = d.item || {};
    if (d.id === 'ldr-01' && it.ref) goPlan(it.ref);
    else if (d.id === 'ldr-02') go('navigateTo', '/pages/climit/index', { what: '预付额度' });
  },
  onBriefOpen() { if (this.data.brief) { this.setData({ briefShow: true }); this._tabHide(true); } else require('../../utils/aiTradeNav.js').openList(); },   // 问563：简报没取到时入口行照出，点进去走建议列表
  onBriefClose() { this.setData({ briefShow: false }); this._tabHide(false); },
  // 简报半屏开着把嵌在页里的页签条藏掉：页签条 z-index 900 高于半屏 801，不藏会盖住半屏底部
  // 2026-10-26 d1783：挂在外壳页槽里（pg-approve）时没有 #tabbar，回落宿主页签条，同 settle
  _tabHide(on) { const tb = this.selectComponent('#tabbar') || (typeof this.getTabBar === 'function' && this.getTabBar()); if (tb) tb.setData({ hide: !!on }); },
  onBriefRow(e) {
    const r = ((this.data.brief || {}).rows || [])[Number(e.currentTarget.dataset.i)];
    if (!r) return;
    this.setData({ briefShow: false }); this._tabHide(false);
    if (r.to === 'plan' && r.ref) goPlan(r.ref);
    else if (r.to === 'climit') go('navigateTo', '/pages/climit/index', { what: '预付额度' });
    else if (r.to === 'inventory') go('navigateTo', '/pages/inventory/index' + (r.ref ? '?hl=' + encodeURIComponent(r.ref) : ''), { what: '库存页' });
    else if (r.to === 'prices') go('navigateTo', '/pages/prices/index', { what: '指导价' });
  },
  onAip(e) {
    const d = e.detail || {}, it = d.item || {};
    if (!it.ref) return;
    if (d.id === 'aip-E') {
      const hit = (this.data.list || []).filter(p => p._id === it.ref)[0];
      if (hit) { this.setData({ focusCode: hit.schemeCode, normOpen: this.data.normOpen || !hit.abnK }); focusScroll(); }
      else goPlan(it.ref);
    } else if (d.id === 'aip-F') goPlan(it.ref);
  },
  // 2026-10-09 周报 E：去掉报告带来的筛选
  rpClear() { this._rp = null; this.setData({ rpTag: '', rpGone: false }); this.load(); },
  retry() { this.setData({ focusCode: '' }); this.load(); },
  applyTodoLocate() {
    var loc = this._loc; if (!loc) return; this._loc = null;
    var set = {}; loc.codes.forEach(function (c) { set[c] = 1; });
    var list = this.data.list || [];
    var hit = list.filter(function (p) { return set[p.schemeCode]; })[0];
    if (!hit) return;
    if (loc.n === 1) {
      this.setData({ focusCode: loc.codes[0], normOpen: this.data.normOpen || !hit.abnK });   // 问088 L433：要定位的是折叠里的正常单，先展开
      focusScroll();
      require('../../utils/todolocate.js').openAfterFocus('planapprove', loc, loc.codes[0], '/pages/detail/index?plan=' + hit._id + '&from=planapprove');   // C3
    }
  },

  // AI 风险提示：读已生成的；没生成的补发一次（不等），隔 5 秒再读，最多 6 次。读不到就什么都不显示
  aiRisk() {
    AI.on().then(on => {
      if (!on) return;
      const ids = (this.data.list || []).map(p => p._id);
      if (!ids.length) return;
      AI.ask('qRisk', { planIds: ids }).then(rs => {
        const m = {};
        (rs || []).forEach(x => { if (x.hits && x.hits.length) m[x.planId] = x.text; });
        const has = {}; (rs || []).forEach(x => { has[x.planId] = 1; });
        const list = (this.data.list || []).map(p => Object.assign({}, p, { aiRisk: m[p._id] || '' }));
        this.setData({ list });
        const missing = ids.filter(id => !has[id]);
        if (missing.length && !this._aiAsked) { this._aiAsked = 1; missing.slice(0, 5).forEach(id => AI.fire('approveRisk', { planId: id })); }
        if (missing.length && (this._aiTries = (this._aiTries || 0) + 1) <= 6) { clearTimeout(this._aiT); this._aiT = setTimeout(() => this.aiRisk(), 5000); }
      });
    });
  },

  // 2026-09-23 待办 C1：批准搬进 utils/planActs.js（详情钉底栏同一个函数）。库存被扣走时照旧弹「库存不够 → 退回」（B4 offerReturn 原样）
  approve(e) {
    const pi = Number(e.currentTarget.dataset.p);
    const p = this.data.list[pi];
    if (!p || p.done) return;
    PA.approve(p, this._movedHost(), {
      rows: p.rows.map(r => ({ cat: r.cat, spec: r.cat === '螺纹钢' ? r.spec : String(r.spec || '').replace(r.cat, ''),
        grade: r.grade || '', weight: Number(r.weight) || 0, weightType: r.weightType || '',
        factory: r.factory || '', reachDate: r.reachDate || '', note: r.note || '',
        // 报价必须一起送回：不送的话后端拿到的行没有价，售价又退回按当日指导价暂估，前面填的全白填
        quotePrice: Number(r.quotePrice) || 0 }))
    });
  },

  onCardAction() {}
}; };
