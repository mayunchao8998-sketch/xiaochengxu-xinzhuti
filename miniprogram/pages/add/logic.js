// ★ 本文件由 lab/pgmod.py 从 index.js 生成，别手改——改 index.js 后重跑 `python3 lab/pgmod.py`（preflight【四十九】核一致）
// 记一车：一张单 + 若干行货，照着装车作业单的样子来
const { SPEC_NAMES, pieceTons, specShort } = require('../../utils/specs.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { MAX_PHOTOS } = require('../../utils/config.js');
const { fetchMe, getName } = require('../../utils/user.js');
const { call, modal, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { today, nowTime, monthRange } = require('../../utils/fmt.js');
const { FREIGHT } = require('../../utils/freight.js');
const { priceOf, millOf, normSpec, fetchPricesFor, loadPriced, lineCost, r2 } = require('../../utils/price.js');
const { goTodo: goTodoNav } = require('../../utils/todonav.js');
const live = require('../../utils/live.js');
const { isKeeper, isSales, isPurchase, todoArg } = require('../../utils/role.js');
const app = getApp();

const OUT_ADD = 15;      // 出库(送货)固定加价

// 三页共用一份（utils/doclabel.js）：出库/直发的 party 统一叫「客户名称」（走查 L5/G16）
const { DOC_LABELS } = require('../../utils/doclabel.js');
const MODES = {
  in:     Object.assign({ label: '入库' }, DOC_LABELS.in),
  out:    Object.assign({ label: '出库' }, DOC_LABELS.out),
  direct: Object.assign({ label: '直发' }, DOC_LABELS.direct)
};

// 单据编号 RK20260812-01 / CK... / ZF... 由云函数生成，前端不算

let _uid = 0;
const WAREHOUSES = ['闻喜承岳库'];

function blankItem() {
  // 稳定唯一键：wx:key 用下标的话，删掉中间一行之后受控输入框会按位置错位串行
  _uid += 1;
  return { uid: 'i' + _uid, specIndex: -1, spec: '', pieces: '', weight: '', heat: '', salePrice: '', wman: false };
}

const draft = require('../../utils/draft.js');   // 切出去再回来，填过的别丢（2026-09-18 用户反馈）
const DB = require('../../utils/draftbar.js');   // 2026-09-24 第 1-2 批 F4：恢复条、清掉撤销、离开提醒（同提计划页）
const STV = require('../../utils/stview.js');   // 2026-09-24 C6
const TONE_SC = { amber: 'pending', green: 'done', red: 'pending', gray: 'void' };   // st 的档 → 本页原有的三种颜色

// 2026-09-24 C2 外壳（施工单 3-2 / 3-4 / 3-6，审核同意本岗保留原页、别岗挂模块）：slothost 按本机岗位此刻这个槽代表的逻辑页挂模块，本岗照原页跑
const slothost = require('../../utils/slothost.js');
const HOST = ['/pages/add/index', {'/pages/plan/index': 'plan', '/pages/settle/index': 'settle'}];
module.exports = function () { return {
  data: {
    // 全局动效字段，由 app.js 的 Page 包装统一喂（utils/motion.js）：
    // gx/gy = 光斑跟手机倾斜的位移（L7）；pin = 切页签的进页转场（T1）
    gx: 0, gy: 0, pin: '',
    draftBar: '', undoBar: false,   // 2026-09-24 第 1-2 批 F4：「接着填 · HH:MM 存的」/「已清掉 · 撤销」

    mode: 'in',
    m: MODES.in,
    // 直发（业务经理直录）要填的项目名称、项目地点（2026-09-11）
    projectName: '', address: '',
    directOpen: false,    // 业务经理点「直发录入」打开的表单
    specNames: SPEC_NAMES,
    planExport: 0,        // 待导出计划数，出库页红点用
    planPool: 0,          // 计划池：客户提了、还没业务经理认领的张数（09-09 用户定）

    ticketNo: '',
    truck: '',
    driver: '',
    party: '山西建龙实业',
    // 库房：原来没有输入框，手工录的单库房永远是空，而一键入库写的是「闻喜承岳库」——
    // 两边对不上，库存页按库房分堆时出库就永远扣不掉入库。现在统一在这儿选。
    warehouses: WAREHOUSES,
    whIndex: 0,
    warehouse: WAREHOUSES[0],
    grade: 'HRB400E',
    date: today(),
    maxDate: today(),   // 走查 G24：日期选择上限＝今天，onShow 会刷新（跨零点时别停在昨天）
    dateTouched: false,   // 用户手动选过日期没有；没选过就每次进来把默认对到当天（跨天防呆）
    opTime: nowTime(),
    remark: '',

    channel: 'internal',        // internal 对内保供 / external 对外销售
    // 回款方式：prepay 先款后货（默认）/ credit 先货后款。只对出库、直发有意义。
    // 它决定这张单建出来是「已回款」还是「未回款」——后者整笔销售额进应收。
    // 回款方式是约定，回款状态是事实，两个词别混。
    payMode: 'prepay',
    freightLabels: FREIGHT.map(f => f.label),
    fri: 0,
    region: FREIGHT[0].label,
    freight: FREIGHT[0].v,
    items: [blankItem()],
    totalWeight: '0.000',
    totalPieces: 0,
    totalSale: '0.00',

    photos: [],
    operator: '',
    saving: false,

    recentParties: [],      // 常用客户药丸行：本机最近成交过的收货单位

    fromSettle: false,      // 由结算单跳过来补录
    settleAmount: '',

    // 页内四个入口按角色开（2026-08-30 拆岗）。判定放 onShow，不放这里——
    // data 是模块加载时算的，那会儿本地角色还没落地。
    //   一键导入(入库)＝建龙发货表，物采核对用；一键导入(出库)＝出库清单，业务经理用
    //   录入计划＝业务经理；待导出＝库管和业务经理各看一半（他导提货单传出库单，他开结算单）
    canInImport: false, canOutImport: false, canPlan: false, canPlanExport: false,
    // 能建哪几种单（2026-08-30 拆岗）：入库归库管、出库与直发归业务经理，物采一种都建不了。
    // 段控原来三个方向对所有岗都开着，填完整单、传完照片、过完确认框才被服务端拒
    // ——物采尤其难受，他有这个页签（为了「一键导入」），可手工建单区整块是死的。
    canIn: false, canOut: false, canBuild: false,
    canArrival: false,   // 导出到货通知单（库管）——发给闻喜承岳库，入库流程的收尾
    showForm: false,         // 表单区是否显示：库管默认开、业务经理只在 fromSettle 时开
    // ── 业务经理视角（C-25）──
    isSalesView: false,
    salesTodo: [],
    // 销项发票导入弹层（2026-09-19 弹层化）：待办卡在哪页就能在哪页就地开——add 也渲染待办卡，同样挂
    siOpen: false, siWrite: false,
    // 进项发票核销弹层（2026-09-19 弹层化）：同上
    ivOpen: false, ivWrite: false,
    // 结算对账弹层（2026-09-20）：进项票弹层里「去导入结算单」就地开这个，不跳结算整页
    seOpen: false, seWrite: false,
    // 导出到货通知单弹层（2026-09-19 弹层化）：入库页当场选日期+导出，不再跳流水页
    // 到货通知单弹层（2026-09-20 起内容在 components/arrival-sheet）：页面只留开关和日期跨度
    backHint: false,   // 从结算页补录完：原地留一条「回结算页继续对账」，他点了才走（2026-09-20 撤自动跳）
    arrOpen: false, arrFrom: '', arrTo: '',
    // 核实到货弹层（2026-09-20）：内容在 components/verify-sheet
    vfOpen: false, vfList: [],
    lkOpen: false,
    salesRecent: [],
    heroTons: '0.000',
    heroCars: 0,
    heroClients: 0,
    sStackH: 240,
    _firstShow: true
  },


  onHide() { this.saveDraft(); this.setData({ pin: '' }); live.stop(this._live); this._live = null; },
  onUnload() { this.saveDraft(); live.stop(this._live); this._live = null; },

  onShow() {
    wx.setNavigationBarTitle({ title: '入库' });   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    if (this.data.maxDate !== today()) this.setData({ maxDate: today() });   // 走查 G24
    if (this.data._firstShow) { this.setData({ pin: 'pagein', _firstShow: false }); }
    // 被微信回收后重进：接回上次填到一半的单（只接一次）
    if (!this.__db) DB.attach(this, 'add', this._draftKeys, { after: () => this.calc() });   // 2026-09-24 第 1-2 批 F4：第一次进页时的样子就是「空白表单」
    if (!this._restored) { this._restored = true; draft.ready(() => this.restoreDraft()); }   // 返修 4：身份取到再恢复（冷启动不读别人的）
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
    const cIn = isKeeper(), cOut = isSales();
    const patch = {
      canInImport: isPurchase(), canOutImport: isSales(),
      canPlan: isSales(), canPlanExport: isKeeper() || isSales(),
      canIn: cIn, canOut: cOut, canBuild: cIn || cOut,
      canArrival: isKeeper()
    };
    // Step 3：出库/直发走计划流程（outimport、plan 页），add 页只做入库 + 各入口导航。
    // 段控已去掉，方向默认锁 'in'；fromSettle 补录除外，那是调用方定的。
    patch.showForm = cIn;   // 库管/管理员看表单，业务经理只看入口网格
    patch.isSalesView = cOut && !this.data.fromSettle;
    if (!this.data.fromSettle) {
      patch.mode = 'in';
      patch.m = MODES.in;
    }
    DB.quiet(this, patch);   // 2026-09-24 第 1-2 批 F4：按岗位定的默认（方向等）不算动手改
    this.loadBoot();
    this.setData({ recentParties: wx.getStorageSync('recentParties') || [] });
    live.stop(this._live);
    this._live = live.start(() => { this.loadPlanTodo(); if (this.data.isSalesView) this.loadSalesView(); });

    // 从计划页「直发录入」过来（2026-09-20）：add 是 tabBar 页，switchTab 不能带参数，
    // 所以对面写了一次性存储标记，这里读到就把直发表单展开（同 openDocRange 那个现成套路）。
    // 读一次就删：不删的话下次自己点进出入库也会莫名其妙弹出直发表单。
    try {
      if (wx.getStorageSync('openDirect')) {
        wx.removeStorageSync('openDirect');
        if (isSales()) this.goDirect();   // 直发归业务经理；别的岗位读到标记也不开
      }
    } catch (e) { /* 存储不可用就当没带标记，页面本体不受影响 */ }

    const pre = app.globalData && app.globalData.prefill;
    if (pre) {
      app.globalData.prefill = null;
      this.setData({
        fromSettle: true, showForm: true, isSalesView: false,
        settleAmount: pre.amount || '',
        mode: pre.mode || 'direct',
        m: MODES[pre.mode || 'direct'],
        truck: pre.truck || '',
        date: pre.date || this.data.date,
        dateTouched: true,
        party: pre.party || '',
        ticketNo: '',
        driver: '',
        remark: '结算单补录',
        photos: [],
        items: (pre.items || []).map(x => {
          _uid += 1;
          return {
            uid: 'p' + _uid,
            specIndex: SPEC_NAMES.indexOf(x.spec),
            spec: x.spec,
            pieces: '',
            weight: String(x.weight),
            heat: '',
            // 结算单的吨数是权威值。不置 wman 的话，用户照页面提示去填件数，
            // autoWeight 会拿理重把这个吨数悄悄覆盖掉（25.400 → 24.680）。
            wman: true
          };
        })
      }, () => { this.calc(); if (this.data.mode !== 'in') this.fetchDayPrices(); });
    } else if (!this.data.dateTouched) {
      // add 是 tabBar 常驻页，data 里的 date: today() 是模块加载时算死的。
      // app 跨天不关，用户没手动选过日期时，默认日期会停在旧的一天 → 单据日期写错。
      DB.quiet(this, { date: today() });   // 2026-09-24 第 1-2 批 F4：跨天换默认日期不算动手改
    }
  },

  // 常用客户：点药丸直接带入购货单位，省掉手输
  pickParty(e) {
    const v = String(e.currentTarget.dataset.p || '').trim();
    if (v) this.setData({ party: v });
  },

  // 出库/直发提交成功后，把这次的收货单位记到本机常用里（去重，留最近 6 个）
  rememberParty(name) {
    const v = String(name || '').trim();
    if (!v) return;
    const list = (wx.getStorageSync('recentParties') || []).filter(x => x !== v);
    list.unshift(v);
    const kept = list.slice(0, 6);
    wx.setStorageSync('recentParties', kept);
    this.setData({ recentParties: kept });
  },

  backToSettle() {
    this.setData({ backHint: false });
    this.setData({ fromSettle: false, settleAmount: '', mode: 'in', m: MODES.in });
    // 2026-09-19：能返回就返回（给返回键、不清栈），回不去再 reLaunch（照 invoice:80 写法）。
    // add 是页签页、多数情况无栈可回，会落到 reLaunch——但只要栈里上一层是 settle 就省一次清栈。零风险、严格 ≥ 原来。
    const ps = getCurrentPages();
    const prev = ps.length > 1 ? ps[ps.length - 2] : null;
    // 2026-09-24 C2 口径审核 3：上一页按逻辑页认（物采的「结算」挂在 add 槽里，物理路由是 pages/add/index）；认不出也先 navigateBack，回不去再按页签进结算
    const SL = require('../../utils/slot.js'), R0 = require('../../utils/role.js');
    if (prev && SL.logicalOf('/' + prev.route, R0.getRole()) === '/pages/settle/index') wx.navigateBack();
    else wx.navigateBack({ fail: () => require('../../utils/go.js').goTab('/pages/settle/index') });
  },

  // 草稿（2026-09-18）：小程序被微信回收后重进，把填到一半的单接回来。只留手填项，不留图片和列表
  _draftKeys: ['mode', 'ticketNo', 'truck', 'driver', 'party', 'whIndex', 'warehouse', 'grade',
    'date', 'opTime', 'remark', 'channel', 'payMode', 'fri', 'region', 'projectName', 'address', 'items'],
  saveDraft() {
    if (this.data.fromSettle) return;   // 结算单带过来的预填不算手填草稿
    const d = draft.pick(this.data, this._draftKeys);
    const its = d.items || [];
    const typed = its.some(function (x) { return x && (x.spec || Number(x.weight) > 0 || Number(x.pieces) > 0); });
    if (!typed && !d.truck && !d.ticketNo) return;   // 什么都没填就别存
    draft.save('add', d);
    DB.saved(this);
  },
  // 2026-09-24 第 1-2 批 F4 3-2：草稿那几项一变 → 停 1 秒自动存（onHide / onUnload 照旧兜底）
  _draftEdit() {
    if (this._dt) clearTimeout(this._dt);
    this._dt = setTimeout(this.saveDraft.bind(this), 1000);
    DB.edit(this);
  },
  draftClear() { DB.clear(this); },
  undoClear() { DB.undo(this); },
  canLeave(done) { return DB.canLeave(this, done); },
  restoreDraft() {
    const d = draft.load('add');
    if (!d) return;
    DB.show(this, d);   // 2026-09-24 第 1-2 批 F4（规格-F3F4 §81）：照样恢复，表单顶出恢复条，不弹 toast
  },

  clearPrefill() {
    // totalSale 也要归零，否则清空后货物明细头部还挂着上次的销售金额；顺手 calc 兜底刷新合计
    this.setData({
      fromSettle: false, settleAmount: '',
      mode: 'in', m: MODES.in, showForm: this.data.canIn,
      isSalesView: isSales(),
      truck: '', party: '', remark: '',
      items: [blankItem()], totalWeight: '0.000', totalPieces: 0, totalSale: '0.00'
    }, () => this.calc());
    draft.clear('add');
    if (this._dt) { clearTimeout(this._dt); this._dt = null; }   // 2026-09-24 第 1-2 批 F4
    DB.saved(this);
  },

  onWarehouse(e) {
    const i = Number(e.detail.value) || 0;
    this.setData({ whIndex: i, warehouse: this.data.warehouses[i] || WAREHOUSES[0] });
  },

  setPayMode(e) {
    this.setData({ payMode: e.currentTarget.dataset.m === 'credit' ? 'credit' : 'prepay' });
  },

  setChannel(e) {
    this.setData({ channel: e.currentTarget.dataset.c });
  },

  onRegion(e) {
    const i = Number(e.detail.value);
    this.setData({ fri: i, region: FREIGHT[i].label, freight: FREIGHT[i].v });
    this.refreshQuote();
  },

  // 取全部报价期（就近沿用要能回看更早的期），再按发货日算建议价/成本
  fetchDayPrices() {
    if (this.data.mode === 'in') { this._dayPrices = []; this._invBatches = {}; return; }
    fetchPricesFor([])
      .then(prices => { this._dayPrices = prices; this.refreshQuote(); })
      .catch(() => { this._dayPrices = []; });
    this.loadInvBatches();
  },

  // 荐批用：把库里每个规格的「现有批次」（先进先出扣完出库后仍有余量的批 + 各批含税进价）备好。
  // 只做参考提示，不改记账；出库仍先进先出。
  loadInvBatches() {
    if (this.data.mode === 'in') { this._invBatches = {}; return; }
    loadPriced({}).then(({ orders, prices }) => {
      const bySpec = {};
      (orders || []).forEach(o => {
        if (o.voided === true) return;
        (o.items || []).forEach(it => {
          const w = Number(it.weight || 0); if (!w) return;   // 2026-09-24 定价技术修正（Y20）：负吨订正笔要算进来（同取价正本 fifoRemain），只跳过 0
          const spec = normSpec(it.spec);
          if (!bySpec[spec]) bySpec[spec] = { ins: [], out: 0 };
          if (o.mode === 'in') {
            const lc = lineCost(it, o.date, prices);   // price=含税进价（结算用实际、未结算按发货日指导价暂估）
            bySpec[spec].ins.push({ code: o.code || o.ticketNo || '', date: o.date || '', weight: w, unitP: Number(lc.price || 0) });
          } else if (o.mode === 'out') {
            bySpec[spec].out += w;
          }
          // 直发不进库存
        });
      });
      const inv = {};
      Object.keys(bySpec).forEach(spec => {
        const g = bySpec[spec];
        g.ins.sort((a, b) => String(a.date).localeCompare(String(b.date)));   // 先进先出：老批先扣
        let left = g.out;
        const batches = [];
        g.ins.forEach(b => {
          const take = Math.min(left, b.weight); left -= take;
          const remain = Number((b.weight - take).toFixed(3));
          if (remain > 0.0005) batches.push({ code: b.code, date: b.date, remain: remain, unitP: b.unitP });
        });
        if (batches.length) inv[spec] = batches;
      });
      this._invBatches = inv;
      this.refreshQuote();
    // 取失败也不能置成 {}：那等于「结存全是 0」，接下来每一车都会误报超卖。
    }).catch(() => { this._invBatches = null; });
  },

  // 逐行算建议售价和进货成本，并标出低于成本的行。取价与看板同口径：就近沿用 + 周六周日归周五。
  //   出库(送货) 建议 = 建龙价 + 运费 + 15   （库龄按 0 算，精确算价用「计算器」）
  //   直发       建议 = 建龙价 + 运费
  //   进货成本   = 建龙价 − 103
  refreshQuote() {
    if (this.data.mode === 'in') return;
    const prices = this._dayPrices || [];
    const inv = this._invBatches || {};
    const fr = Number(this.data.freight) || 0;
    const direct = this.data.mode === 'direct';
    const date = this.data.date;
    const items = this.data.items.map(it => {
      const n = Object.assign({}, it);
      n.suggest = ''; n.cost = ''; n.below = false;
      if (it.spec) {
        const cost = priceOf(prices, normSpec(it.spec), date);   // 进货价 = 建龙价 − 当期价差（就近沿用+周末归五）
        if (cost > 0) {
          const mill = millOf(prices, normSpec(it.spec), date);  // 当期真实建龙价，不用固定103反推
          // 只有拿到真实建龙价才给建议售价；mill 为 0 属数据异常(价差>建龙价)，建议价留空待定，
          // 绝不用 cost+103 反推——那会把不是 103 的那些期算错。
          if (mill > 0) n.suggest = (mill + fr + (direct ? 0 : OUT_ADD)).toFixed(2);
          n.cost = cost.toFixed(2);
        }
        const sp = Number(it.salePrice || 0);
        n.below = n.cost !== '' && sp > 0 && sp < Number(n.cost);
        // 荐批（参考）：口径必须和库存页「推荐出这批」完全一致 ——
        // 先清老货：在不亏的批次里挑库龄最老的；全亏才挑亏得最少的。
        // 毛利要扣 0.45×库龄 的资金成本，否则和库存页算出来的数对不上。
        // （原来这里是「挑每吨盈亏最大」且不扣资金成本，等于永远先出最便宜那批，
        //   跟先进先出正好相反，还和库存页给出相反建议 —— 而真正下单的是这一页。）
        n.rec = null;
        if (sp > 0) {
          const batches = inv[normSpec(it.spec)] || [];
          const HOLD = require('../../utils/price.js').HOLD_RATE;   // 2026-09-24 定价技术修正 6（Y11）：引正本常量
          // 库龄基准必须和库存页一样用本地零点。原来用 UTC 零点，北京时间早上 8 点前
          // 同一批货两页差一天，两批打平时会翻转推荐。
          const ageOf = ds => {
            const m0 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ds || ''));
            if (!m0) return 0;
            const t = new Date();
            const today0 = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
            const d = Math.floor((today0 - new Date(Number(m0[1]), Number(m0[2]) - 1, Number(m0[3])).getTime()) / 86400000);
            return d > 0 ? d : 0;
          };
          // 必须和库存页一样排除 unitP<=0 的批次：没有进价的批次算出来「每吨赚 3000」，
          // 又因为通常是老货、库龄最大，会被「先清老货」的排序顶到第一个推荐位。
          const scored = batches.filter(b => Number(b.unitP || 0) > 0).map(b => {
            const age = ageOf(b.date);
            return { code: b.code, date: b.date, unitP: b.unitP, remain: b.remain, age: age,
                     m: sp - Number(b.unitP || 0) - HOLD * age };
          });
          const okB = scored.filter(x => x.m >= 0);
          let best = null;
          if (okB.length) { okB.sort((a, c) => (c.age - a.age) || (c.m - a.m)); best = okB[0]; }
          else if (scored.length) { scored.sort((a, c) => c.m - a.m); best = scored[0]; }
          if (best) {
            n.rec = {
              code: best.code || '—',
              date: (String(best.date || '').slice(5).replace('-', '/')) || '',
              unitP: Math.round(best.unitP),
              remain: Number(best.remain || 0).toFixed(3),
              margin: Math.abs(Math.round(best.m)),
              loss: best.m < 0
            };
          }
        }
      }
      return n;
    });
    this.setData({ items: items });
  },

  fillSuggest(e) {
    const i = e.currentTarget.dataset.i;
    const it = this.data.items[i];
    if (!it.suggest) { wx.showToast({ title: '该日无建龙价，去指导价补', icon: 'none' }); return; }
    this.setData({ ['items[' + i + '].salePrice']: it.suggest }, () => { this.calc(); this.refreshQuote(); });
  },

  goImport() {
    go('navigateTo', '/pages/import/index', { what: '一键导入页', hard: true });
  },

  goOutImport() {
    go('navigateTo', '/pages/outimport/index', { what: '出库导入页', hard: true });
  },

  goPlanSubmit() {
    go('navigateTo', '/pages/plan/index?from=' + this._fromKey(), { what: '提计划页', hard: true });   // 2026-09-24 C2 口径审核 5；第二轮：工具页里是 from=add-tool
  },
  // 直发录入（马超 2026-09-11：直发让业务经理做，不需要出入库，直接计入数据）
  goDirect() {
    this.setData({ directOpen: true, showForm: true, isSalesView: false,
                   mode: 'direct', m: MODES.direct, channel: 'external', payMode: 'prepay' },
                 () => this.fetchDayPrices && this.fetchDayPrices());
  },
  closeDirect() {
    this.setData({ directOpen: false, projectName: '', address: '' });
    this.clearPrefill();
  },
  // 2026-09-24 C2 口径审核第二轮：本页逻辑也跑在工具页 add-tool 里——返回落点按实际所在页带
  _fromKey() { return /add-tool/.test(String(this.route || this.__route__ || '')) ? 'add-tool' : 'add'; },
  goPlanExport() {
    // 2026-09-24 C2 口径审核第二轮（同 list:585）：业务经理的「提货」不是页签——进工具页 pickup-tool；库管照旧 switchTab
    if (require('../../utils/role.js').getRole() === 'sales') { go('navigateTo', '/pages/pickup-tool/index?from=' + this._fromKey(), { what: '提货开单页', hard: true }); return; }
    go('switchTab', '/pages/planexport/index', { what: '提货开单页', hard: true })   /* 提货页 2026-09-18 起是 tabBar 页，navigateTo 会直接失败 */;
  },
  // 到货通知单：本页就地开弹层（2026-09-20 起内容在 components/arrival-sheet，同一件事只有一个界面）。
  // 待办点进来时也走这里（utils/todonav.js 不再 switchTab 去流水页），ds 带这批单的日期跨度。
  // 流水页「按日导单」老路一个字没动；openDocRange 那把钥匙只摘掉了 arrival 这一处用法，它在流水页自己那条路上还在用。
  goArrival(e) {
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    this.setData({ arrOpen: true, arrFrom: ds.from || '', arrTo: ds.to || '' });
    this._tabHide(true);
  },
  closeArrival() { this.setData({ arrOpen: false }); this._tabHide(false); },
  openVerify(ds) { this.setData({ vfOpen: true, vfList: (ds && ds.items) || [] }); this._tabHide(true); },
  closeVerify() { this.setData({ vfOpen: false }); this._tabHide(false); },
  onVerifyDone() { this.loadPlanTodo && this.loadPlanTodo(); },
  onArrivalDone() { this.setData({ arrOpen: false }); this._tabHide(false); this.loadPlanTodo && this.loadPlanTodo(); },

  // 弹层开着时让悬浮页签条和问AI按钮退场：页签条 z-index 900 高于弹层 801，不藏会盖住底部按钮（同流水页 _tabHide）
  _tabHide(on) {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ hide: !!on });
  },
  // 计划池：客户提的、等业务经理认领的（进计划页顶上那张卡）
  goPlanPool() {
    go('navigateTo', '/pages/plan/index?pool=1&from=' + this._fromKey(), { what: '提计划页', hard: true });   // 2026-09-24 C2 口径审核 5；第二轮：工具页里是 from=add-tool
  },
  // 待导出计划数（红点）。取不到一律当 0，绝不影响建单页本身。
  // 首次进页的全量加载走 qPageBoot（09-10 性能优化）
  // live 推送触发的刷新仍走 loadPlanTodo() + loadSalesView()（增量）
  loadBoot() {
    call('qPageBoot', { page: 'add' }).then(d => {
      if (!d) return;
      // operator 名字
      if (d.me) this.setData({ operator: d.me.name || getName() });
      // 计划红点
      if (d.planExport !== undefined) this.setData({ planExport: d.planExport });
      if (d.planPool !== undefined) this.setData({ planPool: d.planPool });
      // 业务经理视角
      if (this.data.isSalesView) {
        // 待办卡片栈
        if (d.salesTodo && d.salesTodo.mine) {
          const salesTodo = d.salesTodo.mine.filter(t => t.n > 0).map(t => ({
            go: t.go, title: t.label, n: t.n,
            colorClass: this._todoColor(t.go),
            countColor: this._todoCountColor(t.go),
            preview: (t.items || []).slice(0, 3).map(it => ({
              party: it.party || '',
              info: (it.date || '') + (it.code ? ' ' + it.code : '')
            })),
            more: Math.max(0, t.n - 3)
          }));
          const sStackH = salesTodo.length <= 1 ? 240 : 240 + (salesTodo.length - 1) * 80;
          this.setData({ salesTodo, sStackH });
        }
        // Hero 数字（服务端已算好）
        if (d.salesHero) {
          this.setData({
            heroTons: d.salesHero.tons,
            heroCars: d.salesHero.cars,
            heroClients: d.salesHero.clients
          });
        }
        // 最近流水
        if (d.salesRecent) {
          const recent = d.salesRecent.slice(0, 10).map(o => {
            const isOut = o.mode === 'out' || o.mode === 'direct';
            const specs = (o.items || []).map(it => specShort(it.spec || it.name || '')).filter(Boolean);
            // 2026-09-24 C6（清单 A5）：读服务端 st（qFlow 已下发），不再自写「待结算 / 已结算 / 已作废」；颜色按 st 的档
            const st = STV.label(o.st), sc = TONE_SC[STV.tone(o.st)] || 'pending';
            return {
              code: o.code || '',
              arrow: o.mode === 'direct' ? '→' : (isOut ? '↑' : '↓'),   // 走查 C3
              arrowClass: isOut ? 'out' : 'in',
              party: o.party || '',
              weight: (isOut ? '−' : '+') + (parseFloat(o.totalWeight || 0)).toFixed(3),   // 走查 C4：照 list 带正负号
              specLine: specs.join(' / ') || '',
              status: st,
              statusClass: sc
            };
          });
          this.setData({ salesRecent: recent });
        }
      }
      this.setData({ bootErr: false });
      // ★ 2026-09-20：catch 原来是空的。
      // **「取不到一律当 0，绝不影响建单页本身」这条口径保留** —— 红点确实不该拦着他建单；
      // 但这一支还带着**业务经理视角那一整块**（待办卡 + 最近出库流水），
      // 那不是红点，是内容 —— 拉不回来他看到的是一片空白，而不是「没拉到」。
      // 所以：建单那半页照常能用（一个字不拦），只在业务经理那块上面加一行能点的重试。
    }).catch(err => { console.error('[add] qPageBoot 失败', err); this.setData({ bootErr: true }); });
  },

  loadPlanTodo() {
    // 物采跟计划无关（服务端也不再给他计划数据，2026-09-18 角色隔离）
    if (!this.data.canPlanExport && !this.data.canPlan) return;
    call('qPlans', { status: 'approved' })
      .then(list => this.setData({
        planExport: (list || []).filter(p => p.exported !== true).length
      }))
      .catch(() => {});
    if (isSales()) {
      call('qPlans', { status: 'customer_submitted' })
        .then(list => this.setData({ planPool: (list || []).length }))
        .catch(() => {});
    }
  },

  // ── C-25 业务经理视角方法 ──
  _todoColor(go) {
    return ({ plan: 'c1', planexport: 'c2', settle: 'c3', list: 'c4' })[go] || 'c1';
  },
  _todoCountColor(go) {
    return ({ plan: 'c1c', planexport: 'c2c', settle: 'c3c', list: 'c4c' })[go] || 'c1c';
  },
  loadSalesView() {
    call('qTodo', todoArg()).then(res => {
      if (!res || !res.mine) return;
      const salesTodo = res.mine.filter(t => t.n > 0).map(t => ({
        go: t.go, title: t.label, n: t.n,
        colorClass: this._todoColor(t.go),
        countColor: this._todoCountColor(t.go),
        preview: (t.items || []).slice(0, 3).map(it => ({
          party: it.party || '',
          info: (it.date || '') + (it.code ? ' ' + it.code : '')
        })),
        more: Math.max(0, t.n - 3)
      }));
      const sStackH = salesTodo.length <= 1 ? 240 : 240 + (salesTodo.length - 1) * 80;
      this.setData({ salesTodo, sStackH });
    }).catch(() => {});
    const { start, end } = monthRange();   // 本月（北京时间，不看设备时区）
    const allOrders = [];
    const fetchPage = (pg) => {
      if (pg > 50) return this._setSalesHero(allOrders);   // 防无限递归
      // qFlow 直接回数组、页码从 0 起（2026-09-11 审计：原来读 res.list、从第 1 页翻，
      // 一刷新顶部吨数/车数/客户数就被清成 0，且漏掉最新 20 条）
      call('qFlow', { start, end, page: pg }).then(res => {
        const list = Array.isArray(res) ? res : ((res && res.list) || []);
        allOrders.push(...list);
        if (list.length < 20) return this._setSalesHero(allOrders);
        fetchPage(pg + 1);
      }).catch(() => this._setSalesHero(allOrders));
    };
    fetchPage(0);
  },
  _setSalesHero(orders) {
    const outOrders = orders.filter(o => o.mode === 'out' || o.mode === 'direct');
    let tons = 0;
    outOrders.forEach(o => { tons += parseFloat(o.totalWeight || 0); });
    const parties = new Set();
    outOrders.forEach(o => { if (o.party) parties.add(o.party); });
    const recent = orders.slice(0, 10).map(o => {
      const isOut = o.mode === 'out' || o.mode === 'direct';
      const specs = (o.items || []).map(it => specShort(it.spec || it.name || '')).filter(Boolean);
      // 2026-09-24 C6（清单 A5）：读服务端 st（qFlow 已下发），不再自写「待结算 / 已结算 / 已作废」；颜色按 st 的档
      const st = STV.label(o.st), sc = TONE_SC[STV.tone(o.st)] || 'pending';
      return {
        code: o.code || '',
        arrow: o.mode === 'direct' ? '→' : (isOut ? '↑' : '↓'),
        arrowClass: isOut ? 'out' : 'in',
        party: o.party || '',
        weight: (isOut ? '−' : '+') + (parseFloat(o.totalWeight || 0)).toFixed(3),
        specLine: specs.join(' / ') || '',
        status: st,
        statusClass: sc
      };
    });
    this.setData({
      heroTons: tons.toFixed(3),
      heroCars: outOrders.length,
      heroClients: parties.size,
      salesRecent: recent
    });
  },
  goTodoDetail(e) {
    // 跳转表收在 utils/todonav.js：原来这里只写了 4 个 go，
    // 业务经理点「销项发票还没开」「审批」毫无反应（马超 2026-09-13 指出）
    const ds = e.currentTarget.dataset;
    // 弹层化（2026-09-19）：销项票没开这条在本页当场开弹层，不跳走（哪页有待办卡哪页就能就地开）
    if (ds.go === 'saleinvoice') { this.setData({ siOpen: true, siWrite: isSales() }); this._tabHide(true); return; }
    if (ds.go === 'invoice') { this.setData({ ivOpen: true, ivWrite: isPurchase() }); this._tabHide(true); return; }
    // 到货通知单（2026-09-20）：本页就地开，不再跳流水页。ds 带这批入库单的日期跨度
    if (ds.go === 'arrival') { this.goArrival(e); return; }
    // 核实到货（2026-09-20）：点开就是这一张单，不再把他送去流水页自己找
    if (ds.go === 'verify') { this.openVerify(ds); return; }
    goTodoNav(ds.go, ds);
  },
  closeSi() { this.setData({ siOpen: false }); this._tabHide(false); },
  onSiDone() { if (this.data.isSalesView) this.loadSalesView(); },
  closeIv() { this.setData({ ivOpen: false }); this._tabHide(false); },
  // 进项票弹层里「去导入结算单」：就地换开结算对账弹层（2026-09-20 A 第一段）。
  // 原来那条是 reLaunch 去结算整页——清栈、回不来，人还得自己摸回来。
  onIvGoSettle() { this.setData({ ivOpen: false, seOpen: true, seWrite: isPurchase() }); this._tabHide(true); },
  closeSe() { this.setData({ seOpen: false }); this._tabHide(false); },
  onSeDone() { this.setData({ seOpen: false }); this._tabHide(false); },
  onIvDone() { this.loadPlanTodo(); },

  goAllFlow() {
    go('switchTab', '/pages/list/index', { what: '流水页', hard: true });
  },

  goLookup() {
    this.setData({ lkOpen: true }); this._tabHide(true);
  },
  closeLookup() { this.setData({ lkOpen: false }); this._tabHide(false); },

  setMode(e) {
    const mode = e.currentTarget.dataset.mode;
    const d = { mode: mode, m: MODES[mode] };
    // 进/出方向变了：供货方≠收货方，清掉上一方向残留的单位名（入库回默认建龙、出库清空），
    // 别把自定义供货商当成出库收货客户带过去。出↔直发同为对外，party 保留。
    const wasIn = this.data.mode === 'in';
    const isIn = mode === 'in';
    if (wasIn !== isIn) d.party = isIn ? '山西建龙实业' : '';
    // 切回入库时清掉出库态残留的销售单价/建议价，否则会被塞进入库单、凭空多出销售金额
    if (mode === 'in') {
      d.items = (this.data.items || []).map(it => Object.assign({}, it, {
        salePrice: '', suggest: '', cost: '', below: false
      }));
    }
    this.setData(d, () => { this.calc(); if (mode !== 'in') this.fetchDayPrices(); });
  },

  onField(e) {
    this.setData({ [e.currentTarget.dataset.field]: e.detail.value });
    // 2026-09-23 待办 5.3：车牌输完整后给「这辆车上次」的建议，点「带入」才填司机（本页没有电话格）
    if (e.currentTarget.dataset.field === 'truck') require('../../utils/truckhint.js').fetch('add', e.detail.value, h => this.setData({ truckHint: h }));
  },
  useTruckHint() {
    // 2026-09-23 返修 B2 追加（用户真机：候选一个都点不上）：改 touchstart 选中——早于输入框失焦和页面回弹，选完主动收键盘
    if (wx.hideKeyboard) wx.hideKeyboard();
    const h = this.data.truckHint;
    if (!h) return;
    this.setData(Object.assign({ truckHint: null }, h.driver ? { driver: h.driver } : {}));
  },

  onDateChange(e) {
    // 2026-09-23 待办 返修 B1 补（tapfuzz 抓到）：只收「yyyy-mm-dd」——别的形状进了 date，保存时拼照片路径 date.replace 崩、「忙」标记放不掉
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.detail && e.detail.value))) return;
    this.setData({ date: e.detail.value, dateTouched: true }, () => { if (this.data.mode !== 'in') this.fetchDayPrices(); });
  },
  onTimeChange(e) { this.setData({ opTime: e.detail.value }); },

  // ---- 明细行 ----

  onSpecChange(e) {
    const i = e.currentTarget.dataset.i;
    const idx = Number(e.detail.value);
    this.setData({
      ['items[' + i + '].specIndex']: idx,
      ['items[' + i + '].spec']: SPEC_NAMES[idx]
    }, () => { this.autoWeight(i); this.refreshQuote(); });
  },

  // 件数 → 理论吨数（件数 × 每捆理重）。仅当用户没手填实称重量(wman)时才自动填；
  // 盘螺等无理重表的规格不动，仍手填。
  autoWeight(i) {
    const it = this.data.items[i];
    if (!it || it.wman) return;
    const t = pieceTons(it.spec, it.pieces);
    if (t > 0) this.setData({ ['items[' + i + '].weight']: t.toFixed(3) }, () => this.calc());
  },

  onItemInput(e) {
    const { i, field } = e.currentTarget.dataset;
    const patch = { ['items[' + i + '].' + field]: e.detail.value };
    if (field === 'weight') patch['items[' + i + '].wman'] = true;  // 手动改重量=按实称，之后件数变不再覆盖
    this.setData(patch, () => {
      if (field === 'pieces') this.autoWeight(i);
      if (field === 'weight' || field === 'pieces' || field === 'salePrice') this.calc();
      if (field === 'salePrice') this.refreshQuote();
    });
  },

  addItem() {
    this.setData({ items: this.data.items.concat([blankItem()]) });
  },

  delItem(e) {
    const i = e.currentTarget.dataset.i;
    if (this.data.items.length <= 1) {
      wx.showToast({ title: '至少保留一项', icon: 'none' });
      return;
    }
    const items = this.data.items.slice();
    items.splice(i, 1);
    this.setData({ items }, () => this.calc());
  },

  calc() {
    let w = 0, p = 0, sale = 0;
    this.data.items.forEach(it => {
      const iw = Number(it.weight || 0);
      w += iw;
      p += Number(it.pieces || 0);
      sale = r2(sale + r2(Number(iw.toFixed(3)) * Number(it.salePrice || 0)));   // 2026-09-24 定价技术修正 4（Y04 / Y03）：每行先到分再相加（同服务端 totalsOf）
    });
    this.setData({
      totalWeight: w.toFixed(3),
      totalPieces: p,
      totalSale: sale.toFixed(2)
    });
  },

  // ---- 照片 ----

  addPhoto() {
    const left = MAX_PHOTOS - this.data.photos.length;
    if (left <= 0) { wx.showToast({ title: '最多上传 ' + MAX_PHOTOS + ' 张', icon: 'none' }); return; }
    wx.chooseMedia({
      count: left,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['camera', 'album'],
      success: res => {
        this.setData({ photos: this.data.photos.concat(res.tempFiles.map(f => f.tempFilePath)) });
      }
    });
  },

  previewPhoto(e) {
    wx.previewImage({ current: e.currentTarget.dataset.src, urls: this.data.photos });
  },

  delPhoto(e) {
    const photos = this.data.photos.slice();
    photos.splice(e.currentTarget.dataset.i, 1);
    this.setData({ photos });
  },

  // ---- 保存 ----

  save() {
    if (this.data.saving) return;   // 防连点重复建单
    const d = this.data;

    // 直发（马超 2026-09-11）：业务经理直录，只要金额、规格、数量、项目地点、对方公司——车牌选填
    if (d.mode !== 'direct' && !d.truck.trim()) { wx.showToast({ title: '请填写车牌号', icon: 'none' }); return; }
    if (d.mode === 'direct') {
      if (!String(d.party || '').trim()) { wx.showToast({ title: '请填写对方公司名称', icon: 'none' }); return; }
      if (!String(d.address || '').trim()) { wx.showToast({ title: '请填写项目地点', icon: 'none' }); return; }
    }

    const items = [];
    for (let i = 0; i < d.items.length; i++) {
      const it = d.items[i];
      if (!it.spec && !it.weight && !it.pieces) continue;   // 空行跳过
      if (!it.spec) { wx.showToast({ title: '第 ' + (i + 1) + ' 项未选择规格', icon: 'none' }); return; }
      const w = Number(it.weight);
      if (!w || w <= 0) { wx.showToast({ title: '第 ' + (i + 1) + ' 项未填写理论重量', icon: 'none' }); return; }
      const sp = Number(it.salePrice || 0);
      // 没销售单价不许出单（2026-09-02 用户定，硬口径）。服务端会拒，这里先拦住，
      // 别让人填完整单、传完照片、过完确认框才知道
      if (d.mode !== 'in' && !(sp > 0)) { wx.showToast({ title: '第 ' + (i + 1) + ' 项没填销售单价，没单价不能出单', icon: 'none' }); return; }
      items.push({
        heat: (it.heat || '').trim(),
        grade: d.grade,
        spec: it.spec,
        pieces: Math.max(0, Math.floor(Number(it.pieces) || 0)),   // 防 NaN/负数落库
        // 重量与金额口径必须和服务端一模一样：服务端把重量截断到 3 位再算金额
        // （见 api actAddOrder），确认框若用原始高精度 w，填了 3 位以上小数就会和实际入库金额对不上。
        weight: Number(w.toFixed(3)),
        costPrice: 0,        // 采购成本单价，等钢厂结算单回填
        costAmount: 0,
        salePrice: sp,       // 销售单价，出库时录
        saleAmount: r2(Number(w.toFixed(3)) * sp),   // 2026-09-24 定价技术修正 4（Y03）：正本 r2，不用 toFixed 当舍入
        settled: false
      });
    }
    if (!items.length) { wx.showToast({ title: '请至少添加一项货物', icon: 'none' }); return; }

    // 补录是事后行为，单据就在手上，拿不出凭证就不该认这车货
    if (d.fromSettle && !d.photos.length) {
      modal({
        title: '缺少凭证',
        content: '结算单补录不传凭证交不上去。现场登记可以后补。',
        showCancel: false
      });
      return;
    }
    if (d.saving) return;

    const totalW = items.reduce((s, i) => s + i.weight, 0);
    const totalP = items.reduce((s, i) => s + i.pieces, 0);
    const totalSale = items.reduce((s, i) => r2(s + i.saleAmount), 0);   // 2026-09-24 定价技术修正 4（Y04）：逐行到分再相加

    // 出库超卖预警（软提示，不拦）：现实中货可能先出、入库单后补，系统本就容忍超卖；
    // 但「35 吨打成 350 吨」这类手误必须在确认前摆到眼前。直发不进库存，不参与。
    const overs = [];
    // 结存快照还没回来时不能按「结存 0」下结论：那会在库里明明有 100 吨的时候
    // 弹「超卖 35 吨」。没拿到就不提示，宁可漏也不误报。
    let overUnknown = false;
    if (d.mode === 'out' && !this._invBatches) overUnknown = true;
    if (d.mode === 'out' && this._invBatches) {
      const inv = this._invBatches;
      const want = {};
      items.forEach(it => {
        const k = normSpec(it.spec);
        want[k] = (want[k] || 0) + Number(it.weight || 0);
      });
      Object.keys(want).forEach(k => {
        const have = (inv[k] || []).reduce((s, b) => s + Number(b.remain || 0), 0);
        if (want[k] - have > 0.0005) {
          overs.push(specShort(k) + ' · 结存 ' + have.toFixed(3) + ' · 本次出 ' + want[k].toFixed(3)
            + ' · 超 ' + (want[k] - have).toFixed(3) + ' 吨');
        }
      });
    }

    const lines = [
      overs.length ? ('注意 · 超卖\n' + overs.join('\n') + '\n') : '',
      overUnknown ? '（结存还没取到，本次未做超卖检查）\n' : '',
      MODES[d.mode].label + ' · ' + d.truck.trim(),
      d.party ? MODES[d.mode].party + ' ' + d.party : '',
      items.map(i => i.spec + ' · ' + i.pieces + ' 件 · ' + i.weight.toFixed(3) + ' 吨').join('\n'),
      '合计 ' + totalW.toFixed(3) + ' 吨 · ' + totalP + ' 件',
      d.mode !== 'in' ? (d.channel === 'internal' ? '对内保供' : '对外销售') : '',
      totalSale > 0 ? '销售金额 ' + totalSale.toFixed(2) + ' 元' : '',
      d.photos.length ? '单据照片 ' + d.photos.length + ' 张' : '未上传单据照片'
    ].filter(x => x);

    // 锁必须在弹框弹出前同步置位：否则两次快速点击都在 save() 入口看到 saving=false，
    // 会排队弹两个确认框、确认两次 → 建两张一样的单。取消/失败时复位。
    this.setData({ saving: true });
    modal({
      title: '确认提交',
      content: lines.join('\n') + '\n\n提交后修改需经审批，请核对无误',
      confirmText: '确认提交',
      cancelText: '返回修改',
      success: m => { if (m.confirm) this.doSave(items, totalW, totalP, totalSale); else this.setData({ saving: false }); },
      fail: () => this.setData({ saving: false })
    });
  },

  doSave(items, totalW, totalP, totalSale) {
    const d = this.data;
    this.setData({ saving: true });
    wx.showLoading({ title: d.photos.length ? '上传中' : '提交中', mask: true });

    // 单据编号、合计、登记人一律由云函数算，前端只交实物数据
    this.uploadAll()
      .then(fileIDs => submitFlow('addOrder', {
        order: {
          mode: d.mode,
          channel: d.channel,
          payMode: d.payMode,
          ticketNo: d.ticketNo.trim(),
          truck: d.truck.trim(),
          driver: d.driver.trim(),
          party: d.party.trim(),
          projectName: String(d.projectName || '').trim(),
          address: String(d.address || '').trim(),
          warehouse: String(d.warehouses[d.whIndex] || WAREHOUSES[0]).trim(),
          region: d.mode !== 'in' ? d.region : '',
          freight: d.mode !== 'in' ? Number(d.freight) : 0,
          grade: d.grade,
          date: d.date,
          opTime: d.opTime,
          remark: d.remark.trim(),
          items: items,
          photos: fileIDs,
          source: d.fromSettle ? 'settle' : 'field'
        }
      }))
      .then(res => {
        wx.hideLoading();
        const ok = this.selectComponent('#ok');
        const codeText = res && res.code ? ' · ' + res.code : '';
        if (ok) ok.play('已提交' + codeText + '，已生效'); else wx.showToast({ title: '已提交', icon: 'success' });
        if (d.mode !== 'in') this.rememberParty(d.party);
        // 2026-09-20：原来这里是 setTimeout 1200ms 自动 navigateBack 回结算页（「等对勾演完再跳」）。
        // 同 request 那处：**解法是「让他点」，不是「替他掐表」**——掐表会撞上他正在看对勾、
        // 正想再补一车、手机卡了三种情况。改成原地留一条「回结算页继续对账」，他点了才走。
        // 这一处是 2026-09-20 把 preflight 第二十二条从"只扫 import 三处"扩成全量扫描后才露出来的，
        // 不在任何清单上——闸的覆盖面比它声称的小，比那行代码本身更危险。
        if (d.fromSettle) this.setData({ backHint: true, doneCode: (res && res.code) || '' });
        // 方向回到入库（出库/直发走计划页），供货方留着，一天往往连着记好几车
        this.setData({
          mode: 'in', m: MODES.in, isSalesView: isSales(),
          ticketNo: '', truck: '', driver: '', remark: '',
          items: [blankItem()], totalWeight: '0.000', totalPieces: 0, totalSale: '0.00',
          photos: [], opTime: nowTime(), saving: false,
          fromSettle: false, settleAmount: '',
          // dateTouched 必须跟着复位。从结算页「补录登记」进来时它是被**系统**置成 true 的
          // （为了让日期停在被补录那车的老日子），提交完不放开，接下来现场记的每一车
          // 都会沿用那个老日期：按错的那天取指导价、进错的那天台账，一车三十几吨就是几百块成本差。
          dateTouched: false
        });
        // 刚出掉的这一车已经改变结存了。不重拉的话接着录第二车时用的还是旧快照，
        // 超卖预警会整个漏报（一天连记好几车是常态）。
        if (this.data.mode !== 'in') this.loadInvBatches();
      })
      .catch(err => {
        wx.hideLoading();
        console.error('保存失败', err);
        this.setData({ saving: false });
        // 走查 G26：部署类报错不能给用户看。库管看到「数据表 orders 不存在，请先在云开发控制台创建」
        // 只会懵——那句话是说给运维听的，而且他也进不去控制台。
        // 口径同 L22 / M4：用户只看到「该怎么办」，原始错误只进日志（上面 console.error 已经打了）。
        const msg = String((err && (err.message || err.errMsg)) || err);
        const isSetup = /storage|bucket|collection not exists|not exist|database|permission denied|FUNCTION_NOT_FOUND/i.test(msg);
        // 服务端自己给的业务提示（「库存不够」「这个规格没价」这类）照常显示，那是要人去处理的
        const isBiz = !isSetup && /[\u4e00-\u9fa5]/.test(msg) && msg.length <= 60;
        const tip = isBiz ? msg : '服务暂不可用，请稍后再试或联系管理员。填的内容都还在';   // 2026-09-24 灰字复扫 #220：后半统一成「填的内容都还在」
        // 2026-09-24 F11：结果未明不叫「提交失败」
        if (err && err.unknown) { alert('', err, { form: true }); return; }   // 2026-09-24 F11 话术（设计复核 202，审核定）③：走 api.alert 表单类
        modal({ title: '提交失败', content: tip, showCancel: false });
      });
  },

  uploadAll() {
    const list = this.data.photos;
    if (!list.length) return Promise.resolve([]);
    const day = this.data.date.replace(/-/g, '');
    return Promise.all(list.map((p, i) => {
      const ext = (p.split('.').pop() || 'jpg').split('?')[0];
      return wx.cloud.uploadFile({
        cloudPath: 'tickets/' + day + '/' + Date.now() + '_' + i + '.' + ext,
        filePath: p
      }).then(r => r.fileID);
    }));
  }
}; };
