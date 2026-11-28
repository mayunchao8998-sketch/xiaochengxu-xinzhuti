// 库存：按 库房 → 规格 看结存，已核实与待核实分开算，点规格看批次
// 结存一律从单据现算，不存单独的库存表——存了就会和流水对不上
const { call, dropCache, alert } = require('../../utils/api.js');
const UP = require('../../utils/upimg.js');   // 选图后先压缩、超 7MB 不传
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const N23 = require('./n23.js');   // N23 库存页 AI 说明三段式
const { okSize } = require('../../utils/filesize.js');   // 选文件后、上传前的大小闸
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
const live = require('../../utils/live.js');
const { getRole, isPurchase, isKeeper } = require('../../utils/role.js');
const { fetchMe } = require('../../utils/user.js');
const { aiKey } = require('../../utils/draft.js'); // 隔离不同身份的页内旧库存
const { expandPrices, priceOf: sharedPriceOf, stockRemain, lineCost, fundUsed, r2, specKey, batchLots, stockCutDay } = require('../../utils/price.js');   // 2026-09-24 定价技术修正 29（Y03）：金额到分用正本 r2
const { isCoil, coilNet, coilPieces } = require('../../utils/speckey.js');   // 2026-10-23 问091-4：盘螺过磅误差口径（共用函数）
const { today: fmtToday } = require('../../utils/fmt.js');   // 2026-10-02 待办 1.7 补丁乙：qBoot 带今天给服务端算汇总成本
const { FUND_WARN } = require('../../utils/config.js');   // 2026-09-26 审核 5ea ④ 76b：不再引 FUND_LIMIT

// 规格归一只认 specs.js 正本（含剥 mm 尾巴），与 price.js/stockRemain 同一实现——
// 归堆键必须和占用计算完全一致，否则带杂质的规格会各算各的。
const { normSpec } = require('../../utils/specs.js');
const { exportStockImage } = require('../../utils/stockcard.js');

// 从 Φ14×9000 / Φ6（盘螺）里取直径，用来排序和匹配指导价
function diaOf(spec) {
  const m = String(spec || '').match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

// Φ6 既可能是盘螺也可能是高线，用"是不是卷材"这个布尔量分不开，会取到另一种的价。
// 必须按品类三选一匹配。
function catOf(spec) {
  const s = String(spec || '');
  if (s.indexOf('盘螺') >= 0) return '盘螺';
  // 「线材」是高线在发票/报价单上的常见写法，三份 catOf 必须都认，否则同一批货
  // 在两侧被归成两个品类、取两个价
  if (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0) return '高线';
  return '螺纹钢';
}

function fx(n, d) {
  return Number(n || 0).toFixed(d === undefined ? 3 : d);
}

function money(n) {
  const v = Math.round(Number(n || 0));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function money2(n) {   // 问160-续：元两位千分位
  const p = Math.abs(Number(n || 0)).toFixed(2).split('.');
  return (Number(n) < 0 ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + p[1];
}

// 资金占用红线，公司《运营设想》第四条。额度一律取云端配置（qBoot 带回）；2026-09-26 76b：原 CAP_LIMIT = FUND_LIMIT 默认值删掉，读不到不拿默认值顶
const CAP_WARN = FUND_WARN;

// 2026-10-03 A2-6：库龄按北京日序（shared/bjday.js），与出入库荐批、定价页同一口径，不随手机时区；认不出的日期、未来日期按 0
const { bjDayNo } = require('../../utils/bjday.js');
function daysBetween(ymd) {
  const d = bjDayNo(Date.now()) - bjDayNo(String(ymd || ''));
  return d > 0 ? d : 0;
}

// 库房称呼归一：旧数据写的是老名字，一律显示为「闻喜承岳库」
const WH_ALIAS = { '闻喜一库': '闻喜承岳库' };   // WORD-OK 归一表的键必须是旧写法，库里老单据存的就是它
function whName(w) { return WH_ALIAS[w] || w; }

// 2026-10-04 夜：「数据截至 MM-DD HH:mm」（规格 23 旧数据帧）
function okAtLabel(t) { const d = new Date(t), p = n => (n < 10 ? '0' : '') + n; return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
Page({
  // 2026-10-15 E04：列表导出（一律走 export 云函数的 listx，范围由服务端按本人身份划）
  exportListX(e) {
    const k = e.currentTarget.dataset.k;
    const ex = { type: 'listx', kind: k };
    
    require('../../utils/xls.js').exportXls(ex);
  },

  data: {
    leadStrips: [],   // 问141-04～06：领导页内条（服务端 qLeadStrip），非两类领导/运维为空
    staleAt: '',   // 2026-10-04 夜：旧数据帧「数据截至」
    // 对清单批量查弹层（2026-09-20 弹层化）：九个状态，逻辑搬自 pages/lookup（整页保留备回退）
    lkOpen: false, lkDone: false, lkBusy: false, lkError: '', lkAiTip: '',
    lkFileName: '', lkTotal: 0, lkHit: 0, lkRows: [], lkCard: null,
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    loading: true,
    lite: false,   // 10-04 T07：低端机降级帧
    error: '',
    filtered: false,   // 是否处于搜索筛选态（首帧未筛选，声明出来免得首帧 undefined）
    // 总览
    total: { weight: '0.000', okWeight: '0.000', pendWeight: '0.000', amount: '0', noPrice: 0 },
    cap: { limit: '0', used: '0', left: '0', pct: '0.0%', state: '', warn: false, over: false },
    houses: [],          // [{name, weight, amount, specs:[...], open}]
    kinds: 0,            // 在库规格数，合计卡副信息用
    kw: '',              // 库存搜索词
    showZero: false,
    n19On: false, n19L: false, n19P: false, n19S: false, n19: null, ages: [], shorts: [], sortAge: false,   // 2026-10-16 N19
    // 批次弹层
    batchOpen: false,
    batchTitle: '',
    batchSpec: '',
    // 领导不参与结算录入（role.js 里写死的岗位定义），批次弹层的「人工结算」对他不出现。
    // 而且领导一旦录错，撤销还得走审批，等于给自己挖坑。
    canSettle: false, canVerify: false,
    batches: [],
    salePrice: '',       // 出库测算售价
    recCode: '',         // 推荐出库的批次号
    recLoss: false,      // 推荐批是否亏损（全亏时=亏损最小）
    ageWarnDays: 30      // 《运营设想》的止损天数待公司核定，先按 30 天提示
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  // 一键导出现货图：画一张能直接发微信的清单。
  // 用户 2026-08-31 定：导出的、对外的、图片这一类**一律不带价**，所以只有规格和吨数。
  // 多库房同规格要先合并——发出去的是"我们有多少货"，不是"哪个库有多少"。
  exportCard() {
    if (this.data.loading || this.data.error) return;
    if (this.data.staleAt) { const key = aiKey(); this.load().then(() => { if (key === aiKey() && !this.data.loading && !this.data.staleAt && !this.data.error) this.exportCard(); }); return; }   // 2026-10-04 夜：旧数据先刷新
    // 多库房同规格先合并——发出去的是「我们有多少货」，不是「哪个库有多少」。
    // 画图那半在 utils/stockcard.js，跟看板「规格结存」那个入口共用同一份。
    const bag = {}, shown = {}, hnames = [];   // hnames：真有货并进图里的库名（2026-10-16 X14，图抬头按它写）
    (this.data.houses || []).forEach(function (h) {
      (h.specs || []).forEach(function (sp) {
        const w = Number(sp.balNum || 0);
        if (!(w > 0.0005)) return;
        if (hnames.indexOf(h.name) < 0) hnames.push(h.name);
        const k = specKey(sp.spec) || normSpec(sp.spec);   // 2026-10-10 F2 A1：合并键与页面分桶同为 specKey（「×9米」「×9m」并进 ×9000）；图上显示头一个见到的写法
        if (!shown[k]) shown[k] = normSpec(sp.spec);
        bag[k] = (bag[k] || 0) + w;
      });
    });
    exportStockImage(this, Object.keys(bag).map(function (k) {
      return { spec: shown[k], weight: bag[k] };
    }), 'stockCv', hnames, require('../../utils/curbook.js').get());
  },

  onLoad(q) {   // 10-04 待办 T07（23 inventory 退回）
    // 2026-10-09 领导库存核查 I：从报告带 ?asOf= 进来、截止日不是今天——本页只算当前库存，页头标「当前库存」
    const a = String((q && q.asOf) || '');
    if (a && a !== fmtToday()) this.setData({ nowTag: true });
    // 问809：从别的页带 ?sort=age 进来——先按库龄排，数据到了滚到规格列表（和本页点「看压得最久的规格」同一落点）
    if (String((q && q.sort) || '') === 'age') { this._wantAge = true; this.setData({ sortAge: true }); }
    this.setData({ lite: require('../../utils/lite.js').lite() });
    // 2026-10-19 问088 L370：从 AI 回答里点数进来（?hl=规格）——该规格那一行染青瓷描边并滚到
    let hl = ''; try { hl = decodeURIComponent(String((q && q.hl) || '')).slice(0, 40); } catch (e) { hl = ''; }
    if (hl) { this.setData({ hl }); setTimeout(() => { try { wx.pageScrollTo({ selector: '.g2hl', duration: 300 }); } catch (e) {} }, 700); }
  },

  onShow() {
    this._lkSeq = (this._lkSeq || 0) + 1;
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
    const r = getRole();
    // 弹层里的批次是上一次 load 的快照。从详情页作废一张单再返回，
    // load() 已经把这批剔掉了，弹层却还开着、还能对它点「人工结算」。关掉重来。
    // canSettle 管「人工结算」（采购侧，归物采）；canVerify 管「上传凭证核实」（实物侧，归库管）。
    // 核实那个按钮原来压根没判岗——物采点了会先把照片 uploadFile 传上云存储，
    // 再被服务端拒「只有库管可以核实到货」，图白占空间（2026-08-30 巡检抓到）。
    // 2026-10-09 领导库存核查 A：库管不看钱（服务端 qBoot 已裁掉价和金额，这里只是不画空格）；成本只给公司领导、分公司领导、运维、物采、业务经理
    this.setData({ lockWho: require('./lockslot.js').whoOf('money'), seeMoney: ['boss', 'admin', 'purchase', 'sales'].indexOf(r) >= 0, canSettle: isPurchase(r), canVerify: isKeeper(r), batchOpen: false, batches: [], lkOpen: false, lkBusy: false, lkDone: false, lkRows: [], lkCard: null, lkFileName: '', lkError: '', lkAiTip: '' });
    this._lkFile = '';
    if (!(this._okKey === aiKey() && live.fresh(this) && this._bkLoaded === require('../../utils/curbook.js').get())) this.load({ silent: true });   // 2026-10-16 R14：已有数据静默刷新，15 秒内刚成功读过不重拉
    // 实时库存（2026-09-05）：单据一变自动重取
    live.stop(this._live);
    this._live = live.start((o) => this.load(o));
  },

  onBookSwitch() { this.onBookChange(); },   // 问1300-06：别页换账后回来
  onBookChange() { this._okAt = 0; this.setData({ hl: '', kw: '' }); this.load(); },   // 问1186-01：切账重取，合计、货值、明细只算所选那家

  onPullDownRefresh() {
    dropCache();
    this.load().then(() => wx.stopPullDownRefresh());
  },

  onHide() { this._lkSeq = (this._lkSeq || 0) + 1; this._readSeq = (this._readSeq || 0) + 1; live.stop(this._live); this._live = null; },
  onUnload() { this._lkSeq = (this._lkSeq || 0) + 1; this._readSeq = (this._readSeq || 0) + 1; live.stop(this._live); this._live = null; },

  load(opts) {
    const seq = this._readSeq = (this._readSeq || 0) + 1, key = aiKey();
    if (this._okKey !== key) { this._okAt = 0; this._liveOkAt = 0; }
    // 2026-10-16 R14：已有数据时静默刷新（不置 loading:true，整页不清空）；失败走下面「旧数据帧」保留内容
    if (!live.quiet(this, opts)) this.setData({ loading: true, error: '' });
    // 先拿单据，再只取这些发货日当天的报价。
    // 不能一将 limit 取最近 N 条——报价天天存，一期十几条，
    // 取不全会让早期入库的货悄悄变成 0 金额，还不报错。
    // 一次取齐：单据、指导价、预付额度配置（2026-08-30 查卡顿时改的）。
    // 原来是三次云函数往返（qOrders → getConfig 并发，再串一次 qPrices），
    // 一次往返热实例两三百毫秒、冷启动一到三秒。qBoot 顺带多带一份看板聚合，
    // 这一页用不上，但省两次往返划算得多。
    // 预付额度取不到退回 config.js 默认，不吞成 0——否则剩余额度虚高、红线误报。
    const bk1186 = require('../../utils/curbook.js').get();   // 问1186-01：所选账（自营不带）；服务端 bookMe 认账、越权拒
    this._bkLoaded = bk1186;
    return call('qBoot', Object.assign({ start: '', end: '', today: fmtToday() }, bk1186 !== 'self' ? { book: bk1186 } : {}))
      .then(boot => {
        if (seq !== this._readSeq || key !== aiKey()) return;
        if (!boot || !Array.isArray(boot.orders) || !Array.isArray(boot.prices)) throw new Error('库存数据未读完整');
        const orders = (boot && boot.orders) || [];
        this.loadLead();   // 问141-04～06
        // 2026-10-02 待办 1.7 补丁乙第 1 条：分公司/科室领导手里的入库单没有进价——货值、额度用服务端按真实进价算好的汇总数，逐批进价不给
        // 2026-10-03 待办 1.7 清单 187 补二 B：看板那份 unitCost 不取整了，库存页的在库成本、额度已用改读 qBoot 另带的取整份 unitCostInv（数与 e236919 相同）
        this._uc = (boot && boot.unitCost) ? Object.assign({}, boot.unitCost, boot.unitCostInv || {}) : null;
        // 2026-10-16 S1：业务经理（贸易分公司）手里的单据只有自己的出库，自算结存会虚高；实物吨、件改用服务端 qStock 的全库聚合（specAgg，只有吨、件，无钱）
        this._phys = null;
        if (getRole() === 'sales' && boot.stock && Array.isArray(boot.stock.specAgg)) {
          const ph = {};
          boot.stock.specAgg.forEach(r => { const k = specKey(r._id) || normSpec(r._id); if (!k) return; const x = ph[k] || (ph[k] = { net: 0, pcs: 0 }); x.net += typeof r.left === 'number' ? r.left : coilNet(r._id, r.inW, r.outW); x.pcs += isCoil(r._id) ? 0 : (typeof r.pcs === 'number' ? r.pcs : (Number(coilPieces(r._id, r.inW, r.outW, r.inP, r.outP)) || 0)); });   // 问139：盘螺不设件数，coilPieces 回 null 也不累加   // 2026-10-23 问091-4：盘螺容差（speckey.COIL_TOL）内归 0
          this._phys = ph;
        }
        // 2026-10-16 N19：占用＝日期在今天之后的未作废出库单各规格吨数。服务端 qStock 的 futOut 给全库口径（业务经理手里只有自己的出库单）；没带就按本页手里的单据自算
        const occ = {};
        if (boot.stock && Array.isArray(boot.stock.futOut)) {
          boot.stock.futOut.forEach(r => { const k = specKey(r._id) || normSpec(r._id); if (k) occ[k] = (occ[k] || 0) + Number(r.w || 0); });
        } else {
          orders.forEach(o => {
            if (o.mode !== 'out' || o.voided === true || !(String(o.date || '') > stockCutDay())) return;
            (o.items || []).forEach(it => { const k = specKey(normSpec(it.spec)); if (k) occ[k] = (occ[k] || 0) + Number(it.weight || 0); });
          });
        }
        this._occ = occ;
        this._noMoney = ['boss', 'admin', 'purchase', 'sales'].indexOf(getRole()) < 0;   // 2026-10-09 领导库存核查 A：库管批次不带价（服务端已裁，这里不再拿指导价补算）
        const cfg = (boot && boot.config) || {};
        // 2026-09-26 Codex 第九轮 76：额度没读上（fundDown）记 0，可用额度那块不出，不拿默认值顶
        // 2026-09-26 审核 5ej ③ 76d：额度真为 0 一条口径——只要 fundLimit 是数字（含 0、负数）就出块、照这个数显示；不是数字才看 fundDown / 不出块
        const fundRole = getRole() === 'boss' || getRole() === 'admin' || getRole() === 'sales';   // 问736：业务经理也看额度/货值（服务端 getConfig 对业务经理自营账放开，寄存账视角不下发）   // 2026-10-11 用户定：运维看和改都放开；分公司/科室领导由服务端不下发 fundLimit 收口
        this._capHas = fundRole && !!cfg && typeof cfg.fundLimit === 'number' && isFinite(cfg.fundLimit);
        this._capLimit = this._capHas ? Number(cfg.fundLimit) : 0;
        this._capDown = fundRole && !!(cfg && cfg.fundDown);   // 2026-09-26 规格-76b：读不到（块照出、数位写「暂不可用」）和真没有（不出块）分开
        const prices = expandPrices((boot && boot.prices) || [])
          .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
        this.build(orders, prices);
        // 2026-09-23 待办 4.9（L6）：仓库实际占用 = 公司在库 + 客户存货（货在库里，货权是客户的）；取不到就不显示这一行
        (bk1186 !== 'self' ? Promise.resolve({ weight: 0 }) : call('qCustHeld')).then(h => {   // 问1186-01：客户存货只在自营账出，切到集采／本部不带
          if (seq !== this._readSeq || key !== aiKey()) return;
          const cw = Number((h && h.weight) || 0);
          this.setData({ custHeldErr: false, custHeldW: cw > 0.0005 ? cw.toFixed(3) : '', occW: cw > 0.0005 ? (Number(String((this.data.total || {}).weight || '0').replace(/,/g, '')) + cw).toFixed(3) : '' });
        }).catch(() => { if (seq === this._readSeq && key === aiKey()) this.setData({ custHeldW: '', occW: '', custHeldErr: true }); });   // 2026-10-09 领导库存核查 G：读不到不再静默藏，出读取失败条
        this._okAt = Date.now(); this._okKey = key; live.ok(this);   // 记上次同身份读成功的时刻
        this.setData({ loading: false, staleAt: '' });
      })
      .catch(err => {
        if (seq !== this._readSeq || key !== aiKey()) return;
        console.error(err);
        // 2026-10-04 夜（规格 23「旧数据保留内容并降透明度」）：之前读成功过，内容留着、顶部出「数据截至」；从没读成功过才出读取失败帧
        if (key && this._okAt && this._okKey === key) { this.setData({ loading: false, error: '', staleAt: okAtLabel(this._okAt) }); return; }
        this.setData({ loading: false, error: String((err && err.message) || err), staleAt: '' });
      });
  },
  // 旧数据帧：导出、批量查先刷新（规格 23 图注）；刷新还失败就停在旧数据帧，不拿旧数出图
  refreshStale() { return this.load(); },

  // 全部非作废单据，走云函数（服务端认人后才给，前端不直连数据库）
  fetchOrders() {
    return call('qOrders', {}).then(list => list || []);
  },

  // 指导价：全部报价期都取回来（不按发货日过滤）。
  // 「就近沿用」要能回看到更早的期；只取发货日当天的报价，会漏掉"变价日无发货"的那一期，
  // 导致货在、价却带不出来（待定价）。报价一天最多一条、量小，全量取最稳。
  fetchPrices(orders) {
    // 不能 .catch(() => [])：空价目表会让每一批的进价都算成 0，页面写出
    // 「库存占用 ¥0 / 剩余额度 ¥480 万 / 额度充足」，而实际可能已经压了四百多万。
    // 库管照着这个数继续向建龙下单，公司那条 480 万红线就白设了。让失败往上抛。
    return call('qPrices')
      .then(docs => expandPrices(docs || []).sort(
        (a, b) => String(b.date).localeCompare(String(a.date))));
  },

  // 取价：不再自己抄一份，直接用 utils/price.js 那一份。
  // 抄出来的副本已经和正本分叉过一次——正本加了「生效日期落在周末的报价一律不认」，
  // 副本没加，于是库存货值和看板/报表长期差一截，而且不报错。
  // 同一条业务规则只允许有一处实现。
  priceOf(prices, spec, date) {
    return sharedPriceOf(prices, spec, date);
  },

  build(orders, prices) {
    // 1) 把单据摊成明细行
    const lines = [];
    orders.forEach(o => {
      if (String(o.date || '') > stockCutDay()) return;   // 2026-10-10 用户令「未来单不算在库」：日期在今天（北京日）之后的单不进在库堆，流水里照常显示
      // 老单据落库时写的是旧称呼，2026-08-31 改称「闻喜承岳库」。
      // 不刷库——读到旧写法就地换个说法，否则同一页会新老两种称呼并排。
      const wh = whName(String(o.warehouse || '').trim()) || '未指定库房';
      (o.items || []).forEach((it, idx) => {
        const w = Number(it.weight || 0);
        if (!w) return;   // 2026-09-24 定价技术修正（Y20）：负吨订正笔要算进来（同取价正本 fifoRemain），只跳过 0
        lines.push({
          orderId: o._id,
          code: o.code || '',
          lotCode: String(o.correctsCode || o.code || ''),   // 2026-10-09 K 路 3：成本层按「原单号×规格」归批（订正笔并回原单），同 batchLots
          ticketNo: o.ticketNo || '',
          mode: o.mode,
          warehouse: wh,
          date: o.date || '',
          spec: normSpec(it.spec),
          pieces: Number(it.pieces || 0),
          weight: w,
              // 结算回填过的用实际成本；没回填的按出厂日期当期报价暂估
          settled: it.settled === true,
          // 已结算行用「含税金额÷重量」= 含税单价，和看板 lineCost(取 costAmount) 口径一致，
          // 否则库存页(不含税)和看板(含税)算出的库存占用会差一个税率
          // 已结算行的单价只准走 lineCost（单价/金额互兜底）。这里以前自己算 金额÷吨，
          // 结算单只有单价列没有金额列时这批显示「未计价」，而同页占用金额又把它算进去了
          costPrice: (this._uc || this._noMoney) ? 0 : it.settled === true
            ? lineCost(it, o.date, prices).price
            : this.priceOf(prices, normSpec(it.spec), o.date),
          verified: o.verified === true,
          idx: idx
        });
      });
    });

    // 2) 按规格归堆——注意：不能再带库房维度。
    // 库房字段只有「发货表一键入库」会写（闻喜承岳库），出入库页、出库清单导入、结算补录
    // 写的都是空串（落到「未指定库房」）。带库房归堆的后果是：入库进了闻喜承岳库，出库进了
    // 未指定库房，先进先出永远扣不掉——结存等于入库总量，还会凭空冒出一条「超卖」。
    // 看板 qStock 和台账 qLedger 都是按规格全局算的，这里必须同口径，否则三个页三个数。
    // 库房只保留成展示维度：这一档货挂在它最新一批在库入库单的库房下。
    const map = {};
    lines.forEach(L => {
      const k = specKey(L.spec);   // 2026-10-04 R6 Q1：分桶键用规格键 specKey（「×12米」并进 ×12000，同 FIFO）；显示照旧用原规格串
      if (!map[k]) map[k] = { spec: L.spec, ins: [], outWeight: 0 };
      if (L.mode === 'in') map[k].ins.push(L);
      else if (L.mode === 'out') map[k].outWeight += L.weight;
      // 直发不进库，不影响结存
    });

    // 在库占用统一口径（2026-10-11 起先进先出）：与看板/台账/盈亏共用 stockRemain，四处一个数。
    const uc = this._uc;
    // 问1172：本部／集采账（整份单据同属一个货主）清货主标记再进 FIFO，否则本部货值算空；混有自营单的不清
    const owners1172 = {}; orders.forEach(o => { owners1172[String((o && o.stockOwner) || '')] = true; });
    const onlyBook = Object.keys(owners1172).length === 1 && Object.keys(owners1172)[0] !== '';
    const fifoOrders = orders, bk1201 = onlyBook ? Object.keys(owners1172)[0] : '';   // 问1201：不再清货主标记，按账取层
    const rem = uc ? ((uc.rem && uc.rem.all) || {}) : stockRemain(fifoOrders, prices, undefined, bk1201);
    let tW = 0, tOk = 0, tPend = 0, tAmt = 0, noPrice = 0;
    let tEstBatch = 0;      // 还没结算、按指导价暂估的批次数
    const n23Over = [];   // N23：超卖规格（入库／出库／超卖吨），只收集不改规格对象
    let tPos = 0, tOver = 0, tUnpW = 0;   // 2026-10-09 K 路 2：正库存吨、超卖吨、未计价吨另列
    // 2026-10-09 K 路 3：成本层正本（分公司/科室领导手里的单没有日期，不出批次）
    const lotsBy = {};
    if (!uc) (batchLots(fifoOrders, prices, { all: true, today: fmtToday(), book: bk1201 }).specs || []).forEach(sp => { lotsBy[sp.spec] = sp; });
    const houseMap = {};
    const ageW = [0, 0, 0, 0], ageV = [0, 0, 0, 0];   // 2026-10-16 N19：库龄分档吨、货值

    Object.keys(map).forEach(k => {
      const g = map[k];
      // 3) 批次视角：出库从最老的批次上扣。这一段只服务批次弹层与「出库测算」——
      //    先清老货、算 0.45 元/吨/天库龄成本，是发货建议，不是记账口径。
      //    在库占用金额一律取上面的 stockRemain（先进先出），别拿这里的批次余量去乘价。
      g.ins.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.lotCode).localeCompare(String(b.lotCode)) || a.idx - b.idx);
      // 2026-10-09 K 路 3（Codex 10-10 §一 库存页批次余量）：批次余量不在页面自扣，取成本层正本 batchLots 的剩余（只认此前已入库的批、订正并回原单、同日待定的吨扣住不算剩）；
      //   一批（原单号×规格）的剩余按单内行序先扣前面的行，摊回到每一行（结算按钮要行号）
      const lotLeft = {};
      ((lotsBy[k] && lotsBy[k].lots) || []).forEach(L => { lotLeft[L.code] = Number(L.left || 0); });
      const posIn = {};
      g.ins.forEach(b => { if (b.weight > 0) posIn[b.lotCode] = (posIn[b.lotCode] || 0) + b.weight; });
      const used = {};
      Object.keys(posIn).forEach(c => { used[c] = Math.max(0, posIn[c] - (lotLeft[c] || 0)); });
      const batches = [];
      g.ins.forEach(b => {
        if (!(b.weight > 0)) return;   // 负吨订正笔已并回原批
        const take = Math.min(used[b.lotCode] || 0, b.weight);
        used[b.lotCode] = (used[b.lotCode] || 0) - take;
        batches.push(Object.assign({}, b, { remain: Number((b.weight - take).toFixed(3)) }));
      });

      // 2026-10-09 K 路 2（Codex 10-10 §一 在库吨）：结存、超卖取 stockRemain（2026-10-11 起先进先出剩余层）——账面净结存＝weight−over，正库存吨＝weight，超卖吨＝over
      const remMiss = !rem[k];
      let rr = rem[k] || { cost: 0, pricedW: 0, weight: 0, over: 0 };
      const lineNet = g.ins.reduce((s, b) => s + b.weight, 0) - g.outWeight;
      let bal = remMiss ? Number(Math.max(0, lineNet).toFixed(3)) : Number(Number(rr.weight || 0).toFixed(3));
      let over = remMiss ? Number(Math.max(0, -lineNet).toFixed(3)) : Number(Number(rr.over || 0).toFixed(3));
      // 2026-10-16 S1：业务经理看的是全库实物（服务端聚合）；钱按本页算出的均价乘全库吨，不另造口径
      const ph = this._phys && this._phys[specKey(k) || k];
      if (ph) {
        const net = Number(ph.net.toFixed(3)), oldW = Number(rr.weight || 0);
        bal = Math.max(0, net); over = Math.max(0, -net);
        const ratio = oldW > 0.0005 ? Math.min(1, bal / oldW) : 0;
        rr = Object.assign({}, rr, { weight: bal, over: over, cost: Number(rr.cost || 0) * ratio, pricedW: Number(rr.pricedW || 0) * ratio, unpricedW: Math.max(0, bal - Number(rr.pricedW || 0) * ratio) });
      }
      if (bal <= 0.0005 && over <= 0.0005 && g.outWeight <= 0 && !g.ins.length) return;

      const okW = Math.min(bal, Number(batches.filter(b => b.verified)
        .reduce((s, b) => s + b.remain, 0).toFixed(3)));
      const pendW = Number((bal - okW).toFixed(3));

      // 占用口径：全系统统一「结存 × 该规格加权进价」（stockRemain）。
      // 看板/库存/台账/盈亏四处同一函数、一个数。
      // （批次弹层里每批显示各自到货进价，是到货明细，跟占用口径是两回事）
      const inW = g.ins.reduce((s, b) => s + b.weight, 0);
      // 占用：结存 × 加权进价；均价＝成本÷取到价的在库吨。与看板/台账/盈亏同一函数(stockRemain)。
      // 2026-10-09 领导库存核查 B：取价正本里没有这个规格（rem[k] 缺）——金额、均价写「待核」，不当 0
      // 2026-10-09 K 路 1/6：均价＝在库成本÷有价吨（看板对账行同口径）；分公司/科室领导的钱是封存周快照，均价用快照自带的（sealAvg），不拿封存成本除实时吨
      const avg = uc ? (typeof rr.sealAvg === 'number' ? rr.sealAvg : 0) : (rr.pricedW > 0 ? rr.cost / rr.pricedW : 0);
      const amt = r2(rr.cost);
      // 只数「在库那部分有没有缺价」。g.ins 是这个规格建库至今的全部入库行，
      // 早就卖光的批次也算进来的话，这句红字警告永远归不了零，久了就被当噪音，
      // 真出现在库缺价时反而没人看。首页那句话说的是「占用金额存在低估」，
      // 说的就是在库的那部分。
      // 2026-10-09 领导库存核查 B：只数还有在库吨的批（卖光的不数）；「暂估」＝有暂估价未结算，「未计价」＝完全没价，两样分开数
      //   2026-10-09 K 路 4：未计价吨取正本当前有效无价吨（unpricedW），冲销待核、同日顺序假设的吨（corrPendW、dayAssumedW）透传
      const liveB = batches.filter(b => b.remain > 0.0005);
      const unpricedW = Number(Number(rr.unpricedW !== undefined ? rr.unpricedW : Math.max(0, Number(rr.weight || 0) - Number(rr.pricedW || 0))).toFixed(3));
      const corrPendW = Number(Number(rr.corrPendW || 0).toFixed(3)), dayAssumedW = Number(Number(rr.dayAssumedW || 0).toFixed(3));
      const unpriced = unpricedW > 0.0005
        ? (uc ? Number(rr.noPriceLiveN !== undefined ? rr.noPriceLiveN : (rr.noPriceN || 0)) : liveB.filter(b => !(b.costPrice > 0)).length) : 0;
      noPrice += unpriced; tUnpW += unpricedW;
      // 只要还有一批在库的没结算、按暂估价算，这一档的均价就是暂估的，账上必须看得出来
      const estCount = uc ? Number(rr.estLiveN !== undefined ? rr.estLiveN : (rr.estN || 0)) : liveB.filter(b => !b.settled && b.costPrice > 0).length;

      // 件数按结存比例估——单件理重同规格一致，比例换算不会失真
      const inP = g.ins.reduce((s, b) => s + b.pieces, 0);
      const pieces = isCoil(g.spec) ? undefined : ph ? Math.max(0, Math.round(ph.pcs)) : (inW > 0 ? Math.round(inP * bal / inW) : 0);

      // 头部「在库合计」必须和看板同口径 —— 看板是 入库−出库、含负数。
      // 这里 bal 被 FIFO 夹在 0 以上，超卖的那部分（over）只在规格行上标红，
      // 合计里凭空消失了：入 100 出 130 + 另一规格 50，库存页会写 50 吨、看板写 20 吨。
      const real = bal - over;   // 真实结存（含超卖负数），与看板/台账/报表同口径
      if (over > 0.0005) n23Over.push({ spec: g.spec, inW: inW, outW: g.outWeight, over: over });
      tW += real; tPos += bal; tOver += over; tOk += okW; tPend += pendW; tAmt += amt;
      tEstBatch += estCount;

      // 展示归属：先进先出已经按规格全局算完了，库房只剩展示意义。
      // 挂在「剩余量最大的那批」的库房下（比挂最新那批稳），跨库房时在规格行上标出来。
      const alive = batches.filter(b => b.remain > 0.0005);
      const byWh = {};
      alive.forEach(b => { const k = b.warehouse || '未指定库房'; byWh[k] = (byWh[k] || 0) + b.remain; });
      const whKeys = Object.keys(byWh).sort((a, b) => byWh[b] - byWh[a]);
      const whName = whKeys[0]
                  || (g.ins.length ? (g.ins[g.ins.length - 1].warehouse || '未指定库房') : '未指定库房');
      const crossWh = whKeys.length > 1 ? whKeys.length : 0;
      // 2026-10-16 N19：库龄分档、最老库龄。先进先出下在库的是最新的几批——从最新批起累加到结存吨为止（业务经理手里的批次余量偏大，这样也不会多算）；分公司/科室领导没有逐批明细，不出
      let oldAge = -1, worth = 0;
      if (!uc && bal > 0.0005) {
        let left = bal;
        alive.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).forEach(b => {
          if (left <= 0.0005) return;
          const t = Math.min(b.remain, left); left -= t;
          const ag = daysBetween(b.date), bi = ag <= 30 ? 0 : ag <= 60 ? 1 : ag <= 90 ? 2 : 3;
          ageW[bi] += t;
          if (!remMiss && avg > 0) ageV[bi] += t * avg;
          if (ag > oldAge) oldAge = ag;
        });
        worth = remMiss ? 0 : amt;
      }
      const occW = Number(((this._occ || {})[specKey(g.spec) || k] || 0).toFixed(3));
      const sellW = Number((real - occW).toFixed(3));
      const ageTone = oldAge > 90 ? 'red' : (oldAge > 60 ? 'amb' : '');
      if (!houseMap[whName]) {
        houseMap[whName] = { name: whName, w: 0, amt: 0, specs: [] };
      }
      const H = houseMap[whName];
      H.w += real;      // 和头部「在库合计」同一个口径，否则同一屏两个数
      H.amt += amt;
      H.specs.push({
        spec: g.spec,
        crossWh: crossWh,
        dia: diaOf(g.spec),
        cat: catOf(g.spec),
        bal: fx(bal),
        balNum: bal,        // FIFO 夹过零的余量：用于「这一行有没有货」的判断和荐批
        occNum: occW, occ: fx(occW), sellNum: sellW, sell: fx(Math.abs(sellW)), sellNeg: sellW < -0.0005,
        short: occW > real + 0.0005, shortNum: Math.max(0, Number((occW - real).toFixed(3))),
        ageNum: oldAge, hasAge: oldAge >= 0, ageTone: ageTone, worthWan: worth > 0 ? fx(worth / 10000) : '',
        realNum: real,      // 真实结存（含超卖负数）：一切「合计」都必须用这个
        over: fx(over), inQ: fx(inW), outQ: fx(g.outWeight),
        isOver: over > 0.0005,
        okW: fx(okW),
        pendW: fx(pendW),
        hasPend: pendW > 0.0005,
        pieces: pieces,   // 问139：盘螺为 undefined，行内件数格 wx:if 不渲染
        avg: remMiss && bal > 0.0005 ? '—' : avg > 0 ? money2(avg) : '',
        est: estCount > 0,
        estCount: estCount,
        amt: remMiss && bal > 0.0005 ? '—' : money2(amt),
        remMiss: remMiss && bal > 0.0005,
        unpriced: unpriced,
        unpricedW: unpricedW > 0.0005 ? fx(unpricedW) : '',
        corrPendW: corrPendW > 0.0005 ? fx(corrPendW) : '',
        dayAssumedW: dayAssumedW > 0.0005 ? fx(dayAssumedW) : '',   // 问816：规格行「待核（吨）」读这一个字段（取 rr.dayAssumedW，来自 utils/price.js stockLayers；只有引擎真用了同日层才非空）
        // 2026-10-02 待办 1.7 补丁乙（隔离审查越5，审核 10-02）：分公司/科室领导的入库单没有日期——排不出先进先出，逐批明细（入库日、库龄、余量）也不给，批次弹层不列批次
        batches: (uc ? [] : batches).filter(b => b.remain > 0.0005).map(b => ({
          code: b.code,
          ticketNo: b.ticketNo,
          bkey: (b.orderId || '') + '_' + b.idx,   // 唯一键：单号可能为空或同号多行，用 orderId+行号做 wx:key
          date: b.date,
          age: daysBetween(b.date),
          orig: fx(b.weight),
          remain: fx(b.remain),
          verified: b.verified,
          orderId: b.orderId,
          idx: b.idx,
          settled: b.settled,
          price: b.costPrice > 0 ? money2(b.costPrice) : '',
          unitP: Number(b.costPrice || 0),          // 数值单价，供出库毛利测算
          ageNum: daysBetween(b.date),              // 数值库龄，供资金成本测算
          // 在库成本 = 剩余吨 × 单价；原值 = 原始吨 × 单价（已结算=实际，未结算=暂估）
          costRemain: b.costPrice > 0 ? money2(b.remain * b.costPrice) : '',
          costOrig: b.costPrice > 0 ? money(b.weight * b.costPrice) : ''
        }))
      });
    });

    const houses = Object.keys(houseMap).sort().map(n => {
      const H = houseMap[n];
      // 螺纹钢在前，盘螺、高线在后；同类按直径从小到大
      const ord = { '螺纹钢': 0, '盘螺': 1, '高线': 2 };
      H.specs.sort((a, b) => (ord[a.cat] - ord[b.cat]) || (a.dia - b.dia));
      return {
        name: H.name,
        weight: fx(H.w),
        amount: money2(H.amt),
        specs: H.specs,
        nonZero: H.specs.filter(s => s.balNum > 0.0005 || s.isOver).length,   // 超卖行也算「有内容」，别又显示暂无在库
        open: true
      };
    });

    // 2026-10-16 N19：可卖、库龄分档、缺货提示（业务经理、公司领导、物采；分公司/科室领导没有逐批明细，不出；库管、闻喜库不涉及）
    const r19 = getRole();
    const n19On = ['boss', 'admin', 'purchase', 'sales'].indexOf(r19) >= 0 && !uc;
    const n19L = n19On && (r19 === 'boss' || r19 === 'admin' || r19 === 'sales'), n19P = n19On && r19 === 'purchase';
    this._n19On = n19On; this._n19P = n19P;
    const allSpecs = [];
    houses.forEach(h => h.specs.forEach(sp => allSpecs.push(sp)));
    const n19 = n19On ? this.n19Sum(allSpecs) : null;
    const shorts = n19P ? allSpecs.filter(sp => sp.short).map(sp => ({ spec: sp.spec, bal: fx(sp.realNum), occ: sp.occ, gap: fx(sp.shortNum) })) : [];
    const AGE_K = ['30 天内', '31~60 天', '61~90 天', '90 天以上'];
    const ages = (n19On && !n19P && tPos > 0.0005) ? AGE_K.map((k, i) => ({ k: k, w: fx(ageW[i]), v: (n19L && ageV[i] > 0) ? fx(ageV[i] / 10000) : '' })) : [];
    const houses0 = houses;
    const housesView = this.n19Order(houses, n19On);
    this._baseHouses = houses0;

    // 应收账款：已发未回款(与看板同口径——mode==='out'、未回款；对内保供也算，**不按 channel 过滤**)。
    // 2026-08-28 起**应收不再计入额度**：卖货收的钱回我们自己账上，不打给厂里、不回补预付额度。
    // 这里只统计出来做展示，两页数必须一致。
    let recv = 0, directOcc = 0;
    orders.forEach(o => {
      // 应收 = 出库(out)未回款销售额，对内保供 + 对外都算(不按 channel 过滤)，绝不含直发。
      // 与看板 qStock 的 sale 聚合同口径：避免两页占用对不上，也避免 external 直发被 recv+directOcc 双算。
      if (o.mode === 'out' && o.payStatus !== 'paid') {
        recv += Number(o.totalSale || 0);
      }
      // 直发未回款：单独统计只为展示。直发的采购额已经计进下面的「已用」——
      // 直发也是从厂里提的货，照样扣预付额度，跟回款状态无关、卖掉也不还。
      if (o.mode === 'direct' && o.payStatus !== 'paid') {
        (o.items || []).forEach(it => { directOcc += lineCost(it, o.date, prices).amount; });
      }
    });
    if (uc && uc.board && typeof uc.board.directOcc === 'number') directOcc = uc.board.directOcc;   // 2026-10-04 额度收口后单位领导不再下发

    // 预付额度（2026-08-28 用户定，硬口径）：480 万是预付给建龙的货款，不是银行给的信用额度。
    //   已用 = 从建龙提的全部货的采购额（入库 + 直发，作废单已在上游剔除）
    //   —— 提货就扣，货卖掉也不还；补额度只有再往厂里打钱一条路。
    // 与看板 stock 页同一算法、同一取价函数(lineCost)，两页必须是一个数。
    const used = (uc && uc.used && typeof uc.used.all === 'number') ? uc.used.all : fundUsed(orders, prices, require('../../utils/curbook.js').bookArg());   // 全系统唯一一份口径，见 utils/price.js

    // 预付额度红线：可用 = 已预付 － 已用（累计提货采购额）。存货占用和应收都不参与。
    // 已预付取云端配置（this._capLimit，load 时拉的），领导改了这里立刻跟着变。
    const CAP = this._capLimit || 0;
    const occupied = used;
    const left = CAP - occupied;
    const pct = CAP > 0 ? occupied / CAP : (occupied > 0.005 ? 1 : 0);   // 76d：额度为 0 时不除 0
    const over = occupied > CAP;
    const warn = !over && pct >= CAP_WARN;

    // 在库规格数：合计卡副信息用（原来那一栏是「已核实/待核实」，核实流程从未启用，换成规格数更有用）
    let kinds = 0;
    houses.forEach(function (h) {
      (h.specs || []).forEach(function (sp) { if (Number(sp.balNum) > 0.0005) kinds++; });
    });

    const totalAll = {
      weight: fx(tW), okWeight: fx(tOk), pendWeight: fx(tPend),
      amount: money2(tAmt), noPrice: noPrice, estBatch: tEstBatch,
      posWeight: fx(tPos), overWeight: tOver > 0.0005 ? fx(tOver) : '', unpricedW: tUnpW > 0.0005 ? fx(tUnpW) : ''
    };
    this.fullTotal = totalAll;
    this.setData({
      houses: housesView, n19On: n19On, n19L: n19L, n19P: n19P, n19S: n19On && r19 === 'sales', n19: n19, ages: ages, shorts: shorts,
      ucView: !!uc,   // 2026-10-02 待办 1.7 A2：分公司/科室领导行上不挂批次入口
      // 2026-10-09 领导库存核查 F：分公司/科室领导的金额来自封存周快照（吨是实时的）——金额旁标封存周日；没封上标「待周结」
      ucSeal: uc ? (uc.sealTo ? '截至 ' + String(uc.sealTo).slice(5) : '待周结') : '',
      kinds: kinds,
      total: totalAll,
      // 2026-09-26 76：额度暂不可用时 cap 为 null，可用额度那块不出
      cap: !this._capHas ? (this._capDown ? {
        // 2026-09-26 规格-76b / 审核 5ec ①：读不到额度——可用额度、已使用写「暂不可用」（不带单位、不标 warn / over）；存货占用、直发未回款照出
        unavailable: true, leftWan: '暂不可用', pctText: '暂不可用', barPct: 0, leftNeg: false, warn: false, over: false, state: '',
        stock: money(tAmt), recv: money(recv), hasRecv: recv > 0.005, direct: money(directOcc), hasDirect: directOcc > 0.005,
        stockWan: (tAmt / 10000).toFixed(3), directWan: (directOcc / 10000).toFixed(3)   // A22：额度卡外一行单位统一万元
      } : null) : {
        limit: money(CAP),
        used: money(occupied),
        stock: money(tAmt),
        recv: money(recv),
        hasRecv: recv > 0.005,
        direct: money(directOcc),
        hasDirect: directOcc > 0.005,
        left: money(Math.max(0, left)),
        pct: (pct * 100).toFixed(1) + '%',
        // 走查 C9/C10：页面显示用的万元（3 位）、百分比取整；超额时可用额度显示负数
        leftWan: (left < 0 ? '−' : '') + (Math.abs(left) / 10000).toFixed(3),
        limitWan: (CAP / 10000).toFixed(3), usedWan: (occupied / 10000).toFixed(3),
        stockWan: (tAmt / 10000).toFixed(3), directWan: (directOcc / 10000).toFixed(3),
        pctText: Math.round(pct * 100) + '%', leftNeg: left < 0,
        barPct: Math.min(100, Math.round(pct * 100)),
        state: over ? '已超出预付额度'
          : (warn ? '接近红线，暂停新增采购' : '额度充足'),
        warn: warn, over: over
      }
    });
    // N23：额度到红线／超卖的 AI 说明卡（闻喜库、客户不出；额度卡的岗位由 _capHas 裁）
    this.setData({ n23Cards: (r19 === 'wenxi' || r19 === 'guest') ? [] : N23.build(this.data.cap, n23Over, { n19On: n19L && r19 !== 'sales' }) });
    // 全量留底，供搜索过滤；有搜索词则重新套用
    this.fullHouses = housesView;
    if ((this.data.kw || '').trim()) this.applyFilter();
    if (this._wantAge) { this._wantAge = false; this.scrollToSpecs(); }
  },
  // 问809：滚到规格列表（排序条所在处）
  scrollToSpecs() {
    wx.nextTick(function () { try { wx.pageScrollTo({ selector: '.sortrow', duration: 300 }); } catch (e) {} });
  },
  // 问809：额度提示块「看压得最久的规格」——本页内已是库龄排序时 setSort 直接返回、没任何反馈；这里不论当前排序都落到库龄↓并滚到列表
  goAge() {
    if (!this.data.sortAge) this.setSort({ currentTarget: { dataset: { m: 'age' } } });
    this.scrollToSpecs();
  },

  // 2026-10-16 N19：一批规格行的占用、可卖、缺货合计（可卖＝在库合计−占用；万元三位）
  n19Sum(specs) {
    let w = 0, occ = 0, shortN = 0, shortW = 0, worth = 0, miss = false;
    specs.forEach(sp => {
      w += Number(sp.realNum || 0); occ += Number(sp.occNum || 0);
      if (sp.short) { shortN++; shortW += Number(sp.shortNum || 0); }
      worth += Number(sp.worthWan || 0); if (sp.remMiss) miss = true;
    });
    const sell = Number((w - occ).toFixed(3));
    return { occ: fx(occ), sell: fx(Math.abs(sell)), sellNeg: sell < -0.0005, shortN: shortN, shortW: fx(shortW), worthWan: miss ? '' : fx(worth) };
  },
  // 排序：库龄 ↓（最老在前）；物采缺货规格恒排最前。只动每个库房内的行序
  n19Order(houses, on, ageSort) {
    const age = (ageSort === undefined ? !!this.data.sortAge : !!ageSort) && on, pur = !!this._n19P;
    if (!on || (!age && !pur)) return houses;
    return houses.map(h => {
      const idx = h.specs.map((sp, i) => ({ sp: sp, i: i }));
      idx.sort((a, b) => {
        if (pur) { const d = (b.sp.short ? 1 : 0) - (a.sp.short ? 1 : 0); if (d) return d; }
        if (age) { const d = Number(b.sp.ageNum) - Number(a.sp.ageNum); if (d) return d; }
        return a.i - b.i;
      });
      return Object.assign({}, h, { specs: idx.map(x => x.sp) });
    });
  },
  setSort(e) {
    const age = e.currentTarget.dataset.m === 'age';
    if (age === !!this.data.sortAge) return;
    const view = this.n19Order(this._baseHouses || this.data.houses, !!this._n19On, age);
    this.fullHouses = view;
    this.setData({ sortAge: age, houses: view });
    if ((this.data.kw || '').trim()) this.applyFilter();
  },

  // 搜规格：按规格串（去掉 Φ/×/空格）模糊匹配，命中的库房自动展开，无命中的库房隐藏
  onSearch(e) {
    this.setData({ kw: e.detail.value });
    this.applyFilter();
  },
  clearKw() {
    this.setData({ kw: '' });
    this.applyFilter();
  },
  applyFilter() {
    const kw = (this.data.kw || '').trim();
    const full = this.fullHouses || this.data.houses || [];
    // 头部 hero 也得跟着筛选走。原来只重算了库房行：搜「14」时下面只列一行 45 吨，
    // 上面还写着全库 320 吨，上下两个数对不上。
    if (!kw) { this.setData({ houses: full, total: this.fullTotal || this.data.total, filtered: false, n19: this._n19On ? this.n19Sum([].concat.apply([], full.map(h => h.specs))) : null }); return; }
    const q = kw.replace(/[Φφ\s×xX*]/g, '').toLowerCase();
    const view = [];
    full.forEach(h => {
      const specs = (h.specs || []).filter(sp =>
        String(sp.spec || '').replace(/[Φφ\s×xX*]/g, '').toLowerCase().indexOf(q) >= 0
      );
      if (!specs.length) return;
      // 头部的吨数/金额必须跟着筛选结果重算，否则搜「14」时下面只列一行、
      // 上面还显示全库房 120 吨，对不上。nonZero 同理，不然会出现空白库房块。
      const w = specs.reduce((s, sp) => s + Number(sp.realNum !== undefined ? sp.realNum : sp.balNum || 0), 0);
      const amt = specs.reduce((s, sp) => s + (Number(String(sp.amt).replace(/,/g, '')) || 0), 0);
      view.push(Object.assign({}, h, {
        specs: specs, open: true,
        weight: fx(w), amount: specs.some(sp => sp.remMiss) ? '—' : money2(amt),
        nonZero: specs.filter(sp => Number(sp.balNum || 0) > 0.0005 || sp.isOver).length
      }));
    });
    const ft = this.fullTotal || this.data.total || {};
    // 搜索态下这两个计数也要跟着筛：标题写「筛选结果合计 45 吨」，
    // 底下却挂着全库的「37 批缺少指导价」，那 37 批里可能一批都不是搜出来的这档货。
    const fNoPrice = view.reduce((a, h) => a + (h.specs || []).reduce((t, sp) => t + Number(sp.unpriced || 0), 0), 0);
    const fEst = view.reduce((a, h) => a + (h.specs || []).reduce((t, sp) => t + Number(sp.estCount || 0), 0), 0);
    const fw = view.reduce((s, h) => s + (h.specs || []).reduce((t, sp) => t + Number(sp.realNum !== undefined ? sp.realNum : sp.balNum || 0), 0), 0);
    const fa = view.reduce((s, h) => s + (h.specs || []).reduce((t, sp) => t + (Number(String(sp.amt).replace(/,/g, '')) || 0), 0), 0);
    const fMiss = view.some(h => (h.specs || []).some(sp => sp.remMiss));   // 2026-10-16 S5：筛出的行里有「待核」金额，合计不能把它当 0 加进去还写成确数
    this.setData({
      houses: view, filtered: true, n19: this._n19On ? this.n19Sum([].concat.apply([], view.map(h => h.specs))) : null,
      total: Object.assign({}, ft, {
        weight: fx(fw), amount: fMiss ? '—' : money2(fa), okWeight: '', pendWeight: '',
        noPrice: fNoPrice, estBatch: fEst
      })
    });
  },

  toggleHouse(e) {
    const i = e.currentTarget.dataset.i;
    const h = (this.data.houses || [])[i];
    if (!h) return;   // x_tapfuzz：下标越界防御
    this.setData({ ['houses[' + i + '].open']: !h.open });
  },

  // ── 对清单批量查 · 弹层（2026-09-20）：原来跳 pages/lookup 整页，选个文件就为了看一眼有没有货。
  //    工具型动作一律弹层（SKILL.md §0.5 一）。逻辑整份从 pages/lookup/index.js 搬来、只加 lk 前缀，
  //    服务端调用（settle.lookupStock / AI specNorm）一个字不改。pages/lookup 整页保留不删，回退＝改回 goLookup。
  // 本页是二级页、不嵌 custom-tab-bar，没有页签条要藏（审核 2026-09-20：别硬加一个调不到的 _tabHide）
  openLookup() {
    if (this.data.loading || this.data.error) return;
    if (this.data.staleAt) { const key = aiKey(); this.load().then(() => { if (key === aiKey() && !this.data.loading && !this.data.staleAt && !this.data.error) this.setData({ lkOpen: true }); }); return; }   // 2026-10-04 夜：旧数据先刷新
    this.setData({ lkOpen: true });
  },
  closeLookup() {
    if (this.data.lkBusy) return;   // 解析中不给关
    this.setData({ lkOpen: false });
  },
  lkChooseFile() {
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['xlsx', 'xls'],
      success: res => {
        const f = res.tempFiles[0];
        if (!okSize(f, '查价表')) return;   // 大小闸（2026-09-20，utils/filesize.js 全项目一份）
        this.lkRun(f.path, f.name, false);
      },
      fail: () => {}
    });
  },
  lkChoosePic() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['original'],
      success: res => { UP.prep(res.tempFiles[0].tempFilePath).then(fp => { if (fp) this.lkRun(fp, '清单图片.png', true); }); },
      fail: () => {}
    });
  },
  lkRun(path, name, isImage) {
    if (this.data.lkBusy) return;
    const seq = this._lkSeq = (this._lkSeq || 0) + 1, key = aiKey();
    const current = () => seq === this._lkSeq && key === aiKey();
    this._lkFile = '';
    this.setData({ lkBusy: true, lkError: '', lkAiTip: '', lkDone: false,
                   lkFileName: String(name || '').replace(/\.[a-zA-Z0-9]+$/, '') });   // 显示不带扩展名
    wx.showLoading({ title: isImage ? '识别中' : '解析中', mask: true });
    const ext = (String(name).split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return require('../../utils/ai.js').upPath('lookup/', ext || (isImage ? 'png' : 'xlsx')).then(cp => wx.cloud.uploadFile({
      cloudPath: cp,
      filePath: path
    }))
    .then(r => { if (!current()) return; this._lkFile = r.fileID; return wx.cloud.callFunction({
      name: 'settle', data: { action: 'lookupStock', fileID: r.fileID, isImage: isImage } }); })
    .then(r => {
      if (!current()) return;
      wx.hideLoading();
      const d = (r && r.result) || {};
      if (!d.ok) {
        this.setData({ lkBusy: false, lkError: d.msg || '查库失败', lkAiTip: '', lkCard: /认出钢筋规格/.test(d.msg || '') ? N23.lookupFail() : null });
        if (!isImage && /认出钢筋规格/.test(d.msg || '')) this.lkAiSpecs(this._lkFile);
        return;
      }
      if (!Array.isArray(d.rows)) throw new Error('清单查询数据未读完整');
      this.setData({ lkBusy: false, lkDone: true, lkRows: N23.lookupRows(d.rows, d.unknownRows), lkTotal: d.total || 0, lkHit: d.hit || 0, lkCard: N23.lookupCard(d.total, d.hit, d.unknown) });
    })
    .catch(err => {
      if (!current()) return;
      wx.hideLoading();
      console.error('查库失败', String((err && err.errMsg) || err));   // 走查 L22：原始错误只打日志
      this.setData({ lkBusy: false, lkError: '服务暂不可用，请稍后再试或联系管理员' });
    });
  },
  // 规则没认出规格：请 AI 读一遍清单，只给「看着像」的提示，不替人去查
  lkAiSpecs(fileID) {
    const AI = require('../../utils/ai.js');
    const seq = this._lkSeq, key = aiKey();
    AI.on().then(on => on && AI.ask('specNorm', { fileID: fileID })).then(d => {
      if (!d || seq !== this._lkSeq || key !== aiKey() || this._lkFile !== fileID || !this.data.lkError) return;
      const got = (d.items || []).filter(x => x.spec).map(x => x.spec);
      const uniq = got.filter((x, i) => got.indexOf(x) === i).slice(0, 6);
      if (!uniq.length) return;
      this.setData({ lkAiTip: 'AI 看着像：' + uniq.join('、') + (got.filter((x, i) => got.indexOf(x) === i).length > 6 ? ' 等' : '') + '。把清单的规格写成这种格式再查（' + AI.NOTE + '）' });
    });
  },
  lkReset() {
    this.setData({ lkAiTip: '', lkDone: false, lkRows: [], lkFileName: '', lkError: '', lkTotal: 0, lkHit: 0, lkCard: null });
  },

  // N23 下一步胶囊：只跳现有页或本页现有动作
  // 2026-10-25 问141-04～06：库龄压货／滞销／挂牌低于成本三条，紧贴在库合计。服务端只给公司领导、贸易分公司领导、运维；读不到就不出条，不拦页。60 秒内不重复取
  loadLead() {
    const key = aiKey(), r = getRole();
    if (r !== 'boss' && r !== 'admin') { if (this.data.leadStrips.length) this.setData({ leadStrips: [] }); return; }
    if (this._leadKey === key && Date.now() - (this._leadAt || 0) < 60000) return;
    const seq = this._leadSeq = (this._leadSeq || 0) + 1;
    fetchMe().then(me => {
      if (seq !== this._leadSeq || !me || !(me.role === 'admin' || (me.role === 'boss' && require('../../utils/orgunits.js').isFullUnit(me.orgUnit)))) return null;
      return call('qLeadStrip', { page: 'inventory' });
    }).then(d => {
      if (!d || seq !== this._leadSeq || key !== aiKey()) return;
      this._leadKey = key; this._leadAt = Date.now();
      this.setData({ leadStrips: (d && Array.isArray(d.strips)) ? d.strips : [] });
    }).catch(() => {});
  },
  onLeadAct(e) {
    const it = e && e.detail && e.detail.item;
    if (!it || !it.spec) return;
    this.setData({ hl: it.spec });
    setTimeout(() => { try { wx.pageScrollTo({ selector: '.g2hl', duration: 300 }); } catch (err) {} }, 300);
  },
  n23Act(e) {
    const c = (this.data.n23Cards || [])[Number(e.currentTarget.dataset.i)], o = c && c.opts && c.opts[Number(e.currentTarget.dataset.j)];
    if (!o) return;
    if (o.a === 'age') this.goAge();
    else if (o.a === 'approve') go('navigateTo', '/pages/approve/index', { what: '审批页', hard: true });
    else if (o.a === 'flow') go('navigateTo', '/pages/list-tool/index' + (o.spec ? '?spec=' + encodeURIComponent(o.spec) : ''), { what: '流水页', hard: true });   // 问837：二级页带规格筛选、左上返回回本页（同「看待审采购」）
    else if (o.a === 'again') this.lkReset();
  },
  toggleZero() {
    this.setData({ showZero: !this.data.showZero });
  },

  openBatch(e) {
    // 2026-10-02 待办 1.7 A2（审核 10-02 清单 187）：分公司/科室领导批次不给（batches 恒为空），先认这一条直接返回、不弹「该规格暂无在库批次」——那句对他是假话
    if (this._uc || this.data.loading || this.data.error) return;
    const { h, s } = e.currentTarget.dataset;
    const sp = this.data.houses[h].specs[s];
    if (!sp.batches.length) {
      wx.showToast({ title: '该规格暂无在库批次', icon: 'none' });
      return;
    }
    this.setData({
      batchOpen: true,
      batchTitle: sp.spec + ' 在库批次',
      batchSpec: sp.spec,
      batches: sp.batches,
      salePrice: '',
      recCode: ''
    });
  },

  closeBatch() {
    this.setData({ batchOpen: false });
  },

  // 出库测算：输个售价，逐批算毛利=售价−入库单价−资金成本(0.45×库龄)。
  // 推荐口径「先清老货且不亏」：在不亏(毛利≥0)的批次里挑库龄最老的一批。
  // 注意别写成「挑毛利最高的」——那等于永远先出最便宜那批，跟先进先出正好相反，老货会一直压着。
  // 一批都不赚钱时退而求其次：挑亏得最少的，并在界面上标明是亏损。未含运费/出库加价。
  onSalePrice(e) {
    const sp = Number(e.detail.value) || 0;
    const HOLD = require('../../utils/price.js').HOLD_RATE;   // 2026-09-24 定价技术修正 7（Y11）：引正本常量
    const scored = [];
    const bs = this.data.batches.map(b => {
      if (sp > 0 && b.unitP > 0) {
        const fund = HOLD * (b.ageNum || 0);
        const trueCost = b.unitP + fund;
        const m = sp - trueCost;
        // 用 bkey（单据 id + 行号）而不是单号：单号和磅单号都可能为空，
        // 两个都空时原来的 if (bestKey) 为假，推荐会整个失效、一声不吭。
        scored.push({ key: b.bkey, m: m, age: Number(b.ageNum || 0) });
        return Object.assign({}, b, {
          hasM: true, margin: (m < 0 ? '−' : '') + Math.abs(m).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ','), marginNeg: m < 0,   // 走查 W5：负号用 U+2212
          fund: fund.toFixed(0), trueCost: trueCost.toFixed(0)
        });
      }
      return Object.assign({}, b, { hasM: false, margin: '', marginNeg: false });
    }).map(b => Object.assign(b, { recommend: false }));

    let pick = null, loss = false;
    const okBatches = scored.filter(x => x.m >= 0);
    if (okBatches.length) {
      // 不亏的里面挑库龄最老的；库龄一样再挑赚得多的
      okBatches.sort((a, c) => (c.age - a.age) || (c.m - a.m));
      pick = okBatches[0];
    } else if (scored.length) {
      scored.sort((a, c) => c.m - a.m);        // 全亏：挑亏得最少的
      pick = scored[0]; loss = true;
    }
    if (pick) bs.forEach(b => { if (b.bkey === pick.key) b.recommend = true; });
    this.setData({
      salePrice: e.detail.value, batches: bs,
      recCode: pick ? pick.key : '', recLoss: loss
    });
  },

  noop() {},


  // 人工结算：钢厂结算单还没来、价钱先谈定了的时候用。
  // 只输价——日期和数量是单据上现成的，改了就跟建龙的发货记录对不上
  manualSettle(e) {
    const d = e.currentTarget.dataset;
    modal({
      title: '人工结算　' + (d.code || ''),
      content: d.spec + '　' + d.orig + ' 吨\n请输入实际采购单价（元/吨）',
      editable: true,
      // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
      placeholderText: '单价',
      confirmText: '确认',
      success: m => {
        if (!m.confirm) return;
        const price = Number(String(m.content || '').trim());
        if (!(price > 0)) { wx.showToast({ title: '单价须大于 0', icon: 'none' }); return; }
        // 必须和服务端 actSettleItem 用同一个算法（那边是 r2(w*price)），
        // 原来这边 Math.round(x*100)/100，四十万次随机里有一万两千次差 0.01 元 ——
        // 弹框上写「确认后本行按实际价入账」，结果确认的数和入的数不是一个数。
        const amount = r2(Number(d.orig) * price);
        modal({
          title: '确认结算价',
          content: d.spec + '\n' + d.orig + ' 吨 × ' + price + ' = ' + amount + ' 元\n\n'
            + '确认后本行按实际价入账，不再使用指导价暂估。',
          confirmText: '确认入账',
          success: c => {
            if (!c.confirm) return;
            if (this._settleBusy) return;   // 防连点：上一笔还在路上
            this._settleBusy = true;
            wx.showLoading({ title: '入账中', mask: true });
            // 带上规格和重量：idx 是页面 build 时算的下标，随快照停在屏幕上。
            // 期间若有改单审批落地重排了明细，只按下标写会把成本贴到另一个规格上。
            submitFlow('settleItem', { id: d.id, idx: Number(d.idx), price: price,
                                 spec: d.spec, weight: Number(d.orig) })
              .then(() => {
                this._settleBusy = false;
                wx.hideLoading();
                this.okSign('已结算');
                this.setData({ batchOpen: false });
                this.load();
              })
              .catch(err => { this._settleBusy = false; wx.hideLoading(); alert('结算失败', err); });
          }
        });
      }
    });
  },

  goDetail(e) {
    go('navigateTo', '/pages/detail/index?id=' + e.currentTarget.dataset.id + '&from=inventory', { what: '单据详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  }
});
