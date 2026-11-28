const { fetchMe, peekMe, isBoss } = require('../../utils/user.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { getRole, setRole, setPreview, ROLE_NAME, ROLE_DESC, tabsOf, canVisit,
        isPurchase, isSales, todoArg } = require('../../utils/role.js');
const { call, askNotice, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
const { specShort } = require('../../utils/specs.js');
const { loadPriced, fundUsed } = require('../../utils/price.js');
const { monthRange } = require('../../utils/fmt.js');   // 本月按北京时间
const { goTodo: goTodoNav } = require('../../utils/todonav.js');   // 待办跳转：全项目一份
const live = require('../../utils/live.js');   // 待办红点跟着别的手机的动作走（2026-09-09 第 21 条）
const orgask = require('../../utils/orgask.js');   // 2026-09-23 待办 0.7 R4：补资料提示条四态
const mineGrid = require('../../utils/mineGrid.js');
const mineTools = require('../../utils/mineTools.js');   // 问117：更多工具、AI 与提醒设置两个二级页的旗标交接

const ORDER = ['boss', 'keeper', 'purchase', 'sales', 'admin', 'guest', 'wenxi'];
const thou = v => String(v).replace(/^(-?\d+)/, m => m.replace(/\B(?=(\d{3})+(?!\d))/g, ','));   // 2026-09-23 待办 1.11：面板数字千分位（规矩 6）

// 2026-09-23 待办 1.6 M8：「我的」页各入口按本机视角的开关，**全页只此一份**。
// 原来 render 和 pickRole 各写一遍，pickRole 漏了 canSettle / canSaleBill / canCustStock / bossOnly——
// 运维切成库管，卡上还挂着「结算」「开销售结算单」；切成领导，「经营报告」不出、「收发存」不消失，
// 预览看到的不是那个岗位真实看到的。两处都改成调它。
function roleFlags(role, me) {
  const PT = require('../../utils/permtable.js');
  const fund = (role === 'boss' || role === 'admin') && PT.fundSeeOk(me);
  const f = {
    // 九宫格三个入口各归各岗（2026-08-30 拆岗）：指导价 → 物采；出库定价 → 业务经理；预付额度只给领导、运维（2026-09-29 用户令：预付额度除领导、运维外全部关闭）
    canPrice: isPurchase(role),
    canQuote: isSales(role),
    // 2026-09-10 结算页从页签移为子页面，入口放这里（走查 R11：物采有「结算」页签，这里不再重复）
    canSettle: isSales(role),
    // 开销售结算单只给业务经理：定价、开单、四种导出都是他的活
    canSaleBill: isSales(role),
    // 预付额度页：2026-09-29 用户令：预付额度除领导、运维外全部关闭（原：除客户都能看）
    canFundView: role === 'sales' && PT.fundViewOk(me),   // 问736：业务经理只看额度，入口收在「更多工具」二级页，我的页格数不动（改额度仍只两类领导＋运维）
    canFund: fund,   // 2026-10-04 用户令：额度只公司领导、贸易分公司领导看（本人是领导且单位为全），运维、别的分公司/科室领导都关；服务端 getConfig 同判据
    // 问597 入口：集采、本部（付款方式单位）的领导与业务经理没有 canFund，另走客户额度页 custbook；贸易自营的业务经理、贸易分公司领导、别的单位一概不出（与 canFund 互斥）
    canCustLimit: fund && require('../../utils/curbook.js').get() !== 'self',   // 问1298-10：运维、公司领导（fundEditOk 档）选集采／本部时，同一组补「客户额度」进那本账的 custbook（与 canCustBook 互斥：它只给 !fund 的人）
    canCustBook: !fund && (role === 'boss' || role === 'sales') && !!me && require('../../utils/orgunits.js').unitPayTerm(me.orgUnit),
    canSfc: role === 'keeper' || role === 'boss' || role === 'admin',   // 收发存报表（马超 09-18：库管填）
    // 2026-09-23 待办 1.7 U9（审核定）：客户存货归公司领导范围，分公司/科室领导点进去永远是空的——这一行不给他
    // 2026-09-23 1.11 口径对齐（审核第 8 条）：改按权限表推（permtable.entryOk），不再单写「有单位标签就藏」；闻喜库走提货任务页、客户走自己的「我的存货」
    aiName: '山晋智能体建议', aiHead: '山晋', aiTail: '智能体建议',   // 10-10 Pc2路 P044④：照定稿图各岗同名（原 10-04 业务经理「AI建议」作废）
    canAiSet: role === 'boss' || role === 'keeper' || role === 'purchase',   // 10-16 审核裁定 J05：「建议设置」格放宽到服务端放行库存提醒的岗位（运维另按 isAdmin）；不是 ROLE_TABS 范围
    canAiTrade: role === 'boss' || role === 'keeper' || role === 'purchase' || role === 'sales',   // 10-04 待办 T07：业务工具格「山晋智能体建议」（运维另按 isAdmin）
    canRecent: require('../../utils/recentOps.js').entryOk(role),   // 2026-10-10 Codex 0003 第 10 项（P118）：我的最近操作给有本人记录和能力的岗位（能力表见 utils/recentOps.js，服务端只认本人＋在职）
    canUnitStock: role === 'sales' || role === 'admin',   // 10-04 20 号：单位寄存货给业务经理；10-29 用户令「运维必须全部功能都可以使用」加运维（服务端 unitOk/actsOf 已放行 admin）
    canCustStock: role !== 'guest' && role !== 'wenxi' && require('../../utils/permtable.js').entryOk({ role: role, orgUnit: (me && me.orgUnit) || '' }, 'custstock'),
    // 领导专属入口跟着**本机视角**走，运维切成库管预览时看到的就是库管真实看到的；服务端按 openid 认岗位，藏不藏都拦得住越权
    isBoss: role === 'boss' || role === 'admin',
    canRemindCfg: require('../../utils/permtable.js').fundSeeOk({ role: role, orgUnit: (me && me.orgUnit) || '' }),   // 2026-10-16 G10 提醒门槛：公司领导（含贸易分公司领导）与运维；服务端另按岗位拦
    bossOnly: role === 'boss',
    canBossReport: role === 'boss' || role === 'admin',   // 10-29 用户令：运维全部功能可用：经营报告入口（bossOnly 语义不动，仍只管领导专属的布局）
    canRecap: role === 'boss' || role === 'sales' || role === 'admin',   // 问088 L397 月度回顾：业务经理和领导，仅本人（服务端同岗位另拦）；10-29 用户令：运维全部功能可用
    canPref: role === 'sales' || role === 'keeper' || role === 'admin',   // 问088补 L315：偏好格给业务经理、库管；10-29 用户令：运维全部功能可用
    canClr: role !== 'wenxi',   // 问088补 L354：清理本机缓存（闻喜库不动）
    canAiMem: ['keeper', 'purchase', 'sales', 'boss', 'admin'].indexOf(role) >= 0,   // 2026-10-18 问085 AI 页第二批：AI 记住的、提醒设置；内部五个岗位（服务端同一份点名清单另拦）
    isPurchaseView: role === 'purchase'   // 走查 R9：运维要看到「当前岗位」卡
  };
  return Object.assign(f, require('../../utils/mineTools.js').layout(f));   // 问117：moreMode、showMore（更多工具格的位置与显隐）
}

const tbRefresh = t => { if (typeof t.getTabBar === 'function' && t.getTabBar()) t.getTabBar().refresh(); };
Page({
  data: {
    opsRows: [{ p: 'health', t: '运维健康' }, { p: 'usage', t: '使用记录' }, { p: 'plancols', t: '需求表列名' }, { p: 'expert', t: '专家观点' }],
    // 全局动效字段，由 app.js 的 Page 包装统一喂（utils/motion.js）：
    // gx/gy = 光斑跟手机倾斜的位移（L7）；pin = 切页签的进页转场（T1）
    gx: 0, gy: 0, pin: '',
    lite: require('../../utils/lite.js').lite(),

    me: null, name: '', position: '', company: '',
    profReq: null,   // 规格②：自己那条待审的资料修改（姓名要领导批）
    role: '', roleName: '', roleDesc: '', roles: [], tabs: '', ustat: '',
    // 2026-09-23 待办 1.11 G3：工牌卡——单位行（内部岗 = 所属单位；运维 / 缺时空）、本人手机号打码、运维预览中、面板三格（null = 整块不出）
    orgLine: '', maskPhone: '', previewing: false, stats: null,
    bar: [], tcs: [], ntN: 0,   // 问1258-03：滚动播报条目；问1263：任务中心五状态数
    arShow: false, arBal: '—',   // 2026-10-05 乙组 E14：通知行与角标
    // bossOnly：**只有领导**（不含运维）。2026-09-20 用户要「领导『我的』页精简」——
    // 要藏的那几项对运维仍然全留（运维顶班排查，看得越全越好）。
    // 为什么另起一个标而不改 isBoss：isBoss 是 `boss || admin`，待办红点那条链在用它（:88 :308），
    // 动它会连带改掉别的行为。**加一个标比改一个标安全。**
    bossOnly: false,
    isBoss: false, moreMode: '', showMore: false, canPref: false, canClr: false, clrOpen: false, clrD: 0, clrP: 0, canAiMem: false, canRecap: false, canRemindCfg: false, isAdmin: false, aiDot: false, aiName: '山晋智能体建议', canPrice: false, canQuote: false, canFund: false, canCustLimit: false, canCustBook: false, canSfc: false, todo: 0, todoUser: 0, todoReq: 0,
    canSaleBill: false, canCustStock: false, canUnitStock: false,
    // 我的待办：mine 是卡在自己这儿的，others 只有领导/运维有（全链，每条标着卡在谁那儿）
    tdLoad: true, tdErr: false, tdMine: [], tdOthers: [], tdTotal: 0, tdMaxDays: 0, wOpen: false, wFx: false,   // wOpen/wFx：2026-10-06 wfi 钱包卡栈展开收起（只管样子）；tdErr：走查 V8，接口失败不能显示成「暂无待办」
    // 销项发票导入弹层（2026-09-19 弹层化）：从待办「销项票没开」当场在本页开，零跳转
    siOpen: false, siWrite: false,
    // 进项发票核销弹层（2026-09-19 弹层化）：待办「进项票没核销」当场在本页开
    ivOpen: false, ivWrite: false,
    // 结算对账弹层（2026-09-20）：进项票弹层里「去导入结算单」就地开这个，不跳结算整页
    seOpen: false, seWrite: false,
    // 到货通知单弹层（2026-09-20）：内容在 components/arrival-sheet，这里只留开关和日期跨度
    arrOpen: false, arrFrom: '', arrTo: '',
    // 2026-10-04 夜（D28）：核实到货弹层 verify-sheet 已删（服务端不再发 go:'verify' 待办，入口早不可达）；云端 verifyOrder 保留
    ihOpen: false, ihList: [],
    proxyOpen: false,   // 问353 替谁办选人半屏
    setOpen: false,   // 设置弹层（2026-09-20）：点开、改一下、关掉
    // 批量封账关闭（2026-09-20）：逐笔列出来看一眼再确认，不做"一键关掉全部"
    sealOpen: false, sealRows: [], sealWhy: '', sealErr: '', sealBusy: false, sealLoading: false,
    // ── 物采视角（C-26）──
    isPurchaseView: false,
    purchaseRecent: [],
    pHeroTons: '0.000',
    pHeroCars: 0,
    pHeroFund: '—',
    ntDot: false,   // 问1258-02：铃红点，未读>0 才亮
    _firstShow: true
  },


  onHide() { this.setData({ pin: '' }); live.stop(this._live); this._live = null; },
  onUnload() { live.stop(this._live); this._live = null; },

  onShow() {
    try { if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh(); } catch (e) {}   // 问1096：底栏高亮放 onShow 第一句，后面任何一句抛错或提前 return 都不影响
    this.loadAiDot();
    this.loadNtDot();   // 问1258-02：身份卡铃上的红点只在未读数大于 0 时亮
    this.loadTcs();   // 问1263：待办下五状态数
    this.loadAr();   // 问911：头部只剩应收入口，通知／待办等三格已去
    this.loadProfReq();   // 规格②：有没有待审的资料修改
    if (this.data._firstShow) { this.setData({ pin: 'pagein', _firstShow: false }); }
    tbRefresh(this);
    // 从审批页批完一批返回时必须重算红点，不能被 8 秒节流挡着还显示旧数
    this._todoAt = 0;
    if (!live.fresh(this)) this.load();   // 2026-10-16 R14：15 秒内刚成功读过不重拉
    live.stop(this._live);
    this._live = live.start(() => { this._todoAt = 0; this.loadTodo(); this.loadBadge(); this.loadNtDot(); this.loadTcs(); this.loadAr(); if (isPurchase(getRole())) this.loadPurchaseView(); });
  },

  // 问1258-02：铃上红点读 utils/notice.js 的 unread()，大于 0 才显示，等于 0 不显示（不做常亮假提示）
  loadNtDot() {
    require('../../utils/notice.js').unread().then(n => { this.setData({ ntDot: Number(n) > 0, ntN: Math.max(0, Number(n) || 0) }, () => this._bar()); }, () => {});
  },

  // 问1258-03：滚动播报条目——待办（最前一条）、通知未读、我的任务、应收账款，都取已有数据；没有数的那条不播，全无则整条不出
  _bar() {
    const d = this.data, a = [];
    const m = (d.tdMine || []).filter(x => x && x.go !== 'salesfix' && x.go !== 'retryTodo' && Number(x.n) > 0)[0];
    if (m) a.push({ k: 'td', t: m.label + '　' + m.n + ' 笔' + (m.maxDays >= 2 ? '，最长 ' + m.maxDays + ' 天' : '') });
    if (d.ntN > 0) a.push({ k: 'nt', t: '通知　' + d.ntN + ' 条未读' });
    const t = (d.tcs || []).filter(x => x.g === 'mine')[0];
    if (t && t.n !== '未知' && Number(t.n) > 0) a.push({ k: 'tk', t: '我的任务　' + t.n + ' 件待办' });
    if (d.arShow && d.arBal !== '—') a.push({ k: 'ar', t: '应收账款　' + d.arBal + ' 万元' });
    if (JSON.stringify(a) !== JSON.stringify(d.bar)) this.setData({ bar: a });
  },
  barTap(e) {
    const k = e.currentTarget.dataset.k;
    if (k === 'td') {
      const m = (this.data.tdMine || []).filter(x => x && x.go !== 'salesfix' && x.go !== 'retryTodo' && Number(x.n) > 0)[0];
      if (m) this.goTodo({ currentTarget: { dataset: { go: m.go, from: m.dateFrom, to: m.dateTo, items: m.items, n: m.n } } });
    } else if (k === 'nt') go('navigateTo', '/pages/notices/index', { what: '通知', hard: true });
    else if (k === 'tk') go('navigateTo', '/pages/taskcenter/index?g=mine', { what: '任务中心', hard: true });
    else if (k === 'ar') this.goArBook();
  },
  // 问1263：任务中心五状态数（读 qTaskIndex 各组 count，与任务中心页同源；闻喜库不读；读不到整条不出）
  loadTcs() {
    const role = getRole();
    if (role === 'wenxi') return;
    if (this._tcAt && Date.now() - this._tcAt < 8000) return;
    this._tcAt = Date.now();
    const CB = require('../../utils/curbook.js');
    call('qTaskIndex', CB.get() === 'self' ? { limit: 1 } : { limit: 1, book: CB.get() }).then(d => {
      if (getRole() !== role) return;
      const g = (d && d.groups) || {};
      const KS = ['mine', 'waiting', 'started', 'exception', 'completed'], NMS = ['该我办', '等别人办', '已开始', '有异常', '已完成'];   // 与任务中心 GROUPS 同序（组名是接口键，不是状态码表）
      const tcs = KS.map((k, i) => { const x = g[k] || {}; const ok = x.state === 'ready' || x.state === 'empty'; return { g: k, name: NMS[i], n: ok ? String(Number(x.count) || 0) : '未知', er: k === 'exception' && ok && Number(x.count) > 0 }; });
      this.setData({ tcs: tcs }, () => this._bar());
    }, () => { this._tcAt = 0; });
  },
  goTc(e) { go('navigateTo', '/pages/taskcenter/index?g=' + e.currentTarget.dataset.g, { what: '任务中心', hard: true }); },

  load() {
    // 先用缓存画一版（零延迟），再一次 qPageBoot 全量刷新（09-10 性能优化）
    const cached = peekMe();
    if (cached) this.render(cached);

    // 2026-10-06 wfr A1：带 todoArg()（运维预览时 as），和 loadTodo、底栏角标同一份参数——首屏待办、30 秒刷新、角标三处一致
    call('qPageBoot', Object.assign({ page: 'mine' }, todoArg())).then(d => {
      // 2026-10-06 wfr 乙 #8：没回数据 / 没带待办不再停在「加载中」或画成「暂无待办」——出读失败行，点一下重取
      if (!d) { this._tdFail(); return; }
      // 身份
      if (d.me !== undefined) this.render(d.me);
      // 待办卡片
      if (d.todo) this._setTodo(d.todo);
      else this._tdFail();
      // 红点（2026-09-23 待办 1.12 G5：服务端已按新口径算——运维分两块，其余只数本人提交的待审申请）
      if (d.badge !== undefined) {
        this._todoAt = Date.now();
        this._todoBoss = this.data.isBoss;
        this.setData({ todo: d.badge, todoUser: d.badgeUser || 0, todoReq: d.badgeReq || 0 });
      }
      // 2026-09-23 待办 1.11 G6：面板三格（物采用下面 p-hero 那组数，不走这里）
      // 2026-09-23 1.11 返修（隔离审查员）：运维预览别的岗时，服务端算的是**运维自己**的数——预览中面板三格不出
      if (!isPurchase(getRole())) this.setData({ stats: !this.data.previewing && Array.isArray(d.stats) && d.stats.length ? d.stats : null });
      // 物采视角
      if (d.purchaseFlow || d.config) {
        this._renderPurchaseView(d.purchaseFlow, d.config);
      } else if (this.data.purchaseRecent && this.data.purchaseRecent.length) {
        // 问1300-09：换到别的账后首屏不再带本月入库（那是自营账物采视角）——上一本账留下的最近入库、本月吨车数一并清掉，不留旧账数
        this.setData({ purchaseRecent: [], pHeroTons: '0.000', pHeroCars: 0 });
      }
    }).catch(() => {
      this._tdFail();
    });
  },

  // 从 qPageBoot 返回的数据渲染物采视角（09-10）
  _renderPurchaseView(flowData, configData) {
    // qPageBoot 的 purchaseFlow 就是 qFlow 的第一页数组（2026-09-11 审计：原来读 .list，永远是空）
    const all = Array.isArray(flowData) ? flowData : ((flowData && flowData.list) || []);
    const ins = all.filter(o => o.mode === 'in');
    let tons = 0, cars = 0;
    ins.forEach(o => {
      tons += (o.totalWeight || 0);
      cars += (o.items ? o.items.length : 1);
    });
    const recent = ins.slice(0, 5).map(o => ({
      _id: o._id,   // 走查 G20：点一行进单据详情
      code: o.code || '',
      weight: (o.totalWeight || 0).toFixed(3),
      specLine: (o.items || []).map(it => specShort(it.spec)).filter(Boolean).join('、') || '—',
      date: (o.date || '').slice(5) || ''
    }));
    const patch = {
      isPurchaseView: getRole() === 'purchase',   // 走查 R9：运维不按物采显示
      purchaseRecent: recent,
      pHeroTons: tons.toFixed(3),
      pHeroCars: cars
    };
    this.setData(patch);
    // 首屏那一页只有最近 20 条、也不带指导价：整月合计与预付额度一律交给 loadPurchaseView
    // 按全量单据 + 指导价重算（原来这里 fundUsed(all) 没传价格表，可用额度虚高）
    this.loadPurchaseView();
  },

  // 待办单独取：它要全量扫单据和计划，比身份慢，不该拖住整页
  loadTodo() {
    call('qTodo', todoArg()).then(d => {
      if (!d) { this._tdFail(); return; }   // 2026-10-06 wfr 乙 #8：空回包不画成「暂无待办」
      this._setTodo(d);
    }).catch(() => this._tdFail());
  },
  // 2026-10-16 R14：已经有待办在屏上时，轮询 / 回到页面读失败不把卡片换成「没加载出来」，保留旧数据
  _tdFail() { if (this._tdHas) return; this.setData({ tdLoad: false, tdErr: true }); },
  // 首屏 qPageBoot 和 loadTodo 共用这一份落数（2026-10-06 wfr A1）
  // B3：某一行自己读失败（服务端 n:'—'）不画「— 笔」——照全站读失败口径写「没加载出来，点此重试」，点它重取
  _setTodo(d) {
    const fx = list => (list || []).map(x => (x && x.n === '—') ? Object.assign({}, x, { nText: '加载失败，重试', go: 'retryTodo', weight: 0, hint: '', maxDays: 0, items: [] }) : x);
    this._tdHas = true; live.ok(this);
    this.setData({
      tdLoad: false, tdErr: false,
      tdMine: fx(d.mine),
      tdOthers: fx(d.others),
      tdTotal: d.total || 0,
      tdMaxDays: d.maxDays || 0
    }, () => this._bar());
  },
  // 走查 V8：待办没加载出来，点一下重取
  retryTodo() {
    this._tdHas = false; this._liveOkAt = 0; this.setData({ tdLoad: true, tdErr: false });
    this.loadTodo();
  },

  // ── 待办卡片滑动：WXS 渲染层处理手势，回调同步索引 ──
  // 滑动后若一直没点，标记要自己过期：否则滑一下切卡（不产生 tap），
  auditDupCode() {
    wx.showLoading({ title: '扫描全量单据…' });
    submitFlow('auditDupCode').then(d => {
      wx.hideLoading();
      var lines = [];
      var cs = d && d.counters;
      lines.push('【counters 集合】' + (cs ? (cs.collection === true ? '存在' : cs.collection === false ? '⚠️ 不存在' : '未知') : '未知'));
      if (cs && cs.keys) cs.keys.forEach(function (k) { var hint = /^(RK|ZF)-/.test(k.key) ? '今日首单前正常' : '本月首单前正常'; lines.push('  ' + k.key + ' seq=' + (k.seq === null ? '无' : k.seq) + (k.docExists ? '' : ' ⚠️(' + hint + ')')); });
      lines.push('扫描：单据 ' + (d.totalOrders || 0) + ' / 计划 ' + (d.totalPlans || 0));
      var g1 = d.group1_dupCode || [], g2 = d.group2_dupTicket || [];
      var g3 = d.group3_codeTicketMismatch || [], g4 = d.group4_planOrderMismatch || [];
      var pdup = d.dupPlanCodes || [];
      lines.push('');
      var fmt = function (r) { return '  ' + r.date + ' ' + r.truck + ' ' + r.weight + '吨 ' + r.party + (r.voided ? ' 已废' : r.sealed ? ' 已封' : '') + (r.settle === 'settled' ? ' 已结' : ''); };
      lines.push('【1】code 重复：' + g1.length + ' 组');
      g1.forEach(function (g) { lines.push('⚠️ ' + g.tag + ' ×' + g.rows.length); g.rows.forEach(function (r) { lines.push(fmt(r)); }); });
      lines.push('【2】ticketNo 重复：' + g2.length + ' 组');
      g2.forEach(function (g) { lines.push('⚠️ ' + g.tag + ' ×' + g.rows.length); g.rows.forEach(function (r) { lines.push(fmt(r)); }); });
      lines.push('【3】code≠ticketNo：' + g3.length + ' 条');
      g3.slice(0, 20).forEach(function (r) { lines.push('  code=' + r.code + ' ticket=' + r.ticketNo + ' show=' + r.showCode + ' ' + r.date + ' ' + r.truck); });
      if (g3.length > 20) lines.push('  …共 ' + g3.length + ' 条，完整列表见导出');
      lines.push('【4】计划号≠单据号：' + g4.length + ' 条');
      g4.slice(0, 20).forEach(function (r) { lines.push('  单=' + r.showCode + ' 计划存=' + r.planOrderCode + ' ' + r.date + ' ' + r.truck); });
      if (g4.length > 20) lines.push('  …共 ' + g4.length + ' 条');
      var g5 = d.group5_exportOrphans || [];
      var g6 = d.group6_noPickupCode || [];
      lines.push('【5】exports 孤儿号：' + g5.length + ' 条');
      if (g5.length && g5[0] && g5[0].error) { lines.push('  ⚠️ ' + g5[0].error); }
      else { g5.slice(0, 20).forEach(function (r) { lines.push('  ' + r.code + ' ← ' + r.fileName + ' (' + r.by + ')'); }); }
      if (g5.length > 20) lines.push('  …共 ' + g5.length + ' 条，完整列表见导出');
      lines.push('【6】导不出提货申请单（无合法SJTH号）：' + g6.length + ' 条');
      g6.slice(0, 20).forEach(function (r) { lines.push('  ' + r.code + ' ' + r.date + ' ' + r.truck + ' ' + r.weight + '吨'); });
      if (g6.length > 20) lines.push('  …共 ' + g6.length + ' 条');
      if (pdup.length) {
        lines.push('【7】计划号重复：' + pdup.length + ' 组');
        pdup.forEach(function (g) { lines.push('⚠️ ' + g.code + ' ×' + g.plans.length); g.plans.forEach(function (p) { lines.push('  ' + p.status + ' → ' + (p.orderCode || '无')); }); });
      }
      var g8 = d.group8_closeAllLeak || [];
      lines.push('【8】closeAll 漏闭环（09-06 快照 bug）：' + g8.length + ' 条');
      g8.forEach(function (r) {
        var st = r.orderStatus ? ('wb=' + (r.orderStatus.wbConfirmed ? 'Y' : 'N') + ' wx=' + (r.orderStatus.wxStatus || '-') + ' settle=' + (r.orderStatus.settle || '-')) : '单据不存在';
        var line = '  计划=' + r.planCode + ' → order=' + (r.orderExists ? r.orderCode + ' ' + r.orderWeight + '吨 ' + st : r.orderId.slice(0, 8) + '… 不存在');
        if (r.relink && r.relink.status === 'auto') line += ' ✦可重挂→' + r.relink.targetCode;
        else if (r.relink && r.relink.status === 'manual') line += ' ⊘' + r.relink.reason;
        lines.push(line);
      });
      this._g8Data = g8;
      var autoLinks = g8.filter(function (r) { return r.relink && r.relink.status === 'auto'; });
      if (autoLinks.length) lines.push('\n✦ ' + autoLinks.length + ' 条可自动重挂（点"重挂"试跑）');
      var hasIssue = g1.length || g2.length || g3.length || g4.length || g5.length || g6.length || pdup.length || g8.length;
      if (!hasIssue) lines.push('\n✓ 未发现异常');
      this._auditData = d;
      var self = this;
      var role = getRole();
      var showRelink = autoLinks.length && (role === 'admin');
      // 2026-09-21 审核派：JH-202609-003 一次性确定性修复。第 8 组还列着它（孤儿）才给，运维才给。
      // 系统弹窗按钮最多 4 个字，写不下单号，所以在正文末尾点明这颗「修复」修的是哪一张。
      var showFix003 = role === 'admin' && g8.some(function (r) { return r.planCode === 'JH-202609-003' && !r.orderExists; });
      if (showFix003) lines.push('\n点「修复」＝把 JH-202609-003 挂到 SJTH-202609-007（盖章纸+库房台账+自检导出已确认同一车）');
      if (hasIssue) {
        modal({ title: '单号自检', content: lines.join('\n'), confirmText: showFix003 ? '修复' : showRelink ? '重挂' : '导出明细', cancelText: '关闭', success: function (res) {
          if (res.confirm && showFix003) self._fixJH003();
          else if (res.confirm && showRelink) self._relinkG8();
          else if (res.confirm) self._exportAudit();
        } });
      } else { alert('单号自检', lines.join('\n')); }
    }).catch(function (err) { wx.hideLoading(); alert('单号自检没跑成', err); });
  },
  _exportAudit() {
    var d = this._auditData;
    if (!d || !d.allRows) return;
    var hdr = '账本\tcode\tticketNo\t界面显示号\t日期\t车牌\t客户\t件数\t吨数\t状态\t结算\t计划号\t计划存的单号';
    var stat = function (r) { return r.voided ? '已废' : r.sealed ? '已封' : '在用'; };
    var tsvRows = [hdr];
    (d.allRows || []).forEach(function (r) {
      tsvRows.push([r.book || '', r.code, r.ticketNo, r.showCode, r.date, r.truck, r.party, r.pieces, r.weight,
        stat(r), r.settle || '', r.planCode, r.planOrderCode].join('\t'));
    });
    var content = tsvRows.join('\n');
    var fs = wx.getFileSystemManager();
    var fp = wx.env.USER_DATA_PATH + '/audit_codes.txt';
    fs.writeFileSync(fp, content, 'utf8');
    wx.shareFileMessage({ filePath: fp, fileName: '单号自检明细（含自营、集采、本部三本账）.txt',
      success: function () {},
      fail: function () { wx.setClipboardData({ data: content }); alert('分享失败', '已复制到剪贴板'); }
    });
  },
  // 身份已三方确认，点一下直接写，不再弹试跑（审核定）。写完重跑自检，第 8 组这条应当消失。
  _fixJH003() {
    var self = this;
    wx.showLoading({ title: '修复中…' });
    submitFlow('fixJH003', {}).then(function () {
      wx.hideLoading();
      alert('修复完成', 'JH-202609-003 已挂到 SJTH-202609-007，重新运行自检');
      self.auditDupCode();
    }).catch(function (err) { wx.hideLoading(); alert('修复失败', err); });
  },
  _relinkG8() {
    var g8 = this._g8Data || [];
    var autos = g8.filter(function (r) { return r.relink && r.relink.status === 'auto'; });
    if (!autos.length) { alert('重挂', '没有可自动重挂的条目'); return; }
    var first = autos[0];
    var desc = '计划 ' + first.planCode + ' → ' + first.relink.targetCode + '\n\n先试跑，确认无误再执行写入。';
    var self = this;
    modal({ title: '重挂试跑', content: desc, confirmText: '试跑', cancelText: '取消', success: function (res) {
      if (!res.confirm) return;
      wx.showLoading({ title: '试跑中…' });
      submitFlow('relinkPlan', { plan: first.planCode, target: first.relink.targetId }).then(function (d) {
        wx.hideLoading();
        var info = '试跑通过\n客户：' + d.match.party + '\n日期：' + d.match.planDate + '→' + d.match.orderDate + '\n吨数：' + d.match.weight + '\n规格：' + d.match.specs + '\n\n确认执行写入？';
        modal({ title: '确认重挂', content: info, confirmText: '执行', cancelText: '取消', success: function (r2) {
          if (!r2.confirm) return;
          wx.showLoading({ title: '写入中…' });
          submitFlow('relinkPlan', { plan: first.planCode, target: first.relink.targetId, apply: 'RELINK-GO' }).then(function () {
            wx.hideLoading();
            alert('重挂完成', '重新运行自检');
            self.auditDupCode();
          }).catch(function (err) { wx.hideLoading(); alert('写入失败', err); });
        } });
      }).catch(function (err) { wx.hideLoading(); alert('试跑失败', err); });
    } });
  },
  logout() { require('../../utils/user.js').askLogout(); },
  // 设置弹层（2026-09-20）：两个纯显示态方法。上面那四个（goProfile/openNotice/pickRole/logout）一个没改。
  openSeal() {
    this.setData({ sealOpen: true, sealRows: [], sealWhy: '', sealErr: '', sealLoading: true });
    this._tabHide(true);
    call('qSealable', { kind: 'inNoPhoto' })
      .then(d => this.setData({ sealRows: (d && d.rows) || [], sealLoading: false }))
      .catch(err => this.setData({ sealLoading: false, sealErr: String((err && err.message) || err) }));
  },
  closeSeal() { if (this.data.sealBusy) return; this.setData({ sealOpen: false }); this._tabHide(false); },
  onSealWhy(e) { this.setData({ sealWhy: e.detail.value, sealErr: '' }); },
  doSeal() {
    const d = this.data;
    if (d.sealBusy || !d.sealRows.length) return;
    const why = String(d.sealWhy || '').trim();
    if (why.length < 2) { this.setData({ sealErr: '写一句为什么关掉（半年后翻账要靠它）' }); return; }
    this.setData({ sealBusy: true, sealErr: '' });
    submitFlow('sealTodo', { ids: d.sealRows.map(x => x.id), why: why })
      .then(r => {
        const n = ((r && r.done) || []).length;
        this.setData({ sealBusy: false, sealOpen: false });
        this._tabHide(false);
        modal({ title: '已关闭 ' + n + ' 笔', showCancel: false,
          content: '它们不再出现在待办里。账上的数一个没动；要放回来，在那张单的详情页点「重新打开」。' });
        this.loadTodo && this.loadTodo();
      })
      .catch(err => { if (err && err.unknown) alert('', err, { form: true });   // 2026-10-05 wsf ⑥补：结果未明，弹层里原字照留，另接共用三条出路，同结果未明共用提示
        this.setData({ sealBusy: false, sealErr: String((err && err.message) || err) }); });
  },

  openSettings() { this.setData({ setOpen: true }); this._tabHide(true); },
  closeSettings() { this.setData({ setOpen: false }); this._tabHide(false); },
  // 问353：替谁办（只运维；服务端 asUid 另有闸，这里只是不露入口）
  openProxy() { if (!this.data.isAdmin) return; this.closeSettings(); this.setData({ proxyOpen: true }); this._tabHide(true); },
  closeProxy() { this.setData({ proxyOpen: false }); this._tabHide(false); },
  pickProxy(e) {
    if (!this.data.isAdmin) return;
    this.setData({ proxyOpen: false }); this._tabHide(false);
    require('../../utils/proxy.js').enter(e.detail);
  },
  // 2026-09-23 待办 1.6 M4/M5：设置弹层里的两件运维专属，先关设置弹层再去——不许弹层叠弹层，返回时也不留开着的弹层
  setSeal() { this.closeSettings(); this.openSeal(); },
  setAiStats() { this.closeSettings(); this.goAiStats(); },
  // 2026-10-05 运维乙档：修数据四页 + 我的最近操作，都在分包 pages/opsfix；只运维（入口 wx:if isAdmin，页里 guardPage，服务端再判）
  // 2026-10-10 Codex 0003 第 10 项：我的最近操作改按 canRecent（有本人记录和能力的岗位）；修数据四页仍只运维
  goOps(e) {
    const p = e.currentTarget.dataset.p;
    if (p === 'recent' ? !this.data.canRecent : (!this.data.isAdmin || ['plan', 'merge', 'transfer', 'phone'].indexOf(p) < 0)) return;
    if (this.data.setOpen) this.closeSettings();
    go('navigateTo', '/pages/opsfix/' + p, { what: '这一页' });
  },
  // 2026-10-16 N01/N02/N03：运维看板类二级页（健康、使用记录）单独一个入口，仅运维；不并进 goOps 的修数据四页
  goBoard(e) {
    const p = e.currentTarget.dataset.p;
    if (p === 'patrol' ? !this.data.isBoss : (!this.data.isAdmin || ['health', 'usage', 'plancols', 'expert'].indexOf(p) < 0)) return;   // 2026-10-23 L436：巡检运维和公司领导都能进，服务端再判
    if (this.data.setOpen) this.closeSettings();
    go('navigateTo', '/pages/opsfix/' + p, { what: '这一页' });
  },
  // 协议两条照 pages/register:46 现成的一行，不另写
  openService() { go('navigateTo', '/pages/agreement/index?type=service', { what: '协议页' }); },
  openPrivacy() { go('navigateTo', '/pages/agreement/index?type=privacy', { what: '协议页' }); },

  // 每条待办点进去直达该干活的那一页：跳转表收在 utils/todonav.js，全项目一份
  // （2026-09-19 改横滑后无需再防「滑动误触发点击」：原生 scroll-view 滚动中不派发 tap）
  goTodo(e) {
    const ds = e.currentTarget.dataset;
    if (ds.go === 'retryTodo') { this.retryTodo(); return; }   // 2026-10-06 wfr B3：读失败那一行点一下重取
    // 弹层化（2026-09-19）：销项票没开这条不跳走，就在「我的」页当场开弹层——业务经理没有 settle 页签，
    // 跳走反而绕远；在原页弹才是零跳转。can-write 按当前视角算，写权限服务端还会再拦一道。
    if (ds.go === 'saleinvoice') { this.setData({ siOpen: true, siWrite: isSales(getRole()) }); this._tabHide(true); return; }
    if (ds.go === 'invoice') { this.setData({ ivOpen: true, ivWrite: isPurchase(getRole()) }); this._tabHide(true); return; }
    // 到货通知单（2026-09-20）：库管的这条待办也出现在「我的」，就地开，不跳流水页
    if (ds.go === 'arrival') {
      this.setData({ arrOpen: true, arrFrom: ds.from || '', arrTo: ds.to || '' });
      this._tabHide(true); return;
    }
    // 2026-09-26 第 78 条：旧版登记待核——就地开弹层，不跳页
    if (ds.go === 'inboundHold') { this.setData({ ihOpen: true, ihList: ds.items || [] }); this._tabHide(true); return; }
    goTodoNav(ds.go, ds);
  },
  // 2026-10-06 wfi 钱包卡栈（动效 08）：收着时点后面露边的卡＝展开全部；展开后或点最前一张＝照原 goTodo 跳转；点「我的待办」收起
  wTap(e) {
    if (!this.data.wOpen && !e.currentTarget.dataset.f) { this.setData({ wOpen: true, wFx: true }); return; }
    this.goTodo(e);
  },
  wFold() { if (this.data.wOpen) this.setData({ wOpen: false, wFx: true }); },
  // 2026-10-06 wfi（五页预览 4-1 帧③）：「补不了」挪到业务经理待办卡上——动作照搬改单页 cannotFix（cannotFixSales），不新写服务端
  noop() {},
  goFix(e) { goTodoNav('salesfix', { items: [{ _id: e.currentTarget.dataset.id }] }); },
  onFixWhy(e) { (this._fixWhy = this._fixWhy || {})[e.currentTarget.dataset.id] = e.detail.value; },
  cantFix(e) {
    const id = e.currentTarget.dataset.id;
    const why = String((this._fixWhy || {})[id] || '').trim();
    if (this._cfBusy || !id) return;
    if (why.length < 2) { wx.showToast({ title: '请写原因', icon: 'none' }); return; }
    this._cfBusy = true;
    submitFlow('cannotFixSales', { id: id, reason: why }).then(() => { this._cfBusy = false; delete this._fixWhy[id]; this._refreshTodo(); },
      err => { this._cfBusy = false; alert('没能交回库管', err); });
  },
  // 弹层关闭：清开关（reset 在组件内 observers.show 里做）
  closeSi() { this.setData({ siOpen: false }); this._tabHide(false); },
  closeIv() { this.setData({ ivOpen: false }); this._tabHide(false); },
  // 进项票弹层里「去导入结算单」：就地换开结算对账弹层（2026-09-20 A 第一段）。
  // 原来那条是 reLaunch 去结算整页——清栈、回不来，人还得自己摸回来。
  onIvGoSettle() { this.setData({ ivOpen: false, seOpen: true, seWrite: isPurchase(getRole()) }); this._tabHide(true); },
  closeSe() { this.setData({ seOpen: false }); this._tabHide(false); },
  onSeDone() { this.setData({ seOpen: false }); this._tabHide(false); },
  closeArrival() { this.setData({ arrOpen: false }); this._tabHide(false); },
  closeHold() { this.setData({ ihOpen: false }); this._tabHide(false); },
  onVerifyDone() { this._todoAt = 0; this.loadTodo(); },
  onArrivalDone() { this.setData({ arrOpen: false }); this._tabHide(false); this._todoAt = 0; this.loadTodo(); },
  // 弹层开着把悬浮页签条藏掉：页签条 z-index 900 高于弹层 801，不藏会盖住弹层底部按钮（同流水页 _tabHide）
  _tabHide(on) {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ hide: !!on });
  },
  // 回填/核销成功：待办和红点都要跟着更新（审核验收点③：关掉后待办数字要变）
  onSiDone() { this._refreshTodo(); },
  onIvDone() { this._refreshTodo(); },
  _refreshTodo() {
    this._tdHas = false; this._liveOkAt = 0; this.setData({ tdLoad: true });
    this.loadTodo();
    this.loadBadge();
    tbRefresh(this);
  },


  render(me) {
      const boss = isBoss(me);
      const admin = !!(me && me.role === 'admin');
      // 自愈：页签视图开关现在只给运维。非运维若此前切过视角，本机会卡在错的页签上
      // 且没处切回来——每次进「我的」把本机视角对回服务端认的岗位。
      if (!admin && me && me.role && getRole() !== me.role) {
        setPreview(false);
        require('../../utils/intent.js').clearAll(); require('../../utils/submitFlow.js').clearFlow();   // 2026-09-24 C2 2-1：换身份视角，旧身份的本机意图、提交编号全清（路由表 §3.7）
        setRole(me.role);
        // 改成客户要立刻送去现货页：客户没有任何页签（tabsOf('guest') 返回空数组），
        // 只 refresh 的话页签栏整条变空白，人还停在「我的」这个 tab 页上，一个出口都没有。
        if (me.role === 'guest') { go('reLaunch', require('../../utils/slot.js').slotOf('/pages/customer/index', 'guest'), { what: '现货页', hard: true }); return; }   // 2026-09-24 C2
        if (me.role === 'wenxi') { go('reLaunch', '/pages/wxtask/index', { what: '提货任务页', hard: true }); return; }
        tbRefresh(this);
      }
      // 运维不强制补验手机号（验证额度用完时还得能进后台），但本次启动提醒一次（2026-09-17）
      if (admin && me && me.phoneVerified !== true && !getApp()._phoneAsked) {
        getApp()._phoneAsked = true;
        modal({
          title: '验证手机号', content: '用微信验证本人手机号。',   // 2026-09-24 灰字复扫：删理由
          confirmText: '去验证', cancelText: '稍后',
          success: m => { if (m.confirm) go('navigateTo', '/pages/register/index', { what: '注册页', hard: true }); }
        });
      }
      const role = getRole();
      const flags = roleFlags(role, me);
      Object.assign(flags, mineTools.layout(flags));   // 10-31 审核裁：有「更多工具」的岗位，寄存货收进更多工具页，我的页 ≤6 格
      this.setData(Object.assign({
        me: me,
        name: (me && me.name) || '未注册',
        position: (me && me.position) || '',
        company: (me && me.company) || '',
        // 客户看公司名；内部岗只在「职务」和岗位标不同名时才显示，避免出现两行「库管」
        ustat: role === 'wenxi' ? '闻喜库'
          : (role === 'guest' ? ((me && me.company) || '')
          : ((me && me.orgUnit) || (((me && me.position) && me.position !== ROLE_NAME[role]) ? me.position : ''))),
        role: role,
        roleName: ROLE_NAME[role],
        roleDesc: ROLE_DESC[role],
        // 2026-09-23 待办 1.11 G3：卡上「姓名一行、单位一行」读下来就是别人看到的称呼（D13）；运维不写单位
        orgLine: (me && me.role !== 'admin' && me.role !== 'guest') ? String(me.orgUnit || (me.role === 'wenxi' ? '' : '山晋国贸')) : (me && me.role === 'admin' ? '山晋国贸' : ''),   // V2 16：无 orgUnit（公司领导、运维）＝山晋国贸，卡上左上字标随之不重复；闻喜库行为不动
        maskPhone: (function (p) { p = String(p || ''); return /^\d{11}$/.test(p) ? p.slice(0, 3) + '****' + p.slice(7) : ''; })(me && me.phone),
        previewing: admin && role !== 'admin',
        // 各入口开关见 roleFlags()（2026-09-23 待办 1.6 M8：和 pickRole 共用一份），在下面 Object.assign 里并进来
        roles: ORDER.map(r => ({ key: r, name: ROLE_NAME[r], desc: ROLE_DESC[r], on: r === role,
          // ★ 2026-09-20：每一行带上这个角色的页签串。**「切换页签视图」原来一个页签都没显示** ——
          // 数据本来就现成（tabsOf），只是没画。不用 desc：那是注册页的长描述，50+ 字会把弹层撑爆。
          tabs: tabsOf(r).map(t => t.text).join('　') })),
        tabs: tabsOf(role).map(t => t.text).join('　'),
        // 页签视图切换只给运维（技术岗预览用）。判定用服务端认的岗位，不能用本机角色——
        // 否则运维切成别的视角后，开关跟着消失，就再也切不回来了。
        isAdmin: admin
      }, flags, { toolOdd: mineGrid.hasOddCellCount(flags) }));
      mineTools.set(Object.assign({}, flags, { isAdmin: admin }));   // 问117：二级页读这一份
      // 这里要的是红点：它按刚 setData 的 isBoss 决定拉不拉「待通过的人/待审计划」。
      // 卡片在 load() 里已经拉过一次，不必跟着 render 重拉（它要全量扫单据和计划，很贵）。
      this.loadBadge();
  },

  // 九宫格红点数：领导是全部，库管是自己提的；计划单待办分别给领导(待审批)和库管(待导出)
  //
  // 2026-09-02：这个方法原来也叫 loadTodo，跟上面那个「待办卡片」的重名。
  // 对象字面量里同名键后者覆盖前者，于是卡片那个 loadTodo 从来没被调用过——
  // tdLoad 永远是 true，卡片永远停在「正在看这条链上还有什么没走完…」。
  // node --check 不报、方法齐全性 grep 也不报（两个都 grep 得到 ≥1），只有人打开页面才看得见。
  loadBadge() {
    // 页签栏也在拉同样两个待办数，缓存优先渲染后这里一进页就会被叫两次；
    // 加与页签栏同一档的节流，重复的直接跳过。
    // **但节流只在「视角没变」时才算数**：冷启动没有身份缓存时，load() 里这一次
    // isBoss 还是初值 false（只统计改单申请），等 fetchMe 回来 render 里按真实身份
    // 再叫一次——那一次要是被节流吃掉，领导的「审批」红点就少算待通过的人和待审计划，
    // 得等 8 秒后再 onShow 一次才对（2026-09-03 补跑那一片抓到）。
    const boss = this.data.isBoss;
    const now = Date.now();
    if (this._todoAt && now - this._todoAt < 8000 && this._todoBoss === boss) return;
    this._todoAt = now;
    this._todoBoss = boss;
    // 红点与卡片同口径，都按本机视角算，预览成库管时不会出现「卡片没了红点还在」。
    // 「计划单·待导出」已移到 出入库 → 出库 页；「审批·计划单」已并进「审批」页，
    // 所以待审计划数直接计入「审批」那一个红点，口径与 approve 页的待办总数一致。
    // 2026-09-23 待办 1.12 G5：只有运维（isBoss && !bossOnly）分「注册申请 / 改单申请」两块、数全部；
    // 领导和其余岗「我的申请」只数本人提交的待审申请（mine: true），待通过的人、待审计划不算（审批页签自己有角标）
    const two = boss && !this.data.bossOnly;
    // 2026-10-06 wfr B5：运维「改单申请」只数改单申请（同 qPageBoot badgeReq），待审计划不再算进来——它在待办「需用计划等我审批」和「我的」角标里
    Promise.all([
      two ? call('pendingUsers').catch(() => []) : Promise.resolve([]),
      call('listRequests', { status: 'pending', mine: !two }).catch(() => [])
    ]).then(([u, r]) => {
      // 规格③C：注册和改单**拆成两行**，不并成一个数——批人和批单是两种事，
      // 并在一起看不出到底哪种在等；而且"有人进不来"和"有单要改"急迫程度不一样。
      const nUser = (u || []).length;
      const nReq = (r || []).length;
      this.setData({ todo: nUser + nReq, todoUser: nUser, todoReq: nReq });
    });
  },





  // 「开启通知提醒」：一次性订阅，点一次攒一条额度。谁收不到服务通知谁来这儿多点几下（2026-09-09 第 1/4 条）。
  // 按钮样式归 UI 线，这里只管逻辑；wxml 接上 bindtap="openNotice" 即生效。
  openNotice() {
    askNotice().then(ok => {
      wx.showToast({ title: ok ? '已开启，可收 1 条提醒' : '未开启（要在弹窗里点允许）', icon: 'none' });
    });
  },
  goPref() { go('navigateTo', '/pages/aimem/pref', { what: '偏好' }); },   // 问088补 L315
  // 问088补 L354：清理本机缓存（只动本机的问 AI 草稿与暂存，不碰服务端）
  clrOpen() { if (this.data.setOpen) this.closeSettings();   // 问596：从设置半屏进来，先关设置，不叠半屏
    const c = require('../../utils/x088a_local.js').counts(); this.setData({ clrOpen: true, clrD: c.d, clrP: c.p }); this._tabHide(true); },
  clrClose() { this.setData({ clrOpen: false }); this._tabHide(false); },
  clrDo() { require('../../utils/x088a_local.js').clearAll(); this.setData({ clrOpen: false }); this._tabHide(false); wx.showToast({ title: '已清空', icon: 'none' }); },
  goAiMem() { go('navigateTo', '/pages/aimem/index', { what: 'AI 记住的' }); },
  goAiGrant() { go('navigateTo', '/pages/aigrant/index', { what: 'AI 授权' }); },   // 问088 L396
  goRecap() { go('navigateTo', '/pages/recap/index', { what: '月度回顾' }); },        // 问088 L397
  goAiRemind() { go('navigateTo', '/pages/aimem/remind', { what: '提醒设置' }); },
  goAiPerm() { go('navigateTo', '/pages/aimem/perm', { what: 'AI 权限' }); },
  goPrices() { go('navigateTo', '/pages/prices/index', { what: '指导价' }); },
  goAiTrade() { require('../../utils/aiTradeNav.js').openList(); },
  goAiSet() { require('../../utils/aiTradeNav.js').toSettings(); },
  goMoreTools() { go('navigateTo', '/pages/aimem/moretools', { what: '更多工具' }); },   // 问117
  goToolSet() { if (this.data.setOpen) this.closeSettings(); go('navigateTo', '/pages/aimem/toolset', { what: 'AI 与提醒设置' }); },   // 问117
  goAiQc() { go('navigateTo', '/pages/aiqc/index', { what: 'AI 质检' }); },   // 问088 L245：运维专属
  // 10-04 待办 T07：红点＝有待办（运维＝有失败待处理）；读不到、没开就不点，不出数字
  loadAiDot() {
    const seq = (this._aiSeq = (this._aiSeq || 0) + 1), me = getRole();
    if (this._aiRole !== undefined && this._aiRole !== me) this.setData({ aiDot: false });   // 审核裁定：换身份（含运维预览别的岗位）立刻清红点
    this._aiRole = me;
    // 运维预览别的岗位：后端认的岗位和预览岗位不一致就不点红点
    require('../../utils/aiTradeCount.js').mineCount(true).then((r) => { if (seq === this._aiSeq) this.setData({ aiDot: r.state === 'ok' && r.n > 0 && (!r.role || r.role === getRole()) }); });
  },
  goAiStats() { go('navigateTo', '/pages/aistats/index', { what: 'AI 统计' }); },
  goSettle() { go('navigateTo', '/pages/settle/index', { what: '结算页', hard: true }); },
  // 提货页一页两半：库管一半（核对/补车/导提货申请单/传盖章单），
  // 业务经理一半（定价开单 + 四种导出）。业务经理没有「提货」页签，从这儿进。
  goSaleBill() {
    // 2026-09-24 C2 R12（地图 G10）：业务经理进非页签工具页 pickup-tool（返回落回「我的」）；库管的「提货」是自己的页签，照旧 switchTab
    if (getRole() === 'sales') { go('navigateTo', '/pages/pickup-tool/index?from=mine', { what: '提货开单页', hard: true }); return; }
    go('switchTab', '/pages/planexport/index', { what: '提货开单页', hard: true });
  },
  // 出库定价已并入原盈亏测算那一页，路径是 profit
  goQuote() { go('navigateTo', '/pages/profit/index', { what: '出库定价' }); },
  goClimit() {
    // 问597 入口：运维、公司领导按当前所选账分流（集采、本部进客户额度页，贸易自营进原页）；判断函数与 climit 进场同一份
    const CB = require('../../utils/curbook.js');
    let me = null; try { me = require('../../utils/user.js').peekMe(); } catch (e) {}
    const u = CB.cbTarget(me), cb = u !== null;
    go('navigateTo', cb ? CB.cbUrl(u) : '/pages/climit/index', { what: cb ? '客户额度页' : '预付额度页', hard: true });
  },
  goCustLimit() { const CB = require('../../utils/curbook.js'); go('navigateTo', CB.cbUrl(CB.get()), { what: '客户额度页', hard: true }); },
  goCustBook() { go('navigateTo', require('../../utils/curbook.js').cbUrl(''), { what: '客户额度页', hard: true }); },
  goMonthTrial() { go('navigateTo', '/pages/monthtrial/index', { what: '月末试结页', hard: true }); },
  loadAr() {
    setTimeout(this.loadArBook.bind(this, getRole()));   // 管应收的岗位以外 loadArBook 里一律不出入口
  },
  // 问499 应收账款入口：只给管应收的岗位（服务端按岗位判，两家都无权限就不出）；数取余额（万元）
  loadArBook(role) {
    if (['admin', 'boss', 'sales'].indexOf(role) < 0) { if (this.data.arShow) this.setData({ arShow: false }, () => this._bar()); return; }
    const AP = require('../../utils/arpay.js'), call = require('../../utils/api.js').call;
    const one = i => i >= AP.AR_UNITS.length ? Promise.reject(new Error('none')) : call('qArList', { ownerUnit: AP.AR_UNITS[i] }).catch(() => one(i + 1));
    one(0).then(d => { if (getRole() === role) this.setData({ arShow: true, arBal: AP.wan((d.summary || {}).balanceFen) }, () => this._bar()); }, () => { if (getRole() === role) this.setData({ arShow: false }, () => this._bar()); });
  },
  goArBook() { go('navigateTo', '/pages/arbook/ledger/index', { what: '应收账款', hard: true }); },
  // 规格②：账号资料自助改。复用注册页那套表单，带 mode=edit
  goProfile() { go('navigateTo', '/pages/register/index?mode=edit', { what: '注册页', hard: true }); },
  // 问092-7 R10：所属单位半屏。内部四岗才开（返回 true），客户岗返回 false 让 orgask.goFix 照旧整页跳
  openOrgSheet() {
    const me = this.data.me;
    if (!me || ['sales', 'purchase', 'keeper', 'boss'].indexOf(me.role) < 0) return false;
    this.setData({ orgShow: true }); this._tabHide(true);   // 问107：页签条 z-index 900 压在半屏 801 上，开着时藏（sheet 壳也兜一道）
    return true;
  },
  orgClose() { this.setData({ orgShow: false }); this._tabHide(false); },
  orgDone() { this.loadProfReq(); },
  // 自己那条待审的资料修改：显示在用户卡下面，可撤回
  // 2026-09-23 待办 0.7 R4：用户卡下这一条改成四态互斥（没补 / 等审批 / 被驳回 / 已通过不显示），
  // 判定在 utils/orgask.js 一份，客户现货页顶用同一份。改姓名那条待审照旧显示。
  loadProfReq() {
    Promise.all([fetchMe(), call('myProfileReq')]).then(([me, d]) => {
      this.setData({ profReq: orgask.bar(me, d) });
    }).catch(() => this.setData({ profReq: null }));
  },
  profAct() {
    const q = this.data.profReq;
    if (!q) return;
    if (q.act === 'cancel') orgask.cancelReq(q.id, () => this.loadProfReq());   // 2026-09-23 返修 F1：bar() 给的字段叫 id（原传 q._id 恒 undefined，「撤回」点了没反应）
    else orgask.goFix();
  },
  // 2026-09-20 三步走第二步：收发存已并进装订清单页做弹层，能力在那边，入口指过去（pages/sfc 整页仅备回退）。
  // ★ 当天用户实机报「点收发存报表跳到装订清单」——**指对了页，但没落到那件事上**：
  // 原来带的是 `?from=mine`，而 binder 的 onLoad 从头到尾**没读过这个参数**（全项目搜零命中），
  // 于是他落在装订清单的列表上，收发存那张弹层根本没开，看着就是"点错地方了"。
  // 改成 `?sfc=1`（说的是"要办哪件事"，不是"我从哪来"），binder 那头接住它就地开弹层。
  // 这是跳转总则第 2 条：**必须跳的，要落到他要看的那一条上。**
  goSfc() { go('navigateTo', '/pages/binder/index?sfc=1', { what: '装订清单页', hard: true }); },
  goBinder() { go('navigateTo', '/pages/binder/index', { what: '装订清单页', hard: true }); },
  // 经营报告：看板那页 goReport 同款（stock/index.js），不另造
  goReport() { go('navigateTo', '/pages/report/index', { what: '经营报告' }); },

  goApprove() {
    go('navigateTo', '/pages/approve/index', { what: '审批页', hard: true });
  },

  // 2026-09-23 待办 1.11 G3：物采面板三格＝原 p-hero 那组数（规格 §四「已有」）；拉不回来的格子整块不出、下面给重试行
  _purchaseStats() {
    const d = this.data;
    if (!d.isPurchaseView) return;
    if (d.previewing) { this.setData({ stats: null }); return; }   // 1.11 返修：物采预览同理，预览中不出三格
    const okT = d.pHeroTons && d.pHeroTons !== '—';
    // 2026-09-29 用户令：预付额度除领导、运维外全部关闭：物采面板不再出「可用额度」那格
    this.setData({ stats: okT ? [{ k: '本月入库（吨）', v: thou(d.pHeroTons) }, { k: '入库车数（车）', v: String(d.pHeroCars) }] : null });
  },
  // ── 物采视角数据（C-26）──
  loadPurchaseView() {
    // 本月入库流水（最近 5 条）+ 预付额度可用余额
    const { start, end } = monthRange();   // 本月（北京时间，不看设备时区）

    // 入库流水
    // 翻完整月再算（原来只取 page:1，漏最新 20 条、整月也不全）
    // 2026-10-10 F 路：改 qFlow 复合游标（cur → { list, hasMore, next }），翻页期间新增 / 封存不漏不重；按 _id 去重兜底；
    // 50 批还没到底就明说没读全（走 catch 出重试），不拿半截数当本月合计
    const seen = {};
    const fetchAll = (cur, n, acc) => call('qFlow', { start, end, cur: cur }).then(res => {
      if (!res || !Array.isArray(res.list) || typeof res.hasMore !== 'boolean') throw new Error('流水数据未读完整');
      const next = acc.concat(res.list.filter(o => { const k = o && o._id; if (!k) return true; if (seen[k]) return false; seen[k] = 1; return true; }));
      if (!res.hasMore) return next;
      if (n >= 50) throw new Error('本月入库流水没读全');
      return fetchAll(res.next || null, n + 1, next);
    });
    fetchAll(null, 1, []).then(all => {
      const ins = all.filter(o => o.mode === 'in');
      let tons = 0; let cars = 0;
      ins.forEach(o => {
        tons += (o.totalWeight || 0);
        cars += (o.items ? o.items.length : 1);
      });
      const recent = ins.slice(0, 5).map(o => {
        const specs = (o.items || []).map(it => specShort(it.spec)).filter(Boolean);
        return {
          code: o.code || '',
          weight: (o.totalWeight || 0).toFixed(3),
          specLine: specs.length ? specs.join('、') : '—',
          date: (o.date || '').slice(5) || ''
        };
      });
      this.setData({
        pHeroTons: tons.toFixed(3),
        pHeroCars: cars,
        purchaseRecent: recent,
        pErr: ''
      }, () => this._purchaseStats());
      // 2026-09-20：原来 catch 是空的 —— 拉不回来时那两个大数字停在初值，
      // **他看到的是一个像真数的数**（本月入库 0.000 吨），而不是「没拉到」。
      // 数字位不适合塞长句，所以数字清空、另给一行能点的重试。
    }).catch(() => this.setData({ pHeroTons: '—', pHeroCars: 0, purchaseRecent: [], pErr: '本月入库加载失败，重试' }));

    // 预付额度：2026-09-29 用户令：预付额度除领导、运维外全部关闭，物采这里不再拉额度（原 getConfig 那段删）
  },

  goAllInbound() {
    go('navigateTo', '/pages/list-tool/index', { what: '流水页', hard: true });   // 问837：流水二级页，左上返回回「我的」
  },
  // 走查 G20：最近入库行点进单据详情
  openInbound(e) {
    const id = e.currentTarget.dataset.id;
    if (id) go('navigateTo', '/pages/detail/index?id=' + id + '&from=mine', { what: '单据详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },

  pickRole(e) {
    const r = e.currentTarget.dataset.r;
    // 2026-09-11 删掉了 guest / wenxi 两个特例。原来它们是 navigateTo 打开页面、
    // **不改本机角色**，理由写的是「客户没有页签，tabsOf('guest') 返回空数组」——
    // 那句话现在不成立了：客户有 3 个页签（现货·提计划·我的计划），
    // 闻喜库有 2 个（提货任务·库存）。前提没了，特例却还拦着，
    // 结果就是马超说的「点一下还是运维那个角色，到首页是客户」：
    // 页面开了、角色没换、页签栏也没变。现在让它们和其他角色走同一条路。
    if (!this.data.isAdmin || r === this.data.role) return;   // 只有运维能切视角
    if (!Object.prototype.hasOwnProperty.call(ROLE_NAME, r)) return;   // 2026-09-23 1.11 返修：认不出的岗位不切（tapfuzz 抓到）；返修三：用 hasOwnProperty（'toString' 之类原型上的名字不算认得出）
    modal({
      title: '切换页签视图',
      content: '切成「' + ROLE_NAME[r] + '」只改本机看到的页签，不改你的实际权限。'
        + '能不能审批、能不能建单，由云端认你的岗位说了算。',
      confirmText: '切换',
      success: m => {
        if (!m.confirm) return;
        setRole(r);
        require('../../utils/intent.js').clearAll(); require('../../utils/submitFlow.js').clearFlow();   // 2026-09-24 C2 2-1：进 / 退出预览都清本机意图、提交编号（路由表 §3.7）
        // 打上预览标记，app.js 才知道这是运维在有意预览、不该被纠正回 admin
        setPreview(r !== 'admin');
        const flags = roleFlags(r, this.data.me);
        Object.assign(flags, mineTools.layout(flags));
        this.setData(Object.assign({
          role: r,
          roleName: ROLE_NAME[r],
          roleDesc: ROLE_DESC[r],
          // ★ 这是**第二处**构造 roles（pickRole 切完角色又重建一遍）。
          // **两处必须一样** —— 只改上面那处的话，切一次角色这串页签就没了。
          // 今晚 d117 已经因为「两份要一致的地方只改了一份」抓过两次，这里不再犯第三次。
          roles: ORDER.map(x => ({ key: x, name: ROLE_NAME[x], desc: ROLE_DESC[x], on: x === r,
          // ★ 2026-09-20：每一行带上这个角色的页签串。**「切换页签视图」原来一个页签都没显示** ——
          // 数据本来就现成（tabsOf），只是没画。不用 desc：那是注册页的长描述，50+ 字会把弹层撑爆。
          tabs: tabsOf(x).map(t => t.text).join('　') })),
          tabs: tabsOf(r).map(t => t.text).join('　'),
          // 2026-09-23 待办 1.11 返修（隔离审查员）：切预览当场置 previewing、清掉面板三格——原来要等下次 onShow，
          // 这中间工牌卡上还挂着运维本人的三格数，顶着别的岗位名
          previewing: r !== 'admin', stats: r !== 'admin' ? null : this.data.stats,
          // 各入口开关跟着本机视角走，切完当场更新（isAdmin 是服务端岗位，不跟视角变）。
          // 2026-09-23 待办 1.6 M8：和 render 共用 roleFlags()，原来这里漏了四个开关
        }, flags, { toolOdd: mineGrid.hasOddCellCount(flags), wOpen: false }));
        mineTools.set(Object.assign({}, flags, { isAdmin: this.data.isAdmin }));   // 问117
        if (isPurchase(r)) this.loadPurchaseView();
        tbRefresh(this);
        // 切完视角一律送去新岗位的第一个页签（reLaunch，整栈重建）。
        // 2026-09-29 审核（体验版真机）：原来新岗位也有「我的」就不跳，已经活着的页签页（如 planexport 槽）沿用切换前岗位挂的界面——
        // 业务经理的「计划」格显示成库管的计划出库原页。客户、闻喜库的页签不在 app.json 的 tabBar.list 里，switchTab 打不开，同样走 reLaunch。
        // **这一处必须是 hard**：跳不过去他就卡在一个不属于他的页面上。
        const first = (tabsOf(r)[0] || {}).path;
        if (first) { go('reLaunch', require('../../utils/slot.js').slotOf(first, r), { what: '你的首页', hard: true }); return; }   // 按槽进（同 409 行客户那一跳）
        // 切完角色，待办也要按新视角重拉——否则徽章/图标都变了，待办还是切换前那一份
        //（运维切成业务经理，却还看见物采的「进项发票没核销」）。必须放在 setRole/setPreview 之后：
        // todoArg() 依赖 isPreview()/getRole()，早拉还是旧角色。reLaunch 早退那条路不拉（人已离开这页）。走查 2026-09-19。
        this._tdHas = false; this._liveOkAt = 0; this.setData({ tdLoad: true });
        this.loadTodo();
        if (r === 'admin') this.load();   // 1.11 返修三：切回运维当场重拉本人三格（原来要等下次 onShow）
        wx.showToast({ title: '已切换', icon: 'success' });
      }
    });
  }
});
