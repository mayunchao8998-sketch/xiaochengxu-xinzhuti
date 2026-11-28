// 看板：领导进来第一眼看的。
// 这里只放「看」的内容，不当导航用——每个角色的看板内容本来就不一样，
// 混进功能入口会让不同角色看到的东西对不上（2026-08-26 用户定）。功能入口一律在「我的」。
const { SPEC_NAMES, specShort } = require('../../utils/specs.js');
const { specSeg } = require('../../utils/specseg.js');   // 问1257：规格名拆段对齐
const { isCoil } = require('../../utils/speckey.js');
const CURBOOK = require('../../utils/curbook.js');   // 问550：所选账全站共用（流水、我的等读接口跟着带 book）
const _BU = require('../../utils/bookunits.js');   // 问1004-35：集采／本部单位名与界面简称取自 orgunits，不手写
const SB = require('../../utils/specbatch.js');   // 问805：规格批次半屏的批次算法
const RC = require('../../utils/recon.js');   // 问093-6：用价对账展开区的排版（数全来自服务端 recon）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { monthKpi } = require('../../utils/kpi.js');
const { allocFundBatches } = require('../../utils/fundbatch.js');   // 预付额度按批：与预付额度页同一份算法   // 利润与周转：跟经营报告共用一份算法
const { exportStockImage } = require('../../utils/stockcard.js');
const FSHEET = require('../../utils/fundsheet.js');   // 问108-P 4：资金卡六格讲解半屏
// 2026-09-26 审核 5ea ④ 76b：页面不再引 FUND_LIMIT——额度读不到时不拿默认值顶（preflight【六十七】查）
// loadPriced 已经不用了：看板改走 qBoot 一次取齐（2026-08-30）
const { lineCost, normSpec, specKey, expandPrices, stockRemain, fundUsed } = require('../../utils/price.js');
const { call, dropCache } = require('../../utils/api.js');
const STALE = { stale: 1 };   // 问416：过期回包的记号（不是错误，不出错误条）
const live = require('../../utils/live.js');
const { today: fmtToday } = require('../../utils/fmt.js');
const { carsOfTruck, PLATE_RE } = require('../../utils/cars.js');
const MB = require('../../utils/marketbrief.js');   // 问1067：看板滚动条读行情分析稿（只读字段）
const DQ = require('../../utils/dailyquote.js');   // 2026-09-23 待办 1.14（D15）：每日指导价报价（客户今日报价同一份算法）
const { FREIGHT } = require('../../utils/freight.js');
const SLOT = require('../../utils/slot.js');   // 2026-09-24 C2：stock 槽——内部岗是看板，客户是现货（components/pg-spot）
// 调加价是本机测算：只放页面内存（this._dpAdd = { cat: { 品类: n }, spec: { '品类|直径': n } }），**不写本地存储**——
// 离开看板或重进就回到默认 +15，免得他忘了自己改过（规格 §四，2026-09-23 待办 1.14（D15 定稿））

function monthRange() {
  // 「本月」按北京时间算，不看手机时区（utils/fmt.js 立的规矩）。
  // 手机时区落后北京时，月初月末那几小时看板和台账会落在不同月份。
  const ymd = fmtToday();                       // 2026-08-27
  const y = Number(ymd.slice(0, 4)), m = ymd.slice(5, 7);
  const d = new Date(y, Number(m) - 1, 1);
  const last = new Date(y, d.getMonth() + 1, 0).getDate();
  return [y + '-' + m + '-01', y + '-' + m + '-' + last, y + '年' + Number(m) + '月', String(y), String(Number(m))];
}

const MODE_TEXT = { in: '入库', out: '出库', direct: '直发' };

// 一单拉多车时，单头 truck 存的是「晋A12345、晋B54321」或「晋A12345 等 2 车」。
// 蓝车牌是按单个车牌的宽度做的（全局 .plate 带 nowrap + flex-shrink:0），
// 两个车牌塞进去会把整行撑破、压住右边的吨数 —— 用户截图里就是这么压住 −73.269 的。
// 拆成「牌上只放第一个车牌 + 牌外一句灰字『等 N 车』」，牌本身一点不动。
// 车数只认 cars.js 那一份（车牌正则、单内去重、「等 N 车」都在那儿）。这里以前按空格切段数，
// 「晋M05377D 晋 M06865D」被切成 3 车、「晋 A12345」切成 2 车且牌上只剩个「晋」（2026-09-02 通篇查抓到）
function splitTruck(t) {
  const s = String(t || '').trim();
  if (!s) return { truck: '—', more: 0 };
  const n = carsOfTruck(s);
  PLATE_RE.lastIndex = 0;
  const first = PLATE_RE.exec(s);
  const head = first ? first[0].replace(/\s/g, '') : s.split(/[、,，;；\/\|\s]+/).filter(Boolean)[0] || s;
  return n > 1 ? { truck: head, more: n } : { truck: head, more: 0 };
}

// 「较上期」= 跟上一次真正变价比。周五存价会把周六周日按同价镜像存好，
// 若直接拿最后两天作差，遇到周末永远是 0（用户看到"涨了却显示 +0"）。
// 这里从末尾回溯，找到第一个价格不同的点作为"上期"。
function _lastChange(ser) {
  if (!ser || ser.length < 2) return { diff: 0, prevPrice: null };
  const last = ser[ser.length - 1].price;
  for (let i = ser.length - 2; i >= 0; i--) {
    if (ser[i].price !== last) return { diff: last - ser[i].price, prevPrice: ser[i].price };
  }
  return { diff: 0, prevPrice: last };
}

// 主数加千分位：1284.560 → 1,284.560。小数位不动，只切整数部分
function group(n) {
  const t = String(n).split('.');
  t[0] = t[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return t.join('.');
}

// 2026-10-02 待办 1.7 补丁乙 E：裁过的入库单一行写「规格 等 N 个规格 · M 件」
function trimSpecLine(o) {
  const its = o.items || [];
  const specs = its.map(it => String(it.spec || '')).filter((x, i, a) => x && a.indexOf(x) === i);
  const pcs = its.reduce((a, it) => a + (isCoil(it.spec) ? 0 : Number(it.pieces || 0)), 0);   // 问139：盘螺不设件数
  // 问1021-10：主行只留首个规格（多个加「等」），规格个数、件数拆成数格，不再用「·」串数；盘螺无件数则只留规格格
  return { head: (specs[0] || '—') + (specs.length > 1 ? ' 等' : ''), n: String(specs.length || 1), pcs: pcs ? String(pcs) : '' };
}

Page({
  data: {
    // 全局动效字段，由 app.js 的 Page 包装统一喂（utils/motion.js）：
    // gx/gy = 光斑跟手机倾斜的位移（L7）；pin = 切页签的进页转场（T1）
    gx: 0, gy: 0, pin: 'preready',   // C2：身份核准之前带 preready（wxss 只留 brandload）；客户视角换成 spotmode
    spotMode: false,

    staleShown: false,   // 顶上那句「正在更新」：铺的是本地快照，新数据还在路上
    monthLabel: '', mYear: '', mMon: '',
    total: '0.000', totalPieces: 0, totalNeg: false,
    specs: [],
    specsShow: [],
    mIn: { cars: 0, w: '0.000' },
    mOut: { cars: 0, w: '0.000' },
    mDirect: { cars: 0, w: '0.000' },
    missCount: 0,
    pendCount: 0,
    isPur: false,          // 走查 R5：「未核发票」只对物采显示
    // 2026-09-20 看板按角色分内容。**必须给初值**：wxml 里到处是 !bossOnly / !isSalesV，
    // 首帧 undefined 时 !undefined 是 true，会先闪一屏"全都显示"再收回去。
    fundSee: false,   // 问108-14：服务端 fundSeeOk 的结果（qBoot.fundSee），预付额度卡按它显隐
    bossOnly: false, isKeeperV: false, isSalesV: false, salesInv: false, dpRole: false, dpCanAdd: false, tk: null, nc: null,
    trendReady: false, trendStart: '', momText: '', momUp: true, trendActive: null,
    heroNum: '0.000',      // 主数带千分位，M2 数字滚动就滚这一个
    momAbs: '',            // 辅助行给「量」（吨），badge 给「幅度」（%），两个不是重复
    trendTicks: [],        // 日期轴 5 个刻度
    hasTodo: false,        // 铃铛红点：有待补磅单/未结算/未核发票才亮
    ringPct: 0,            // D4 环心百分比：跟着环一起数上去，不是环在填数字是死的
    ringStyle: '',         // 环本体：一张 SVG 背景图（不是 canvas，见 drawRing 注释）
    trendStyle: '',        // 在库走势 SVG 背景图（同理，canvas 原生组件骑页签栏）
    priceStyle: '',        // 进货价趋势 SVG 背景图（同理）
    endDot: null,          // L4 趋势末端呼吸点的位置（DOM 层，盖在 view 上）
    // ④ 今日车流：今天进几车就走几趟车。list 里存的是每辆车的起步延时（秒），
    //   wxml 用 wx:for 摆车，动画本身就是数据
    // 本月利润与周转（马超 2026-09-13 换掉曲线图）：算法在 utils/kpi.js，与经营报告同源
    kpiReady: false,
    kpiSheet: null, kpiDetail: null, fs: null, fsShow: false,
    // 预付额度分批（只有服务端放行的岗位才会拿到数据）
    fbReady: false, fbList: [], fbCur: null, fbRemain: '0.000', fbTotal: '0.000', fbOver: '',
    kpi: { gross: '0.000', sale: '0.000', rate: '—', rateC: '—', ringDeg: 0,
           turns: '—', turnDays: '—', turnsDeg: 0, daysDeg: 0,
           outW: '0.000', avgStock: '0.000', noAvg: '' },
    todayIn: { n: 0, w: '0.000', list: [], idle: true },
    todayOut: { n: 0, w: '0.000', list: [], idle: true },
    mflip: {},                                              // ② 月度三块牌各自要不要翻
    mprev: { in: '0.000', out: '0.000', direct: '0.000' },         // 翻牌用的旧值
    // D1 这次刷新哪些数变了。没变的一律不闪——一眼就知道这次刷新到底动了什么
    fHero: '', fAvail: '', fUsed: '',
    heroDelta: '', heroDeltaUp: true,
    priceReady: false, priceTabs: [], priceIdx: 0, priceActive: null,
    // 2026-09-23 待办 1.14（D15）：报价块
    dp: null, dpCat: 0, dpRegions: [], dpRegionIdx: 0, dpAll: false,
    dpTrendOpen: false, dpTrend: {}, dpAddOpen: false, dpDraft: {}, dpDirty: false,
    priceNow: '', priceNowDate: '', priceDelta: '', priceUp: true,
    fund: null,
    // 进项发票核销弹层（2026-09-19 弹层化）：看板「未核发票」就地开，不跳老页
    prev: { stock: '0.00', sale: '0.00', direct: '0.00' },   // 上一次看到的这三个数（机场牌撤了，但缓存口径留着）
    showCov: false,
    sbOpen: false,
    sbTap: false, sbTitle: '', sbRows: [], sbTotal: '', sbMoney: false,   // 问805：规格批次半屏
    pendStat: null,   // 问108-18：未结算数格（服务端 pendStat，只有公司领导、运维带）
    showPrice: false,      // 进货价趋势默认收起，由入口图标展开；它是「看的」不是「用的」
    recent: [],
    noMoney: false,        // 问199-己2：服务端回 noMoney（集采分公司的人）→ 资金相关整块不渲染
    bookTabs: [], bookSel: 'self',   // 问199-己3：领导/运维才有的三本账筛选条
    cardMode: '', kfront: false, isStaffV: false, cardName: '', cardTag: '', bookTops: [], cardOn: null,   // 问499：丙三卡叠放（tri 三家、one 本家一张）／甲单块（flat 员工）；bookTops＝没选中的卡顶，cardOn＝前卡
    canReport: false,      // 经营周报是全公司口径，只给领导/运维（服务端 qTrace 同样卡着）
    specCount: 0,
    // 开场动画：**真冷启动才演**（本地有快照就一秒都不演，直接铺数据）。
    // 初值 true，showSnap() 命中快照会把它按掉；数据到位时 finish() 收场。
    opening: true,
    loading: true, error: '',
    _firstShow: true
  },


  // 今日要点那段取数删了（2026-09-18 马超：「这个不要放在看板，别人问再回答」）。
  // 服务端 qDaily、AI 里的 getDaily 都没动：在「问AI」里问「今天有什么要办的」「压库最久的是哪个规格」照样答。

  // ═══ 2026-09-24 C2 第 3 块（路由表-C2-v2 §一-③，开工前须知 §一-2/3、§四）：stock 物理槽的外壳 ═══
  // 看板原页整页不搬、前 92 行一个字不动（D14 / 【三十九】）。身份核准之前 pin 带 preready（只出 brandload，看板取数 0 次）；
  // 核准后：客户（或运维预览成客户）→ pin 换 spotmode、挂 pg-spot，看板每个生命周期第一行就转给它、一律不取看板数据；内部岗去掉 preready，照原样走
  _pinOf(anim) { return [anim || '', this._mode || '', this._visible === false ? 'paused' : ''].filter(Boolean).join(' '); },   // R14：离页挂 paused，wxss 里无限动画暂停
  onLoad(q) {
    this._q = q || {};
    // 首屏降级：低端机（utils/board4.js）关全部首屏动效、只留静帧；和取不取图无关，进页就定
    this.setData({ b4: { lite: require('../../utils/board4.js').lite() } });
    const R = require('../../utils/role.js');
    const U = require('../../utils/user.js');
    // 冷启动最早时机按本机缓存身份设标题：客户只会闪 json 标题那一帧（审核定），不闪看板任何内容
    if (R.getRole() === 'guest') wx.setNavigationBarTitle({ title: '现货一览' });
    const decide = me => {
      const role = me && me.role === 'admin' && R.isPreview() ? R.getRole() : ((me && me.role) || R.getRole());
      SLOT.resolve(role);
      this._spot = SLOT.logicalOf('/pages/stock/index', role) === '/pages/customer/index';
      this._mode = this._spot ? 'spotmode' : '';
      if (this._spot) {
        wx.setNavigationBarTitle({ title: '现货一览' });
        // 2026-09-29 审核急件（运维预览客户卡在「正在载入库存…」）：看板自己的载入层、开场章在客户视角原来只靠 wxss `.page.spotmode > brandload / opening`
        // 标签选择器藏——自定义组件标签选择器真机不保证生效，载入层就一直挂在现货上面转。看板这一支在客户视角永不取数，这两层直接收掉，不再依赖 wxss
        this.setData({ spotMode: true, loading: false, opening: false, pin: this._pinOf('') }, () => {
          const s = this.selectComponent('#spot');
          if (s) { s.query(this._q); if (this._visible) s.show(); }   // 设计 C2-a：先 query 再 show
        });
      } else {
        this.setData({ pin: this._pinOf('') });
        if (this._deferShow) { this._deferShow = false; this.onShow(); }
      }
    };
    const pk = U.peekMe && U.peekMe();
    if (pk && pk.role) { this._mode = 'preready'; decide(pk); return; }   // 本次运行服务端已核过身份：当场定
    this._mode = 'preready';
    U.fetchMe().then(me => decide(me)).catch(() => decide(null));
  },
  onShow() {
    try { if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh(); } catch (e) {}   // 问1096：底栏高亮放 onShow 第一句，后面任何一句抛错或提前 return 都不影响
    this._visible = true;
    if (/(^| )paused( |$)/.test(this.data.pin || '')) this.setData({ pin: this._pinOf('') });   // R14：回页解除暂停
    if (this._mode === 'preready') { this._deferShow = true; return; }   // C2：身份没核准，看板不取数、定时器不起
    if (this._spot) {   // C2：客户视角——转给 pg-spot，看板这一支一行不跑
      const s = this.selectComponent('#spot'); if (s) s.show();
      if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
      return;
    }
    if (this.data._firstShow) { this.setData({ pin: this._pinOf('pagein'), _firstShow: false }); }
    // 2026-09-18 马超：「这个不要放在看板，别人问再回答」——看板不再拉、也不再显示今日要点；
    // 生成逻辑和「问AI」里的 getDaily 一概不动，问了照样答。下面 loadAiDaily 先留着不调用。
    const T = this.getTabBar && this.getTabBar(), D = this.data; if (T) T.refresh();
    if (D.kpiSheet || D.sbOpen || D.fsShow || D.dpAddOpen || D.dpTrendOpen) this._tabHide(true);   // 走查 V1：从报告返回时弹层还开着
    const r = require('../../utils/role.js').getRole();
    // ★ 2026-09-20 用户要「看板按角色分内容」。只加标、**不动 canReport / isPur**（它们别处在用）。
    // 名字刻意不叫 isSalesView —— 「我的」页已经有一个同名的、意思**完全不同**（物采/业务视角切换），
    // 两页对读时会把人带沟里。
    //
    // ★★ 业务经理的看板：09-20 规格原定「什么都不看」，结果他连库存都看不到了（他页签里没有库存页）。
    // 2026-09-22 马超「业务经理看不到库存了」→ 放回 hero（在库合计）和 speccard（规格结存），只有吨和件。
    // 其余（KPI / 预付额度 / grid / 今日进出 / 月度翻牌 / pills）仍不看。给他配专属内容仍待马超定。
    // ★ 三个标一律用**精确等于**，不用 role.js 的 isSales()/isPurchase()：
    // 那几个helper 里 `r === 'sales' || r === 'admin'` —— **对运维也返回 true**（role.js:167）。
    // 照规格直接用它，运维就会被当成业务经理，看板**整个空掉** —— 而规格里写着「运维看全部，不受影响」。
    // 这几个标是「**是不是这个岗位本人**」，不是「有没有这个岗位的权限」，两件事不能共用一个判定。
    // 2026-09-23 待办 1.7 U2/U3：范围小标——分公司/科室领导才有（单位名），公司领导、没填单位的老领导、其他岗位为空
    let _me = null; try { _me = require('../../utils/user.js').peekMe(); } catch (e) {}
    const _OU = require('../../utils/orgunits.js');
    const _consign = _me && _OU.isConsignUnit(_me.orgUnit);
    // 问199-己1：集采、本部的人看自己单位的寄存账，周转格不标「全公司」
    this.setData({ scopeTag: _consign ? '' : _OU.scopeTag(_me) });
    // 问199-己3：只有公司领导、贸易分公司领导（杨晓锋）和运维有三本账筛选条；其他人传了服务端也按本人单位强制
    // 问416：运维代办（替谁办）时，本机缓存的 _me 仍是运维本人，服务端却换成被代办人判账——单位要取被代办人的，否则筛选条出了、服务端不认 book，三本账显示同一份数
    let _px = null; try { _px = require('../../utils/proxy.js').get(); } catch (e) {}
    const _uMe = _px ? { role: _px.role, orgUnit: _px.unit } : _me;
    const _full = !!_uMe && (r === 'admin' || (r === 'boss' && _OU.isFullUnit(_uMe.orgUnit)));
    // 问1025／问1026：本人能看哪几本账按岗位＋单位定（bookunits.booksFor）；筛选条只给 _full 的人出（员工不加切换条），清单同时设给 curbook 兜底拒收越界的账
    const _books = _BU.booksFor(_uMe ? { role: _uMe.role || r, orgUnit: _uMe.orgUnit } : null);
    CURBOOK.setAllow(_books);
    // 问1125：库管看板也能切账（预览通过）——没填单位库管三本、贸易库管自营＋本部；集采／本部库管只一本，出单卡不切。岗位仍是库管，服务端 bookMe 照旧只换单位、不升领导、不给钱
    // 问1153：贸易分公司物采、业务经理也出「自营／本部」两段（同库管，复用 bookTabs），集采不给；岗位不升、服务端 bookMe 按 tradeTwo 只放本部
    const _kb = (r === 'keeper' || r === 'purchase' || r === 'sales') && _books.length > 1, _kone = r === 'keeper' && _books.length === 1 && !!_uMe && _OU.isConsignUnit(_uMe.orgUnit);
    this._staffBooks = _kb;
    this.setData({ bookTabs: (_full || _kb) ? _books.map(k => ({ k, n: k === 'self' ? '自营' : _BU.short(k) })) : [], kfront: _kb || _kone });
    if (_full || _kb) CURBOOK.set(this.data.bookSel); else CURBOOK.reset();   // 问550：不能切账的人（含换了账号）回自营
    // 问499：样式按人定——公司领导档、运维＝丙三卡（看三家）；各分公司领导＝丙只出本家前卡；员工（库管、物采、业务经理）＝甲单块。服务端另按人锁账，这里只管画
    const _staff = r === 'keeper' || r === 'purchase' || r === 'sales';
    const _hu = String((_uMe && _uMe.orgUnit) || '');
    this.setData({
      cardMode: (_full || _kb) ? 'tri' : (r === 'boss' || _kone ? 'one' : (_staff ? 'flat' : '')), isStaffV: _staff,
      cardName: _OU.isConsignUnit(_hu) ? _OU.unitShort(_hu).replace('总部', '本部') : (_hu && !_OU.isFullUnit(_hu) ? _OU.unitShort(_hu) : '自营'),
      cardTag: _OU.isConsignUnit(_hu) ? String(_OU.unitRule(_hu, 'pending') || '') : ''
    });
    this.setData({ canReport: r === 'boss' || r === 'admin',
      bossOnly: r === 'boss',      // 领导专属：只看结果，不看操作明细
      isKeeperV: r === 'keeper',   // 库管：看实物（在库、今日进出、规格结存），不看钱
      // 业务经理：看在库合计 + 规格结存（下单要知道还剩多少，2026-09-22 马超「业务经理看不到库存了」）；
      // 钱一概不看（KPI、预付额度、利润）；入口带也不给——里面「库存」进 inventory 页，那页显示采购成本且不按角色擦
      isSalesV: r === 'sales',
      // 2026-10-15 用户令：业务经理的库存功能开了，仅限贸易分公司的业务经理（单位取本机缓存的我，同上 scopeTag）；别的单位、没填单位的一律不开
      salesInv: r === 'sales' && !!_me && _me.role === 'sales' && !!String(_me.orgUnit || '') && (_OU.isFullUnit(_me.orgUnit) || _OU.isConsignUnit(_me.orgUnit)),   // 问499：不再写死「贸易分公司」——自营（FULL_UNITS）与集采、本部的业务经理都开；没填单位的不开
      dpRole: r === 'boss' || r === 'sales' || r === 'admin',   // 2026-09-23 待办 1.14（D15 定稿）：每日指导价 · 报价块给这三岗
      dpCanAdd: r === 'boss' || r === 'admin',   // 2026-10-02 用户令（审核转）：调加价只给领导（含分公司、科室领导）和运维，业务经理只读 +15
      isPur: require('../../utils/role.js').isPurchase(r) });   // 走查 R5：「未核发票」只给物采
    this.showSnap();
    if (!live.fresh(this)) this.load();   // 2026-10-16 R14：15 秒内刚成功读过不重拉（load 本身已是有数据即静默）
    else if (this.data.dp && this.data.dp.trying) this._renderDp();   // 2026-10-17 审核：不重拉时 onHide 清掉的测算加价也要重画回 +15（d186）
    // 实时库存：单据一变自动重取，不用下拉（2026-09-05）
    live.stop(this._live);
    this._live = live.start(() => this.load());
  },

  // 进页先把上次看到的那份铺上，再去后台取新的（2026-08-30 查卡顿时加的）。
  // 原来是：进页 → 一片空白 → 等云函数回来 → 出数。冷启动时这一等就是一到三秒，
  // 而看板是进小程序第一眼看到的页。现在先出旧数、顶上标一句「更新中」，
  // 新数回来自然替换掉。**快照只是拿来看的**：任何要动账的操作都从服务端重新取，
  // 不会拿快照去算钱。
  showSnap() {
    if (this._shown) return;          // 一次启动只铺一次，之后都是真数据了
    let snap = null;
    if (this.data.bookSel && this.data.bookSel !== 'self') return;   // 问199-己3：快照只属默认账，别的账不铺
    try { snap = wx.getStorageSync('boardSnap'); } catch (e) { snap = null; }
    if (!snap || !snap.d) return;
    // 隔夜的就别铺了，宁可等一下也不给人看昨天的数
    if (!snap.t || Date.now() - snap.t > 12 * 3600 * 1000) return;
    this._shown = true;
    // 有快照就直接铺真内容，骨架屏没有必要再挡一道
    this.setData(Object.assign({}, snap.d, { staleShown: true, opening: false }));
    // 走查 G10：秒开时主数已经是真值了，别让随后 load() 里的 animateHero 从 0 再滚一遍
    // （数字先掉到 0 再滚上来，像卡了一下）。标记成"已展示"，load 回来只静默替换、不重滚。
    this._heroDone = true;
    // 2026-09-19 修 0% bug：只有快照里**连环的图 ringStyle 一起存了**，才认「环已画」。
    // 否则秒开只铺了数字、环图是空的，却把 _ringDrawn 置真——随后 load() 的 drawRing 因
    // "pct 没变"直接 return，环永远画不出来，显示 0%。数字类有 setData 覆盖自我纠正，环只有 drawRing 会写，被挡就停在空。
    if (snap.d && snap.d.fund && snap.d.fund.pct !== undefined && snap.d.ringStyle) {
      this._ringDrawn = true; this._lastPct = Math.round((Number(snap.d.fund.pct) || 0) * 10) / 10;
    }
  },
  onPullDownRefresh() {
    if (this._mode === 'preready') { wx.stopPullDownRefresh(); return; }
    if (this._spot) { const s = this.selectComponent('#spot'); if (s) s.pullDown(); else wx.stopPullDownRefresh(); return; }   // C2：转给 pg-spot，由它 stopPullDown
    dropCache(); this.load(() => wx.stopPullDownRefresh());
  },

  // 开场演完了。byTimeout=true 说明是硬超时退的场（云函数没回来），
  // 这时候页面多半还是空的，但**动画绝不能挡着人看数**，该退就退。
  onOpeningDone() { this.setData({ opening: false }); },

  // D1 数值变化闪烁：跟上一次的值比，变了的闪一下、并把增量浮起来。
  // 只在「本次会话里已经有过一份数」时才闪——首次进页整屏都是新的，
  // 全闪一遍等于没闪，还把 M2 的数字滚动搅了。
  markChanges(nextTotal, nextFund) {
    const d = {}, has = this._seen;
    const cmp = (a, b) => {
      const x = parseFloat(String(a).replace(/,/g, '')), y = parseFloat(String(b).replace(/,/g, ''));
      if (!isFinite(x) || !isFinite(y) || Math.abs(x - y) < 0.0005) return '';
      return y > x ? 'fup' : 'fdn';
    };
    if (has) {
      d.fHero = cmp(this._pv.total, nextTotal);
      if (nextFund && this._pv.fund) {
        d.fAvail = cmp(this._pv.fund.avail, nextFund.avail);
        d.fUsed  = cmp(this._pv.fund.used,  nextFund.used);
      }
      const dx = parseFloat(nextTotal) - parseFloat(this._pv.total);
      if (isFinite(dx) && Math.abs(dx) >= 0.0005) {
        d.heroDelta = (dx >= 0 ? '+' : '−') + Math.abs(dx).toFixed(3);
        d.heroDeltaUp = dx >= 0;
      } else { d.heroDelta = ''; }
    }
    this._pv = { total: nextTotal, fund: nextFund };
    this._seen = true;
    if (!has) return;
    this.setData(d);
    // 1 秒后自己收掉：class 留着的话下次 setData 不会重放动画
    if (this._flashTimer) clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => {
      this._flashTimer = null;
      try { this.setData({ fHero: '', fAvail: '', fUsed: '', heroDelta: '' }); } catch (e) {}
    }, 1000);
  },

  toggleCov() { this.setData({ showCov: !this.data.showCov }); },
  // 问805：规格结存点规格行 → 半屏列这个规格在库每一批（取成本层正本 batchLots，先进先出；不新增云函数）。
  // 采购价列同库存页 seeMoney：公司领导、运维、物采、业务经理；库管、分公司/科室领导不给（分公司/科室领导手里的单没有日期，不出批次，同库存页）。
  openSpecBatch(e) {
    const k = e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.spec : '';
    if (!k || this._uc || this.data.loading || this.data.error) return;
    const bd = this._bd || {};
    const seeMoney = !this.data.noMoney && ['boss', 'admin', 'purchase', 'sales'].indexOf(require('../../utils/role.js').getRole()) >= 0;
    const r = SB.build(bd.orders, bd.prices, k, { seeMoney: seeMoney, today: fmtToday() });
    if (!r.rows.length) { wx.showToast({ title: '该规格暂无在库批次', icon: 'none' }); return; }
    const row = (this.data.specsShow || []).find(x => x.spec === k);
    this.setData({ sbOpen: true, sbTitle: ((row && row.sshort) || k) + ' 在库批次', sbRows: r.rows, sbTotal: r.total, sbMoney: seeMoney });
    this._tabHide(true);
  },
  closeSpecBatch() { this.setData({ sbOpen: false }); this._tabHide(false); },
  togglePrice() { this.setData({ showPrice: !this.data.showPrice }); },

  // ===== 问1067／1070：每日指导价卡里的行情分析滚动条（标题行下、分段控件上）=====
  _loadTk() {
    if (!this.data.dpRole) return;
    MB.loadTick().then(list => { this.setData({ tk: list.length ? { list: list, i: 0, ic: MB.tkIcons() } : null }); this._tkRun(); });
  },
  _tkStop() { if (this._tkTimer) { clearInterval(this._tkTimer); this._tkTimer = null; } },
  _tkRun() {   // 5 秒换一条；「动态效果」低档（取得到的开关）停在第一条
    this._tkStop();
    const tk = this.data.tk;
    if (!tk || tk.list.length < 2 || require('../../utils/lite.js').motion() === 'low') return;
    this._tkTimer = setInterval(() => { const t = this.data.tk; if (t) this.setData({ 'tk.i': (t.i + 1) % t.list.length }); }, 5000);
  },
  onTk() {
    const t = this.data.tk; if (!t) return;
    const it = t.list[t.i];
    if (it && it.nw) { this._tkStop(); this.setData({ nc: it.nw }); return; }   // 问1253：热点、政策帧点开半屏大卡片；观点、分析层帧仍进价格页
    go('/pages/prices/index?ly=' + it.ly);
  },
  onNcClose() { this.setData({ nc: null }); this._tkRun(); },
  onNcMore(e) {   // 「查看详情」：把同类条目交给详情页（相关）再跳
    const nw = this.data.nc, t = this.data.tk;
    const list = t ? t.list.filter(x => x.nw && x.nw.cat === nw.cat).map(x => x.nw) : [nw];
    try { getApp().globalData.newsDet = { list: list, i: Math.max(0, list.findIndex(x => x.k === nw.k)) }; } catch (err) {}
    this.setData({ nc: null }); this._tkRun();
    go('/pages/prices/news');
  },
  // ===== 2026-09-23 待办 1.14（D15）：每日指导价 · 报价 =====
  _dpAdds() { return (this.data.dpCanAdd && this._dpAdd) || { cat: {}, spec: {} }; },
  _dpAddOf(cat, dia, adds) {
    const k = cat + '|' + dia;
    if (Object.prototype.hasOwnProperty.call(adds.spec, k)) return Number(adds.spec[k]);
    if (Object.prototype.hasOwnProperty.call(adds.cat, cat)) return Number(adds.cat[cat]);
    return DQ.DEFAULT_ADD;
  },
  _renderDp() {
    const role = this.data.dpRole;   // 领导、业务经理、运维（审核 2026-09-23 待办 1.14（D15 定稿））；库管、物采不加这块
    if (!role || !this._dpRaw) { if (this.data.dp) this.setData({ dp: null }); return; }
    const today = fmtToday();
    const info = DQ.latest(this._dpRaw, today);
    this._dpInfo = info;
    if (!info.date) { this.setData({ dp: null }); return; }
    const cats = DQ.CATS.filter(c => Object.keys(info.byKey).some(k => k.indexOf(c + '|') === 0));
    const ci = Math.min(this.data.dpCat, Math.max(0, cats.length - 1));
    const cat = cats[ci];
    const labels = FREIGHT.map(x => x.label);
    const ri = this.data.dpRegions.length ? this.data.dpRegionIdx : 0;
    const fr = Number((FREIGHT[ri] || {}).v) || 0;
    const adds = this._dpAdds();
    const rows = DQ.rows(info, cat, dia => this._dpAddOf(cat, dia, adds), fr).map(r => ({
      dia: r.dia, s: (cat === '螺纹钢' ? '' : cat) + 'Φ' + r.dia, base: DQ.money(r.mill), add: DQ.signed(r.add),
      p1: DQ.money(r.p1), p2: DQ.money(r.p2), chg: r.chg ? DQ.signed(r.chg) : '', up: r.chg > 0 }));
    const md = info.date.slice(5);
    const weekend = !info.stale && info.want && info.want < today;   // 周末 / 节假日：看的是前一个工作日的价，不算未更新
    const wk = '日一二三四五六'[new Date(info.date + 'T00:00:00Z').getUTCDay()];
    const changed = Object.keys(adds.cat).length || Object.keys(adds.spec).length;
    // 测算中：标题右侧琥珀字「正在按 +X 测算」（1.16 删了「· 只你看得到」）——一眼知道看的不是默认价。X 取这一品类的加价；只调了个别规格就不写数
    const catAdd = Object.prototype.hasOwnProperty.call(adds.cat, cat) ? Number(adds.cat[cat]) : null;
    const trying = changed ? '正在按 ' + (catAdd !== null && !Object.keys(adds.spec).length ? DQ.signed(catAdd) + ' ' : '调过的加价') + '测算' : '';
    this.setData({
      dpRegions: labels, dpRegionIdx: ri, dpCat: ci,
      dp: { cats: cats, rows: rows, stale: info.stale, frText: fr ? '运费 ' + DQ.signed(fr) + ' 元/吨' : '', trying: !!trying,
        dateText: trying || (info.stale ? '今日未更新 · 显示 ' + md + ' 的价' : (weekend ? '周' + wk + ' ' + md + ' 的价' : md + ' 建龙 · 今日已更新')),
        
        act: changed ? '恢复默认 +15' : '调加价' }
    });
  },
  onDpCat(e) { this.setData({ dpCat: Number(e.currentTarget.dataset.i) || 0, dpAll: false }, () => this._renderDp()); },
  onDpRegion(e) { this.setData({ dpRegionIdx: Number(e.detail.value) || 0 }, () => this._renderDp()); },
  dpShowAll() { this.setData({ dpAll: true }); },
  // 点一行：近 30 期建龙价（本页半屏，不跳页）
  openDpTrend(e) {
    const dia = Number(e.currentTarget.dataset.dia);
    const cat = (this.data.dp && this.data.dp.cats[this.data.dpCat]) || '螺纹钢';
    const adds = this._dpAdds(), add = this._dpAddOf(cat, dia, adds);
    const pts = {};
    (this._dpRaw || []).forEach(p => {
      if (String(p.category || '螺纹钢') !== cat || Number(p.diameter) !== dia) return;
      const m = Number(p.mill || 0), d = String(p.date || '');
      if (m > 0 && d && pts[d] === undefined) pts[d] = m;
    });
    const ds = Object.keys(pts).sort().slice(-30);
    // 09-29：走势里的自提价同 DQ.rows（建龙价 − 90 + 加价）
    const rows = ds.map((d, i) => {
      const chg = i ? pts[d] - pts[ds[i - 1]] : 0;
      return { d: d.slice(5), mill: DQ.money(pts[d]), p1: DQ.money(pts[d] - DQ.DEFAULT_SELF_PICK_DEDUCT + add), chg: chg ? DQ.signed(chg) : '', up: chg > 0 };
    }).reverse();
    this.setData({ dpTrendOpen: true, dpTrend: { title: (cat === '螺纹钢' ? '' : cat) + 'Φ' + dia + ' 建龙价走势', rows } }); this._tabHide(true);
  },
  // 09-29 追加③：报价两个弹层开着也让页签条和问AI退场（原来只接了 kpi 弹层，调加价最下一行被盖住）
  closeDpTrend() { this.setData({ dpTrendOpen: false }); this._tabHide(false); },
  openDpAdd() {
    if (!this.data.dpCanAdd) return;   // 2026-10-02 用户令：调加价只给领导、运维——不能只靠 wx:if 藏按钮
    const adds = this._dpAdds();
    const info = this._dpInfo || { byKey: {} };
    const specOpts = Object.keys(info.byKey).sort().map(k => { const a = k.split('|'); return (a[0] === '螺纹钢' ? '' : a[0]) + 'Φ' + a[1]; });
    this._dpSpecKeys = Object.keys(info.byKey).sort();
    this.setData({ dpAddOpen: true, dpDirty: false, dpDraft: {
      cats: DQ.CATS.map(c => ({ k: c, v: String(Object.prototype.hasOwnProperty.call(adds.cat, c) ? adds.cat[c] : DQ.DEFAULT_ADD) })),
      specs: Object.keys(adds.spec).map((k, i) => ({ id: 's' + i + Date.now(), oi: Math.max(0, this._dpSpecKeys.indexOf(k)), v: String(adds.spec[k]) })),
      specOpts } }); this._tabHide(true);
  },
  onDpCatAdd(e) { this.setData({ ['dpDraft.cats[' + Number(e.currentTarget.dataset.i) + '].v']: String(e.detail.value || ''), dpDirty: true }); },
  onDpSpecAdd(e) { this.setData({ ['dpDraft.specs[' + Number(e.currentTarget.dataset.i) + '].v']: String(e.detail.value || ''), dpDirty: true }); },
  onDpSpecPick(e) { this.setData({ ['dpDraft.specs[' + Number(e.currentTarget.dataset.i) + '].oi']: Number(e.detail.value) || 0, dpDirty: true }); },
  addDpSpec() {
    const specs = (this.data.dpDraft.specs || []).concat([{ id: 's' + Date.now(), oi: 0, v: '' }]);
    this.setData({ 'dpDraft.specs': specs, dpDirty: true });
  },
  delDpSpec(e) {
    const i = Number(e.currentTarget.dataset.i);
    this.setData({ 'dpDraft.specs': (this.data.dpDraft.specs || []).filter((x, j) => j !== i), dpDirty: true });
  },
  resetDpAdd() {
    this._dpAdd = null;
    this.closeDpAdd(() => this._renderDp());
  },
  // 块底部按钮：没测算时「调加价」开半屏；测算中变「恢复默认 +15」直接复原
  onDpAct() { if (!this.data.dpCanAdd) return; if (this._dpAdd) this.resetDpAdd(); else this.openDpAdd(); },
  applyDpAdd() {
    if (!this.data.dpCanAdd) return;   // 2026-10-02 用户令：同 openDpAdd
    // 空着 = 用默认；只收能读成数的（可正可负）
    const num = v => { const t = String(v || '').trim().replace('−', '-'); return t !== '' && isFinite(Number(t)) ? Math.round(Number(t)) : null; };
    const out = { cat: {}, spec: {} };
    (this.data.dpDraft.cats || []).forEach(c => { const n = num(c.v); if (n !== null && n !== DQ.DEFAULT_ADD) out.cat[c.k] = n; });
    (this.data.dpDraft.specs || []).forEach(x => { const n = num(x.v); const k = (this._dpSpecKeys || [])[x.oi]; if (n !== null && k) out.spec[k] = n; });
    this._dpAdd = (Object.keys(out.cat).length || Object.keys(out.spec).length) ? out : null;   // 只放内存
    this.closeDpAdd(() => this._renderDp());
  },
  // bind:close 进来时 cb 是事件对象，不当回调
  closeDpAdd(cb) { this.setData({ dpAddOpen: false, dpDirty: false }, cb && cb.call && cb); this._tabHide(false); },

  // 库房/库存留在看板——看库存本来就是看板的事（2026-08-26 用户定）。
  // 其余功能入口一律在「我的」，看板不当导航用。
  goPrices() { go('navigateTo', '/pages/prices/index', { what: '指导价' }); },
  // 一键导出现货图。跟库存页那个入口是同一份实现（utils/stockcard.js），
  // 只是数据从本页的 specs 里取。规格照 normSpec 归一后合并，跟库存页同一个归堆键。
  exportCard() {
    const bag = {};
    (this.data.specs || []).forEach(function (r) {
      const w = Number(r.left || 0);
      if (!(w > 0.0005)) return;                 // 结存为 0 或负的不进现货图
      const k = specKey(r.spec);   // 2026-10-16 K1：带「米」／小写 m 的规格并进同一键
      bag[k] = (bag[k] || 0) + w;
    });
    exportStockImage(this, Object.keys(bag).map(function (k) {
      return { spec: k, weight: bag[k] };
    }), 'stockCv', undefined, this.data.bookSel);   // 问1030：抬头按所看的账
  },

  // 问199-己3：切账。只换数，首屏结构不动；换账后重取（快照不铺、环图重画）
  pickBook(e) {
    const k = e.currentTarget.dataset.k;
    if (!k || k === this.data.bookSel) return;
    this._heroDone = false; this._ringDrawn = false;
    this.setData({ bookSel: k });
    CURBOOK.set(k);   // 问550：全站读接口跟着这本账
    try { require('../../utils/bookepoch.js').stamp(this); } catch (e) {}   // 问1300-06：看板自己已按新账重取，外壳别再取一遍
    this._useBookCache = !!(this._bootBooks && this._bootBooks[k]);   // 问499：三本账已一次取齐就只换数，不再等加载
    this.load();
  },

  // 问499：丙三卡叠放——前卡＝所点那本，另两本只露卡顶（名称、在库吨）。在库吨取各本账 stock.specAgg 结存之和，三本不相加
  _setBookCards(sel) {
    const tabs = this.data.bookTabs || [];
    if (!tabs.length) { if (this.data.bookTops.length || this.data.cardOn) this.setData({ bookTops: [], cardOn: null }); return; }
    const m = this._bootBooks || {};
    const tons = b => (((b && b.stock && b.stock.specAgg) || []).reduce((t, r) => { let l = r.left !== undefined && r.left !== null ? Number(r.left) : Number(r.inW || 0) - Number(r.outW || 0); if (Math.abs(l) < 0.0005) l = 0; return t + l; }, 0)).toFixed(3);
    const NM = Object.assign({ self: '自营' }, _BU.SHORT);
    const order = ['self', _BU.CS, _BU.HQ];
    const OU2 = require('../../utils/orgunits.js');
    const tops = order.filter(k => k !== sel && m[k]).map(k => ({ k: k, n: NM[k], tons: tons(m[k]) }));
    this.setData({ bookTops: tops, cardOn: { k: sel, n: NM[sel] || sel, tag: sel === 'self' ? '' : String(OU2.unitRule(sel, 'pending') || '') } });
  },

  goInventory() { go('navigateTo', '/pages/inventory/index', { what: '库存' }); },


  load(done) {
    if (typeof done !== 'function') done = null;   // 问909：轮询以 {silent:true} 调用，参数不是完成回调，别当函数调
    const [start, end, label, mY, mM] = monthRange();
    // 静默刷新（马超 2026-09-16 卡顿）：已经有数据了就别再亮全屏「加载中」遮罩盖住内容，
    // 保留当前内容、后台取新的、回来替换。只有首次（页面还空着）才亮加载。
    const first = !this._hasData;
    this.setData(Object.assign({ error: '', monthLabel: label, mYear: mY, mMon: mM }, first ? { loading: true } : {}));

    // 一次云函数调用把四样东西全带回来（2026-08-30 查卡顿时改的）。
    // 原来是并发四次：qStock、qOrders、qPrices、getConfig——一次往返热实例两三百毫秒、
    // 冷启动一到三秒，四次里只要有一次赶上冷启动，整页就卡在那儿等。合成一次只赌一次。
    //   · 单据必须取全量（含出库）：stockRemain 要拿提货单扣减结存，
    //     只喂 in+direct 出库量恒为 0，卖掉的货永远不释放占用（占用虚高、红线误报）。
    //   · 预付额度走云端配置，领导在「预付额度」页改了要立刻同步到红线；
    //     取不到退回 config.js 的默认（480 万），不吞成 0——否则剩余额度虚高、红线误报。
    const _bk = this.data.bookSel && this.data.bookSel !== 'self' && (this.data.bookTabs || []).length ? this.data.bookSel : '';
    const _seq = this._loadSeq = (this._loadSeq || 0) + 1;   // 问416：切账连点或旧请求后回，只认最后一次发出的那份，不许旧账的数盖到已切的账上
    const _bkKey = _bk || 'self', _wantBooks = (this.data.bookTabs || []).length > 0;
    const _cached = this._useBookCache && this._bootBooks && this._bootBooks[_bkKey] ? this._bootBooks[_bkKey] : null;
    this._useBookCache = false;
    (_cached ? Promise.resolve(_cached) : call('qBoot', Object.assign({ start, end, today: fmtToday(), recon: 1 }, _bk ? { book: _bk } : {}, _wantBooks ? { books: 1 } : {})))   // 问093-6：recon:1＝要用价对账行（服务端只给看得到资金的人）；问499：books:1＝公司领导档、运维三本账一次取齐
    .then(boot => {
      if (_seq !== this._loadSeq) throw STALE;
      if (!_cached) {   // 问499：缓存三本账（所点那本顶层就是，别的在 books 里）；没带 books（旧服务端、非领导档）就清空，切卡照旧重取
        if (boot && Array.isArray(boot.books)) { const m = {}; boot.books.forEach(b => { if (b && b.book) m[b.book] = b.data || boot; }); this._bootBooks = m; } else this._bootBooks = null;
      }
      this._setBookCards(_bkKey);
      // 问416：服务端回「实际给的是哪本账」（bookShown）和「这人能不能切账」（bookCan）。不能切就收起筛选条回自营；回的账和点的账对不上就不画，免得标着「集采」显示自营的数
      const _bad = !!boot && ((boot.bookCan === false && !this._staffBooks && (this.data.bookTabs || []).length > 0) || (!!_bk && typeof boot.bookShown === 'string' && boot.bookShown !== _bk));
      if (_bad) {
        console.warn('问416：筛选条与服务端判账不一致，收起筛选条回本人账', _bk, boot.bookShown, boot.bookCan);
        CURBOOK.reset(); this.setData({ bookTabs: [], bookSel: 'self', cardMode: 'one', cardOn: null, bookTops: [] }); if (this.data.isStaffV) this.setData({ cardMode: 'flat', kfront: false });   // 问1025：员工降回甲单块，不是丙单卡   // 问499 追加：服务端不认三卡（贸易分公司非名单领导）就降成本家单卡
        if (_bk) { this._heroDone = false; this._ringDrawn = false; this.load(done); throw STALE; }
      }
      const s = (boot && boot.stock) || {};
      const buyData = { orders: (boot && boot.orders) || [], prices: expandPrices((boot && boot.prices) || []) };
      this._bd = buyData;   // 问805：规格批次半屏用同一份单据和价目
      const priceDocs = (boot && boot.prices) || [];
      const cfg = (boot && boot.config) || {};
      this._bootLocked = (boot && boot.locked) || {};   // 2026-09-23 返修 B4：规格行「已锁 X 吨」用（下一段 .then 里拿不到 boot）
      this._recon = (boot && boot.recon) || null;   // 问093-6
      this.setData({ noMoney: !!(boot && boot.noMoney) });   // 问199-己2
      this._fundSee = !!(boot && boot.fundSee);   // 问108-41：服务端 fundSeeOk 的结果
      this.setData({ fundSee: this._fundSee });   // 问108-14：预付额度卡的显隐只认服务端
      this._kb = (boot && boot.kpiBook) || null;   // 问499：员工本单位本月利润与周转（服务端 FIFO 汇总）
      this._uc = (boot && boot.unitCost) || null;   // 2026-10-02 待办 1.7 补丁乙第 1 条：分公司/科室领导——利润、额度、货值用服务端按真实进价算好的数
      return [s, buyData, priceDocs, cfg];
    })
    .then(([s, buyData, priceDocs, cfg]) => {
      // 本月利润与周转（马超 2026-09-13：曲线图换成利润＋周转次数/天数）。
      // 口径与经营报告同源（utils/kpi.js），两页绝不出两个数。
      this._renderKpi(buyData.orders, buyData.prices);
      // 预付额度分批（马超 2026-09-13：「都要在看板显示，只在领导和库管、物采、运维可以看见」）。
      // 能不能看由服务端 getConfig 决定（业务经理拿不到 fundBatches），前端只管画。
      this._renderFundBatches(cfg, buyData.orders, buyData.prices);
      // 2026-09-26 Codex 第九轮 76：额度没读上（fundDown）记 0，不拿 480 万顶；76b：读不到（fundDown）和真没有分开——读不到块照出、额度数位写「暂不可用」
      // 2026-09-26 审核 5ej ③ 76d：额度真为 0 一条口径——只要 fundLimit 是数字（含 0、负数）就出块、照这个数显示；不是数字才看 fundDown / 不出块
      const FHAS = !!cfg && typeof cfg.fundLimit === 'number' && isFinite(cfg.fundLimit);
      const FL = FHAS ? Number(cfg.fundLimit) : 0;
      const FDOWN = !!(cfg && cfg.fundDown);
      // 拆回原来的形状，下面的加工逻辑一字不动
      if (s && typeof s.scopeTag === 'string' && s.scopeTag !== this.data.scopeTag) this.setData({ scopeTag: s.scopeTag });   // 2026-09-23 待办 1.7：服务端给的范围小标兜底（首次打开本机还没缓存身份时）
      const agg = { list: s.specAgg || [] };
      const mon = { list: s.monAgg || [] };
      const saleAgg = { list: s.saleAgg || [] };
      const miss = { total: s.missTotal || 0 };
      const pend = { total: s.pendTotal || 0 };
      const unbilled = { total: s.unbilledTotal || 0 };
      const rec = { data: s.recent || [] };
      // 结存
      const specs = agg.list.map(r => {
        let left = r.left !== undefined && r.left !== null ? Number(r.left) : (r.inW || 0) - (r.outW || 0);
        if (Math.abs(left) < 0.0005) left = 0;   // 舍入尾巴的负零(-0.000)归 0；真超卖(有真负值)仍走下面 neg 标红报警(§3.11)
        return {
          spec: r._id,
          sshort: specShort(r._id),
          sseg: specSeg(specShort(r._id)),
          left: left,
          leftText: left.toFixed(3),
          // 2026-09-23 返修 B4：锁货批准即占——这一规格被锁了多少，行上标「已锁 X 吨」（结存数字本身是实物，不扣）
          lockText: (this._bootLocked && this._bootLocked[r._id] && this._bootLocked[r._id].w > 0.0005) ? Number(this._bootLocked[r._id].w).toFixed(3) : '',
          pieces: isCoil(r._id) ? 0 : (r.inP || 0) - (r.outP || 0),   // 问139：盘螺不设件数，不进合计
          coil: isCoil(r._id),   // 2026-10-16 K2：盘螺过磅记吨，不显示件数
          neg: left < 0,
          bar: 0,
          // 问1082-08 A 方案：盘螺出库吨超过入库吨容差（服务端 poundDiff，吨）时，行内标「出超入」＋数格（入库、出库、超出吨、超出‰）；只展示服务端回包，不在前端另算超出吨
          over: false,   // 问1166：不再标「出超入」、不显磅差；旧：isCoil(r._id) && Number(r.poundDiff) > 0
          ovIn: Number(r.inW || 0).toFixed(3),
          ovOut: Number(r.rawOutW !== undefined ? r.rawOutW : r.outW || 0).toFixed(3),
          ovT: Number(r.poundDiff || 0).toFixed(3),
          ovPm: Number(r.inW) > 0 ? (Number(r.poundDiff || 0) / Number(r.inW) * 1000).toFixed(3) : '—'
        };
      });
      const maxLeft = Math.max.apply(null, specs.map(s => Math.abs(s.left)).concat([1]));
      specs.forEach(s => { s.bar = Math.round(Math.abs(s.left) / maxLeft * 100); });
      specs.sort((a, b) => {
        const ia = SPEC_NAMES.indexOf(a.spec), ib = SPEC_NAMES.indexOf(b.spec);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
      const tw = specs.reduce((s, r) => s + r.left, 0);
      const tp = specs.reduce((s, r) => s + r.pieces, 0);

      // 本月
      // ---- 资金 ----
      // 逐行算钱：结算过的用实际结算价，没结算的用发货当日指导价暂估
      let buy = 0, estLines = 0, noPriceLines = 0;
      let directOcc = 0;         // 直发未回款那部分（诊断区展示用）
      let directAll = 0;         // 直发总额：直发不进库存，容易被忽略，看板单列一格
      const dirList = [];        // 问108-P 4：直发各单（单号、吨、金额），只给「直发金额」讲解半屏
      const missDates = [];      // 缺哪几天的报价，直接报出来，别让人猜
      const missSet = {};        // 到底哪几行没匹配上：发货日 + 规格
      (buyData.orders || []).forEach(o => {
        // 采购侧统计（金额/暂估/缺价）只看入库+直发；提货单只参与下面的 stockRemain 扣减
        if (o.mode !== 'in' && o.mode !== 'direct') return;
        let dAmt = 0, dW = 0;
        (o.items || []).forEach(it => {
          const lc = lineCost(it, o.date, buyData.prices);
          buy += lc.amount;
          if (o.mode === 'direct') { dAmt += lc.amount; dW += Number(it.weight || 0); }
          // 直发（不进库存）未回款：按采购成本计入占用，回款即释放。
          // 2026-08-30 起「对外销售一律款到发货」不再成立——计划单可以选先货后款，
          // 对外也会有正当的未回款。这里只看 payStatus，不看 channel，本来就不受影响。
          if (o.mode === 'direct') {
            directAll += lc.amount;
            if (o.payStatus !== 'paid') directOcc += lc.amount;
          }
          if (!lc.settled) estLines++;
          if (!lc.priced) {
            noPriceLines++;
            const d = String(o.date || '');
            if (d && missDates.indexOf(d) < 0) missDates.push(d);
            const mk = d + '｜' + String(it.spec || '');
            missSet[mk] = { date: d, spec: String(it.spec || '') };
          }
        });
        if (o.mode === 'direct' && dW > 0 && o.code) dirList.push({ code: String(o.code), w: dW, amt: dAmt });
      });
      // 在库占用口径（2026-08-28 统一）：加权平均——结存 × 该规格全历史加权进价。
      // 与经营报告的出库成本、与桌面《山晋国贸出入库总表》同口径，
      // 「采购总额 − 出库成本 = 在库货值」恒成立。看板/库存/台账/盈亏四处同一函数。
      let rem = stockRemain(buyData.orders, buyData.prices);
      // 2026-10-02 待办 1.7 补丁乙第 1 条：分公司/科室领导手里的入库单没有进价，上面逐行算的是指导价暂估——换成服务端按真实进价算好的汇总数
      const uc = this._uc;
      if (uc && uc.board) {
        buy = uc.board.buy; directAll = uc.board.directAll; directOcc = uc.board.directOcc;
        estLines = uc.board.estLines; noPriceLines = uc.board.noPriceLines;
        dirList.length = 0;   // 服务端汇总口径没有逐单，直发半屏不出明细表
        missDates.length = 0; Object.keys(missSet).forEach(k => { delete missSet[k]; });
        rem = (uc.rem && uc.rem.all) || {};
      }

      // ---- 诊断：缺价的具体规格 + 各日期已存报价明细 ----
      const missList = Object.keys(missSet).sort().map(k => Object.assign({}, missSet[k], { mk: k, sshort: specShort(missSet[k].spec) }));
      const byDate = {};
      (buyData.prices || []).forEach(p => {
        const d = String(p.date || '');
        // 型号写短：螺纹钢是默认、省掉前缀只留 Φ直径；盘螺/高线保留短前缀
        const cat = String(p.category || '');
        const pre = cat.indexOf('盘螺') >= 0 ? '盘' : cat.indexOf('高线') >= 0 ? '高' : '';
        (byDate[d] = byDate[d] || []).push(
          pre + 'Φ' + p.diameter + '=' + (Number(p.mill || 0) - Number(p.spread || 0)));
      });
      const priceCov = Object.keys(byDate).sort().map(d => ({
        date: d, n: byDate[d].length, specs: byDate[d].join('，')
      }));

      // 压在货上：在库数量 × 该规格加权平均进价。负结存(超卖)按 0 计——
      // 不占资金，否则会把占用算成负数、剩余额度虚高、480 万红线被悄悄松绑
      // 必须**先按归一后的规格合并**再夹 0。原来逐条原始 spec 夹 0：
      // 库里同一档货若存在两种写法（如「Φ20×12000」和「Φ20 ×12000」），
      // 那条负的会被单独夹成 0，等于卖掉的货还压着资金 —— 和库存页差出一大截。
      const netBySpec = {};
      specs.forEach(r => {
        const k = specKey(r.spec);   // 2026-10-16 K1：同 stockRemain 的分桶键，rem[k] 才取得到成本
        netBySpec[k] = (netBySpec[k] || 0) + Number(r.left || 0);
      });
      // 存货占用对账：每个在库规格的在库成本，逐行核；均价 = 成本÷结存（含未计价吨），
      // 保证「逐行加总 = 头部占用」恒等。头部 stockCost 直接由各行成本相加，同源不会对不平。
      // 超卖档（net<0）在库成本为 0，只标红不占资金。
      const ucSnap = uc && uc.board ? { sealTo: uc.sealTo || null } : null;   // 2026-10-10 K-4：分公司/科室领导看板份（封存周快照的钱）
      const costRows = Object.keys(netBySpec)
        .filter(k => Math.abs(netBySpec[k]) > 0.0005)
        .map(k => {
          const left = netBySpec[k];
          const cost = (rem[k] && rem[k].cost > 0) ? rem[k].cost : 0;
          const pw = (rem[k] && rem[k].pricedW > 0) ? rem[k].pricedW : 0;
          // 这一行在页面上是摆成「{left} 吨 × {avg} ＝ {amt} 万」给人看的，三个数必须自洽。
          // 原来 avg 只除「取到价的吨」、left 却是全部在库吨，读者按行内乘法一算对不上
          // （100 吨里 60 吨无价时：显示 100 × 3000 ＝ 12 万，可 100×3000 是 30 万）。
          // 这一行改用「成本 ÷ 全部在库吨」，逐行相乘加总恰好等于头部的存货占用；
          // 「取到价的吨」那个口径留给库存页的单价展示，两处各自自洽。
          // 2026-10-09 K 路 1（Codex 10-10 §一 看板与库存页均价，用户只放开数字内容）：均价改回「在库成本 ÷ 有价吨」，同库存页；
          //   行内算式改成「有价吨 × 均价 ＝ 金额」仍自洽，无价吨不摊成零价，另在行尾写「无价 X 吨待核」；
          //   分公司/科室领导的钱是封存周快照，均价取快照自带的 sealAvg，不拿封存成本除实时吨
          const sealAvg = rem[k] && typeof rem[k].sealAvg === 'number' ? rem[k].sealAvg : null;
          const avg = sealAvg !== null ? sealAvg : (pw > 0 ? cost / pw : 0);
          const uw = left > 0 ? Math.max(0, left - pw) : 0;
          const row = {
            spec: k,
            sshort: specShort(k),
            left: (Math.abs(left) < 0.0005 ? 0 : (left > 0 && sealAvg === null ? Math.min(left, pw) : left)).toFixed(3),
            uw: uw > 0.0005 && sealAvg === null ? uw.toFixed(3) : '',
            avg: avg > 0 ? String(Math.round(avg)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '待定价',
            amt: (cost / 10000).toFixed(3),   // 万元三位小数（09-09）
            _cost: cost
          };
          // 2026-10-10 K 路 K-4（Codex 0003 §一 K-4）：对账行整句在这里拼（wxml 同一个文字节点只换成 {{item.line}}，不加节点、不改布局）——
          //   全有价：照旧「X 吨 × 均价 ＝ 金额 万元」，不多一个字；部分无价：「X 有价吨 × 均价 ＝ 金额 万元；未计价 Y 吨，货值待核」；
          //   全无价：只写「未计价 Y 吨，货值待核」，不出「0 吨 × 待定价 ＝ 0 万元」；超卖：「超卖 Y 吨」，不出负吨乘式；
          //   分公司/科室领导（钱是封存周快照）：实时吨与封存钱分开写并标截止日（sealTo），不拼成乘式；没封上写「货值待周结」
          if (ucSnap) {
            const md = ucSnap.sealTo ? String(ucSnap.sealTo).slice(5) : '';
            const suw = rem[k] && rem[k].unpricedW > 0.0005 ? Number(rem[k].unpricedW).toFixed(3) : '';   // 封存时的未计价吨
            const hasM = avg > 0 && cost > 0;   // 封存成本为 0（超卖、全无价）不配均价，免得「均价 3,000、货值 0」
            const money = (hasM ? ' 货值 ' + row.amt + ' 万元' : '') + (suw ? (hasM ? '；' : ' ') + '未计价 ' + suw + ' 吨' : '');
            row.line = '实时' + (left < 0 ? '超卖 ' + (-left).toFixed(3) : ' ' + left.toFixed(3)) + ' 吨；' + (md ? '截至 ' + md + (money || ' 货值 ' + row.amt + ' 万元') : '货值待周结');
          } else if (left < 0) row.line = '超卖 ' + (-left).toFixed(3) + ' 吨';
          else if (!(pw > 0.0005)) row.line = '未计价 ' + left.toFixed(3) + ' 吨';
          else row.line = row.left + (row.uw ? ' 有价吨' : ' 吨') + ' × ' + row.avg + ' ＝ ' + row.amt + ' 万元' + (row.uw ? '；未计价 ' + row.uw + ' 吨' : '');
          return row;
        });
      const stockCost = costRows.reduce((s0, r) => s0 + r._cost, 0);
      let paid = 0, unpaid = 0;
      saleAgg.list.forEach(r => {
        if (r._id === 'paid') paid += r.s || 0; else unpaid += r.s || 0;
      });

      // 预付额度（2026-08-28 用户定，硬口径）：480 万是**预付给建龙的货款**，不是银行给的信用额度。
      //   已用 = 从建龙提的全部货的采购额（入库 + 直发，作废剔除，即上面的 buy）
      //          —— 提货就扣，货卖掉也不还；要补额度只有再往厂里打钱一条路。
      //   可用 = 已预付 − 已用。
      // 销售额、应收账款一律**不进额度**：卖货收的钱回我们自己账上，不打给厂里、一分不回补。
      // 旧口径 `占用 = 存货占用 + 对外未回款销售额 + 直发未回款成本` 已废 ——
      // 应收跟厂里的池子不搭界，而且它拿的是含毛利的售价，用售价去占采购预付款，口径根本不对。
      // 存货占用也不等于额度占用，它答的是「眼下压了多少钱在货上」，只做展示。
      // 已用只认 utils/price.js 的 fundUsed 那一份（全系统唯一）。上面循环里的 buy
      // 还留着，它同时在算暂估行数、缺价日期这些诊断值；两者应当恒等，d3 演练盯着。
      const used = (uc && uc.used && typeof uc.used.all === 'number') ? uc.used.all : fundUsed(buyData.orders || [], buyData.prices);
      const avail = FL - used;
      const sale = paid + unpaid;          // 累计销售额，只展示
      const w2 = n => (n / 10000).toFixed(3);   // 万元三位小数（09-09）

      // 2026-09-26 76：额度暂不可用时 fund 为 null，看板额度那块不画（wxml 本来就按 fund 判）
      const fund = (!FHAS && !FDOWN) ? null : {
        limit: w2(FL),
        avail: w2(avail),
        availNeg: avail < 0,
        used: w2(used),
        // 文字和进度条要分开：条宽必须夹在 0~100 才不撑破，可文字夹了就把超额藏了。
        // 红线看的就是这个百分比，已用超过已预付时不能还写「100%」。
        pct: FL > 0 ? Math.max(0, Math.round(used / FL * 100)) : (used > 0.005 ? 100 : 0),   // 76d：额度为 0 时不除 0
        over: used > FL,          // 超预付：环心数字标红，别把超额藏成 100%
        barPct: FL > 0 ? Math.max(0, Math.min(100, Math.round(used / FL * 100))) : (used > 0.005 ? 100 : 0),
        stock: w2(stockCost),
        sale: w2(sale),
        directAll: w2(directAll),
        // directAll = 直发全额采购（进「已用」的就是它，也是牌上「直发金额」显示的数）；
        // 下面的 direct = 直发未回款那部分，只做展示。两个数别混用。
        hasDirectAll: directAll > 0.005,
        recv: w2(unpaid),
        hasRecv: unpaid > 0.005,
        direct: w2(directOcc),
        hasDirect: directOcc > 0.005,
        empty: buy < 0.005 && paid < 0.005 && unpaid < 0.005,
        // 只要还有没正式结算的行，这些钱就是按指导价暂估的，界面上必须说清楚
        est: estLines > 0,
        estLines: estLines,
        noPrice: noPriceLines,
        missDates: missDates.sort().join('、'),
        haveDates: (buyData.prices || [])
          .map(x => String(x.date))
          .filter((v, i, a) => a.indexOf(v) === i).sort().join('、'),
        missList: missList,
        priceCov: priceCov,
        costRows: costRows,
        // 问108-P 4：六格讲解半屏的原始数（元／吨），只读页面已算好的，不另算口径
        x: { limit: FL, used: used, stock: stockCost, sale: sale, paid: paid, unpaid: unpaid, direct: directAll, tw: tw,
          spec: costRows.filter(r => r._cost > 0).map(r => ({ lab: r.sshort, left: Number(r.left) || 0, cost: r._cost })), dirs: dirList.slice() }
      };
      if (fund) fund.rc = this._fundSee ? RC.build(this._recon, fund) : null;   // 问093-6：用价对账展开区（FIFO 层的行由服务端算好）
      // 2026-09-26 规格-76b / 审核 5ea ②：读不到额度——只有额度那几个数位写「暂不可用」（不带单位、环空轨、不标红）；在库 / 销售 / 直发 / 待定价照常
      if (fund && FDOWN && !FHAS) Object.assign(fund, { unavailable: true, limit: '暂不可用', avail: '暂不可用', used: '暂不可用', availNeg: false, pct: 0, over: false, barPct: 0 });

      // 月进出：服务端现在按 mode + 车牌分组，一行是「某车牌在本月这个方向上跑了几趟」。
      // 车次 = Σ(该车牌值折算的车数 × 趟数)——一格里塞两个车牌就乘 2，
      // 同一辆车跑三趟就是三车。绝不能拿分组行数或单据条数当车数。
      const pick = k => {
        const rows = mon.list.filter(x => x._id && x._id.mode === k);
        if (!rows.length) return { cars: 0, w: '0.000' };   // 问549：空值也写 3 位
        let cars = 0, w = 0;
        rows.forEach(r => {
          cars += carsOfTruck(r._id.truck) * Number(r.cars || 0);
          w += Number(r.w || 0);
        });
        return { cars: cars, w: w.toFixed(3) };   // 走查 W4：吨三位小数
      };

      // ===== 进货价趋势：按规格聚合历史指导价（price=进货价 net），供折线切换 =====
      const _thP = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      const _mdP = d => { const a = String(d).split('-'); return a.length === 3 ? (a[1] + '/' + a[2]) : String(d); };
      const _praw = expandPrices(priceDocs || []);
      const _pmap = {};
      _praw.forEach(pp => {
        const dia = Number(pp.diameter);
        const cat = String(pp.category || '');
        const pr = Number(pp.price || 0);
        const dt = String(pp.date || '');
        if (!dia || !dt || !(pr > 0)) return;
        const key = cat + '|' + dia;
        const name = (cat === '螺纹钢' ? '' : cat) + 'Φ' + dia;
        if (!_pmap[key]) _pmap[key] = { dia: dia, cat: cat, name: name, byDate: {} };
        const ct = pp.createTime ? new Date(pp.createTime).getTime() : 0;
        const ex = _pmap[key].byDate[dt];
        if (!ex || ct >= ex.ct) _pmap[key].byDate[dt] = { price: pr, ct: ct };
      });
      const _catOrder = { '螺纹钢': 0, '高线': 1, '盘螺': 2 };
      const priceSpecs = Object.keys(_pmap).map(k => {
        const g = _pmap[k];
        const series = Object.keys(g.byDate).sort().map(d => ({ date: d, price: g.byDate[d].price }));
        return { dia: g.dia, cat: g.cat, name: g.name, series: series };
      }).filter(g => g.series.length >= 2)
        .sort((a, b) => ((_catOrder[a.cat] || 0) - (_catOrder[b.cat] || 0)) || (a.dia - b.dia));
      this._priceSpecs = priceSpecs;
      this._dpRaw = _praw;   // 2026-09-23 待办 1.14（D15）
      this._renderDp();
      this._loadTk();
      const priceReady = priceSpecs.length > 0;
      let priceTabs = [], priceInfo = {};
      if (priceReady) {
        priceTabs = priceSpecs.map(g => g.name);
        const ser0 = priceSpecs[0].series;
        const last0 = ser0[ser0.length - 1];
        const diff0 = _lastChange(ser0).diff;
        priceInfo = {
          priceNow: _thP(last0.price),
          priceNowDate: _mdP(last0.date),
          priceDelta: (diff0 >= 0 ? '较上期变价 +' : '较上期变价 −') + _thP(Math.abs(diff0)),
          priceUp: diff0 >= 0
        };
      }

      // 在库走势：取最近 30 个变动日
      const full = s.trend || [];
      const trend = full.slice(-30);
      const trendReady = trend.length >= 2;
      const fmtD = d => { const p = String(d).split('-'); return p.length === 3 ? (p[1] + '/' + p[2]) : String(d); };
      // 较月初涨跌：拿月初(start)之前最后一个在库值做基线
      let momText = '', momUp = true, momAbs = '';
      let base = null;
      for (let i = 0; i < full.length; i++) { if (full[i].date < start) base = full[i].tons; else break; }
      if (base != null && Math.abs(base) > 0.0005) {
        // 方向看「变化量」正负，幅度用 |base| 做分母：
        // 否则月初在库为负（整体超卖）时，除以负数会把涨跌方向整个翻反
        // ——月初 −10 吨、现在 −5 吨明明是好转，却会算成 −50%。
        const change = tw - base;
        const pct = change / Math.abs(base) * 100;
        momUp = change >= 0;
        momText = (change >= 0 ? '+' : '−') + Math.abs(pct).toFixed(1) + '%';
        // badge 给幅度，这一行给量。删过一次当「重复」，被用户对着截图抓出来（§11 #26）
        momAbs = (change >= 0 ? '+' : '−') + Math.abs(change).toFixed(3);   // 走查 W4
      }
      // ④ 今日车流：从最近单据里挑今天的，按方向分两拨。
      //   车数按车牌折算（一格塞两个车牌算两车），和月进出那套口径一致，不拿单据条数当车数。
      //   最多摆 5 辆——再多一行也排不下，而且看的是「忙不忙」不是精确计数。
      const todayStr = fmtToday();   // 北京时间的今天（不看设备时区）
      const todayOf = k => {
        const rows = (rec.data || []).filter(o => String(o.date || '') === todayStr
                                              && o.mode === k && o.voided !== true);
        let cars = 0, w = 0;
        rows.forEach(r => { cars += carsOfTruck(r.truck) || 1; w += Number(r.totalWeight || 0); });
        // 2026-09-05 用户：「没车也做出车的动画」。所以今天没记录时也跑一辆 ——
        // 但 n 仍然是 0，底下文字照实写「今日暂无进库」，车也调淡（.lane.idle）。
        // 这一步之后，这条车道对没记录的那天就**不再是数据、只是氛围**，
        // 不能再让人从「跑了几辆」反推「今天几车」。文字才是唯一的数据出口。
        const show = Math.max(1, Math.min(cars, 5));
        const list = [];
        for (let i = 0; i < show; i++) list.push(+(i * 0.42).toFixed(2));   // 每辆错 .42s 起步
        return { n: cars, w: w.toFixed(3), list: list, idle: cars === 0 };   // 走查 W4
      };

      // 日期轴取 5 个刻度：首尾必到，中间等距采
      let trendTicks = [];
      if (trendReady) {
        const N = trend.length, K = Math.min(5, N);
        for (let i = 0; i < K; i++) trendTicks.push(fmtD(trend[Math.round(i * (N - 1) / (K - 1))].date));
      }

      // ② 月度三块牌的旧值：和资金牌同一套规矩——进页必翻，
      //    旧值优先取本次会话的上一次，首次进页取本地缓存，缓存也没有就拿当前值空翻一下。
      const mNow = { in: pick('in').w, out: pick('out').w, direct: pick('direct').w };
      let mPrevVals;
      if (this.data.mIn && this.data.mIn.w !== '0.000' && this.data.mIn.w !== '0.0') {
        mPrevVals = { in: this.data.mIn.w, out: this.data.mOut.w, direct: this.data.mDirect.w };
      } else {
        let c = null;
        try { c = wx.getStorageSync('boardMPrev'); } catch (e) { c = null; }
        mPrevVals = (c && c.in !== undefined) ? c : mNow;
      }
      try { wx.setStorageSync('boardMPrev', mNow); } catch (e) {}
      // 走查 G4：数没变就别翻——原来每次进页、每 30 秒刷新都把三块全翻一遍，
      // 数一个没动也在那儿哗啦哗啦，既费电又抢注意力。只翻真变了的那块。
      const mChanged = ['in', 'out', 'direct'].filter(k => String(mNow[k]) !== String(mPrevVals[k]));
      mChanged.forEach((k, i) => {
        setTimeout(() => { this.setData({ ['mflip.' + k]: true }); }, 200 + i * 110);
      });
      if (mChanged.length) setTimeout(() => { this.setData({ mflip: {}, mprev: mNow }); }, 1140);
      else this.setData({ mprev: mNow });

      // 机场牌：每次进页、每次下拉刷新都翻一次。
      // prev = 上一次看到的这三个数。2026-09-05 资金卡的机场牌撤了以后它不再驱动翻牌，
      // 但**不能删**：它是「上回离开时的数」，boardPrev 这份缓存后面还要用来判断哪儿变了。
      const old = this.data.fund;
      let prevVals;
      if (old) {
        prevVals = { stock: old.stock, sale: old.sale, direct: old.directAll };
      } else {
        let cached = null;
        try { cached = wx.getStorageSync('boardPrev'); } catch (e) { cached = null; }
        prevVals = (cached && cached.stock !== undefined)
          ? cached
          : (fund ? { stock: fund.stock, sale: fund.sale, direct: fund.directAll } : {});
      }
      if (fund) {
        const nowVals = { stock: fund.stock, sale: fund.sale, direct: fund.directAll };
        try { wx.setStorageSync('boardPrev', nowVals); } catch (e) {}
      }
      // 2026-09-05：资金卡这三个不再翻牌（马「黑框太多」），机场牌只留给月度那三块。
      // prevVals / boardPrev 仍然照旧存 —— 它是「上次看到的值」，D1 闪烁那条线还要用。
      // 零值降灰的标记在这儿算好，别在 wxml 里写 `=== '0.00'` 这种字符串比较：
      // 金额格式化过（带千分位、两位小数），比字符串会漏，比数值才准。
      if (fund) {
        fund.stockZero  = !(Number(String(fund.stock).replace(/,/g, ''))  > 0);
        fund.saleZero   = !(Number(String(fund.sale).replace(/,/g, ''))   > 0);
        fund.directZero = !(Number(String(fund.directAll).replace(/,/g, '')) > 0);
      }

      this.setData({
        prev: prevVals,
        specs,
        // 2026-10-24 问099：显示用列表——结存、件数都为 0 且没锁货的规格不出行（specs 原样留给导出、在库计数）
        specsShow: specs.filter(x => x.left !== 0 || x.pieces !== 0 || x.lockText),
        sbTap: !this._uc,   // 问805：分公司/科室领导手里没有逐批日期，规格行不挂点击（不弹 toast）
        pendStat: this._fundSee ? RC.pendView(s.pendStat, pend.total) : null,
        trendReady: trendReady,
        trendStart: trendReady ? fmtD(trend[0].date) : '',
        trendTicks: trendTicks,
        todayIn: todayOf('in'), todayOut: todayOf('out'),
        mflip: {}, mprev: mPrevVals,
        trendActive: null,
        momText: momText, momUp: momUp, momAbs: momAbs,
        total: tw.toFixed(3), totalPieces: tp, totalNeg: tw < 0,
        heroNum: group(tw.toFixed(3)),
        hasTodo: (miss.total || 0) + (pend.total || 0) + (unbilled.total || 0) > 0,
        mIn: pick('in'), mOut: pick('out'), mDirect: pick('direct'),
        missCount: miss.total || 0,
        pendCount: pend.total || 0,
        fund: fund,
        recent: rec.data.map(o => {
          // 日期做成撕历（和建龙库存页那个同一套做法）：月份带 + 大号日。
          // 年份只在不是今年时才另外标出来，否则每行都顶一个「2026」纯属噪音。
          const ymd = o._trim === true ? '' : String(o.date || '');   // 2026-10-02 越5：裁过的入库单服务端本来就不带日期，撕历、日期都不出
          const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
          const thisYear = fmtToday().slice(0, 4);   // 北京时间的年份
          return {
            _id: o._id,
            modeText: MODE_TEXT[o.mode] || '',
            mode: o.mode,
            truck: splitTruck(o.truck).truck,
            moreCars: splitTruck(o.truck).more,
            party: o.party || '',
            date: ymd,
            calM: m ? String(Number(m[2])) : '',
            calD: m ? m[3] : '',
            calY: (m && m[1] !== thisYear) ? m[1] : '',
            hasCal: !!m,
            w: Number(o.totalWeight || 0).toFixed(3),
            voided: o.voided === true,
            // 2026-10-02 待办 1.7 补丁乙 E（审核 10-02，76675f9，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）：分公司/科室领导拿到的入库单是裁过的（_trim），只显示规格和吨件，日期、车号不出，行不可点
            trim: o._trim === true,
            specLine: o._trim === true ? trimSpecLine(o).head : '',
            specN: o._trim === true ? trimSpecLine(o).n : '',
            specPcs: o._trim === true ? trimSpecLine(o).pcs : ''
          };
        }),
        specCount: specs.filter(x => x.left > 0.0005).length,   // 2026-09-23 返修 F3：零余量的规格不算「在库」（同库存页口径）
        priceReady: priceReady,
        priceTabs: priceTabs,
        priceIdx: 0,
        priceActive: null,
        priceNow: priceInfo.priceNow || '',
        priceNowDate: priceInfo.priceNowDate || '',
        priceDelta: priceInfo.priceDelta || '',
        priceUp: priceInfo.priceUp !== false,
        loading: false,
        staleShown: false
      });
      this._hasData = true; live.ok(this);   // 之后再进页只静默刷新，不再亮全屏加载（马超 2026-09-16 卡顿）
      // 存一份给下次进页秒开用。只存渲染要的那些字段，别把全量单据也塞进本地存储。
      try {
        const d = this.data;
        if (d.bookSel && d.bookSel !== 'self') throw 0;   // 问199-己3：只存默认账，别的账不落快照
        wx.setStorage({ key: 'boardSnap', fail: function () {}, data: { t: Date.now(), d: {   // 2026-10-17 加载提速：同步写改异步，失败静默
          specs: d.specs, monthLabel: d.monthLabel, mYear: d.mYear, mMon: d.mMon,
          total: d.total, totalPieces: d.totalPieces, totalNeg: d.totalNeg, heroNum: d.heroNum,
          momText: d.momText, momUp: d.momUp, momAbs: d.momAbs, hasTodo: d.hasTodo,
          fund: d.fund, prev: d.prev, recent: d.recent,
          // 2026-09-19：把环那张图也存进快照，秒开直接铺出来（见上面 0% 修复）。
          // 存"按当前 pct 算出的最终环图"而不是 d.ringStyle——快照写在 drawRing 之前，d.ringStyle 还是上一轮的，
          // pct 变了就会和 fund.pct 对不上；用 ringSvg 现算，保证图和数字同源、不错位。
          ringStyle: (d.fund && d.fund.pct !== undefined)
            ? this.ringSvg(Math.max(0, Math.min(100, Number(d.fund.pct) || 0)) / 100, Number(d.fund.pct) || 0)
            : '',
          // ★ 2026-09-20 用户实机再报 0%：**同一个坑，只差一个字段。**
          // 09-19 那次补了 ringStyle（环那张图），**环心那个数字 ringPct 没补** —— 于是秒开之后
          // 图是对的、正中间写着 0%。还原时 Object.assign 带不上它，data 停在初值 0（:85），
          // 而 ringPct 全项目只有 drawRing 写，drawRing 又被 _ringDrawn 守卫直接 return 了（:838）。
          // **真正的规矩：环是两份状态（图 + 数字），快照要么两份都存、要么一份都别认。**
          // 存的值和 drawRing 收尾那一行（:858 `ringPct: Math.round(real)`）逐字同式，保证图数同源。
          ringPct: (d.fund && d.fund.pct !== undefined) ? Math.round(Number(d.fund.pct) || 0) : 0,
          // ★ 2026-09-20：**又是同一个坑**（ringPct 那条的第三次）。月度三块牌和今日车流
          // 都只在 load 完成那次 setData 里写，快照没存 → 秒开先铺初值：
          // 三块牌闪「0 车 0.000 吨」，今日车流闪成「今天没有车」的 idle 态，随后才跳到真数。
          // 它们不像 ringPct 那样会卡死（没有守卫，load 回来就覆盖对了），**但闪一下的也是错的数**。
          // 规矩照旧：**屏幕上有数的，快照就得存**；没存＝那一瞬间他看到的是假数。
          mIn: d.mIn, mOut: d.mOut, mDirect: d.mDirect,
          todayIn: d.todayIn, todayOut: d.todayOut,
          missCount: d.missCount, pendCount: d.pendCount,
          priceNow: d.priceNow, priceNowDate: d.priceNowDate,
          priceDelta: d.priceDelta, priceUp: d.priceUp,
          loading: false
        } } });
      } catch (e) { /* 存储满了或被禁，秒开这件事没了而已，不影响用 */ }
      if (trendReady) wx.nextTick(() => this.drawTrend(trend));
      wx.nextTick(() => { if (fund) this.drawRing(fund.pct); this.animateHero(tw); });
      // 数据到了，开场立刻收（组件内部保证印章至少落定，不会闪一下就没）
      const op = this.selectComponent('#op');
      if (op) op.finish();
      this.markChanges(tw.toFixed(3), fund);
      if (priceReady) wx.nextTick(() => this.drawPrice(priceSpecs[0].series, priceInfo.priceUp !== false));
      done && done();
    })
    .catch(err => {
      if (err === STALE) return;   // 问416：过期的那次回包整份丢弃，由最新一次负责收尾
      const msgRaw = String((err && (err.message || err.errMsg)) || err);   // 原始报错只进日志（走查 G9）
      console.error('看板读取失败', err, msgRaw);
      this.setData({
        loading: false,
        staleShown: false,   // 失败时别一直挂着「正在更新…」，那是在骗人（走查）
        // 走查 G9：给用户的是人话，开发细节（集合没建、原始报错）只进日志
        error: this._hasData ? '' : '看板数据没加载出来'   // 2026-10-16 R14：已有数据时读失败保留旧数据，不换成错误
      });
      done && done();
    });
  },

  // 走查 G9：出错那一行点一下重来
  retryLoad() { this.setData({ error: '' }); dropCache(); this.load(); },

  goDetail(e) {
    if (e.currentTarget.dataset.trim) return;   // 2026-10-02 待办 1.7 补丁乙 E：裁过的入库行不进详情（qOrderDoc 本来就拒）
    go('navigateTo', '/pages/detail/index?id=' + e.currentTarget.dataset.id + '&from=stock', { what: '单据详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },

  // 预付额度按批：每批打了多少、用了多少、还剩多少；用完的给用完日与周转天数
  _renderFundBatches(cfg, orders, prices) {
    // 2026-09-26 规格-76b：读不到额度——块照出，标题行整段「暂不可用」，不列批次（只给看得到批次的岗位：服务端带 canSeeBatch）
    if (cfg && cfg.fundDown) { this.setData({ fbReady: !!cfg.canSeeBatch, fbDown: true, fbList: [], fbCur: null, fbRemain: '', fbTotal: '', fbOver: '' }); return; }
    this.setData({ fbDown: false });
    const raw = (cfg && cfg.fundBatches) || [];
    if (!raw.length) { this.setData({ fbReady: false, fbCur: null }); return; }
    const r = allocFundBatches(raw, orders || [], prices || []);
    const wan = v => (Number(v || 0) / 10000).toFixed(3);   // 走查 W3：万元三位小数
    const list = r.batches.map(function (b, i) {
        return { id: b.id, no: i + 1, date: b.date,
                 amount: wan(b.amount), used: wan(b.used), remain: wan(b.remain),
                 pct: b.amount > 0 ? Math.min(100, Math.round(b.used / b.amount * 100)) : 0,
                 done: b.remain <= 0, doneDate: b.doneDate, turnDays: b.turnDays };
    });
    const cur = list.filter(function (x) { return !x.done; })[0];   // 问426：各批一行写「第 N 批剩 X」，N 取最早一个没用完的批
    this.setData({
      fbReady: true,
      fbList: list,
      fbCur: cur ? { no: cur.no, remain: cur.remain } : null,
      fbRemain: wan(r.remain), fbTotal: wan(r.total), fbOver: r.over > 0 ? wan(r.over) : ''
    });
  },

  // 问108-P 4：资金卡六格点开讲解半屏（数全取页面已算好的 fund.x 与预付各批 fbList）
  openFs(e) {
    const k = e.currentTarget.dataset.k, f = this.data.fund;
    if (!f || f.unavailable || !f.x) return;
    const fs = FSHEET.build(k, f.x, this.data.fbReady && !this.data.fbDown ? this.data.fbList : null);
    if (fs) { this.setData({ fs: fs, fsShow: true }); this._tabHide(true); }
  },
  closeFs() { this.setData({ fsShow: false }); this._tabHide(false); },

  // 本月利润 / 周转次数 / 周转天数（utils/kpi.js 一份算法，经营报告同源）
  _renderKpi(orders, prices) {
    try {
      const k = (this._uc && this._uc.kpi) || this._kb || monthKpi(orders || [], prices || [], fmtToday ? fmtToday() : new Date().toISOString().slice(0, 10));   // 2026-10-02 待办 1.7 补丁乙第 1 条：分公司/科室领导用服务端按真实进价算的本月利润
      const wan = v => (Number(v || 0) / 10000).toFixed(3);   // 走查 W3：万元三位小数
      if (k.ready === false) {
        // 2026-10-11 终审 P1-X2：先进先出不可靠（来源有误）→ 利润、销售额、成本、毛利率、周转都不出数（首屏数字位写「—」，后面固定跟单位；点开明细整行写「待核」），不当 0、不拿旧数顶；清掉上一次的利润明细。结存吨独立可靠，照给
        const avg = Number(k.avgStock || 0).toFixed(3) + ' 吨', bw = Number(k.beginW || 0).toFixed(3) + ' 吨', ew = Number(k.endW || 0).toFixed(3) + ' 吨';
        this.setData({
          kpi: { gross: '—', sale: '—', rate: '—', rateC: '—', ratePct: 0, hasRate: false, ringDeg: 0, turns: '—', turnDays: '—', turnsDeg: 0, daysDeg: 0, outW: '—', avgStock: Number(k.avgStock || 0).toFixed(3), noAvg: '' },
          kpiDetail: {
            profit: { title: '本月利润', main: '—', rows: [{ k: '销售额（出库＋直发）', v: '—' }, { k: '成本（出库＋直发）', v: '—' }, { k: '毛利', v: '—', hl: true }], note: '' },
            turns: { title: '周转次数', main: '—', rows: [{ k: '期初结存', v: bw, sub: true }, { k: '期末结存', v: ew, sub: true }, { k: '平均库存 =（期初＋期末）÷2', v: avg }, { k: '周转次数', v: '—', hl: true }], note: '' },
            days: { title: '周转天数', main: '—', rows: [{ k: '本月天数', v: k.days + ' 天' }, { k: '周转天数', v: '—', hl: true }] }
          },
          kpiReady: true
        });
        return;
      }
      // 圆环进度：毛利率（0–40% 铺满一圈），没有销售额就不画
      const pct = k.rate === null ? 0 : Math.max(0, Math.min(100, k.rate / 40 * 100));
      this.setData({
        kpi: {
          gross: wan(k.gross), sale: wan(k.sale),
          rate: k.rate === null ? '—' : (Math.round(k.rate * 10) / 10).toFixed(1),
          rateC: k.rate === null ? '—' : (Math.round(k.rate * 100) / 100).toFixed(2),   // 问499：丙甲卡片按预览图两位
          ratePct: Math.round(pct),
          hasRate: k.rate !== null,
          ringDeg: Math.round(pct * 3.6),
          turns: k.turns === null ? '—' : k.turns.toFixed(2),
          turnDays: k.turnDays === null ? '—' : k.turnDays.toFixed(1),
          turnsDeg: k.turns === null ? 0 : Math.round(Math.max(0, Math.min(100, k.turns / 4 * 100)) * 3.6),
          daysDeg: k.turnDays === null ? 0 : Math.round(Math.max(0, Math.min(100, (30 - Math.min(30, k.turnDays)) / 30 * 100)) * 3.6),
          outW: k.outW.toFixed(3), avgStock: k.avgStock.toFixed(3),
          noAvg: k.noAvgW > 0.0005 ? k.noAvgW.toFixed(3) : '',   // 问1166：数格照旧，标签改真缺项「缺进价或售价（吨）」（不隐藏，只去「待核」二字）
          noAvgCoil: ''
        },
        // 明细下钻（马超 2026-09-16「利润/周转/成本都弄明白」）：每个指标点开看它是怎么算出来的。
        kpiDetail: {
          profit: {
            title: '本月利润', main: wan(k.gross) + ' 万元',
            // 问108-P4 定稿：顶部三格公式（销售额−成本＝毛利），2×2 数格＋毛利率；原「其中」明细行并入数格，字段一个不少
            eq: [{ lab: '销售额（万元）', v: wan(k.sale) }].concat(Math.abs(Number(k.pendSale || 0)) > 0.0005 ? [{ op: '−' }, { lab: Number(k.pendSale) > 0 ? '缺进价或售价收入（万元）' : '本期缺进价或售价收入净变动（含冲回，万元）', v: wan(k.pendSale) }] : [], [{ op: '−' }, { lab: '成本（万元）', v: wan(k.cost) }, { op: '＝' }, { lab: '毛利（万元）', v: wan(k.gross), res: true }]),   // 问1166：公式不能少一项（少了就加不平），原「待核收入」改真缺项名；旧：待核收入（万元）／本期待核收入净变动（含冲回，万元）   // 2026-10-11 终审 P1-X1：待核收入为负（冲回）也要出，按绝对值判非零、保留负号
            grid: [
              { lab: '出库销售额（万元）', v: wan(k.outSale) }, { lab: '直发销售额（万元）', v: wan(k.directSale) },
              { lab: '出库成本（万元）', v: wan(k.outCost) }, { lab: '直发成本（万元）', v: wan(k.directCost) },   // 10-09 用户定看板毛利统一 FIFO
              { lab: '毛利率（%）', v: k.rate === null ? '—' : (Math.round(k.rate * 10) / 10).toFixed(1) }
            ],
            rows: [],
            note: Number(k.noAvgW || 0) > 0.0005 ? (k.noAvgW.toFixed(3) + ' 吨缺进价或售价（同日先后不明、此前无货），收入和成本都不计入毛利。')
              : (Number(k.noAvgW || 0) < -0.0005 ? ('本期缺进价或售价吨净变动 ' + k.noAvgW.toFixed(3) + ' 吨（含冲回），收入和成本都不计入毛利。') : '')   // 问1166：写真缺项；旧：X 吨出库待核（…）／本期待核吨净变动
          },
          // 问1166：原「待核出库」半屏（问1093-12）改名「缺进价或售价吨」，只给吨数；盘螺超出已按进价计入，不再有磅差、‰ 行
          pend: {
            title: '缺进价或售价吨', main: Number(k.noAvgW || 0) > 0.0005 ? k.noAvgW.toFixed(3) + ' 吨' : '—',
            rows: [{ k: '缺进价或售价（吨）', v: Number(k.noAvgW || 0).toFixed(3) }],
            note: ''
          },
          turns: {
            title: '周转次数', main: (k.turns === null ? '—' : k.turns.toFixed(2)) + ' 次',
            rows: [
              { k: '本月出货吨（出库，不含直发）', v: k.outW.toFixed(3) + ' 吨' },
              { k: '期初结存', v: k.beginW.toFixed(3) + ' 吨', sub: true },
              { k: '期末结存', v: k.endW.toFixed(3) + ' 吨', sub: true },
              { k: '平均库存 =（期初＋期末）÷2', v: k.avgStock.toFixed(3) + ' 吨' },
              { k: '周转次数 = 出货吨 ÷ 平均库存', v: (k.turns === null ? '—' : k.turns.toFixed(2)) + ' 次', hl: true }
            ],
            note: k.turns === null ? '平均库存为 0（本月没库存或整体超卖），周转次数不成立，显示「—」。' : ''
          },
          days: {
            title: '周转天数', main: (k.turnDays === null ? '—' : k.turnDays.toFixed(1)) + ' 天',
            rows: [
              { k: '本月天数', v: k.days + ' 天' },
              { k: '周转次数', v: (k.turns === null ? '—' : k.turns.toFixed(2)) + ' 次' },
              { k: '周转天数 = 天数 ÷ 周转次数', v: (k.turnDays === null ? '—' : k.turnDays.toFixed(1)) + ' 天', hl: true }
            ]
          }
        },
        kpiReady: true
      });
    } catch (e) { this.setData({ kpiReady: false }); }
  },

  // KPI 明细浮层：点利润/周转次数/周转天数任一卡片，看它怎么算出来的
  openKpi(e) {
    if (this.data.isStaffV) return;   // 问499：员工只看汇总数，明细（含成本）不开
    const which = e.currentTarget.dataset.k;
    const d = this.data.kpiDetail && this.data.kpiDetail[which];
    if (d) {
      this.setData({ kpiSheet: d }); this._tabHide(true);
      // 问108-P 4：本月利润半屏加毛利最大／最小各三单与混元一句——都取服务端（qMonthTrial 只给有权的岗位），取不到或没有就不出
      if (which === 'profit' && this.data.canReport && d.main !== '—') {
        // 两路并行发出，等都回来再写一次：混元句非空用混元句，否则用 orders3.ai；先到后到不互相覆盖
        const pO = call('qMonthTrial', {}).then(r => (r && r.orders3) || null).catch(() => null);
        const pA = require('../../utils/ai.js').ask('qMoneyHint', { kind: 'profit' }).then(x => (x && typeof x.ai === 'string' ? x.ai.slice(0, 60) : '')).catch(() => '');
        Promise.all([pO, pA]).then(([o, t]) => {
          const ranks = FSHEET.ranksOf(o), ai = t || (o && typeof o.ai === 'string' ? o.ai.slice(0, 60) : '');
          if (this.data.kpiSheet && this.data.kpiSheet.title === '本月利润' && (ranks || ai)) this.setData({ 'kpiSheet.ranks': ranks || [], 'kpiSheet.totals': FSHEET.totalsOf(o), 'kpiSheet.ai': ai });
        }).catch(() => {});
      }
    }
  },
  closeKpi() { this.setData({ kpiSheet: null }); this._tabHide(false); },
  // 走查 V1：弹层开着时让悬浮页签条和问AI按钮退场，免得压住弹层底部
  _tabHide(on) {
    const t = this.getTabBar && this.getTabBar(); if (t) t.setData({ hide: !!on });
  },
  noop() {},

  // G28：看板 pill 带 data-flt（待补磅单=wb、未结算=settle）跳来时，先存筛选键给 list 自动选中；
  // goList 是共享的（空白页「查看流水」也调，无 data-flt）——没有 flt 时不写 key、行为不变
  goList(e) {
    const f = e && e.currentTarget && e.currentTarget.dataset.flt;
    if (f) { try { wx.setStorageSync('openDocFilter', f); } catch (_) {} }
    go('navigateTo', '/pages/list-tool/index', { what: '流水页', hard: true });   // 问837：流水二级页，左上返回回看板
  },

  // 铃铛绑「我的」页那份待办——项目没有通知系统，画个点不动的铃铛就是发明功能
  goTodo() { go('switchTab', '/pages/mine/index', { what: '我的', hard: true }); },
  // 「未核发票」2026-09-20 起在看板上不可点：看板是展示的秀场，办事去自己的操作场所（用户定）。
  // 原来的 goInvoice（先 navigateTo 核销页、后改成就地开核销弹层）连同 closeIv/onIvDone/onIvGoSettle 一并撤干净，
  // 不留孤儿方法（陈旧代码＝下个人的错前提）。物采要核销：结算页「发票对账」那张卡。
  goReport() { go('navigateTo', '/pages/report/index', { what: '经营报告' }); },
  // 首页那张「预付额度·各批余额」点进去看明细、记调整
  goClimit() { go('navigateTo', '/pages/climit/index', { what: '预付额度页', hard: true }); },


  // ═══ 预付额度环 ═══
  // 2026-09-05 从 canvas 换成 SVG 背景图。原因见 wxml 里那段注释：
  // canvas 是原生组件，由原生层合成，画在所有普通节点上面，z-index 管不住它 ——
  // 底部那条 fixed 页签栏压不住环，一滚到底环就骑在「看板」图标上。
  // 这就是用户连着圈三次的「红环还在飘」。换成普通 view + 背景图，层级立刻归页面管。
  //
  // 顺带交代一件事：环上那道高光（马选的 B 档）是画在 canvas 里的，canvas 一撤它就没了。
  // 没有拿 CSS 硬补 —— 前两次用 CSS 做这道光都在毛玻璃卡里跳帧。
  // 先把「环待在它该待的地方」这件事做对，光要不要回来、怎么回来，等他看过再说。
  //
  // data URI 里不许出现引号：style 是绑定值，里面再出现 " 会把属性提前闭合。
  // 所以整段 SVG 走 encodeURIComponent，url() 不加引号 —— 编码后没有引号、空格和 #。
  ringSvg(v, pct) {
    var LW = 13;                       // 环宽 13rpx（原来 canvas 里是 6.5px）
    var R = 72 - LW / 2 - 1;           // 半径：半宽 − 半线宽 − 1，跟原来一模一样
    var C = 2 * Math.PI * R;
    var off = C * (1 - Math.max(0, Math.min(1, v)));
    var svg =
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 144 144'>" +
      "<circle cx='72' cy='72' r='" + R.toFixed(2) + "' fill='none' " +
        "stroke='rgba(120,110,96,.14)' stroke-width='" + LW + "'/>" +
      (v > 0.0005
        ? "<circle cx='72' cy='72' r='" + R.toFixed(2) + "' fill='none' " +
          "stroke='#BC5A36' stroke-width='" + LW + "' stroke-linecap='round' " +
          "stroke-dasharray='" + C.toFixed(2) + "' stroke-dashoffset='" + off.toFixed(2) + "' " +
          "transform='rotate(-90 72 72)'/>"
        : "") +
      "</svg>";
    // encodeURIComponent 不编码 ( ) '，而 rgba(...) 里的右括号会把 url() 提前闭合，
    // 整条 background-image 直接作废。这三个字符必须自己补编。
    var enc = encodeURIComponent(svg)
      .replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/'/g, '%27');
    return 'background-image:url(data:image/svg+xml,' + enc + ')';
  },

  drawRing(pct) {
    // 走查 G4：比例没变就别重播环的生长动画——只在首次、或占用率真的变了时才播。
    const key = (Math.round((Number(pct) || 0) * 10) / 10);
    if (this._ringDrawn && this._lastPct === key) return;
    this._ringDrawn = true; this._lastPct = key;
    this.stopRing();
    var self = this;
    var target = Math.max(0, Math.min(100, Number(pct) || 0)) / 100;
    var real = Number(pct) || 0;                 // 可能超 100，环画满但数字照实
    var T0 = Date.now(), DUR = 1000;
    var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
    // 20 步走完 1 秒。不用 rAF 逐帧：每帧都要重建一次 data URI 再 setData，
    // 60 次和 20 次在眼睛上没差别，代价差三倍。
    var STEP = 50;
    var tick = function () {
      var t = Math.min(1, (Date.now() - T0) / DUR);
      var e = ease(t);
      self.setData({
        ringStyle: self.ringSvg(target * e, real),
        // D4：环心数字跟着环一起数上去。环在填、数字是死的，这两个不同步就露怯
        ringPct: Math.round(real * e)
      });
      if (t < 1) { self._ringNap = setTimeout(tick, STEP); }
      else { self._ringNap = null; self.setData({ ringPct: Math.round(real) }); }
    };
    tick();
  },

  stopRing() {
    if (this._ringNap) { clearTimeout(this._ringNap); this._ringNap = null; }
  },

  // 主数滚动（M2）：只在首次进页滚，切 tab 回来不重复滚
  animateHero(target) {
    // 问929-01：900ms 分 27 步滚到终值，.lite 直接终值
    const lite = !!(this.data.b4 && this.data.b4.lite);
    if (this._heroDone || lite) { this._heroDone = true; this.setData({ heroNum: group(target.toFixed(3)) }); return; }
    this._heroDone = true;
    const DUR = 900, STEPS = 27;
    let i = 0;
    const tick = () => {
      i++;
      const t = Math.min(1, i / STEPS);
      const v = target * (1 - Math.pow(1 - t, 3));
      this.setData({ heroNum: group((t < 1 ? v : target).toFixed(3)) });
      if (t < 1) this._heroTimer = setTimeout(tick, DUR / STEPS); else this._heroTimer = null;
    };
    setTimeout(tick, 150);   // 等卡片落地（M1）再起数
  },

  onHide() {
    this._visible = false; this._tkStop();
    if (this._spot) { const s = this.selectComponent('#spot'); if (s) s.hide(); return; }   // C2：看板没起的定时器不用停
    this._dpAdd = null;   /* 2026-09-23 待办 1.14（D15 定稿）：离开看板，测算回到默认 +15 */ this.setData({ pin: this._pinOf('') }); this._tabHide(false); this.clearAnims(); live.stop(this._live); this._live = null; },
  onUnload() {
    this._tkStop();
    if (this._spot) { const s = this.selectComponent('#spot'); if (s) s.unload(); }   // C2：只卸 pg-spot；看板的清理照旧（清不存在的定时器无害）
    this._tabHide(false); this.clearAnims(); live.stop(this._live); this._live = null; },
  clearAnims() {
    if (this._heroTimer) { clearTimeout(this._heroTimer); this._heroTimer = null; }
    if (this._flashTimer) { clearTimeout(this._flashTimer); this._flashTimer = null; }
    // 环的填充动画是一串 setTimeout，离页必须真停 ——
    // 只把句柄置 null 等于没停，人走了这一页还在后台 setData。
    this.stopRing();
  },

  // 在库走势折线：canvas 2d 画。node 选择需页面已渲染，故在 setData 后的 nextTick 调用。
  // ═══ 在库走势 ═══
  // 2026-09-05 从 canvas 换成 SVG 背景图（与环同理）：canvas 原生组件 z-index 无效，
  // 页面滚到底时趋势图骑在底部页签栏上面。换成普通 view + 背景图，层级归页面管。
  // 编码坑与 ringSvg 完全一致，走同一个 svgEnc。

  // SVG data URI 编码：与 ringSvg 同一套。
  // encodeURIComponent 不编码 ( ) '，rgba(...) 的右括号会提前闭合 url()，必须手补。
  // 颜色里的 # 交给 encodeURIComponent 编，不要先写成 %23（否则 % 被再编一次成 %2523）。
  svgEnc(svg) {
    return 'background-image:url(data:image/svg+xml,'
      + encodeURIComponent(svg)
          .replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/'/g, '%27')
      + ');background-size:100% 100%';
  },

  drawTrend(points) {
    // 查 view 的实际位置，供 touch 时把 pageX 换算成 SVG 坐标
    var self = this;
    wx.createSelectorQuery().in(this).select('#trendView')
      .boundingClientRect(function (rect) {
        if (!rect) return;
        // SVG viewBox 用固定逻辑尺寸，实际像素由 view CSS 决定，不需要 dpr
        var W = 300, H = 120;
        var padL = 2, padR = 2, padT = 14, padB = 10;
        var xs = points.map(function (_, i) {
          return padL + (W - padL - padR) * (points.length === 1 ? 0.5 : i / (points.length - 1));
        });
        var vals = points.map(function (p) { return Number(p.tons) || 0; });
        var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
        if (hi === lo) { hi = lo + 1; lo = lo - 1; }
        var pad = (hi - lo) * 0.15; hi += pad; lo -= pad;
        var ys = vals.map(function (v) { return padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo)); });

        self._tg = { points: points, xs: xs, ys: ys, W: W, H: H, padB: padB, padT: padT, rect: rect };
        // L4：末端呼吸点交给 DOM 层去做（.epulse），这里只算位置
        var li = xs.length - 1;
        self.setData({ endDot: { l: +(xs[li] / W * 100).toFixed(2), t: +ys[li].toFixed(1) } });
        self.renderTrend(-1);
      }).exec();
  },

  // 重建 SVG 字符串；activeIdx>=0 时叠竖线指示 + 高亮点
  renderTrend(activeIdx) {
    var g = this._tg; if (!g) return;
    var xs = g.xs, ys = g.ys, W = g.W, H = g.H, padB = g.padB, padT = g.padT;
    var col = '#436E4D', rgb = '67,110,77';

    // 折线点串
    var linePts = xs.map(function (x, i) { return x.toFixed(1) + ',' + ys[i].toFixed(1); }).join(' ');
    // 面积路径：折线 → 右下 → 左下 → 闭合
    var areaD = 'M' + xs[0].toFixed(1) + ',' + ys[0].toFixed(1);
    for (var i = 1; i < xs.length; i++) areaD += 'L' + xs[i].toFixed(1) + ',' + ys[i].toFixed(1);
    areaD += 'L' + xs[xs.length - 1].toFixed(1) + ',' + (H - padB);
    areaD += 'L' + xs[0].toFixed(1) + ',' + (H - padB) + 'Z';

    var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 " + W + ' ' + H + "'>"
      + "<defs><linearGradient id='tg' x1='0' y1='" + padT + "' x2='0' y2='" + H + "' gradientUnits='userSpaceOnUse'>"
      + "<stop offset='0' stop-color='rgba(" + rgb + ",0.16)'/>"
      + "<stop offset='1' stop-color='rgba(" + rgb + ",0.00)'/>"
      + "</linearGradient></defs>"
      + "<path d='" + areaD + "' fill='url(#tg)'/>"
      + "<polyline points='" + linePts + "' fill='none' stroke='" + col + "' stroke-width='2' "
      + "stroke-linejoin='round' stroke-linecap='round'/>";

    var idx = (activeIdx >= 0 && activeIdx < xs.length) ? activeIdx : (xs.length - 1);
    var active = activeIdx >= 0;
    if (active) {
      svg += "<line x1='" + xs[idx].toFixed(1) + "' y1='" + (padT - 6) + "' x2='" + xs[idx].toFixed(1) + "' y2='" + (H - padB) + "' "
        + "stroke='rgba(" + rgb + ",0.35)' stroke-width='1'/>";
    }
    // 拖动时画实心点；没拖动时末端由 DOM .epulse 呼吸
    if (active) {
      svg += "<circle cx='" + xs[idx].toFixed(1) + "' cy='" + ys[idx].toFixed(1) + "' r='8' fill='rgba(" + rgb + ",0.18)'/>"
        + "<circle cx='" + xs[idx].toFixed(1) + "' cy='" + ys[idx].toFixed(1) + "' r='3.5' fill='" + col + "'/>";
    }
    svg += '</svg>';
    this.setData({ trendStyle: this.svgEnc(svg) });
  },

  // 拖动：按触点 x 命中最近的日期点，弹气泡显示 日期 / 当日在库 / 当日进货
  // SVG 版每次 touchmove 要 rebuild + setData，节流到 ~50ms（UI 线在环上验证过此步长无感知差异）
  onTrendTouch(e) {
    var now = Date.now();
    if (e.type === 'touchmove' && this._trendThrottle && now - this._trendThrottle < 50) return;
    this._trendThrottle = now;
    const g = this._tg; if (!g || !g.rect || !e.touches || !e.touches.length) return;
    // view 没有 canvas 的 e.touches[0].x（元素相对坐标），用 pageX 换算到 SVG viewBox 坐标
    const x = (e.touches[0].pageX - g.rect.left) / g.rect.width * g.W;
    let idx = 0, best = Infinity;
    for (let i = 0; i < g.xs.length; i++) {
      const d = Math.abs(g.xs[i] - x);
      if (d < best) { best = d; idx = i; }
    }
    const p = g.points[idx];
    const md = d => { const a = String(d).split('-'); return a.length === 3 ? (a[1] + '/' + a[2]) : String(d); };
    // 气泡左右位置：跟随点、并夹住不出框
    let leftPct = g.xs[idx] / g.W * 100;
    leftPct = Math.max(16, Math.min(84, leftPct));
    this.renderTrend(idx);
    this.setData({
      trendActive: {
        date: md(p.date),
        tons: (Number(p.tons) || 0).toFixed(3),
        inW: (Number(p.inW) || 0).toFixed(3),
        left: leftPct
      }
    });
  },

  clearTrendActive() {
    if (this.data.trendActive) this.setData({ trendActive: null });
    this.renderTrend(-1);
  },

  // ═══ 进货价折线 ═══
  // 2026-09-05 从 canvas 换成 SVG 背景图（与在库走势同理）：
  // canvas 原生组件骑在底部页签栏上面，换成 view + 背景图解决层级问题。
  // 红涨绿跌，独立几何存 this._pg。

  drawPrice(series, up) {
    var self = this;
    wx.createSelectorQuery().in(this).select('#priceView')
      .boundingClientRect(function (rect) {
        if (!rect) return;
        var W = 300, H = 120;
        var padL = 2, padR = 2, padT = 14, padB = 10;
        var xs = series.map(function (_, i) {
          return padL + (W - padL - padR) * (series.length === 1 ? 0.5 : i / (series.length - 1));
        });
        var vals = series.map(function (pt) { return Number(pt.price) || 0; });
        var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
        if (hi === lo) { hi = lo + 1; lo = lo - 1; }
        var pad = (hi - lo) * 0.15; hi += pad; lo -= pad;
        var ys = vals.map(function (v) { return padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo)); });

        self._pg = { series: series, xs: xs, ys: ys, W: W, H: H, padB: padB, padT: padT, up: up, rect: rect };
        self.renderPrice(-1);
      }).exec();
  },

  renderPrice(activeIdx) {
    var g = this._pg; if (!g) return;
    var xs = g.xs, ys = g.ys, W = g.W, H = g.H, padB = g.padB, padT = g.padT;
    var col = g.up ? '#B24A38' : '#436E4D';
    var rgb = g.up ? '178,74,56' : '67,110,77';

    var linePts = xs.map(function (x, i) { return x.toFixed(1) + ',' + ys[i].toFixed(1); }).join(' ');
    var areaD = 'M' + xs[0].toFixed(1) + ',' + ys[0].toFixed(1);
    for (var i = 1; i < xs.length; i++) areaD += 'L' + xs[i].toFixed(1) + ',' + ys[i].toFixed(1);
    areaD += 'L' + xs[xs.length - 1].toFixed(1) + ',' + (H - padB);
    areaD += 'L' + xs[0].toFixed(1) + ',' + (H - padB) + 'Z';

    var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 " + W + ' ' + H + "'>"
      + "<defs><linearGradient id='pg' x1='0' y1='" + padT + "' x2='0' y2='" + H + "' gradientUnits='userSpaceOnUse'>"
      + "<stop offset='0' stop-color='rgba(" + rgb + ",0.14)'/>"
      + "<stop offset='1' stop-color='rgba(" + rgb + ",0.00)'/>"
      + "</linearGradient></defs>"
      + "<path d='" + areaD + "' fill='url(#pg)'/>"
      + "<polyline points='" + linePts + "' fill='none' stroke='" + col + "' stroke-width='2' "
      + "stroke-linejoin='round' stroke-linecap='round'/>";

    var idx = (activeIdx >= 0 && activeIdx < xs.length) ? activeIdx : (xs.length - 1);
    var active = activeIdx >= 0;
    if (active) {
      svg += "<line x1='" + xs[idx].toFixed(1) + "' y1='" + (padT - 6) + "' x2='" + xs[idx].toFixed(1) + "' y2='" + (H - padB) + "' "
        + "stroke='rgba(" + rgb + ",0.35)' stroke-width='1'/>";
    }
    // 始终画末端圆点（没拖动时画末端，拖动时画命中点）
    svg += "<circle cx='" + xs[idx].toFixed(1) + "' cy='" + ys[idx].toFixed(1) + "' r='8' fill='rgba(" + rgb + ",0.18)'/>"
      + "<circle cx='" + xs[idx].toFixed(1) + "' cy='" + ys[idx].toFixed(1) + "' r='3.5' fill='" + col + "'/>";
    svg += '</svg>';
    this.setData({ priceStyle: this.svgEnc(svg) });
  },

  onPriceTouch(e) {
    var now = Date.now();
    if (e.type === 'touchmove' && this._priceThrottle && now - this._priceThrottle < 50) return;
    this._priceThrottle = now;
    const g = this._pg; if (!g || !g.rect || !e.touches || !e.touches.length) return;
    // view 没有 canvas 的 e.touches[0].x（元素相对坐标），用 pageX 换算到 SVG viewBox 坐标
    const x = (e.touches[0].pageX - g.rect.left) / g.rect.width * g.W;
    let idx = 0, best = Infinity;
    for (let i = 0; i < g.xs.length; i++) {
      const d = Math.abs(g.xs[i] - x);
      if (d < best) { best = d; idx = i; }
    }
    const pt = g.series[idx];
    const md = d => { const a = String(d).split('-'); return a.length === 3 ? (a[1] + '/' + a[2]) : String(d); };
    const th = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    let leftPct = g.xs[idx] / g.W * 100;
    leftPct = Math.max(16, Math.min(84, leftPct));
    this.renderPrice(idx);
    this.setData({ priceActive: { date: md(pt.date), price: th(pt.price), left: leftPct } });
  },

  clearPriceActive() {
    if (this.data.priceActive) this.setData({ priceActive: null });
    this.renderPrice(-1);
  },

  pickPriceSpec(e) {
    const i = Number(e.currentTarget.dataset.i);
    const specs = this._priceSpecs || [];
    if (!specs[i]) return;
    const ser = specs[i].series;
    const last = ser[ser.length - 1];
    const diff = _lastChange(ser).diff;
    const th = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const md = d => { const a = String(d).split('-'); return a.length === 3 ? (a[1] + '/' + a[2]) : String(d); };
    const up = diff >= 0;
    this.setData({
      priceIdx: i, priceActive: null,
      priceNow: th(last.price), priceNowDate: md(last.date),
      priceDelta: (up ? '较上期变价 +' : '较上期变价 −') + th(Math.abs(diff)), priceUp: up
    });
    wx.nextTick(() => this.drawPrice(ser, up));
  }
});
