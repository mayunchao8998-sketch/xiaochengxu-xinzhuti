// 一车货的详情：单据、几行货、照片、以及它的一生
const AI = require('../../utils/ai.js');   // AI 车牌/凭证核对结果（只读、只提示）
const UP = require('../../utils/upimg.js');   // 选图后先压缩、超 7MB 不传
const { go, backToParent } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { money, stamp, today, nowTime, maskPhone, groupPhone, maskId, maskText, piiField, piiVal } = require('../../utils/fmt.js');
const { getRole, isStaff, isKeeper, isSales, isPurchase } = require('../../utils/role.js');
const { call, alert, dropCache, modal, askNotice } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const LGU = require('../../utils/lossgate.js');   // 2026-10-16 G08：亏损单领导确认（弹窗与重发；放行由服务端定）
const live = require('../../utils/live.js');
const FSHEET = require('../../utils/fundsheet.js');   // 问108-P 2：盈亏对照四格讲解半屏
const OM = require('../../utils/ocrmark.js');   // 问044 拍照识别标记
const OW = require('../../utils/ocrwb.js');
const { isCoil } = require('../../utils/speckey.js');
const OPTS = { head: [], pieces: false };
const kbd = require('../../utils/kbd.js');   // 2026-09-23 返修 B2：键盘弹起浮条让位（高度事件 + 输入框焦点两路）
const { specShort } = require('../../utils/specs.js');
const { peekMe, ownsSale } = require('../../utils/user.js');
const { settleFrozen } = require('../../utils/settlelock.js');
// 2026-09-27 66 审核：电话删空按白名单判——带 * 的打码值不算；一个数字都没有（全角数字也算）就是删空。页面只此一份
const c8PhEmpty = v => !/\*/.test(String(v || '')) && !/[0-9\uFF10-\uFF19]/.test(String(v || ''));
// 2026-09-27 第 69 条：删掉没人用的数据库句柄（小程序端不直接读库）

// 三页共用一份（utils/doclabel.js）：出库/直发的 party 统一叫「客户名称」（走查 L5/G16）
const { DOC_LABELS: MODE } = require('../../utils/doclabel.js');
const { openFile } = require('../../utils/xls.js');
const SB = require('../../utils/salebill.js');   // 2026-09-23 待办 3.3：就地开销售结算单（提货页同一份）
const CUSTN = require('../../utils/custname.js');   // 2026-09-23 待办 1.8：客户只显示公司名，全项目一份
const PA = require('../../utils/planActs.js');   // 2026-09-23 待办 C1：计划动作全项目一份（审批列表卡 / 业务经理 / 我的计划同一个函数）
const RA = require('./reqActs.js');   // 2026-09-23 待办 C1：改单申请就地批（审批页同一个函数）
const NOTE = require('../../utils/notice.js');   // 2026-10-05 E14 返修 C1：通知点进来的，这一单摆上屏后才标已读
const APV = require('./apvcheck.js');   // 问088 L432：审批清单核对（逐条结论加依据）

// 放行盖章出库单时预填的原因：**他点确定就行，不用打字**；要改也能改（2026-09-20）
// 2026-10-05 甲-1 D08 补（用户 10-05 定做「退闻喜库」分段）：问题类型同服务端 C8_TYPES（同客户存货退回那一组胶囊）
const SF_TYPES = ['资料缺失', '件数差异', '重量异常', '车辆不匹配', '照片不清'];
const SF_FIELDS = [{ k: 'driver', t: '司机' }, { k: 'driverPhone', t: '司机电话' }, { k: 'driverIdNo', t: '证件号' }, { k: 'truck', t: '车号' }];   // 2026-10-05 甲-1 D08：同服务端 SALES_FIX_FIELDS
const WAIVE_WHY = '盖章出库单上传故障，已核实实物出库';

// 2026-10-11 真机反馈：云函数还是旧版时规格三价只给 pw（「N 件 · X 吨」一串），没有 pcs / wt，页面把填了的吨数显示成「未填」。
// 新旧并存的窗口里从 pw 里取回件数、吨数；新版回包带 wt 的原样不动。
// 2026-10-15 G01：分（整数）→ 整元文本（千分位，负数用「−」）；盈亏对照格与红色提醒共用
function g01Yuan(fen) {
  const n = Math.round(Math.abs(Number(fen)) / 100);
  return (Number(fen) < 0 && n > 0 ? '−' : '') + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function g01Fill(rv) {
  const g = rv && rv.g01, q = rv && rv.pl4;
  if (!g || !q) return rv;
  const o = Object.assign({}, g);
  if (g.ok && q.status === 'ok') {
    o.grossT = g01Yuan(q.fifoGrossFen); o.fundT = g01Yuan(q.fundingFen); o.afterT = g01Yuan(q.afterFundFen);
    o.bandText = (g.bands || []).join('、');
    const parts = [];
    if (q.fifoGrossFen < 0) parts.push('账面亏 ' + g01Yuan(Math.abs(q.fifoGrossFen)) + ' 元');
    if (q.afterFundFen < 0) parts.push('整体亏 ' + g01Yuan(Math.abs(q.afterFundFen)) + ' 元');
    o.alertText = parts.join('，') || '有规格的售价低于保本价';
  }
  return Object.assign({}, rv, { g01: o });
}
// 2026-10-16 G06 两账打架：服务端只给两个数和方向，句子在这里按定稿预览拼（账面照出，不拦批准）
function g06Fill(rv) {
  const g = rv && rv.g06;
  if (!g || g.status !== 'ok' || !g.conflict) return rv;
  const b = g01Yuan(Math.abs(g.bookFen));   // 问770：整规格那边只说方向，不报数（它按整规格加权均价算）
  const text = g.direction === 'book_loss_whole_gain'
    ? '账面这单亏 ' + b + ' 元，按整规格口径算是赚的。账面照出'
    : '账面这单赚 ' + b + ' 元，按整规格口径算是亏的。便宜层先出，剩下的货成本更高';
  // 2026-10-19 G06 六格两账：标签在上、数字在下；吨 3 位，元 2 位千分位
  const cells = [];
  if (Number.isSafeInteger(g.saleFen) && g.tons > 0 && Number.isSafeInteger(g.wholeCostFen)) {
    const t = g.tons, m2 = function (f) { const a = Math.abs(f); return (f < 0 ? '−' : '') + (a / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ','); }, per = function (f) { return m2(Math.round(f / t)); };
    cells.push({ k: '本单毛利', v: g.bookText, s: '先进先出', neg: g.bookFen < 0 });
    cells.push({ k: '销售单价', v: per(g.saleFen), s: '元/吨' });
    cells.push({ k: '吨数', v: t.toFixed(3), s: '吨' });
    cells.push({ k: '金额', v: m2(g.saleFen), s: '元' });
  }
  return Object.assign({}, rv, { g06: Object.assign({}, g, { text: text, cells: cells }) });
}
// 2026-11-08 问774b：服务端 qPlanDoc 只给 admin／boss／sales 逐批取批（pick）与取舍留痕（decision）；前端按岗位再守一道，别的岗位不渲染。
function pickOf(p) {
  if (['admin', 'boss', 'sales'].indexOf(getRole()) < 0) return null;
  const k = p && p.pick;
  return k && Array.isArray(k.specs) && k.specs.length ? k : null;
}
// 规格全名表：{ 行规格: 螺纹钢 HRB400E Φ18×9000 }，服务端取批按规格简写时按前缀对
function pickNamesOf(p) {
  const out = {};
  (p && p.rows || []).forEach(function (r) { if (r && r.spec) out[r.spec] = [r.cat || '', r.grade || '', r.spec].filter(Boolean).join(' '); });
  return out;
}
function rvCompat(rv0) {
  const rv = g06Fill(g01Fill(rv0));
  if (!rv || !Array.isArray(rv.specs)) return rv || null;
  return Object.assign({}, rv, { specs: rv.specs.map(function (x) {
    if (!x || x.wt !== undefined || typeof x.pw !== 'string') return x;
    const w = /([\d.]+)\s*吨/.exec(x.pw), c = /(\d+)\s*件/.exec(x.pw);
    return Object.assign({}, x, { wt: w ? w[1] : '', pcs: c ? c[1] : '' });
  }) });
}
// G08：送领导确认的时刻 → 'MM/DD HH:mm'（云端 Date 到手可能是 Date、ISO 串或 {$date}）
function lossAtText(at) {
  let t = at && typeof at === 'object' && at.$date !== undefined ? at.$date : at;
  const d = t ? new Date(t) : null;
  if (!d || isNaN(d.getTime())) return '';
  const p = function (n) { return n < 10 ? '0' + n : String(n); };
  return p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
// 问499 付款方式与应收：服务端 p.arPay（分）→ 页面文案（元 2 位千分位、万元 3 位）；没有就 null，整块不出
function arPayOf(a) {
  if (!a || (a.payTerm !== 'cash' && a.payTerm !== 'credit')) return null;
  const AP = require('../../utils/arpay.js'), credit = a.payTerm === 'credit';
  return { text: AP.payTermText(a.payTerm), credit: credit, src: credit ? (a.termsSource === 'archive' ? '档案' : (a.termsSource === 'first' ? '首次' : '')) : '',
    terms: credit ? (a.termsText || AP.termsText(a.terms)) : '', locked: !!a.locked,
    bal: AP.wan(Math.round((Number(a.balanceWan) || 0) * 1000000)), over: AP.wan(Math.round((Number(a.overdueWan) || 0) * 1000000)),
    interest: a.interestYuan == null ? '' : AP.yuan(Math.round(Number(a.interestYuan) * 100)) };
}
// 问597：审批页账本三格（服务端 p.custBook，分）→ 万元 3 位；没有就 null，整块不出。批后剩余＝可用（本单提交时已占）
function custBookOf(c) {
  if (!c || (c.book !== 'cash' && c.book !== 'credit')) return null;
  if (c.totalFen == null || c.availFen == null) return null;   // 隔离审查越3：非本单位、非两类领导只得在哪本账，没有三格就整块不出，不画假 0
  const AP = require('../../utils/arpay.js'), cr = c.book === 'credit';
  return { pt: cr ? '赊销' : '预付', t: cr ? '赊销账本' : '预付账本', k1: cr ? '额度' : '已打款', k2: cr ? '已占用＋应收' : '已占用', occ: !!c.occupied,
    v1: AP.wan(c.totalFen), v2: AP.wan(c.occFen), v3: AP.wan(c.availFen), neg: Number(c.availFen) < 0 };
}

Page({
  data: {
    // 改错三步（2026-09-20）：错的数旁边就有「改」，点了就地弹半屏
    fixOpen: false, fixField: '', fixLabel: '', fixIdx: -1, fixWas: '', fixVal: '', fixWhy: '',
    fixType: 'text', fixPh: '', fixNeedApprove: false, fixWhyRequired: false, fixBusy: false, fixErr: '',
    actConfirmOpen: false, actConfirmOpt: {}, actConfirmInput: '',
    chain: [], chainHint: '',   // ⑧ 单据流转链路

    g01SrcOpen: false, g01s: null, g01sShow: false,
    planCheck: null,   // 2026-10-31 问162-01
    pickOn: false, pickCan: false, pickChosen: '', pickNames: {},   // 2026-11-08 问774b：逐批取批块（服务端 plan.pick）
    pcBar: '',   // 2026-11-01 问385 G4：口径对照底部状态（approved／rejected／pending；pending 时底栏就是页底固定条，件内不重复出）
    apv: null, apvOpen: false, apvCur: null,   // 问088 L432
    showMore: false, dtAll: false, sfTag: null,      // 司机·运输详情折叠（§18.6 第 2 条）
    allLogs: false,        // 操作记录折叠（§18.6 第 5 条）：默认只露最近两条

    // 全局动效字段，由 app.js 的 Page 包装统一喂（utils/motion.js）：
    // gx/gy = 光斑跟手机倾斜的位移（L7）
    gx: 0, gy: 0,

    id: '', ready: false, error: '', o: null, scaleRemind: [], items: [], logs: [], logsShown: [],
    role: '', canApply: false, canApprove: false, pendingReq: null, locked: false,
    carOpen: false, carIdx: 0, carSheet: null,   // 2026-09-23 待办 3.3 D4
    inCars: [],   // 2026-09-23 待办 3.3 第二类：入库车
    sbOpen: false, sbRows: [], sbW: '0.000', sbAmt: '0.00', sbChg: false, sbBusy: false,   // 2026-09-23 待办 3.3：就地开销售结算单（sb 前缀：本页「回填结算价」已占 saleRows/saleBusy）
    settleNo: '', settle: null,   // 2026-09-23 待办 3.3 第四类
    csId: '', cs: null, csPri: null, csFix: false, csNoteable: false, csRejOpen: false, csRejWhy: '', csBusy: false,   // 2026-09-23 待办 3.3 第五类
    moreOpen: false, moreList: [], moreBtn: '', moreKey: '', moreWhy: '', moreErr: '', moreBusy: false,
    sfSeg: 'sales', sfType: '', sfTruck: '', sfTypes: SF_TYPES,   // 2026-10-05 甲-1 D08：退回补充两段（退闻喜库｜业务经理补资料），默认后者同定稿   // 2026-09-23 待办 3.3 D5
    hasSettled: false,
    // 已结算的单整单不给改明细（服务端 actApplyRequest 对 items 里任意一行 settled 就拒）。
    // 算在 js 里、不写进 wxml 条件表达式（规格第五节）；load 拿到单据才算得出，初值给 false。
    canFix: false, canFixItems: false,
    // 追加订正（封账单唯一的活路）：他填"实际应该是多少"，差额系统算
    // 放行盖章单：原因**预填**，他点确定就行；空的时候按钮点不动（不弹确认的全部依靠就是这道关）
    waiveWhy: WAIVE_WHY,
    corrState: 'none', corrCode: '', corrW: '',
    corrOpen: false, corrIdx: 0, corrWas: '', corrVal: '', corrWhy: '', corrDelta: '', corrErr: '', corrBusy: false,
    // 这张单有待审申请时，那一行原地显示「36.420 → 38.200 等领导批 · 撤回」：
    // pendFix 按字段（表头行），pendItems 按行号（货物明细行）。都由 loadReq 从服务端 fixes 摆出来。
    pendFix: {}, pendItems: [], hasPendItems: false,
    // 封账单两类改法（2026-09-18 用户拍板）：sealed=封账中；unsealed=领导批了解封、待修正；
    // editInfo=改过几次/最近谁改谁批/要不要重导，给看单的人一眼看到这单动过
    sealed: false, unsealed: false, editInfo: null,
    actualW: false,   // 走查 G16：盖章出库单传过之后明细里是实发吨数，表头跟着换
    // 实发和计划/上限/库存对不上：照实记录 + 醒目提示（2026-09-18「事前可以拦，事后只能记」）
    actualAlerts: [], alertAck: false, ackBusy: false,
    alertsShown: [], alertsMore: 0, alertOpen: false,
    // 状态条（封账 + 改过 N 次合成一条）与逐次对照（规格①4.2 / ③A 2.3）
    stateLine: '', editsOpen: false, edits: [], editsShown: [], editsMore: 0,
    // 销售结算回填（人工录入阶段；正式单据到手后改为一键导入，字段不变）
    // 逐规格回填（2026-08-30 改）：原来整单一个价，Φ12+Φ14 混装会被抹成同价。
    // saleRows 一行一个规格；单规格的单看起来跟以前一样，就一行。
    saleForm: { settleNo: '' }, saleRows: [], saleBusy: false,
    canSettleSale: false, canUploadWb: false,
    settleReady: false, canVerify: false,
    // 库房盖章出库单（库管在这一页也能传，见 onShow 的注释）
    wbOpen: false, wbRows: [], wbW: '0.000', wbNo: '', wbFile: '', wbBusy: false, wbTip: '',
    ocr: {}, ocrSt: '', ocrTitle: '', ocrThumb: '', ocrCnt: {},
    // 盖章单按车留口子（2026-09-02 用户定：「几车就留几个口子，才能形成闭环」）：
    // wbCars 每辆车一项 {truck, done}；wbTruck 是当前正在传哪辆。
    // 老的单口子写法一传就把入口关了，一单三车后两张永远传不上来。
    wbCars: [], wbTruck: '', wbMissText: '',
    // 车辆运输照片（按车：车头/车尾/卸货）与物流轨迹截图
    carCars: [], canCarMedia: false, carBusy: false, hasTracks: false,
    // 走查 P3：司机电话/证件号按岗位显示。fullPii = 库管/业务经理/运维（可拨号、可点「显示」看全号）
    fullPii: false, showId: false,
    badImg: {}             // 走查 W32：加载失败的图片（按地址记），换成「图片加载失败」占位
  },

  // 走查 W32：远程图片加载失败 → 显示占位；点占位重试一次
  onImgErr(e) {
    const src = e.currentTarget.dataset.src;
    if (!src || this.data.badImg[src]) return;
    this.setData({ badImg: Object.assign({}, this.data.badImg, { [src]: true }) });
  },
  retryImg(e) {
    const src = e.currentTarget.dataset.src;
    const m = Object.assign({}, this.data.badImg);
    delete m[src];
    this.setData({ badImg: m });
  },
  noop() {},

  // 走查 P3：拨号用原号；证件号默认打码，点「显示」切全号
  callDriver() {
    const p = this.data.o && this.data.o.driverPhone;
    if (p) wx.makePhoneCall({ phoneNumber: String(p).replace(/\s/g, ''), fail: () => {} });
  },
  // 2026-09-24 设计第六批 ②：操作记录的 note 服务端下发前已打码；可看全号的岗位点「显示」时带 showPii 再取一次原文换上，再点换回打码的
  toggleId() {
    const on = !this.data.showId;
    this.setData({ showId: on });
    if (!this.data.fullPii || !this.data.id || this.data.csId) return;
    if (!on) { if (this._maskedLogs) this.setData({ logs: this._maskedLogs, logsShown: this.data.allLogs ? this._maskedLogs : this._maskedLogs.slice(0, 2) }); return; }
    call('qOrderDoc', { id: this.data.id, showPii: true }).then(res => {
      const raw = ((res && res.order && res.order.logs) || []).map(l => l.note || '').reverse();
      this._maskedLogs = this.data.logs;
      const logs = (this.data.logs || []).map((x, i) => Object.assign({}, x, { note: raw[i] !== undefined ? raw[i] : x.note }));
      if (this.data.showId) this.setData({ logs: logs, logsShown: this.data.allLogs ? logs : logs.slice(0, 2) });
    }).catch(() => {});
  },

  toggleMore() { this.setData({ showMore: !this.data.showMore }); },
  onRemindAct(e) {   // 2026-10-16 G10：看测算＝滚到盈亏对照卡
    if (e && e.detail && e.detail.act === '看测算') { try { wx.pageScrollTo({ selector: '.g01', duration: 200 }); } catch (err) {} }
    if (e && e.detail && e.detail.act === '去原单') {   // 2026-10-19 G13：计划已出单据就跳到那张原单；还没出单（待审批）本页就是原单，回到顶部
      const os = (this.data.plan && this.data.plan.orders) || [], oid = os.length ? String(os[0] || '') : '';
      if (oid) { go('navigateTo', '/pages/detail/index?id=' + oid + '&from=detail', { what: '原单' }); return; }
      try { wx.pageScrollTo({ scrollTop: 0, duration: 200 }); } catch (err) {}
    }
  },
  openG01(e) {   // 问108-P 2：盈亏对照四格点开讲解半屏，只用服务端已给的 pl4／g01
    const rv = this.data.plan && this.data.plan.review; if (!rv) return;
    const s = FSHEET.g01Build(String(e.currentTarget.dataset.k || ''), rv.pl4, rv.g01); if (!s) return;
    this.setData({ g01s: s, g01sShow: true });
  },
  closeG01() { this.setData({ g01sShow: false }); },
  g01Src() { this.setData({ g01SrcOpen: !this.data.g01SrcOpen }); },   // 2026-10-15 G01：出处 › 展开「账面成本层，不是实物批次」
  toggleAll() { this.setData({ dtAll: !this.data.dtAll }); },

  // 展开/收起操作记录。logsShown 是**派生数据**，跟着 allLogs 和 logs 一起算，
  // 不在 wxml 里写切片表达式——wxml 里做数组运算，数据一变就得靠渲染器自己重算，
  // 而且 slice 这种写法在旧基础库上不保证可用
  toggleLogs() {
    var all = !this.data.allLogs;
    this.setData({ allLogs: all, logsShown: all ? this.data.logs : this.data.logs.slice(0, 2) });
  },

  // T3 提交成功：把系统那个灰底小方块换成本页玻璃上描出来的对勾。
  // 组件没挂上（旧版基础库、或页面还没渲染完）就退回 toast，不能因为动效丢了反馈。
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },

  // 2026-09-23 返修 B2：没挂焦点事件的输入框用这两个
  kbFocus(e) { kbd.focus(this); if (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.k) this.onOcrTap(e); },
  kbBlur() { kbd.blur(this); },
  onLoad(q) {
    // 2026-09-24 C2 批门槛 1（地图 R9 第四种允许的 reLaunch，施工单 detail 行「空栈深链」）：直接从外面打开详情（栈里只有它自己），
    // 没法 navigateBack——把要看的这一单记成本机意图，reLaunch 回启动页，由它落本岗父列表再开详情，重建 [父列表, 详情]
    try {
      const IT = require('../../utils/intent.js'), b = IT.fromQuery(q || {});
      const ps = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
      if (b && ps.length === 1) {
        IT.make({ bizType: b.bizType, bizId: b.bizId, from: String((q && q.from) || 'deeplink') });
        this._rebuilding = true;
        go('reLaunch', '/pages/welcome/index', { what: '这一单', hard: true });
        return;
      }
    } catch (e) { this._rebuilding = false; }
    this._reqId = String((q && q.req) || '');   // 2026-10-04 乙组 E10：审批申请（?req=）只核权落父页，不在详情里展开
    this.setData({ id: q.id || '', planId: q.plan || '', settleNo: q.settle ? decodeURIComponent(q.settle) : '', csId: q.cs || '' });   // 第五类：?cs=客户存货业务   // 2026-09-23 第四类：也认 ?settle=结算单号   // 2026-09-23 待办 3.3（规格-统一详情页模板 §六-1，审核定）：也认 ?plan=，一笔业务一页走到底
    // 2026-09-23 待办 3.3（审核定 A）：客户只看「计划版」——只走 qPlanDoc，绝不调 qOrderDoc、不跳出库单（服务端对客户照旧拒）
    // 2026-10-04 V2 01/06（逐页规格 01 §3.3）：列表卡上批准/驳回带 ?act=approve|reject 进来，数据就绪后弹一次对应确认层；未知值当「看详情」
    this._act = (q.act === 'approve' || q.act === 'reject') ? q.act : '';
    this._fromAct = !!this._act;
    this._guest = getRole() === 'guest';
    if (this._guest && !q.plan) this.setData({ id: '' });
    this._guestOrder = this._guest && !q.plan && !!q.id;   // 2026-09-27 审核 5ha：客户带 ?id= 开出库单＝无权，不是过期
    // 键盘弹起时藏起底部固定按钮条，免得盖住单价、提货单号、吨数这些输入框（设计 09-17 K6）
    kbd.attach(this);   // 2026-09-23 返修 B2：原来只挂高度事件一路，有的机型不来；现在高度事件 + 输入框焦点两路
  },
  onHide() { live.stop(this._live); this._live = null; },
  onUnload() { live.stop(this._live); this._live = null; kbd.detach(this); },
  onShow() {
    if (this._rebuilding) return;   // 2026-09-24 C2：空栈深链正回启动页重建，本页不取数
    // 2026-09-23 待办 C1：从提计划页办完回来（填报价再报 / 改了重提）——对勾在这页描，下面 load 就地刷新成新状态
    try { const g = getApp().globalData; if (g && g.docOk) { const tx = g.docOk; g.docOk = ''; this.okSign(tx); } } catch (e) {}
    const role = getRole();
    this.setData({
      role: role,
      canApply: false,  // 2026-09-24 C10 10-4：不再按岗位先给——单据取回来后按 qOrderDoc 回的 acts（权限表）定
      // 回填结算价是销售侧的活，服务端只放业务经理。原来跟「申请改单」共用 canApply，
      // 库管和物采填完点提交才被拒——两件权限完全不同的事挤在一个开关上（2026-08-30 巡检）。
      canSettleSale: isSales(role),
      // 库管在这里也能传库房盖章出库单。planexport 那个入口是顺着计划走的，
      // 而出库清单批量导入建的单没有计划、进不了那一页，只能从单据这里传。
      canUploadWb: isKeeper(role),
      // 核实到货是库管的实物活（服务端 verifyOrder 同口径）
      canVerify: isKeeper(role),
      // 车辆照片、物流轨迹：出库归库管/业务经理，入库归库管/物采（马超 2026-09-13）；
      // 这里是初值，取到单据后在 load() 里按 mode 重算
      canCarMedia: isKeeper(role) || isSales(role),
      canApprove: role === 'boss' || role === 'admin'                        // 领导或运维审批
    });
    // 2026-09-24 C2 批门槛 1（路由表 §一-⑥ C）：没带单号的，看本机有没有一次性意图（通知 / 深链进来记的）；过期的出「这次定位已失效」，不许静默回第一个页签
    // 2026-09-27 审核 5ha（规格 §七）：客户带 ?id= 落「这一单你看不到」，父页「我的计划」，不调 qOrderDoc
    if (this._guestOrder) { this.setData({ ready: true, denied: true, expired: false, deniedParent: '/pages/myplan/index', error: '' }); return; }
    if (!this._reqId && !(this.data.id || this.data.planId || this.data.settleNo || this.data.csId)) {
      const IT = require('../../utils/intent.js'), it = IT.take();
      if (it) this._fromIntent(it);
      else if (IT.lastExpired()) { this.setData({ ready: true, expired: true, error: '' }); return; }
    }
    if (this._reqId) { this._gate(() => { if (this._parent === '/pages/approve/index') require('../../utils/todolocate.js').dropLocate('approve', [{ code: 'req:' + this._reqId }], 1); backToParent('request', { parent: this._parent }); }); return; }   // 2026-10-05 wr1：落审批页时定位到那一条申请   // 2026-10-04 乙组 E10：能看落父页，不能看出无权块
    // 2026-09-23 待办 3.3：?plan= 也要在这里取（原来只认 id，真机从列表卡进来会落到「缺少单据标识」——演练直调 load() 没踩到）
    if (this.data.id || this.data.planId || this.data.settleNo || this.data.csId) {
      // 2026-09-24 C2 批门槛 1：先核身份、再问 resolveBiz 能不能看，过了才取单据——无权时一次都不调详情接口、一帧业务内容都不出
      this._gate(() => {
        // 2026-10-16 R14：已有内容且 15 秒内刚成功读过就不重拉（load 本来不清屏，这里只省一次请求）
        if (!(this.data.ready && (this.data.o || this.data.plan || this.data.settle || this.data.cs) && live.fresh(this))) { this.load(); if (this.data.id) this.loadReq(); }
        // 别的手机传了盖章单/确认/开了结算，这页自己重取，不用退出再进（2026-09-09 第 21 条）
        live.stop(this._live);
        this._live = live.start(() => { if (this.data.id || this.data.planId || this.data.settleNo || this.data.csId) { this.load(); if (this.data.id) this.loadReq(); } });
      });
    }
    // 没 id 时 ready 停在 false、error 又是空，两个 wx:if 都不成立 = 整页白板
    else this.setData({ ready: true, expired: true, error: '' });   // 2026-09-27 T7（61 §五-3）：没单号也没意图，出「这次定位已失效」那一块
  },
  // ── 2026-09-24 C2 批门槛 1：进详情前核权 ──
  _bizOf() {
    const d = this.data;
    if (this._reqId && !(d.id || d.planId || d.settleNo || d.csId)) return { bizType: 'request', bizId: this._reqId };
    return d.csId ? { bizType: 'cs', bizId: d.csId } : d.planId ? { bizType: 'plan', bizId: d.planId } : d.settleNo ? { bizType: 'settle', bizId: d.settleNo } : { bizType: 'order', bizId: d.id };
  },
  // 2026-10-05 E14 返修 C1：这一单（计划 / 出库单 / 结算单 / 客户存货）取回来、摆上屏之后调；不是从通知点进来的什么都不做
  _ackNotice() {
    const d = this.data, k = [];
    if (d.id) k.push('order|' + d.id);
    if (d.planId) k.push('plan|' + d.planId);
    if (d.settleNo) k.push('settle|' + d.settleNo);
    if (d.csId) k.push('cs|' + d.csId);
    if (this._askedKey) k.push(this._askedKey);
    NOTE.ack(k);
  },
  goNear() { const t = this.data.plan && this.data.plan.nearTag; if (t && t.id) go('navigateTo', '/pages/detail/index?plan=' + t.id + '&from=detail', { what: '相近那一张计划' }); },   // 2026-09-27 64
  _fromIntent(it) {
    if (it.bizType === 'request') { this._reqId = it.bizId; this.setData({ expired: false }); return; }   // 2026-10-04 乙组 E10
    const m = { order: 'id', plan: 'planId', cs: 'csId', settle: 'settleNo' }[it.bizType];
    if (m) this.setData({ [m]: it.bizId, expired: false });
  },
  _gate(fn) {
    if (this._gatePassed) { fn(); return; }
    const biz = this._bizOf();
    this._askedKey = biz.bizType + '|' + biz.bizId;   // 2026-10-05 E14 返修 C1：改了重提落到当前那张时，原单号也认作通知那一项
    const ask = () => call('resolveBiz', biz).then(r => {
      if (r && r.ok) {
        this._gatePassed = true; this._parent = (r && r.parent) || '';   // 2026-09-27 T7：取单据时才发现无权，也按这一类的父列表走
        if (biz.bizType === 'cs' && r.currentId && r.currentId !== biz.bizId) this.setData({ csId: r.currentId });   // 改了重提：落到当前那张
        fn();
      } else this.setData({ ready: true, denied: true, deniedParent: (r && r.parent) || '' });
    }, () => this.setData({ ready: true, netFail: true }));   // 2026-09-24 审核定：问不到不放行——出「网络不通」+ 重试（不取单据）
    if (peekMe()) ask();
    // 2026-09-27 T7（61 §五-5）：me 回不来人（解绑 / 身份没了）→ 清本机意图、reLaunch 启动页按新身份重走，不出无权块
    else call('me').then(d => { if (d && d.user) ask(); else { require('../../utils/intent.js').clearAll(); go('reLaunch', '/pages/welcome/index', { what: '登录页', hard: true }); } }, () => this.setData({ ready: true, netFail: true }));
  },
  retryGate() { this.setData({ netFail: false, ready: false }); this.onShow(); },
  // 「这一单你看不到」「这次定位已失效」里的「去所属列表」
  // 2026-09-27 T7（61 §五-2）：走 go.js backToParent——不再 navigateTo 压在无权页上（返回又回无权页那一圈）
  goParent() { backToParent(this._bizOf().bizType, { parent: this.data.deniedParent || '' }); },
  // 2026-09-27 T7（61 §五-4）：取单据失败分三路——断网出「网络不通」+ 重试；「无权限或不存在」出无权块；其余照原句。已在屏上的（30 秒刷新）一律不动屏
  _loadFail(err, legacy) {
    console.error(err);
    const d = this.data;
    if (d.o || d.plan || d.settle || d.cs) return;
    const msg = String((err && (err.errMsg || err.message)) || err);
    if (err && err.kind === 'net') { this.setData({ ready: true, netFail: true, error: '' }); return; }
    if (msg.indexOf('无权限或不存在') >= 0) { live.stop(this._live); this._live = null; this.setData({ ready: true, denied: true, deniedParent: this._parent || '', error: '' }); return; }
    this.setData({ ready: true, error: legacy === undefined ? msg : legacy });
  },
  retryIntent() {
    const x = require('../../utils/intent.js').lastExpired();
    if (!x) { this.goParent(); return; }
    this._fromIntent(x); this.setData({ expired: false, ready: false });
    this.onShow();
  },

  // ---------- 库房盖章出库单（库管，单据这一页的入口）----------
  // 跟「计划单待导出」页那个入口是同一个后端动作，只是这里对着单据来，
  // 所以批量导入建的、没有计划的单也能传。识别只做预填，每个数都能改。

  buildWbRows(items) {
    const seen = {}, out = [];
    (items || []).forEach(function (it) {
      const sp = String(it.spec || '');
      if (!sp) return;
      if (seen[sp] !== undefined) {
        out[seen[sp]].planW += Number(it.weight || 0);
        out[seen[sp]].wText = out[seen[sp]].planW.toFixed(3);
        return;
      }
      seen[sp] = out.length;
      out.push({
        spec: sp, disp: specShort(sp),
        planW: Number(it.weight || 0), wText: Number(it.weight || 0).toFixed(3),
        pcText: '', chg: false
      });
    });
    return out;
  },

  // 点某辆车的口子：把 wbTruck 设上再展开，提交时带过去
  pickWbCar(e) {
    const t = String(e.currentTarget.dataset.truck || '');
    this.setData({ wbTruck: t });
    this.openWb();
  },

  toggleWb() {
    if (this.data.wbOpen) { this.setData({ wbOpen: false }); return; }
    const cars = this.data.wbCars || [];
    const left = cars.filter(function (c) { return !c.done; });
    // 多车单必须先说清楚这张是哪辆车的，否则第二张会盖掉第一张
    if (left.length > 6) {
      // 走查 E11：操作菜单最多 6 项，超过就没反应。本页没有选车弹层，改为提示点上面各车那一行（pickWbCar）
      wx.showToast({ title: '车辆较多，请点对应车牌那一行上传', icon: 'none', duration: 2500 });
      return;
    }
    if (left.length > 1) {
      wx.showActionSheet({
        itemList: left.map(function (c) { return c.truck; }),
        success: r => { this.setData({ wbTruck: left[r.tapIndex].truck }); this.openWb(); }
      });
      return;
    }
    this.setData({ wbTruck: left.length ? left[0].truck : (cars[0] ? cars[0].truck : '') });
    this.openWb();
  },

  openWb() {
    // 明细在 this._items（load 里存的原始 items）。
    // 2026-08-31 用户传出库单发现：原来这里取的是 o.items —— 而 o 是页面自己拼的
    // 展示对象，压根没有 items 这个字段，_items 当时也从没被赋过值。
    // 于是三个取值全是 undefined，规格行永远是空的：识别填不进去、手工也没得填。
    // 多车单：这张盖章单只管它那辆车拉的规格。行上有车牌就按车牌筛；
    // 一行都没有（老单只在单头写「等 N 车」）才退回整单——
    // 不筛的话库管得给别的车拉的规格也填个数，服务端按规格跨车累加，吨数就翻倍了。
    let items = this._items || [];
    const cars = this.data.wbCars || [];
    const mine = String(this.data.wbTruck || '');
    if (cars.length > 1 && mine) {
      const own = items.filter(function (it) { return it && String(it.truck || '') === mine; });
      if (own.length) items = own;
    }
    const rows = this.buildWbRows(items);
    this.setData({ wbOpen: true, wbRows: rows, wbNo: '', wbFile: '', wbTip: '', wbBusy: false, ocr: {}, ocrSt: '', ocrCnt: {}, ocrThumb: '' });
    this.sumWb();
  },

  sumWb() {
    const w = (this.data.wbRows || []).reduce(function (a, r) { return a + (Number(r.wText) || 0); }, 0);
    this.setData({ wbW: w.toFixed(3) });
  },

  onWbW(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    const i = Number(e.currentTarget.dataset.i);
    const rows = this.data.wbRows.slice();
    if (!rows[i]) return;
    rows[i].wText = e.detail.value;
    rows[i].chg = Math.abs((Number(e.detail.value) || 0) - Number(rows[i].planW || 0)) > 0.0005;
    this.setData({ wbRows: rows }, () => this._ocrWbEdit('rows.' + i + '.weight', e.detail.value));
    this.sumWb();
  },

  onWbPc(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    const i = Number(e.currentTarget.dataset.i);
    const rows = this.data.wbRows.slice();
    if (!rows[i]) return;
    rows[i].pcText = e.detail.value;
    this.setData({ wbRows: rows });
  },

  onWbNo(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    this.setData({ wbNo: e.detail.value }, () => this._ocrWbEdit('billNo', e.detail.value));
  },

  // 把「这单几辆车、哪辆传了哪辆没传」摊平给 wxml，一辆车一个口子
  buildWbCars(d) {
    const trucks = (d && d.wbTrucks) || [];
    const bills = (d && d.wbBills) || [];
    const miss = (d && d.wbMissing) || [];
    const got = {};
    bills.forEach(function (b) { if (b && b.truck) got[b.truck] = b; });
    // 「传没传」只认服务端的 wbMissing 这一份口径，别在前端另算一遍。
    // 老单单头写「晋M05377D 等 2 车」时，那份盖章单的 truck 存的是整串，
    // 按字符串硬比会比不上，页面就会把已经传过的那辆显示成没传（2026-09-02 自查抓到）。
    const missSet = {};
    miss.forEach(function (t) { missSet[t] = 1; });
    const cars = trucks.map(function (t) {
      const b = got[t];
      // files：这辆车的盖章单/车头/车尾照片（闻喜库或库管传的），详情页直接摆出来给后面的人看。
      // 以前只写「已传 · 谁」不出图，业务经理、领导在流水里点进来一张都看不到（2026-09-09 第 3/24 条）。
      // 2026-09-23 待办 3.3 D4：块头「车牌 · 本车 x 吨」——按行上的车牌把吨数归到这辆车（行上没写车牌的单车单就是整单）
      const mine = (d.items || []).filter(function (it) { return trucks.length <= 1 || String(it.truck || '').indexOf(t) >= 0; });
      const w = mine.reduce(function (s, it) { return s + Number(it.weight || 0); }, 0);
      // 司机：行上记的这辆车的司机（多车单），没有就用单头的（服务端 5740 行同口径）
      const drv = (mine.filter(function (it) { return it && it.driver; })[0] || {}).driver || (trucks.length <= 1 ? (d.driver || '') : '');
      return { truck: t, done: !missSet[t], billNo: (b && b.billNo) || '', by: (b && b.by) || '', w: w > 0 ? w.toFixed(3) : '',
               driver: String(drv || ''),
               rows: mine.map(function (it) { return { spec: it.spec || '', w: Number(it.weight || 0).toFixed(3) }; }),
               files: (b && Array.isArray(b.files)) ? b.files.filter(Boolean) : [] };
    });
    return { cars: cars,
             missText: miss.length ? ('还差 ' + miss.join('、') + ' 这 ' + miss.length + ' 辆车') : '' };
  },

  scanWb(src) {
    // 2026-09-20：守卫原来写在 chooseMedia 的 success 回调里 —— 那时选图窗都还没弹，
    // **双击就起两条 OCR**（两次上传、两次识别，后一条把前一条的结果盖掉）。守卫要在入口。
    if (this.data.wbBusy) return;
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sizeType: ['original', 'compressed'],
      sourceType: src === 'album' ? ['album'] : (src === 'camera' ? ['camera'] : ['camera', 'album']),
      success: res => {
        const f = res.tempFiles[0];
        this.setData({ wbBusy: true, wbTip: '', ocrSt: 'run', ocrTitle: '识别中', ocrThumb: f.tempFilePath });
        wx.showLoading({ title: '上传中', mask: true });
        AI.upPath('outbill/', 'jpg').then(cp => wx.cloud.uploadFile({ cloudPath: cp, filePath: f.tempFilePath }))
          .then(r => {
            this.setData({ wbFile: r.fileID });
            wx.showLoading({ title: '识别中', mask: true });
            return wx.cloud.callFunction({ name: 'settle', data: { action: 'ocrOutBill', fileID: r.fileID } });
          })
          .then(r => {
            wx.hideLoading();
            this.setData({ wbBusy: false });
            const rr = (r && r.result) || {};
            if (!rr.ok) { this.setData({ wbTip: rr.msg || '', ocrSt: 'fail', ocrTitle: '没认出来' }); return; }
            const prev = OW.snap(this.data);
            this.fillWbFromOcr(rr.bill || {});
            this._ocrWb(rr.bill || {}, prev);
            // AI 校对：后台用大模型再认一遍，有分歧才弹确认层（采纳由人点）
            const bb = rr.bill || {};
            const rule = { billNo: bb.billNo || '', shipDate: bb.shipDate || '', truck: bb.truck || '',
              rows: (bb.rows || []).map(x => ({ spec: x.spec, pieces: x.pieces, weight: x.weight })), total: bb.total };
            this._aiRule = rule;
            AI.shadow('outBill', this.data.wbFile, rule, () => {
              if (this.data.o && this.data.o.saleSettled) return;
              this.setData({ cfShow: true, cfFields: AI.shadowFields('outBill', rule), cfFile: this.data.wbFile });
            });
          })
          .catch(err => {
            wx.hideLoading();
            console.error(err);   // 走查 L22：原始错误只打日志
            this.setData({ wbBusy: false, ocrSt: 'fail', ocrTitle: '没认出来',
              wbTip: '识别服务暂不可用' });
          });
      },
      fail: () => {}
    });
  },

  // ---- 问044 拍照识别（出库单）：入口与标记。识别逻辑（ocrOutBill）不动 ----
  onWbPick(e) { this.scanWb(e.detail && e.detail.src); },
  ocrRetake() { this.scanWb('camera'); },
  ocrManual() { this.setData({ ocrSt: '' }); },
  ocrPreview(e) { wx.previewImage({ current: e.detail.src, urls: [e.detail.src] }); },
  // 识别回填后：打标，重拍时人已改的格还回去
  _ocrWb(b, prev) {
    const d = this.data;
    const r = OW.build(b, (d.o && d.o.saleSettled) ? [] : d.wbRows, d.ocr, prev, OPTS);
    const c = r.cnt, got = c.ai + c.low + c.edit;
    const patch = Object.assign({ ocr: r.ocr, ocrCnt: c }, r.back);
    if (!got && !r.names.length) { patch.ocrSt = 'fail'; patch.ocrTitle = '没认出来'; }
    else if (!got || c.miss > got) { patch.ocrSt = 'fail'; patch.ocrTitle = '只认出' + r.names.join('、'); }
    else { patch.ocrSt = 'done'; patch.ocrTitle = '已回填'; }
    this.setData(patch, () => { if (r.back.wbRows) this.sumWb(); });
  },
  _ocrWbEdit(path, val) {
    const o = this.data.ocr;
    if (!o || !o[OM.fk(path)]) return;
    const ocr = OM.edit(o, path, val);
    this.setData({ ocr, ocrCnt: OM.counts(ocr) });
  },
  onOcrTap(e) {
    const path = OW.pathOf(e && e.currentTarget && e.currentTarget.dataset);
    const o = this.data.ocr;
    if (!path || !o || !o[OM.fk(path)]) return;
    const ocr = OM.tap(o, path);
    if (ocr !== o) this.setData({ ocr, ocrCnt: OM.counts(ocr) });
  },

  // AI 校对确认层：采纳的值写回识别结果，再按原来的逻辑填表（人还要在表里核一遍才会上传）
  onCfConfirm(e) {
    const v = (e.detail && e.detail.values) || {};
    this._aiAdopted = (e.detail && e.detail.adopted) || [];
    this.setData({ cfShow: false });
    if (this._aiRule && this._aiAdopted.length) this.fillWbFromOcr(AI.applyValues(this._aiRule, v));
  },
  onCfClose() { this.setData({ cfShow: false }); },

  fillWbFromOcr(b) {
    this._wbOcr = (b.rows || []).slice();
    // 已结算单只补存凭证：识别结果不许覆盖已定案的吨数，只认单号
    if (this.data.o && this.data.o.saleSettled) {
      const dz = {};   // 2026-09-23 待办 1.16 D43：原来这里给一句「本单已结算…只存凭证」说明，删；行为（不覆盖已定案吨数）不变
      if (b.billNo) dz.wbNo = b.billNo;
      this.setData(dz);
      return;
    }
    // 同规格识别出好几行要累加，不能后一行盖掉前一行（钢材分捆开行是常态）
    const hit = {};
    (b.rows || []).forEach(function (r) {
      const k = String(r.spec || '');
      if (!k) return;
      if (hit[k]) {
        hit[k].weight = Number((hit[k].weight + Number(r.weight || 0)).toFixed(3));
        hit[k].pieces = (hit[k].pieces || 0) + (Number(r.pieces) || 0);
      } else {
        hit[k] = { spec: k, weight: Number(r.weight || 0), pieces: Number(r.pieces) || 0 };
      }
    });
    const rows = this.data.wbRows.slice();
    let matched = 0;
    rows.forEach(function (x) {
      const r = hit[x.spec];
      if (!r) return;
      matched++;
      x.wText = Number(r.weight || 0).toFixed(3);
      x.pcText = r.pieces > 0 ? String(r.pieces) : '';
      x.chg = Math.abs(Number(r.weight || 0) - Number(x.planW || 0)) > 0.0005;
    });
    const d = { wbRows: rows };
    if (b.billNo) d.wbNo = b.billNo;
    if (b.sumOk === false) {
      d.wbTip = '单上合计 ' + b.total + ' 吨，明细加起来是 ' + b.sum + ' 吨，对不上。照纸核一遍再传。';
    } else if (b.noTotal) {
      d.wbTip = '这张单上没找到合计行，系统没法自己核对。请照纸把每行吨数加一遍，确认是 ' + b.sum + ' 吨。';
    } else if (!matched) {
      d.wbTip = '认出来的规格跟这张单对不上，请照纸手工填。';
    } else if (matched < rows.length) {
      d.wbTip = '只认出 ' + matched + ' 行，剩下的手工填。';
    } else { d.wbTip = ''; }
    this.setData(d);
    this.sumWb();
  },

  doUploadWb() {
    if (this.data.wbBusy) return;
    const rows = [], bad = [];
    (this.data.wbRows || []).forEach(function (x) {
      const w = Number(x.wText);
      if (!(w > 0)) { bad.push(x.disp); return; }
      rows.push({ spec: x.spec, weight: w, pieces: Number(x.pcText) || 0 });
    });
    if (bad.length) { wx.showToast({ title: bad[0] + ' 未填吨数', icon: 'none' }); return; }
    if (!this.data.wbFile) { wx.showToast({ title: '先把盖章的出库单拍上来', icon: 'none' }); return; }
    const settled = !!(this.data.o && this.data.o.saleSettled);
    // 走查 E15：正文压到 40 字内
    modal({
      title: settled ? '补存库房出库单' : '上传库房出库单',
      content: settled
        ? '本单已开销售结算单，吨数不变，仅作凭证存档。'
        : '实发合计 ' + this.data.wbW + ' 吨，将按此订正本单库存、成本和毛利。',
      confirmText: settled ? '确认存档' : '核对无误',
      success: m => {
        if (!m.confirm) return;
        this.setData({ wbBusy: true });
        wx.showLoading({ title: '上传中', mask: true });
        submitFlow('uploadWarehouseBill', {
          id: this.data.id, files: [this.data.wbFile], billNo: this.data.wbNo,
          truck: this.data.wbTruck || '',
          ocr: this._wbOcr || [], rows: rows
        }).then(r => {
          // 人最终确认的值 → 规则 / AI 两边的识别准确率各记一笔
          if (this._aiRule) AI.confirmDoc('outBill', this.data.wbFile, Object.assign({}, this._aiRule, { billNo: this.data.wbNo, rows: rows }), this._aiAdopted, OM.unconfirmed(this.data.ocr));
          wx.hideLoading();
          this.setData({ wbBusy: false, wbOpen: false, ocr: {}, ocrSt: '', ocrCnt: {}, ocrThumb: '' });
          dropCache();
          const fix = (r && r.wFix) || [];
          const miss = (r && r.missing) || [];
          const tail = miss.length
            ? '还差 ' + miss.join('、') + ' 这 ' + miss.length + ' 辆车的库房出库单，传齐了才能开销售结算单。'
            : '这张单的库房出库单已经齐了。';
          modal({ title: (r && r.archiveOnly) ? '已存档' : '已上传', showCancel: false,
            content: (r && r.partial)
              ? (r.truck ? r.truck + ' 的' : '') + '库房出库单已存档。多车单不按单张改吨数。' + tail
              : ((r && r.archiveOnly)
                  ? '库房出库单已存档，吨数未动。' + tail
                  : '实发 ' + (r && r.totalWeight) + ' 吨已核定。'
                       + (fix.length ? '订正：' + fix.join('、') + '。' : '') + tail) });
          this.load();
        }).catch(err => {
          wx.hideLoading();
          this.setData({ wbBusy: false });
          alert('上传失败', err);
        });
      }
    });
  },

  // 这张单有没有正在等审批的申请
  loadReq() {
    call('qPendingReq', { id: this.data.id })
      .then(res => {
        const r = res && res.pendingReq;
        this.setData({
          pendingReq: r ? {
            _id: r._id || '', rev: r.rev,   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
            typeText: { void: '作废', unsettle: '撤销结算', unseal: '解封', correct: '追加订正' }[r.type] || '修改',
            byName: (r.byName || '') + (r.onBehalfOf ? '（代' + r.onBehalfOf + '）' : ''),
            reason: r.reason || '',
            mine: r.mine === true,
            // 2026-09-23 待办 C1（规格-C1 §四）：按服务端给的 acts 出「批准修改 / 驳回」；改前改后只给能批的人
            canReview: (r.acts || []).indexOf('reviewRequest') >= 0, diffs: r.diffs || [], code: r.code || '', isVoid: r.type === 'void'
          } : null
        });
        // 按字段摆开，wxml 才能把「改成什么」显示在那一行上（服务端 qPendingReq 的 fixes）
        const pf = {}, pi = [];
        ((r && r.fixes) || []).forEach(function (x) {
          if (!x || !x.field) return;
          if (x.idx === undefined) { pf[x.field] = { from: x.from, to: x.to }; return; }
          pi[x.idx] = pi[x.idx] || {};
          pi[x.idx][x.field === 'pieces' ? 'p' : 'w'] = { from: x.from, to: x.to };
        });
        this.setData({ pendFix: pf, pendItems: pi, hasPendItems: pi.length > 0 });
        this._recalcFix();
        this._actFireReq();
      })
      .catch(() => this.setData({ pendingReq: null, pendFix: {}, pendItems: [], hasPendItems: false }));
  },

  // 2026-09-23 待办 C1：改单申请就地批（审批页同一个函数），办完留在本页重取单据和申请
  _reqHost() { return PA.hostOf(this, () => this._afterAct(() => { this.load(); this.loadReq(); })); },
  // 2026-10-04 V2 01/06：带 act 进来办完的，navigateBack 回列表（不重建）；退不回去再就地重取
  _afterAct(reload) {
    if (!this._fromAct) { reload(); return; }
    this._fromAct = false;
    wx.navigateBack({ fail: reload });
  },
  // 只弹一次：_act 取出即清；批准要 planPri 是 approve 且没缺项，驳回要 planSub 是 reject（库存不够时主钮是「退回改吨数」，不弹批准）
  _actFirePlan(p) {
    const act = this._act; if (!act) return; this._act = '';
    const d = this.data, rv = (p && p.review) || {};
    if (act === 'approve' && d.planPri && d.planPri.key === 'approve' && !(rv.badN > 0)) this._planDo('approve');
    else if (act === 'reject' && d.planSub && d.planSub.key === 'reject') this._planDo('reject');
  },
  _actFireReq() {
    const act = this._act; if (!act) return; this._act = '';
    const r = this.data.pendingReq; if (!r || !r.canReview) return;
    if (act === 'approve') this.passPendReq(); else this.denyPendReq();
  },
  passPendReq() { const r = this.data.pendingReq; if (r) RA.approveReq(r, this._reqHost()); },
  denyPendReq() { const r = this.data.pendingReq; if (r) RA.denyReq(r, this._reqHost()); },

  // 「改」这颗字该不该出现，只有一个地方算（load 和 loadReq 是两条异步，谁后回来都要重算一次）。
  // 有待审申请时**一行都不给改**：服务端一张单同时只收一条申请（actApplyRequest 的 dup 判），
  // 给了就是点了必被拒。原来是点下去弹「已有待审批申请」把他拦回来——那是"点了才被拒"，
  // 现在改成那一行自己说「等领导批 · 撤回」（规格第三节、官方 2.3 有路可退）。
  _recalcFix() {
    const d = this.data;
    const base = d.canApply === true && !d.pendingReq;
    // 订正那一支说什么，三种态互斥（审核 2026-09-20）：
    //   none    还没订正过 → 给「这个数不对 · 追加订正」
    //   pending 提了还没批 → 给「撤回这笔订正」（和 myplan 那颗撤回同一个词）
    //   done    已经批了   → 给「撤销这笔订正」，撤了才能重新订正
    // **一条都不许是死路**：这一支整晚就为了把「要动得找运维」变成活路。
    const pr = d.pendingReq;
    const corrState = (pr && pr.typeText === '追加订正') ? 'pending'
                    : (d.corrCode ? 'done' : 'none');
    this.setData({ canFix: base, canFixItems: base && !d.hasSettled, corrState: corrState });
  },

  // 撤销已经生效的那一笔订正：走审批（和订正本身同一条链），批了这张单回到「可订正」
  askUncorrect() {
    modal({
      title: '撤销这笔订正',
      content: '撤销订正单 ' + this.data.corrCode + '（' + this.data.corrW + ' 吨）。'
        + '撤销要领导批准；批了之后这张单可以重新订正。',
      confirmText: '提交给领导',
      success: m => {
        if (!m.confirm) return;
        wx.showLoading({ title: '提交中', mask: true });
        submitFlow('applyRequest', { orderId: this.data.id, type: 'uncorrect', reason: '订正填错了，撤销重来' })
          .then(() => { wx.hideLoading(); this.okSign('已提交' + (this.data.code ? '　' + this.data.code : '') + '，等领导批'); this.loadReq(); this.load(); })
          .catch(err => { wx.hideLoading(); alert('没能提交', err); });
      }
    });
  },

  load() {
    // 2026-09-23 待办 3.3（规格-统一详情页模板 §六-1，审核定）：?plan= 进来——计划只生成了一张出库单就直接看那张单（进度接着走）；还没出单、或拆成多张的看计划这一版
    if (this.data.csId) { this.loadCust(); return; }   // 2026-09-23 第五类：客户存货这一版（客户也能看，服务端白名单）
    if (this._guest) { if (this.data.planId) this.loadPlan(); return; }   // 2026-09-23 审核定 A：客户绝不调 qOrderDoc
    if (this.data.settleNo && !this.data.id) { this.loadSettle(); return; }   // 2026-09-23 第四类：结算单这一版
    if (this.data.planId && !this.data.id) { this.loadPlan(); return; }
    call('qOrderDoc', { id: this.data.id })
      .then(res => {
        live.ok(this);   // 2026-10-16 R14：记「上次成功读到」，onShow 15 秒内不重拉
        const d = res.order;
        const m = MODE[d.mode] || MODE.in;

        const o = {
          code: d.code || '',
          mode: d.mode,
          modeText: m.text,
          partyLabel: m.party,
          // 入库那张纸是建龙开的发货单，出库是我方的提货通知单——同一个字段两种叫法（规格③B）
          ticketLabel: m.ticketLabel,
          dateLabel: m.dateLabel,
          timeLabel: m.timeLabel,
          truck: d.truck || '—',
          ticketNo: d.ticketNo || '',
          // 计划生成的单 ticketNo 恒空，「提货单出了没」要看库管导出时置的 exported（2026-09-09 第 26 条）
          exported: d.exported === true,
          exportYmd: (function () { try { const t = d.exportTime ? new Date(d.exportTime) : null; return (t && !isNaN(t.getTime())) ? new Date(t.getTime() + 8 * 3600000).toISOString().slice(0, 10) : ''; } catch (e) { return ''; } })(),
          driver: d.driver || '',
          driverPhone: d.driverPhone || '',
          driverIdNo: d.driverIdNo || '',
          // 走查 P3：展示用的电话、证件号（原值只用于拨号和「显示」）
          phoneShow: ['keeper', 'sales', 'admin'].indexOf(getRole()) >= 0 ? groupPhone(d.driverPhone) : maskPhone(d.driverPhone),
          idMask: maskId(d.driverIdNo),
          party: d.party || '',
          grade: d.grade || '',
          date: d.date || '',
          opTime: d.opTime || '',
          remark: d.remark || '',
          weight: Number(d.totalWeight || 0).toFixed(3),
          pieces: d.totalPieces || 0,
          noPcs: (d.items || []).length > 0 && (d.items || []).every(i => isCoil(i.spec)),   // 问139：整单只有盘螺，件数不渲染
          photos: d.photos || [],
          operator: d.operatorLabel || d.operator || '未填写',   // 2026-09-23 待办 1.10（D13）：经办「单位 · 姓名」/ 客户「公司 · 姓名」
          createTime: stamp(d.createTime),
          voided: d.voided === true,
          fromSettle: d.source === 'settle',
          channel: d.channel || '',
          channelText: d.channel === 'internal' ? '对内保供' : (d.channel === 'external' ? '对外销售' : ''),
          payText: d.mode === 'in' ? '' : (d.payStatus === 'paid' ? '已回款' : '未回款'),
          paid: d.payStatus === 'paid',
          // 问1212-01：有付款方式快照（现金／账期）时，结算方式行带标签，收款状态／账期／到期日各占一行；没有就保持原样
          termTag: d.payTerm === 'credit' ? '账期' : (d.payTerm === 'cash' ? '现金' : ''),
          termCash: d.payTerm === 'cash',
          termCredit: d.payTerm === 'credit',
          creditDays: d.payTerm === 'credit' && d.creditDays != null ? d.creditDays + ' 天' : '',
          dueDate: d.payTerm === 'credit' ? (d.dueDate || '') : '',
          cost: d.totalCost ? Number(d.totalCost).toFixed(2) : '',
          // totalCost 只含「已结算行」的金额，totalWeight 是整车吨数 —— 两者口径不一致。
          // 部分结算的单据直接除会把单价腰斩（两行各 25 吨、只结了一行 96,900，
          // 原来显示 1938 元/吨，真实结算单价是 3876）。只按已结算行的吨数除。
          unitCost: (function () {
            const settledW = (d.items || []).filter(i => i.settled === true)
              .reduce((s, i) => s + Number(i.weight || 0), 0);
            return (d.totalCost && settledW > 0.0005) ? (Number(d.totalCost) / settledW).toFixed(2) : '';
          })(),
          partSettle: d.settleStatus === 'part',
          settledW: (d.items || []).filter(i => i.settled === true)
            .reduce((s, i) => s + Number(i.weight || 0), 0).toFixed(3),
          sale: d.totalSale ? Number(d.totalSale).toFixed(2) : '',
          // 销售结算：出库挂的是报价，正式售价定下来后回填
          isSale: d.mode === 'out',
          saleSettled: d.saleSettleStatus === 'settled',
          lossDone: d.lossConfirm && d.lossConfirm.by ? { by: String(d.lossConfirm.by), at: lossAtText(d.lossConfirm.at).replace('/', '-'), note: String(d.lossConfirm.note || '') } : null,   // 问088 L366：确认后留痕，备注随单显示
          lossTag: d.lossPending && d.saleSettleStatus !== 'settled' ? { at: lossAtText(d.lossPending.at) } : null,   // G08：已送领导确认（常驻，直到领导确认或退回）
          // 库房盖章出库单：库管在这一页也能传（出库清单批量导入建的单没有计划、
          // 进不了「计划单待导出」那一页，只能从这儿传）
          wbRequired: d.wbRequired === true,
          // 一单多车要**每辆车都有**才算齐；服务端算好了 wbMissing 直接用，别在前端另写一套
          wbDone: Array.isArray(d.wbMissing) ? d.wbMissing.length === 0
                                             : !!(d.warehouseBill && d.warehouseBill.at && (d.warehouseBill.rows || []).length),
          wbNo: (d.warehouseBill && d.warehouseBill.billNo) || '',
          wbCarN: ((d.wbTrucks || []).length) || 0,
          wbBy: (d.warehouseBill && d.warehouseBill.by) || '',
          saleSettlePrice: d.saleSettlePrice ? Number(d.saleSettlePrice).toFixed(2) : '',
          saleSettleNo: d.saleSettleNo || '',
          saleSettleDate: d.saleSettleDate || '',
          saleDiff: d.saleDiffAmount ? Number(d.saleDiffAmount).toFixed(2) : '0.00',
          saleDiffUp: Number(d.saleDiffAmount || 0) >= 0,
          quoteAvg: (function () {
            var w = 0, a = 0;
            (d.items || []).forEach(function (i) {
              var iw = Number(i.weight || 0);
              var q = (i.quotePrice !== undefined && i.quotePrice !== null && i.quotePrice !== '')
                ? Number(i.quotePrice) : Number(i.salePrice || 0);
              w += iw; a += iw * q;
            });
            return w > 0.0005 ? (a / w).toFixed(2) : '';
          })()
        };

        // 原始明细留一份：库房出库单那张卡要拿它生成「一个规格一行」的填写行，
        // 下面那个 items 是给页面展示用的（吨数已经 toFixed 成字符串），别混用。
        this._items = (d.items || []).slice();

        const items = (d.items || []).map(i => ({
          spec: i.spec,
          pieces: i.pieces || 0,
          coil: isCoil(i.spec),   // 问139：盘螺行不出件数格
          weight: Number(i.weight || 0).toFixed(3),
          heat: i.heat || '',
          costPrice: (function(){ var w=Number(i.weight||0), cp=Number(i.costPrice||0), ca=Number(i.costAmount||0); var u = cp>0 ? cp : (w>0 && ca>0 ? ca/w : 0); return u>0 ? u.toFixed(2) : ''; })(),
          salePrice: i.salePrice ? Number(i.salePrice).toFixed(2) : '',
          quotePrice: (i.quotePrice !== undefined && i.quotePrice !== null && i.quotePrice !== '' && Number(i.quotePrice) > 0) ? Number(i.quotePrice).toFixed(2) : '',
          settled: i.settled === true,
          invoiced: i.invoiced === true,
          // 发票号 20 位太长，尾号 6 位够辨认；点开可看全号
          invoiceTail: i.invoiceNo ? String(i.invoiceNo).slice(-6) : '',
          invoiceNo: i.invoiceNo || '',
          invoiceDate: i.invoiceDate || ''
        }));

        // 10-06 wfk：详情摘要（定稿 image10 / image15）——规格行、业务经理行；补资料标记（4-1 ①⑤，salesFix 只挂标记不改主状态）
        o.specLine = items.map(i => i.spec).filter((x, k, a) => x && a.indexOf(x) === k).join('、');
        o.sales = d.salesLabel || d.salesManager || '';
        // 问1015／问1018 出库详情头：出货单位小胶囊（自营＝贸易分公司；物资贸易总部叫物贸本部）；入库单由入库那组另做
        o.unitName = d.mode === 'in' ? '' : require('../../utils/bookunits.js').outUnit(d.stockOwner).name;
        o.inUnit = d.mode === 'in' ? require('../../utils/inunit.js').ownerName(d.stockOwner) : '';   // 问1015 入库单详情头「单位」
        o.unitTone = d.mode === 'in' ? '' : require('../../utils/bookunits.js').outUnit(d.stockOwner).tone;
        const fx = d.mode === 'out' && d.salesFix;
        const sfTag = !fx ? null : fx.status === 'pending' ? { t: '● 资料待补　等业务经理', k: 'wait' } : fx.status === 'cannot' ? { t: '业务经理补不了', k: '', why: fx.cannotReason || '' } : null;
        this.setData({ sfTag: sfTag });
        const logs = (d.logs || []).map(l => ({
          // 走查 P1：老记录里可能写着电话、证件号全号，前端兜底打码
          t: stamp(l.t), by: l.byRole === 'guest' ? CUSTN.whoLabel(l.by, 'guest', d.party) : CUSTN.opLabel(l.by, d.party),   // 2026-09-23 待办 1.8；1.10（D13）起服务端已换成「单位 · 姓名」/「公司 · 姓名」，这里只兜老数据
          act: l.act || '', note: maskText(l.note || ''),   // 2026-09-23 待办 3.3：上一行尾注释曾把这两个字段吞掉（操作记录空了「做了什么」），拆回独立一行
          // 2026-09-23 待办 1.8：审批签名里的「客户自助（姓名）」换称呼（1.10 起服务端 signLbl 已换好，这里兜底）
          sign: String(l.sign || '').replace(/客户自助（[^）]*）/g, CUSTN.opLabel('客户自助', d.party))
        })).reverse();

        const hasSettled = (d.items || []).some(i => i.settled === true);
        // 回填输入行：按规格去重（同规格多行合并成一行，吨数相加），每个规格一个价
        const seen = {}, saleRows = [];
        (d.items || []).forEach(function (i) {
          const sp = String(i.spec || '');
          if (!sp) return;
          const q = Number(i.quotePrice) > 0 ? Number(i.quotePrice) : Number(i.salePrice || 0);
          if (seen[sp] !== undefined) {
            saleRows[seen[sp]].w += Number(i.weight || 0);
            return;
          }
          seen[sp] = saleRows.length;
          saleRows.push({ spec: sp, disp: specShort(sp), w: Number(i.weight || 0),
                          quote: q > 0 ? q.toFixed(2) : '', price: '' });
        });
        saleRows.forEach(function (r) { r.wText = r.w.toFixed(3); });
        // 自提 vs 我方物流：建单时选的运费地区，「太原市区 / 客户自提」region 就是「自提」、运费 0。
        // 出库/直发选了其它地区 = 我方送货 → 多一张卸货照 + 物流轨迹。入库没有配送概念。
        o.isPickup = d.region === '自提';
        o.ourLogi = (d.mode === 'out' || d.mode === 'direct') && d.region !== '自提';
        const cmm = d.carMedia || {};
        // wenxiBills 按车的 head[]/tail[] 做回退：没有库管自己传的时候，显示闻喜库的，不让人拍两遍
        const wxByTruck = {};
        (d.wenxiBills || []).forEach(function (b) { if (b && b.truck) wxByTruck[b.truck] = b; });
        const carCars = (d.carTrucks || []).map(function (t) {
          const mm = cmm[t] || {};
          const wx = wxByTruck[t] || {};
          var head = mm.head || '';
          var tail = mm.tail || '';
          if (!head && Array.isArray(wx.head) && wx.head.length) head = wx.head[0];
          if (!tail && Array.isArray(wx.tail) && wx.tail.length) tail = wx.tail[0];
          return { truck: t, head: head, tail: tail, unload: mm.unload || '',
                   tracks: (mm.tracks || []).slice(), headFromWx: !mm.head && !!head, tailFromWx: !mm.tail && !!tail };
        });
        const hasTracks = carCars.some(function (c) { return c.tracks.length > 0; });
        const wc = this.buildWbCars(d);
        // 2026-09-23 待办 3.3 第二类（规格 §八 入库：⑥ 入库车）：入库/直发没有盖章单那一块，车辆单列一块——
        // [车牌] 司机 · 本车 x 吨，点车牌本页半屏看这辆车（货、核实到货没有）
        const inCars = d.mode === 'out' ? [] : (d.carTrucks || []).filter(Boolean).map(function (t, i, all) {
          const mine = (d.items || []).filter(function (it) { return all.length <= 1 || String(it.truck || '').indexOf(t) >= 0; });
          const w = mine.reduce(function (s, it) { return s + Number(it.weight || 0); }, 0);
          const drv = (mine.filter(function (it) { return it && it.driver; })[0] || {}).driver || (all.length <= 1 ? (d.driver || '') : '');
          return { truck: t, driver: String(drv || ''), w: w > 0 ? w.toFixed(3) : '', inMode: true, verified: d.verified === true,
                   by: d.verified === true ? String(d.verifyBy || '') : '', files: [],
                   rows: mine.map(function (it) { return { spec: it.spec || '', w: Number(it.weight || 0).toFixed(3) }; }) };
        });
        // ⑧ 链路：只用**真有的字段**拼，不编状态。
        //   出库四环：登记 → 提货单 → 盖章出库单 → 销售结算
        //   入库/直发两环：登记 → 结算（这两种没有提货单和盖章单这两步）
        //   s 只有三种：done 走过了 / now 卡在这儿 / 空 还没走。
        //   「now」永远是**第一个没走完的环**——卡住的地方就是链上第一个断点。
        const md = (v) => { const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); return x ? (x[2] + '/' + x[3]) : ''; };
        // 问969（问1093-24）：每个已完成节点写到分钟「11/10 14:32」（北京时间）；取各节点真实操作时间，没有字段的取日志里同名那条的 t，都没有才退回日期
        const hm = (v) => { const x = /^\d{4}-(\d{2})-(\d{2}) (\d{2}:\d{2})$/.exec(stamp(v)); return x ? (x[1] + '/' + x[2] + ' ' + x[3]) : ''; };
        const lastLog = (acts) => { const L = (d.logs || []).filter(l => l && acts.indexOf(String(l.act || '')) >= 0 && l.t); return L.length ? L[L.length - 1].t : null; };
        const wbLast = (() => { const B = (d.wbBills || []).filter(b => b && b.at); return B.length ? B.map(b => b.at).sort((a, b) => new Date(a) - new Date(b))[B.length - 1] : null; })();
        const chain = (function () {
          const reg = { k: '登记', t: hm(d.createTime) || md(o.date) };
          if (o.mode !== 'out') {
            return [reg, { k: '结算', t: hasSettled ? md(o.date) : '' }];
          }
          // 2026-09-11 审计：加「库管确认」一环——闻喜库传齐（kconfirm）到库管点确认之间，
          // 原来直接显示「卡在销售结算」，而这时结算其实被 wbBlocked 拦着、待办挂在库管名下。
          return [reg,
                  { k: '提货单', t: (o.exported || o.ticketNo) ? (hm(d.exportTime) || md(o.exportYmd) || md(o.date)) : '' },
                  { k: '库房出库单', t: hm(wbLast || lastLog(['上传库房出库单'])) },
                  { k: '库管确认', t: hm(d.wbConfirmTime || lastLog(['库管确认出库单'])) },
                  { k: '销售结算', t: hm(lastLog(['开销售结算单'])) }];
        })();
        // okAt = 已走完几环。「登记」这一环单子建出来就算走完，从 1 起数。
        // 2026-09-11 马超截图抓到：原来从 0 起数、没把登记算进去，永远少一环——
        // 提货单明明导出了还显示「卡在提货单」，其实卡在下一环「盖章出库单」。
        // 库管环节已过的判定跟服务端待办 chainPending 同口径：已结算 / wbConfirmed / wxStatus==='done' 任一。
        const okAt = (function () {
          if (o.mode !== 'out') {
            // 入库/直发：整单对完结算才算走完；只结了一部分（part）仍卡在「结算」
            // 这三个字段在原始单据 d 上，展示对象 o 里没有（2026-09-18 走查：部分结算被画成已完成）
            const full = d.settleStatus === 'settled' || (!d.settleStatus && hasSettled);
            return full ? 2 : 1;
          }
          if (o.saleSettled) return 5;                    // 已开销售结算：整条链走完（含老手工单）
          if (!(o.exported || o.ticketNo)) return 1;      // 老手工单靠 ticketNo，计划单靠 exported
          const keeperOk = d.wbConfirmed === true || d.wxStatus === 'done';
          if (!o.wbDone && !keeperOk) return 2;           // 盖章单没传齐
          if (!keeperOk) return 3;                        // 传齐了，等库管确认
          return 4;                                       // 库管确认过，等业务经理开结算
        })();
        chain.forEach((c, i) => { c.s = i < okAt ? 'done' : (i === okAt ? 'now' : ''); });
        chain.forEach(c => { if (c.s !== 'done') c.t = ''; });   // 问969：未到的节点不写时间
        chain.forEach(c => { c.tl = /^\d{2}\/\d{2} \d{2}:\d{2}$/.test(c.t) ? c.t.replace(' ', '\n') : c.t; });   // 窄屏五节点放不下一行：日期／时分分两行（同问773）
        if (okAt === chain.length - 1 && ((o.mode === 'out' && o.saleSettled) || (o.mode !== 'out' && hasSettled))) {
          chain[chain.length - 1].s = 'done';           // 全走完了就没有「卡住」这回事
        }
        const stuck = chain.find(c => c.s === 'now');
        const chainHint = stuck ? ('卡在「' + stuck.k + '」这一环') : '这一单已经走完';
        const meU = peekMe();
        // 2026-09-26 审核 5dp 53d ①：是不是本人的单先看服务端回的 mine（认搬家、换绑退役的旧微信；openid 不下发，前端自己认不出），拿不到才退回 ownsSale
        const hands = !(meU && meU.role === 'sales') || (d.mode !== 'in' && (typeof d.mine === 'boolean' ? d.mine : ownsSale(d)));
        // 角色以服务端认到的为准（2026-09-18 走查）：新设备/清过缓存时 getRole() 兜底给的是「库管」，
        // 领导、物采顺着分享卡片直进来会看到核实到货、传盖章单，还能看到司机全号。
        const sr = (meU && meU.role) ? String(meU.role) : getRole();
        const piiOk = ['keeper', 'sales', 'admin'].indexOf(sr) >= 0;
        this.setData({ canUploadWb: isKeeper(sr), canVerify: isKeeper(sr) });
        o.phoneShow = piiOk ? groupPhone(d.driverPhone) : maskPhone(d.driverPhone);

        // logsShown 跟 logs 一起写：取数回来时折叠状态一律回到默认（只露最近两条）
        this.setData({ scaleRemind: Array.isArray(res.scaleRemind) ? res.scaleRemind : [], fullPii: piiOk, o, items, logs, logsShown: this.data.allLogs ? logs : logs.slice(0, 2), ready: true, error: '', hasSettled: hasSettled, saleRows: saleRows, chain: chain, chainHint: chainHint,
                       // 回填结算价放行条件跟服务端 wbBlocked 同口径：直发、老单（无 wbRequired 戳）、库管已确认
                       settleReady: o.mode === 'direct' || d.wbRequired !== true || d.wbConfirmed === true || d.wxStatus === 'done',
                       // 已结算(出库)/已对结算(入库)即锁定：详情页转纯只读，所有纠错/操作按钮不再显示。
                       // 上线口径（马超 2026-09-06）：已闭环单彻底只读，纠错走运维后台(撤销结算/fixOrderRows)。
                       // 马超 2026-09-11：9-11 之前结算的锁死只读；之后结算的可以申请修改/撤销结算
                       locked: (!o.voided && settleFrozen(d) && d.unsealed !== true),
                       sealed: (!o.voided && settleFrozen(d)),
                       actualW: d.mode === 'out' && (d.wbDone === true || d.wbConfirmed === true || (Array.isArray(d.warehouseBills) && d.warehouseBills.length > 0)),
                       actualAlerts: Array.isArray(d.actualAlerts) ? d.actualAlerts : [],
                       alertAck: d.actualAlertAck === true,
                       // 2026-09-23 待办 3.3（规格-统一详情页模板 D1/D2/D3/D5/D6/D7）：② 状态行、⑨ 主按钮、⑧ 状态变更记录在 _applyState 里算
                       unsealed: d.unsealed === true,
                       editInfo: (d.editCount > 0 || d.reexportNeeded === true) ? {
                         count: d.editCount || 0,
                         last: d.lastEdit ? ((d.lastEdit.by || '') + ' 改　' + (d.lastEdit.approvedBy || '') + ' 批　' + stamp(d.lastEdit.at)) : '',
                         reexport: d.reexportNeeded === true,
                         unsealedBefore: Array.isArray(d.unsealHistory) && d.unsealHistory.length > 0
                       } : null,
                       // 按单据类型重算能不能传车辆照片：入库单归库管/物采，出库/直发归库管/业务经理
                       // （马超 2026-09-13「入库照片无法上传」——他切成物采视角，点「＋」毫无反应）
                       canCarMedia: hands && (d.mode === 'in'
                         ? (isKeeper(getRole()) || isPurchase(getRole()))
                         : (isKeeper(getRole()) || isSales(getRole()))),
                       // 业务经理流水全看，但入库单和别人的单只能看（服务端同样卡着）
                       // 2026-10-05 甲-1 D08：出库单「更多 › 退回补充」退给业务经理补资料——只看服务端 acts（权限表 order returnForMore：待库管确认、库管 / 运维），页面不判角色
                       canBackSales: d.mode === 'out' && !d.voided && (d.acts || []).indexOf('returnForMore') >= 0, oRev: Number(d.rev) || 0,
                       canApply: (d.acts || []).indexOf('applyRequest') >= 0,   // 2026-09-24 C10 10-4：按权限表（qOrderDoc.acts，同服务端 tableGate），不再 isStaff
                       // 订正的三种态（2026-09-20 审核裁：闸留着，但不许死在那儿）。
                       // 算在 js 里，wxml 只认一个字符串——三支互斥，不会两句话同时出现。
                       // 封账关闭：领导/运维才看得到「重新打开」（服务端同口径再拦一道）
                       canSeal: ['boss', 'admin'].indexOf(String((peekMe() || {}).role || '')) >= 0,
                       corrCode: String(d.correctedBy || ''),
                       corrW: d.correctedWeight === undefined || d.correctedWeight === null ? ''
                              : (Number(d.correctedWeight) > 0 ? '+' : '−') + Math.abs(Number(d.correctedWeight)).toFixed(3),
                       canSettleSale: isSales(getRole()) && hands,
                       // 2026-09-27 U5（第十一轮落实单；Codex E8）：出库 / 直发单「更多」里的转人工——库管、运维、本人经手的业务经理（闻喜库、领导、物采不给）；这张单的转人工件照客户存货那块画
                       canManual: !d.voided && (d.mode === 'out' || d.mode === 'direct') && (sr === 'keeper' || sr === 'admin' || (sr === 'sales' && hands)),
                       odiffs: this._oDiffRows(d.diffs), odiffErr: d.diffErr === true,
                       wbCars: wc.cars, wbMissText: wc.missText, carCars: carCars, hasTracks: hasTracks, inCars: inCars });
        this._applyState(d, meU);   // 2026-09-23 待办 3.3：② 状态行、⑨ 主按钮、⑧ 状态变更记录
        this._setTitle(d.mode === 'out' ? '出库单' : d.mode === 'direct' ? '直发单' : '入库单', d.st);   // 2026-09-24 C13-1：标题「对象 · 短状态」（地图 R3、§4.0）
        this._applyMore();          // 2026-09-23 待办 3.3 D5：例外动作收进「更多」
        this._recalcFix();
        this.buildState(d);
        this.aiPlates();
        this._ackNotice();
      })
      .catch(err => {
        const msg = String(err && (err.errMsg || err.message) || err);
        // 走查 L22：原始错误只打日志，不给用户看
        this._loadFail(err, msg.indexOf('不存在') >= 0 ? '这张单据不存在或已被删除。' : '服务暂不可用，请稍后再试或联系管理员');   // 2026-09-27 T7
      });
  },

  // ---- 销售结算回填 ----
  onSalePrice(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    const i = Number(e.currentTarget.dataset.i);
    this.setData({ ['saleRows[' + i + '].price']: e.detail.value });
  },

  onSaleField(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    const k = e.currentTarget.dataset.field;
    this.setData({ ['saleForm.' + k]: e.detail.value });
  },

  submitSaleSettle() {
    if (this.data.saleBusy) return;
    const f = this.data.saleForm;
    const rows = this.data.saleRows || [];
    const bad = rows.filter(r => !(Number(r.price) > 0));
    if (bad.length) {
      wx.showToast({ title: '还有 ' + bad.length + ' 个规格没填价', icon: 'none' });
      return;
    }
    // 逐规格算差额：同一张单里各规格的价可以不同，不能拿单头均价代替
    let saleAmt = 0, quoteAmt = 0;
    rows.forEach(function (r) {
      const p = Number(r.price), q = Number(r.quote) || 0;
      saleAmt += r.w * p;
      quoteAmt += r.w * q;
    });
    const diff = quoteAmt > 0 ? (saleAmt - quoteAmt) : 0;
    // 2026-10-24 F2-05：规格、报价、结算价各占一行，标签带单位，金额 2 位小数加千分位（不用「·」串数字）
    const lines = rows.map(function (r) {
      return [r.disp, r.quote ? '报价（元/吨）' + money(r.quote) : '', '结算价（元/吨）' + money(r.price)].filter(Boolean).join('\n');
    }).join('\n\n');
    modal({
      title: '确认回填结算价',
      content: lines + (quoteAmt > 0
        ? ('\n\n本单差额（元）' + (diff >= 0 ? '+' : '') + money(diff)) : '')
        + '\n回填后金额按结算价入账。',
      success: m => {
        if (!m.confirm) return;
        this.setData({ saleBusy: true });
        LGU.lossSubmit('settleSale', {
          id: this.data.id,
          prices: rows.map(function (r) { return { spec: r.spec, price: Number(r.price) }; }),
          settleNo: String(f.settleNo || '').trim()
        }, { card: true, dialog: true })   // 2026-10-24 G08 帧③：领导本人点结算出账，走自绘弹层「这单账面亏 X 元」；取不到卡退回系统弹窗
          .then(res => {
            if (res && (res.lossPending || res.lossCancelled)) { this.setData({ saleBusy: false }); this.reload(); return; }   // 2026-10-16 G08：亏损单送领导确认／领导取消——没出账，不报「已回填」
            this.setData({ saleBusy: false, saleForm: { settleNo: '' } });
            this.okSign(require('../../utils/stview.js').doneLine('已回填', (this.data.o && this.data.o.code) || '', 'order', { mode: 'out', saleSettleStatus: 'settled' }));   // 2026-09-24 F11 话术（设计复核 202，审核定）④
            // 结算价比报价高、这单却记着已回款 —— 多出来的钱还没收到，得让人去核一次。
            // 系统不替人改回款状态（钱到没到只有人知道），但不能让这笔钱静默消失。
            const hint = res && Number(res.recvHint || 0);
            if (hint > 0) {
              setTimeout(function () {
                modal({
                  title: '这笔钱收到了吗',
                  content: '结算价比出库报价高 ' + hint.toFixed(2) + ' 元，而本单记的是「已回款」。\n'
                         + '这部分要是还没收，请把回款状态改成未回款，让它进应收。',
                  showCancel: false, confirmText: '知道了'
                });
              }, 900);
            }
            this.reload();
          })
          .catch(err => { this.setData({ saleBusy: false }); alert('回填失败', err); });
      }
    });
  },

  unsettleSale() {
    modal({
      title: '撤销销售结算',
      content: '结算价将退回出库时的报价，本单金额随之变动。',
      danger: true,   // 走查 E7/E8
      success: m => {
        if (!m.confirm) return;
        // 2026-09-20：原来没有 busy 守卫也没有转圈 —— 点下去界面毫无反应，
        // 他会再点一次、再点一次，**而这是一次改钱的动作**（结算价退回报价、金额跟着变）。
        // 加守卫 + 转圈，两头都收尾。
        if (this.data.saleBusy) return;
        this.setData({ saleBusy: true });
        wx.showLoading({ title: '撤销中', mask: true });
        submitFlow('unsettleSale', { id: this.data.id })
          .then(() => { wx.hideLoading(); this.setData({ saleBusy: false }); this.okSign('已撤销'); this.reload(); })
          .catch(err => { wx.hideLoading(); this.setData({ saleBusy: false }); alert('撤销失败', err); });
      }
    });
  },

  reload() { this.setData({ error: '', ready: false, o: null }); this.load(); },
  // 问088 L432：点一条看规则原文和本单数据
  apvTap(e) { const it = ((this.data.apv || {}).items || [])[e.currentTarget.dataset.i]; if (it) this.setData({ apvOpen: true, apvCur: it }); },
  apvClose() { this.setData({ apvOpen: false }); },

  // ── 2026-09-23 待办 3.3（规格-统一详情页模板 §六-1，审核定）：计划这一版 ──
  // ① 头部（提货计划 · 编号，吨数，车牌）② 状态行 ③ 进度（提交 → 确认 → 审批 → 提货单 → 库房出库单 → 库管确认 → 销售结算）
  // ⑤ 客户和计划信息 ⑥ 计划里的车 ⑧ 操作记录（含状态变更）；⑦ 单据照片计划阶段没有就不出
  loadPlan() {
    call('qPlanDoc', { id: this.data.planId }).then(res => {
      live.ok(this);
      const p = res.plan || {};
      const ids = p.orderIds || [];
      if (ids.length === 1 && !this._guest) { this.setData({ id: String(ids[0]) }); this.load(); return; }   // 客户不跳出库单（审核定 A）
      // 2026-09-27 72b ④（审核 5dg）：历史上被系统到期退回的锁价单，详情和「我的计划」列表一样写「已取消 · 锁价已到期」
      const st = p.lockExpired === true && (p.st || {}).code === 'canceled' ? Object.assign({}, p.st, { label: (p.st.label || '已取消') + '　锁价已到期' }) : (p.st || {});
      const done = ['approved', 'completed'].indexOf(st.code) >= 0 || !!ids.length;
      const steps = ['提交', '业务经理确认', '领导审批', '提货单', '库房出库单', '库管确认', '销售结算'];
      // 2026-09-23 返修 F8：锁价计划 state12 换算成「已批准」，但还没出提货单——停在「提货单」这一环（不提前亮）
      // 问773：approved（已出提货单）之后按服务端 tailProg（0～3：库房出库单／库管确认／销售结算走到哪，多车全到才算，撤销结算、改单清字段会回退）往后亮；completed ＝ 全走完落 7
      const tail = Math.max(0, Math.min(3, Number(p.tailProg) || 0));
      const at = p.status === 'locked' ? 3 : { to_submit: 1, pending_approval: 2, keeper_export: 3, approved: 4 + tail, completed: 7, rejected: 1, canceled: 0 }[st.code];
      const chain = steps.map((k, i) => ({ k: k, s: i < (at || 0) ? 'done' : (i === (at || 0) && !st.done ? 'now' : '') }));
      // 问773（预览 A r2）：已走过的节点下面写发生时间，北京时间，「MM-DD HH:mm」随列宽折两行；链里跨年时第一个有时间的节点前加年份。
      // 服务端 nodeT 只给时间（客户同样），未发生、未走到、业务经理自提没有的确认一步都不写。
      const nt = p.nodeT || {}, ntKeys = ['sub', 'cf', 'rv', 'ex', 'up', 'wc', 'st'];
      const ntFull = chain.map((c, i) => (c.s === 'done' && nt[ntKeys[i]]) ? stamp(nt[ntKeys[i]]) : '');
      const ntYears = ntFull.filter(Boolean).map(x => x.slice(0, 4));
      const ntCross = ntYears.length > 0 && ntYears.some(y => y !== ntYears[0]);
      let ntFirst = true;
      // 问773 渲染核：标签手动两行（kl），时间栈＝（跨年时的年份）／日期／时分，年份并入栈内不单占一行（tl）；t 仍是单行串
      const klAll = ['提交', '业务经理\n确认', '领导\n审批', '提货单', '库房\n出库单', '库管\n确认', '销售\n结算'];
      chain.forEach((c, i) => { c.kl = klAll[i]; });
      chain.forEach((c, i) => {
        if (!ntFull[i]) return;
        const yr = ntCross && ntFirst ? ntFull[i].slice(0, 4) : '';
        c.t = (yr ? yr + ' ' : '') + ntFull[i].slice(5);
        c.tl = (yr ? yr + '\n' : '') + ntFull[i].slice(5).replace(' ', '\n');
        ntFirst = false;
      });
      const trucks = (Array.isArray(p.trucks) && p.trucks.length ? p.trucks : [{ truckNo: p.truckNo, driver: p.driver, rows: p.rows }])
        .filter(t => t && (t.truckNo || (t.rows || []).length))
        .map(t => ({ truck: t.truckNo || '', driver: t.driver || '', w: (t.rows || []).reduce((s, r) => s + Number(r.weight || 0), 0).toFixed(3),
          rows: (t.rows || []).map(r => ({ spec: specShort(r.spec), w: Number(r.weight || 0).toFixed(3), pieces: r.pieces || 0,
            coil: r.cat ? r.cat === '盘螺' : String(r.spec || '').indexOf('盘螺') >= 0,   // 2026-09-24 待办 D23：盘螺只写吨（计划吨 · 实发吨），不出件数；先认 cat
            actW: r.actWeight === null || r.actWeight === undefined ? '' : Number(r.actWeight).toFixed(3),
            act: r.actPieces === null || r.actPieces === undefined ? '' : String(r.actPieces) })) }));   // 2026-09-23 §六之三：客户看计划件数 vs 实发件数
      const logs = (p.logs || []).map(l => ({ t: stamp(l.t), by: l.byRole === 'guest' ? CUSTN.whoLabel(l.by, 'guest', p.customerName) : (l.by || ''), act: l.act || '', note: maskText(l.note || ''), sign: '' })).reverse();
      this.setData({
        ready: true, error: '', o: null, fGuest: this._guest === true, canTalk: ['sales', 'boss', 'admin'].indexOf(getRole()) >= 0,
        plan: { code: p.schemeCode || '（无编号）', customer: CUSTN.custOf(p), project: p.projectName || '', address: p.address || '',
          contractName: p.contract && p.contract.name ? String(p.contract.name) : '',   // 2026-10-19 问088 L409：合同附件入口（服务端对客户不下发）
          planDate: p.planDate || '', sales: p.salesLabel || p.salesManager || '', weight: Number(p.totalWeight || 0).toFixed(3),
          truck: trucks.length === 1 ? trucks[0].truck : (trucks.length > 1 ? trucks[0].truck + ' 等 ' + trucks.length + ' 车' : ''),
          nearTag: p.dupAck && p.dupAck.of ? { id: String(p.dupAck.of), no: String(p.dupAck.no || '') } : null,   // 2026-09-27 64：「相近」小签
          lock: p.lockMode === true || p.status === 'locked', reviewNote: p.reviewNote || '', orders: ids, withdrawPending: p.withdrawPending === true,
          lockInfo: this._lockInfo(p),
          // 2026-09-23 待办 C1：review / short 服务端只给能批的人；撤回申请的原因只给内部（服务端客户那份不带）
          review: rvCompat(p.review), short: p.short || '',
          pick: pickOf(p), decision: pickOf(p) ? (p.decision || null) : null,   // 2026-11-08 问774b：只给 admin／boss／sales，其余岗位前端也不渲染
          arPay: arPayOf(p.arPay),   // 问499：付款方式／条件／客户应收，服务端只给能批的人
          custBook: custBookOf(p.custBook),   // 问597：本单所在账本三格，服务端只给能批的人
          g18x: (function (rv) { return rv && rv.g18 && rv.g18.status === 'ok' ? rv.g18 : null; })(rvCompat(p.review)),   // 2026-10-16 G18：条上用的那份先在 js 里挑好（wxml 不写括号后取属性，编译器不认）
          scaleRemind: Array.isArray(p.scaleRemind) ? p.scaleRemind : [],   // 2026-10-16 G14：服务端只给公司领导／运维（没有就空），页面原样挂条
          wdMine: !!(p.wdReq && (p.wdReq.acts || []).indexOf('cancelRequest') >= 0),
          wdReason: (p.wdReq && p.wdReq.reason) || '', wdBy: (p.wdReq && p.wdReq.by) || '' },
        pickOn: !!pickOf(p), pickCan: (p.acts || []).indexOf('reviewPlan') >= 0 && !(p.decision && p.decision.chosen), pickNames: pickNamesOf(p),
        apv: APV.build(p),   // 问088 L432：只有能批的人有 review，别人为 null 整块不出
        planTrucks: trucks, chain: chain, chainHint: '', logs: logs, logsShown: this.data.allLogs ? logs : logs.slice(0, 2),
        'plan.mo': this._guest ? (p.mo || []) : [], odiffs: this._oDiffRows(p.diffs), odiffErr: p.diffErr === true   // 2026-09-27 U5（第十一轮落实单；Codex E8）：客户在计划里报出库单转人工、看进展
      });
      this._applyState({ st: st }, null);   // 计划这一版 ② 和 ⑧ 的状态变更
      this._setTitle('提货计划', st);   // 2026-09-24 C13-1：标题「对象 · 短状态」（地图 R3、§4.0）
      // 2026-09-23 待办 C1（规格-C1 §2.2）：⑧ 操作区——原来「操作按钮仍在各列表卡上就地办」，现在在这里办，按 acts 出
      this._planRaw = p;
      this.setData(Object.assign(this._planButtons(p), { pcBar: this._pcBarOf(st.code) }));
      this._actFirePlan(p);
      this._ackNotice();
      this._loadPlanCheck();
    }).catch(err => this._loadFail(err));   // 2026-09-27 T7
  },
  // 2026-11-01 问385 G4（问162-35/36，162-01a-3）：口径对照底栏三态。已批准／已驳回 在件内出一行状态；待审批的驳回／批准就是页底固定条（actbar：驳回｜批准），不在件内再出第二条
  _pcBarOf(code) { return code === 'approved' || code === 'completed' ? 'approved' : (code === 'rejected' ? 'rejected' : ''); },
  // 2026-10-31 问162-01：计划偏离检查（审批要看的）。只给公司领导和运维；读失败只是这块不出，不影响详情
  _loadPlanCheck() {
    if (this._guest || ['boss', 'admin'].indexOf(getRole()) < 0 || !this.data.planId) return;
    call('qPlanCheck', { id: this.data.planId }).then(d => { this.setData({ planCheck: d && d.items ? d : null }); }).catch(() => { this.setData({ planCheck: null }); });
  },
  // 2026-10-19 问088 L409／L424：合同附件页、客户详情页（均在 f088g 分包）
  goContract() { require('../../utils/go.js').go('navigateTo', '/pages/f088g/contract/index?id=' + encodeURIComponent(this.data.planId), { what: '合同附件' }); },
  goTalk() { if (this._guest || !this.data.planId) return; require('../../utils/go.js').go('navigateTo', '/pages/f088g/talk/index?id=' + encodeURIComponent(this.data.planId), { what: '话术草稿' }); },   // 2026-10-25 问088补 L401
  goCust() { const c = (this.data.plan || {}).customer; if (c && !this._guest) require('../../utils/go.js').go('navigateTo', '/pages/f088g/cust/index?party=' + encodeURIComponent(c), { what: '客户详情' }); },
  // 2026-09-23 待办 C1（规格-C1 §2.2 表）：当前角色 × 当前状态 → 右主按钮 / 左次按钮。只看服务端给的 acts，页面不判角色（十三.9）
  _pickBothLoss(p) {
    const k = pickOf(p);
    return !!k && getRole() !== 'boss' && getRole() !== 'admin' && k.specs.some(function (x) { return x && x.verdict === 'bothLoss'; });
  },
  _planButtons(p) {
    const acts = p.acts || [], wa = (p.wdReq && p.wdReq.acts) || [];
    const has = a => acts.indexOf(a) >= 0;
    let pri = null, sub = null;
    if (wa.indexOf('reviewRequest') >= 0) { pri = { key: 'passWd', label: '同意撤回' }; sub = { key: 'denyWd', label: '不同意' }; }
    else if (has('reviewPlan')) {
      // 库存不够（服务端 short，与 reviewPlan 退回同一个函数）：主按钮直接是「退回改吨数」，领导不用先点批准被拦再退（§2.3）
      pri = p.short && p.mode !== 'direct' ? { key: 'returnShort', label: '退回改吨数' } : { key: 'approve', label: this._pickBothLoss(p) ? '提交领导确认' : '批准' };   // 2026-11-08 问774b：两案都亏损，非领导岗位的主按钮改「提交领导确认」（走 G08 lossConfirm，不另开流程）
      sub = { key: 'reject', label: '驳回' };
    } else if (has('confirmPlan')) {
      // 2026-09-25 审核 5l 第 22 条：代办看不到价格——按服务端给的「报价齐不齐」：齐了直接报领导（价格服务端按原单沿用），不齐就只能退回 / 等本人或领导（不去提计划页，那里找不到这张单）
      if (p.coverFor) pri = p.quoteReady ? { key: 'confirm', label: '确认报领导' } : null;
      else pri = PA.quoteMissing(p) ? { key: 'fillQuote', label: '填报价再报' } : { key: 'confirm', label: '确认报领导' };
      if (has('rejectCustomerPlan')) sub = { key: 'rejectCustomer', label: '退回客户' };
    } else if (has('resubmitPlan')) pri = { key: 'resubmit', label: '改了重提' };
    else if (has('confirmPlanPrice')) { pri = { key: 'confirmPrice', label: '确认价' }; sub = { key: 'rejectPrice', label: '驳回' }; }   // 问734
    else if (has('fillPlanPrice')) pri = { key: 'fillPrice', label: '补价' };
    else if (has('issuePickup')) pri = { key: 'issuePickup', label: '去提货' };
    if (!sub) {
      if (has('cancelMyPlan')) sub = { key: 'cancelMine', label: '撤回' };
      else if (wa.indexOf('cancelRequest') >= 0) sub = { key: 'cancelWd', label: '撤回申请' };
      else if (has('applyPlanWithdraw')) sub = { key: 'applyWd', label: '申请撤回' };
    }
    return { planPri: pri, planSub: sub };
  },
  _planHost() {
    const host = PA.hostOf(this, () => this._afterAct(() => this.load()));
    host.confirm = (opt, done) => this.openActConfirm(opt, done);
    host.openPriceSheet = () => this.openPriceSheet();
    return host;
  },   // 办完就地重取：状态行变新状态和下一节点，留在本页（六.3、十三.10）
  // 问734：补价半屏（规格行取原单 rows 按规格合并；价格由用户填，提交走 fillPlanPrice）
  openPriceSheet() {
    const p = this._planRaw || {}, by = {}, rows = [];
    (p.rows || []).forEach(r => {
      const k = r.spec; if (!k) return;
      if (!by[k]) { by[k] = { spec: k, disp: ((r.cat && r.cat !== '螺纹钢' ? r.cat + ' ' : '') + (r.grade ? r.grade + ' ' : '') + k).trim(), wn: 0 }; rows.push(by[k]); }
      by[k].wn += Number(r.weight) || 0;
    });
    this.setData({ priceOpen: true, priceRows: rows.map(r => ({ spec: r.spec, disp: r.disp, w: r.wn.toFixed(3) })) });
  },
  closePriceSheet() { this.setData({ priceOpen: false }); },
  onPriceSubmit(e) {
    const p = this._planArg(), h = this._planHost();
    this.setData({ priceOpen: false });
    PA.submitPrice(p, (e.detail && e.detail.prices) || {}, h);
  },
  openActConfirm(opt, done) {
    this._actConfirmDone = done;
    this.setData({ actConfirmOpen: true, actConfirmOpt: opt || {}, actConfirmInput: '' });
  },
  onActConfirmInput(e) { this.setData({ actConfirmInput: (e.detail && e.detail.value) || '' }); },
  closeActConfirm() {
    this._actConfirmDone = null;
    this.setData({ actConfirmOpen: false, actConfirmOpt: {}, actConfirmInput: '' });
  },
  submitActConfirm() {
    const done = this._actConfirmDone, opt = this.data.actConfirmOpt || {}, content = opt.editable ? this.data.actConfirmInput : (opt.content || '');
    this._actConfirmDone = null;
    this.setData({ actConfirmOpen: false, actConfirmOpt: {}, actConfirmInput: '' });
    if (done) done({ confirm: true, content: content });
  },
  _planArg() {
    const p = this._planRaw || {}, rv = p.review || {};
    return { _id: p._id, rev: p.rev, schemeCode: p.schemeCode || '', w: Number(p.totalWeight || 0), lockMode: p.lockMode === true, mode: p.mode || '',   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
      noQuoteN: rv.noQuoteN || 0, badN: rv.badN || 0, credit: rv.credit === true, amt: rv.amt && rv.amt !== '—' ? rv.amt : '',
      gross: rv.pl4 && rv.pl4.status === 'ok' ? rv.pl4.fifoGrossText : '', ppLeft: p.ppLeft || '' };   // 问108-10：确认弹窗两行数   // credit / amt：C1 返修 D24
  },
  _planDo(key) {
    const p = this._planRaw, h = this._planHost();
    if (!p) return;
    const wr = p.wdReq ? { _id: p.wdReq._id, rev: p.wdReq.rev, code: p.schemeCode || '', reason: p.wdReq.reason || '', exported: p.wdReq.exported === true } : null;
    switch (key) {
      case 'approve': return PA.approve(this._planArg(), h, this.data.pickOn && this.data.pickCan ? { chosen: this.data.pickChosen || 'profit' } : undefined);   // 2026-11-08 问774b：选用哪一案随批准带上，服务端写 decision.chosen
      case 'returnShort': return PA.returnShort(this._planArg(), h);
      case 'reject': return PA.reject(this._planArg(), h);
      case 'passWd': return PA.passWithdraw(wr, h);
      case 'denyWd': return PA.denyWithdraw(wr, h);
      case 'confirm': return PA.confirm(p, h);
      case 'fillQuote': return PA.fillQuote(p);
      case 'rejectCustomer': return PA.rejectCustomer(this._planArg(), h);
      case 'resubmit': return PA.resubmit(p);
      case 'issuePickup': return PA.issuePickup(this._planArg(), h);
      case 'fillPrice': return PA.fillPrice(this._planArg(), h);
      case 'confirmPrice': return PA.confirmPrice(this._planArg(), h);
      case 'rejectPrice': return PA.rejectPrice(this._planArg(), h);
      case 'cancelMine': return PA.cancelMine(this._planArg(), h);
      case 'cancelWd': return PA.cancelWithdrawReq(wr && wr._id, h);
      case 'applyWd': return PA.applyWithdraw(this._planArg(), h);
    }
  },
  // 2026-09-27 U5（第十一轮落实单；Codex E8）：客户报出库单转人工——服务端按计划 + 第几张单认单，客户手里不拿出库单 id；多车先选车
  planManual() {
    const mo = (this.data.plan && this.data.plan.mo) || [];
    if (!mo.length || this.data.csBusy) return;
    const go = m => require('../../utils/api.js').openManual('', '其他', { biz: 'order', plan: this.data.planId, i: m.i }).then(r => { if (r) this.loadPlan(); });
    if (mo.length === 1) { go(mo[0]); return; }
    wx.showActionSheet({ itemList: mo.map(m => m.t).slice(0, 6), success: r => go(mo[r.tapIndex]) });
  },
  onPickChoose(e) { const k = e && e.detail && e.detail.chosen; if (k === 'profit' || k === 'breakeven') this.setData({ pickChosen: k }); },   // 2026-11-08 问774b
  doPlanPrimary() { const b = this.data.planPri; if (b) this._planDo(b.key); },
  // 2026-10-16 G18：领导侧「改价后再审」＝走同一个驳回（退回时写明改价）；业务经理侧去提计划页改价再提。只提示，不拦批准
  g18Go() {
    const d = this.data, sub = d.planSub;
    if (sub && sub.key === 'reject') { this._planDo('reject'); return; }
    go('navigateTo', '/pages/plan/index', { what: '提货计划', hard: true });
  },
  tapPlanSub() { const b = this.data.planSub; if (b) this._planDo(b.key); },
  // 2026-09-23 待办 3.3 第三类（规格 §八 计划：锁货锁价标记）：④ 锁了几天；库存费（钱）只给内部岗。2026-09-26 72：3 天期限取消，只写已锁几天
  // 天数算法同提货页 fmtLock（lockedTime，缺了用 reviewTime），文案同提货页 / 我的计划
  _lockInfo(p) {
    if (!p || p.status !== 'locked') return null;
    const lt = p.lockedTime || p.reviewTime || null;
    const days = Math.max(0, Math.floor((Date.now() - (lt ? new Date(lt).getTime() : Date.now())) / 86400000));
    const w = Number(p.totalWeight || 0);
    return { days: days,
      text: '已锁 ' + days + ' 天',
      fee: this._guest ? '' : ('库存费已累计 ' + Math.round(require('../../utils/price.js').HOLD_RATE * w * days) + ' 元（按每吨每天 ' + require('../../utils/price.js').HOLD_RATE + ' 元计）') };   // 2026-09-24 定价技术修正 7（Y11）：引正本常量
  },
  // ── 2026-09-23 待办 3.3 第四类（规格 §八 结算：① 结算单号、⑤ 逐单对账表、⑥ 不适用）──
  // 一张销售结算单 = 同一结算单号的那批出库 / 直发单；只读，逐单点进各自详情。已开出即「已完成」，没有操作区。
  loadSettle() {
    call('qSettleDoc', { no: this.data.settleNo }).then(d => {
      live.ok(this);
      this._setTitle('结算单', null);   // 2026-09-24 C13-1：标题「对象 · 短状态」（地图 R3、§4.0）
      const money = v => String(Number(v || 0).toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      this.setData({
        ready: true, error: '', o: null, plan: null,
        settle: { no: d.no, weight: Number(d.weight || 0).toFixed(3), sale: money(d.sale), quote: money(d.quote),
          diff: (Number(d.diff) >= 0 ? '+' : '−') + money(Math.abs(Number(d.diff || 0))), diffNeg: Number(d.diff) < 0,
          date: d.settleDate || '', parties: (d.parties || []).join('、'), n: (d.rows || []).length,
          rows: (d.rows || []).map(x => ({ id: x._id, code: x.code, date: x.date, truck: x.truck, party: x.party,
            w: Number(x.weight || 0).toFixed(3), sale: money(x.sale),
            diff: Number(x.diff) ? ((Number(x.diff) > 0 ? '+' : '−') + money(Math.abs(Number(x.diff)))) : '' })) },
        stRow: { dot: 'ok', label: '已完成', wait: '', age: '', late: false, line2: '' }, stPri: null
      });
      this._ackNotice();
    }).catch(err => this._loadFail(err));   // 2026-09-27 T7
  },
  // ── 2026-09-23 待办 3.3 第五类（规格 §八 客户存货：① 入 / 出库申请号、⑥ 申请里的车、客户可见、驳回原因在 ② 第二行）──
  // 主按钮取自权限状态表 custstock 那几条：领导「批准入库」（驳回在「更多」、必填原因）、库管「导出通知单」（就地导出）/「确认入账」；
  // 客户被驳回、轮到他：「改了重提」回存货页把原来的车和货填回表单。做完留在本页。
  loadCust() {
    call('qCustStockDoc', { id: this.data.csId }).then(d => {
      live.ok(this);
      const j = d.job || {};
      this._csRaw = j;   // 2026-09-24 第 5 批 F5：改单半屏按原单每行预填
      const act = (j.actualRows || []).length ? j.actualRows : [];
      const w = (act.length ? act : (j.rows || [])).reduce((a, x) => a + Number(x.weight || 0), 0);
      const actOf = {}; act.forEach(x => { actOf[x.spec] = x; });
      const inD = j.direction === 'in';
      const steps = inD ? ['提交', '领导审批', '库管导出通知单', '闻喜库核实', '库管确认入账'] : ['提交', '库管导出通知单', '闻喜库核实', '库管确认'];
      const idx = inD ? { pending_approval: 1, keeper_export: 2, wenxi_pending: 3, keeper_confirm: 4, completed: 5, rejected: 1 }
                      : { keeper_export: 1, wenxi_pending: 2, keeper_confirm: 3, completed: 4, rejected: 1 };
      const at = idx[j.status] || 0;
      const chain = steps.map((k, i) => ({ k: k, s: i < at ? 'done' : (i === at && j.status !== 'completed' ? 'now' : '') }));
      const logs = (j.logs || []).map(l => ({ t: stamp(l.t), by: l.by || '', act: l.act || '', note: maskText(l.note || ''), sign: '' })).reverse();
      this.setData({ ready: true, error: '', o: null, plan: null, settle: null, chain: chain, chainHint: '', logs: logs, logsShown: this.data.allLogs ? logs : logs.slice(0, 2),
        cs: { id: j._id, rev: j.rev, code: j.code || '', dirText: inD ? '入库' : '出库', company: CUSTN.whoLabel('', 'guest', j.company), date: j.date || '',
          truck: j.truck || '', driver: j.driver || '', w: w.toFixed(3), status: j.status, direction: j.direction,
          over: j.overdrawW ? Number(j.overdrawW).toFixed(3) : '',   // 返修 K1：确认时超出可用存货（照实入账），只提示
          zone: j.zone || '',   // 2026-09-23 待办 5.4：库区
          plateNote: j.plateNote || '',   // 2026-09-24 C11：同车牌上一张是别家的（服务端只给库管、领导、运维）
          mismatch: j.mismatch === true, mismatchText: j.mismatchText || '', confirmNote: j.confirmNote || '',   // 2026-09-23 F1：现场与申请不一致
          // 2026-09-24 第 3-4 批 C8：异常横幅（类型：说明 + 谁 · 时间，只内部——客户白名单没有这几样）；F7：证据未补齐（客户也看得到）
          exc: j.status === 'exception' && j.excType ? { t: j.excType + '：' + maskText(j.excNote || ''), by: j.excByLabel || '', at: stamp(j.excAt) } : null,
          // 2026-09-25 审核 5i F5 暂停 P-4：库管同意了暂停——现场还没确认停手 / 已暂停（谁、怎么通知的、几点）；客户那份白名单里没有这两样，横幅只内部出
          pz: j.pauseAgreed ? (j.paused ? { t: '已暂停', d: [j.paused.by ? '库管 ' + j.paused.by : '', (j.paused.how || '') + '通知现场', stamp(j.paused.at)].filter(Boolean).join('　') } : { t: '客户申请暂停　现场还没确认停手', d: '' }) : null,
          gap: j.evidenceGap === true ? { pending: j.gapPending === true, why: this._guest ? '' : maskText(j.gapReason || ''), acc: j.gapAccepted && !this._guest ? (j.gapAccepted.by || '') + '　' + stamp(j.gapAccepted.at) : '' } : null,
          // 2026-09-25 返修 34（审核 5k）：确认件数记 0 的（盘螺）报差异按吨
          specs: (j.actualRows && j.actualRows.length ? j.actualRows : (j.rows || [])).map(x => ({ k: x.spec, t: specShort(x.spec), coil: isCoil(x.spec) || !(Math.round(Number(x.pieces) || 0) > 0) })),
          // 2026-09-24 第 3-4 批 F8 / F9：差异事项（内部：三方数、处理人、处置、能不能处置（2026-10-04 C21 删复核）；客户：岗位名、处理中 / 已处理）
          diffs: (j.diffs || []).map(d => {
            const s0 = d.sources || {};
            const src = this._guest ? '' : [s0.apply !== undefined && s0.apply !== null ? '申请 ' + s0.apply : '', s0.wenxi !== undefined && s0.wenxi !== null ? '闻喜库 ' + s0.wenxi : '',
              s0.keeper !== undefined && s0.keeper !== null ? '库管 ' + s0.keeper : '', s0.customer !== undefined && s0.customer !== null ? '客户 ' + s0.customer : ''].filter(Boolean).join('　') + (s0.unit === '吨' ? ' 吨' : '');
            const o57 = { id: d._id, code: d.code || '', t: (d.spec ? specShort(d.spec) + ' ' : '') + (d.kind || '') + (d.act ? ' ' + d.act : ''), src: src,   // 2026-09-27 U6（第十一轮落实单；Codex E11）：转人工客户只拿 act
              st: this._guest ? (d.statusLabel || '') : ({ open: '待处置', review: '已关闭', closed: '已关闭' }[d.status] || ''),
              who: this._guest ? (d.post || '') : (d.handler || ''), res: d.result ? d.result + (d.resultNote ? '：' + d.resultNote : '') : '',   // 2026-09-27 U6：客户看接手岗位
              canResolve: !!d.canResolve,
              // 2026-09-25 返修 42 / 47：盘螺按吨、不能退库调整（spec 空）都读服务端 diffRowOf 下发的，页面不自己判
              coil: d.coil === true, noAdj: d.noAdj === true, manual: d.manual === true,   // 2026-09-27 T5④：转人工只两种处置
              // 2026-09-26 57（规格 §5b）：「状态与台账不一致」的逐行表（运维、库管、公司领导）和补账按钮（只运维）——都照服务端下发的画
              canRepair: d.canRepair === true, lineErr: d.lineErr === true, lc: Array.isArray(d.lineCheck) ? this._lcRows(d.lineCheck, j.direction) : null };
            o57.tail = this._dfTail(o57);
            return o57;
          }),
          // 2026-09-24 第 5 批 F5：改单记录（第 2 版起；客户看只岗位名——服务端白名单只给 who）、被退回的一行；F6：通知单版本条（内部多「方式 · 通知了谁」）
          vers: (j.versions || []).filter(v => Number(v.version) > 1).map(v => ({ ver: v.version, who: v.who || (v.byRole === 'guest' ? '客户' : (v.by || '')),
            st: { pending: '等处理', applied: '已生效', returned: '已退回', superseded: '已被替换' }[v.status] || '', why: maskText(v.reason || ''),
            d: (v.diff || []).map(x => { const m = /^rows\.(\d+)\.(\w+)$/.exec(x.field || '') || []; const k = { spec: '规格', pieces: '件数', weight: '吨' }[m[2]] || '';
              const ft = x.from === null || x.from === undefined || x.from === '' ? '—' : x.from, tt = x.to === null || x.to === undefined || x.to === '' ? '—' : x.to;
              // 2026-09-25 审核 5i 第 3 条：单头改动（车号、司机、司机电话、计划时间、备注）
              const hk = { truck: '车号', driver: '司机', driverPhone: '司机电话', planTime: '计划时间', remark: '备注' }[x.field];
              return hk ? hk + ' ' + ft + ' → ' + tt : '第 ' + (Number(m[1] || 0) + 1) + ' 行 ' + k + ' ' + ft + ' → ' + tt; }) })).reverse(),
          ret: j.changeReturned && j.changeReturned.note ? '改单被退回：' + maskText(j.changeReturned.note) : '',
          ntc: (function () {
            const ns = (j.notices || []).filter(n => n && n.status !== 'draft'), n = ns[ns.length - 1];
            if (!n || (ns.length === 1 && n.status === 'active')) return null;
            return { t: '通知单第 ' + n.ver + ' 版', st: { active: '', voiding: '作废中　等现场停用', void: '现场已停用' }[n.status] || '', how: n.status === 'void' && n.stopHow ? n.stopHow + (n.stopWho ? '　' + n.stopWho : '') : '' };
          })(),
          redo: this._guest && j.st && j.st.code === 'rejected' && j.st.role === 'guest',   // C9：客户不再拿 currentRole，按 st 认
          // 2026-09-24 C9：现场凭证——客户只有车头、车尾（服务端白名单 photos）；内部四组（单据、章面、车头、车尾，取当前有效那份）。没传的格写「未上传」
          photoGroups: (function () {
            const wb = (j.wenxiBills || []).filter(b => b && !b.superseded && !b.voided).pop();   // 当前有效版（同服务端 custGuestJob）
            const g = j.photos ? [['车头', j.photos.head], ['车尾', j.photos.tail]]
              : (wb ? [['单据', wb.bill], ['章面', wb.stamp], ['车头', wb.head], ['车尾', wb.tail]] : []);
            const any = g.some(x => (x[1] || []).length);
            return any || ['keeper_confirm', 'completed'].indexOf(j.status) >= 0 ? g.map(x => ({ k: x[0], urls: (x[1] || []).slice() })) : [];
          })(),
          // §九 9-5：作废的旧版留在「历史版本」里（只内部看得到——客户白名单根本不下发 wenxiBills）
          photoHist: (j.wenxiBills || []).filter(b => b && b.superseded).map((b, i) => ({ ver: Number(b.ver) || (i + 1), at: stamp(b.supersededAt || b.at), by: b.by || '',
            urls: [].concat(b.bill || [], b.stamp || [], b.head || [], b.tail || []) })),
          // 2026-09-24 待办 D23（口径审查 2）：盘螺只写吨；客户看「申请 x 吨 · 实收 y 吨」，不出「过磅」「不一致」这类内部说明，内部岗照旧「过磅」
          wLabel: this._guest ? (j.direction === 'out' ? '实提' : '实收') : '过磅',   // 2026-09-24 待办 D23：客户侧出库「实提」、入库「实收」
          rows: (j.rows || []).map(x => ({ spec: specShort(x.spec), p: x.pieces || 0, w: Number(x.weight || 0).toFixed(3), coil: x.cat ? x.cat === '盘螺' : String(x.spec || '').indexOf('盘螺') >= 0,
            ap: actOf[x.spec] ? String(actOf[x.spec].pieces || 0) : '', aw: actOf[x.spec] ? Number(actOf[x.spec].weight || 0).toFixed(3) : '' })) } });
      this._applyState({ st: j.st }, null);
      this._setTitle(j.direction === 'in' ? '存货入库' : '存货出库', j.st, j.direction);   // 2026-09-24 C13-1：标题「对象 · 短状态」（地图 R3、§4.0）
      let pri = null;
      try {
        const PT = require('../../utils/permtable.js');
        const meU = peekMe();
        const acts = meU && !this._guest ? PT.actionsFor(meU, 'custstock', j) : [];
        const pick = acts.filter(a => ['reviewCustStock', 'exportCustStock', 'confirmCustStock'].indexOf(a.action) >= 0)[0];
        if (pick) pri = { action: pick.action, label: { reviewCustStock: '批准入库', exportCustStock: '导出' + (inD ? '入库' : '提货') + '通知单', confirmCustStock: '确认入账' }[pick.action] };
      } catch (e) { pri = null; }
      // 2026-09-23 5.4 返修：已入账的入库，库管「更多」里改库区（权限表 fixCustZone，不动账、直接改）
      let csFix = false;
      try { const meU2 = peekMe(); csFix = !!meU2 && !this._guest && require('../../utils/permtable.js').can(meU2, 'custstock', j, 'fixCustZone'); } catch (e) { csFix = false; }
      let csNoteable = false;   // F1 返修：不一致入账没写说明的，库管事后补写（权限表 noteCustMismatch）
      try { const meU3 = peekMe(); csNoteable = !!meU3 && !this._guest && require('../../utils/permtable.js').can(meU3, 'custstock', j, 'noteCustMismatch'); } catch (e) { csNoteable = false; }
      // 2026-09-24 第 3-4 批 C8 / F7 / F8：「更多」里的例外动作（取自权限表，同服务端 tableGate）；异常态主按钮「解除异常」
      const moreL = [];
      try {
        const meU4 = peekMe();
        const has = a => !!meU4 && require('../../utils/permtable.js').can(meU4, 'custstock', j, a);
        if (csFix) moreL.push({ key: 'zone', t: '改库区' });
        if (!this._guest && has('returnForMore')) moreL.push({ key: 'back', t: '退回补充' });
        if (!this._guest && has('endRetake') && j.status === 'keeper_confirm') moreL.push({ key: 'endrt', t: '结束重拍' });
        if (!this._guest && has('acceptGap')) moreL.push({ key: 'gap', t: '接受缺证' });
        if (this._guest ? j.status === 'completed' : has('reportDiff')) moreL.push({ key: 'diff', t: this._guest ? '报差异' : '开差错单' });
        if (!this._guest && has('markCustException')) moreL.push({ key: 'exc', t: '标为异常', red: true });
        if (!pri && !this._guest && has('clearCustException')) pri = { action: 'clearExc', label: '解除异常' };
        // 2026-09-24 第 5 批 F5：客户按时点（服务端 acts，本公司范围前端判不了）；库管处理改单、F6 现场已停用、导出新版（权限表）
        const gA = this._guest ? (j.acts || []) : [];
        if (gA.indexOf('applyCustChange') >= 0) moreL.push({ key: 'chg', t: '改单' });
        if (gA.indexOf('requestCustChange') >= 0) moreL.push({ key: 'chg', t: '申请变更' });
        if (gA.indexOf('requestCustCancel') >= 0) moreL.push({ key: 'ccl', t: '申请取消' });
        if (gA.indexOf('requestCustPause') >= 0) moreL.push({ key: 'pause', t: '申请暂停' });
        if (gA.indexOf('cancelCustStock') >= 0) moreL.push({ key: 'cancel', t: '撤单', red: true });
        const CHG = { apply: '改单', request: '变更', cancel: '取消申请', pause: '暂停申请' };
        // 有改单在等：先处理它（盖过「导出通知单」——别按旧内容导出去）
        if (!this._guest && has('reviewCustChange')) pri = { action: 'chgReview', label: '处理' + (CHG[(j.changePending || {}).kind] || '改单') };
        // 2026-09-25 审核 5i F5 暂停 P-4：同意暂停后主按钮「现场已暂停」；暂停了以后主按钮「恢复执行」，另两个决定在「更多」
        if (!pri && !this._guest && has('pauseOnSite')) pri = { action: 'pauseOnSite', label: '现场已暂停' };
        if (!pri && !this._guest && has('resumeOnSite')) pri = { action: 'resumeOnSite', label: '恢复执行' };
        if (!this._guest && has('pauseRevise')) moreL.push({ key: 'pzrev', t: '按现场已完成的改' });
        if (!this._guest && has('pauseCancel')) moreL.push({ key: 'pzcancel', t: '整车取消', red: true });
        if (!pri && !this._guest && has('stopNotice')) pri = { action: 'stopNotice', label: '现场已停用' };
        if (!pri && !this._guest && has('exportNoticeV2')) pri = { action: 'noticeV2', label: '导出新版通知单' };
        if (this._guest || (meU4 && (meU4.role === 'keeper' || meU4.role === 'admin'))) moreL.push({ key: 'manual', t: '转人工' });   // 2026-09-27 T5④（规格 §4）：放「更多」最后，前面各项位置不变
      } catch (e) {}
      this.setData({ csPri: pri, csFix: csFix, csNoteable: csNoteable, csMoreList: moreL });
      // 2026-09-26 审核 5dc 57c：补账半屏开着时（没写全 / 对不上之后重取），按差异 id 换成新取的那一行，逐行表、按钮跟着刷新；依据、结果行不动
      if (this.data.rpOpen && this.data.rpD) { const nd = ((this.data.cs && this.data.cs.diffs) || []).find(x => x.id === this.data.rpD.id); if (nd && nd.lc) this.setData({ rpD: nd, rpSt: this._rpSt(nd) }); }
      this._ackNotice();
    }).catch(err => this._loadFail(err));   // 2026-09-27 T7
  },
  // 2026-09-23 5.4 返修：「更多 → 改库区」。改业务单 + 台账追加「库区更正」留痕行（服务端 fixCustZone），办完留在本页
  // 2026-09-23 F1 返修：事后补写现场不一致说明（只追加说明，不动数和账）
  // 渲染复核三批 2：字太少或保存失败，重开弹窗并带回刚写的字，输入不丢
  csAddNote(e, keep) {
    const cs = this.data.cs;
    if (!cs || this.data.csBusy) return;
    // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
    modal({ title: '补写说明', editable: true, placeholderText: '说明', content: keep || '', confirmText: '保存',
      success: m => {
        if (!m.confirm) return;
        const note = String(m.content || '').trim();
        if (note.length < 2) { wx.showToast({ title: '写一句说明', icon: 'none' }); this.csAddNote(null, m.content || ''); return; }
        this.setData({ csBusy: true });
        submitFlow('noteCustMismatch', { id: cs.id, note: note }).then(() => { this.setData({ csBusy: false }); this.okSign('说明已补上'); this.load(); })
          .catch(err => { this.setData({ csBusy: false }); alert('没补上', err); this.csAddNote(null, note); });
      } });
  },
  csMore() {
    const cs = this.data.cs;
    if (!cs || this.data.csBusy) return;
    wx.showActionSheet({ itemList: ['改库区'], success: r => {
      if (r.tapIndex !== 0) return;
      modal({ title: '改库区', editable: true, placeholderText: cs.zone ? '现在：' + cs.zone : '库区', confirmText: '改',
        success: m => {
          if (!m.confirm) return;
          const zone = String(m.content || '').trim();
          if (!zone) { wx.showToast({ title: '写一下放在哪个库区', icon: 'none' }); return; }
          this.setData({ csBusy: true });
          submitFlow('fixCustZone', { id: cs.id, zone: zone, seenRev: Number(cs.rev) || 0 }).then(() => { this.setData({ csBusy: false }); this.okSign('库区已改'); this.load(); })   // 2026-09-24 F12：老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒）
            .catch(err => { this.setData({ csBusy: false }); alert('没改成', err); });
        } });
    } });
  },
  // ── 2026-09-24 第 3-4 批 C8 / F7 / F8：客户存货「更多」半屏（退回补充、标为异常、结束重拍、接受缺证、报差异），就地展开，没填齐按钮置灰 ──
  csMoreOpen() {
    if (!this.data.cs || this.data.csBusy) return;
    if (this.data.csMoreList.length === 1 && this.data.csMoreList[0].key === 'zone') { this.csMore(); return; }
    this.setData({ c8Open: true, c8Key: '', c8Type: '', c8Why: '', c8Spec: '', c8N: '' });
  },
  c8Close() { if (!this.data.csBusy) this.setData({ c8Open: false }); },
  c8Pick(e) {
    const it0 = (this.data.csMoreList || [])[e.currentTarget.dataset.i];   // tapfuzz 抓到：没有「更多」项时直接点
    if (!it0 || !this.data.cs) return;
    const k = it0.key;
    if (k === 'zone') { this.setData({ c8Open: false }); this.csMore(); return; }
    if (k === 'manual') { this.setData({ c8Open: false }); require('../../utils/api.js').openManual(this.data.cs.id, '其他').then(r => { if (r) this.load && this.load(); }); return; }   // 2026-09-27 T5④
    const types = k === 'diff' ? ['少', '多', '错规格', '破损'] : ['资料缺失', '件数差异', '重量异常', '车辆不匹配', '照片不清'];
    const it = this.data.csMoreList[e.currentTarget.dataset.i];
    // 2026-09-24 第 5 批 F5：改单 / 申请变更——按现在的每行改件数、吨数（规格不在这里改）
    // 2026-09-25 审核 5f 第 9 条 / 5i 第 3 条：改单页照申请页——规格也能改、能加行删行，另有车号、司机、司机电话（带着原数据）
    const raw = this._csRaw || {};
    // 2026-09-25 审核 5i F5 暂停 P-4：按现场已完成的改——每行默认带闻喜库已传的实际件数（没传的带原单），规格不改
    const wx0 = ((raw.wenxiBills || []).filter(b => b && b.current !== false).slice(-1)[0] || {}).rows || [];
    const rows = k === 'chg' ? (raw.rows || []).map((x, i) => ({ key: 'r' + i, spec: x.spec, coil: isCoil(x.spec), p: isCoil(x.spec) ? '' : String(x.pieces || ''), w: String(x.weight || '') }))
      : (k === 'pzrev' ? (raw.rows || []).map((x, i) => { const a = wx0.find(y => y && y.spec === x.spec); return { key: 'r' + i, spec: x.spec, fixed: true, coil: isCoil(x.spec), p: isCoil(x.spec) ? '' : String(a ? a.pieces : (x.pieces || '')), w: String(a && a.weight ? a.weight : (x.weight || '')) }; }) : []);
    this._c8RowSeq = rows.length;
    this._c8Phone0 = String(raw.driverPhone || '');   // 2026-09-25 审核 5z 49f：进页时的电话（客户拿到的是打码版），没动就不回传
    this.setData({ c8Truck: String(raw.truck || ''), c8Driver: String(raw.driver || ''), c8Phone: String(raw.driverPhone || ''), c8PhDel: false });
    this.setData({ c8Key: k, c8Type: '', c8Why: '', c8Spec: (this.data.cs.specs[0] || {}).k || '', c8Coil: !!(this.data.cs.specs[0] || {}).coil, c8N: '', c8Types: types, c8Rows: rows,
      c8Btn: { back: '退回', exc: '标为异常', endrt: '结束重拍', gap: '接受缺证', diff: '报差异', chg: '提交' + ((it && it.t) || '改单'), ccl: '申请取消', pause: '申请暂停', cancel: '撤单', pzrev: '按现场改', pzcancel: '整车取消' }[k] || '' });
  },
  c8PickType(e) { this.setData({ c8Type: e.currentTarget.dataset.t }); },
  c8PickSpec(e) { const k = e.currentTarget.dataset.k; this.setData({ c8Spec: k, c8Coil: !!(((this.data.cs && this.data.cs.specs) || []).find(x => x.k === k) || {}).coil, c8N: '' }); },
  onC8Why(e) { this.setData({ c8Why: e.detail.value }); },
  onC8N(e) { this.setData({ c8N: e.detail.value }); },
  onC8Row(e) { const d = e.currentTarget.dataset || {}; if (!(this.data.c8Rows || [])[d.i] || ['spec', 'p', 'w'].indexOf(d.f) < 0 || (d.f === 'spec' && this.data.c8Rows[d.i].fixed)) return; const up = { ['c8Rows[' + d.i + '].' + d.f]: e.detail.value }; if (d.f === 'spec') { const cl = isCoil(e.detail.value); up['c8Rows[' + d.i + '].coil'] = cl; if (cl) up['c8Rows[' + d.i + '].p'] = ''; } this.setData(up); },   // 问139：盘螺行不设件数，改规格即时切换
  c8AddRow() { const rs = (this.data.c8Rows || []).slice(); if (rs.length >= 10) return; this._c8RowSeq = (this._c8RowSeq || rs.length) + 1; rs.push({ key: 'r' + this._c8RowSeq, spec: '', p: '', w: '', coil: false }); this.setData({ c8Rows: rs }); },
  c8DelRow(e) { const rs = (this.data.c8Rows || []).slice(), i = Number(e.currentTarget.dataset.i); if (rs.length <= 1 || !rs[i]) return; rs.splice(i, 1); this.setData({ c8Rows: rs }); },
  onC8Head(e) { const f = e.currentTarget.dataset.f; if (['c8Truck', 'c8Driver', 'c8Phone'].indexOf(f) < 0) return; this.setData(Object.assign({ [f]: e.detail.value }, f === 'c8Phone' ? { c8PhDel: !!this._c8Phone0 && c8PhEmpty(e.detail.value) } : {})); },   // 2026-09-27 66：原有电话改成空——出错误行、提交置灰
  // 2026-09-24 5a / 5b 并进 F12（审核）：客户存货撤单、标异常、解除异常回传所见版本（老单没 rev 按 0）
  c8Submit() {
    const d = this.data, cs = d.cs, k = d.c8Key, why = String(d.c8Why || '').trim();
    if (!cs || !k || d.csBusy) return;
    let act = '', ev = null, ok = '';
    if (k === 'back') { if (!d.c8Type || why.length < 2) return; act = 'returnForMore'; ev = { id: cs.id, to: cs.status === 'keeper_export' ? 'customer' : 'wenxi', type: d.c8Type, note: why }; ok = '已退回'; }
    if (k === 'exc') { if (!d.c8Type || why.length < 2) return; act = 'markCustException'; ev = { id: cs.id, type: d.c8Type, note: why, seenRev: Number(cs.rev) || 0 }; ok = '已标异常'; }
    if (k === 'endrt') { if (why.length < 2) return; act = 'endRetake'; ev = { id: cs.id, reason: why }; ok = '已结束重拍'; }
    if (k === 'gap') { if (why.length < 2) return; act = 'acceptGap'; ev = { id: cs.id, reason: why }; ok = '已接受'; }
    if (k === 'diff') { const n = d.c8Coil ? Number((Number(d.c8N) || 0).toFixed(3)) : Math.round(Number(d.c8N) || 0); if (!d.c8Type || !d.c8Spec || !(n > 0)) return; act = 'reportDiff'; ev = Object.assign({ id: cs.id, spec: d.c8Spec, kind: d.c8Type, note: why }, d.c8Coil ? { weight: n } : { pieces: n }); ok = '已报差异'; }
    // 2026-09-24 第 5 批 F5：原因必填（事前动作）；改单每行件数、吨数要填齐
    if (k === 'chg') {
      const rows = (d.c8Rows || []).map(x => ({ spec: String(x.spec || '').trim(), pieces: isCoil(x.spec) ? 0 : Math.round(Number(x.p) || 0), weight: Number(x.w) || 0 }));
      if (!why || !rows.length || rows.some(x => !x.spec || !(x.weight > 0)) || !String(d.c8Truck || '').trim()) return;
      if (this._c8Phone0 && c8PhEmpty(d.c8Phone)) return;   // 2026-09-27 66：原有电话不能直接删空（没有数字就算空），不提交
      act = cs.status === 'wenxi_pending' ? 'requestCustChange' : 'applyCustChange';
      // 2026-09-25 审核 5z 49f：电话没动（还是进页时的打码版）、改空了、或带 * 的都不回传——服务端按「没改」
      const ph = String(d.c8Phone || '').trim();
      ev = Object.assign({ id: cs.id, rows: rows, truck: String(d.c8Truck || '').trim(), driver: String(d.c8Driver || '').trim(), reason: why }, ph && ph !== this._c8Phone0 && !/\*/.test(ph) ? { driverPhone: ph } : {}); ok = '已提交';
    }
    // 2026-09-25 审核 5i F5 暂停 P-4：按现场已完成的改（只能减）、整车取消——原因必填
    if (k === 'pzrev') {
      const rows = (d.c8Rows || []).map(x => ({ spec: x.spec, pieces: isCoil(x.spec) ? 0 : Math.round(Number(x.p) || 0), weight: Number(x.w) || 0 })).filter(x => x.weight > 0);
      if (why.length < 2 || !rows.length) return;
      act = 'pauseRevise'; ev = { id: cs.id, rows: rows, reason: why, seenRev: Number(cs.rev) || 0 }; ok = '已按现场改';
    }
    if (k === 'pzcancel') { if (why.length < 2) return; act = 'pauseCancel'; ev = { id: cs.id, reason: why, seenRev: Number(cs.rev) || 0 }; ok = '已取消'; }
    if (k === 'ccl') { if (!why) return; act = 'requestCustCancel'; ev = { id: cs.id, reason: why }; ok = '已申请取消'; }
    if (k === 'pause') { if (!why) return; act = 'requestCustPause'; ev = { id: cs.id, reason: why }; ok = '已申请暂停'; }
    if (k === 'cancel') { if (!why) return; act = 'cancelCustStock'; ev = { id: cs.id, reason: why, seenRev: Number(cs.rev) || 0 }; ok = '已撤单'; }
    if (!act) return;
    this.setData({ csBusy: true });
    submitFlow(act, ev).then(() => { this.setData({ csBusy: false, c8Open: false }); this.okSign(ok); this.load(); })
      .catch(err => { this.setData({ csBusy: false }); alert('没办成', err); });
  },
  // ── 2026-09-26 57（规格 §5b）：补账半屏的逐行表——规格（出库带批次、货位）· 原单件吨 · 台账件吨 · 状态字；盘螺（原单件数 0）只写吨 ──
  _lcRows(lc, dir) {
    const w = x => Number(x || 0).toFixed(3);
    return (lc || []).map(x => {
      const coil = isCoil(x.spec) || !(Number(x.want && x.want.pieces) > 0) && !(Number(x.have && x.have.pieces) > 0);
      const q = v => (coil ? '' : (Number(v && v.pieces) || 0) + ' 件 ') + w(v && v.weight) + ' 吨';
      return { k: specShort(x.spec) + (dir === 'out' && x.batch ? '　' + x.batch + (x.slot ? '　' + x.slot : '') : ''), v: '原单 ' + q(x.want) + '　台账 ' + q(x.have) + '　' + x.state,
        state: x.state, red: x.state !== '齐', have0: !(Number(x.have && x.have.pieces) || 0) && !(Math.abs(Number(x.have && x.have.weight) || 0) > 0.0005) };
    });
  },
  // 差异事项那一行右侧（规格 §5b 表）：运维可补「补账 ›」、对不上「台账对不上 ›」；读不出来「暂时办不了，请稍后再试」；库管 / 公司领导「逐行核对 ›」，能处置的照现状（C21 删复核）
  // 2026-09-27 U5（第十一轮落实单；Codex E8）：出库单 / 计划上的转人工件（同客户存货差异区的行；客户那边只状态、处置结果）
  _oDiffRows(a) {
    return (a || []).map(d => {
      const r = { id: d._id || d.id || '', code: d.code || '', t: [d.kind || '转人工', d.act || d.spec || '', this._guest && d.bizCode ? d.bizCode : ''].filter(Boolean).join(' '), src: '',   // 2026-09-27 U6（第十一轮落实单；Codex E11）：客户读服务端映射好的 act
        st: this._guest ? (d.statusLabel || '') : ({ open: '待处置', review: '已关闭', closed: '已关闭' }[d.status] || ''),
        who: this._guest ? (d.post || '') : (d.handler || ''), res: d.result ? d.result + (d.resultNote ? '：' + d.resultNote : '') : '',   // 2026-09-27 U6：客户看接手岗位
        canResolve: !this._guest && !!d.canResolve, manual: true, coil: false, noAdj: false, lc: null };
      r.tail = this._dfTail(r);
      return r;
    });
  },
  _dfTail(d) {
    const adm = getRole() === 'admin';
    const bad = !!d.lc && d.lc.some(x => x.red);
    if (d.canRepair) return '　补账 ›';
    if (d.lineErr) return '　暂时办不了，请稍后再试';
    if (adm && d.lc && bad) return '　台账对不上 ›';
    if (d.canResolve) return '　处置 ›';
    return d.lc ? '　逐行核对 ›' : '';
  },
  _rpSt(d) {
    const dirty = d.lc.some(x => x.state === '多' || x.state === '冲销不配对' || (x.state === '少' && !x.have0));
    const all = d.lc.every(x => !x.red);
    return d.canRepair ? '待补账' : (all ? '' : (dirty ? '台账对不上' : '等运维补账'));
  },
  rpOpenOf(d) {
    const adm = getRole() === 'admin';
    this.setData({ rpOpen: true, rpD: d, rpTitle: adm ? '补账' : '逐行核对', rpSub: d.code + ' ' + ((this.data.cs && this.data.cs.code) || ''),
      rpSt: this._rpSt(d), rpWhy: '', rpRes: '' });
  },
  rpClose() { if (!this.data.csBusy) this.setData({ rpOpen: false }); },
  onRpWhy(e) { this.setData({ rpWhy: e.detail.value }); },
  rpToResolve() { const d = this.data.rpD; this.setData({ rpOpen: false }); if (d) this.setData({ dfOpen: true, dfManual: false, dfId: d.id, dfT: d.code + ' ' + d.t, dfCoil: !!d.coil, dfRes: '', dfRs: d.noAdj ? ['维持', '补发'] : ['维持', '补发', '退库', '调整'], dfN: '', dfWhy: '' }); },
  rpSubmit() {
    const d = this.data.rpD, why = String(this.data.rpWhy || '').trim(), code = (this.data.cs && this.data.cs.code) || '';
    if (!d || !d.canRepair || why.length < 2 || this.data.csBusy) return;
    this.setData({ csBusy: true });
    submitFlow('repairCustLedger', { diffId: d.id, reason: why }).then(r => {
      this.setData({ csBusy: false, rpOpen: false });
      this.okSign(r && r.again ? '已补过' : '已补账');   // 2026-10-04 C21：补账核齐即结案，不再写「等复核」
      this.load();
    }).catch(err => {
      const m = String((err && err.message) || err || '');
      this.setData({ csBusy: false });
      if (/补账没写全/.test(m)) { this.setData({ rpRes: code + '｜补账没写全｜等你再点一次' }); this.load(); return; }
      if (/台账和原单对不上/.test(m)) { this.setData({ rpRes: code + '｜台账对不上｜等运维核实', rpSt: '台账对不上', 'rpD.canRepair': false }); this.load(); return; }   // load 之后 loadCust 里按 id 重取 rpD（57c）
      alert('没办成', err);
    });
  },
  // ── 2026-09-24 第 3-4 批 F8 / F9：差异事项处置（四选一 + 原因必填，退库 / 调整要写几件）；2026-10-04 C21 删复核（处置即结案） ──
  dfAct(e) {
    const d = (e.currentTarget.dataset.o ? (this.data.odiffs || []) : ((this.data.cs && this.data.cs.diffs) || []))[e.currentTarget.dataset.i];   // tapfuzz 抓到：单还没取到时直接点   // 2026-09-27 U5（第十一轮落实单；Codex E8）：data-o = 出库单那块
    if (!d || this.data.csBusy) return;
    if (d.lc && !d.lineErr) { this.rpOpenOf(d); return; }   // 2026-09-26 57：有逐行表的先开补账 / 逐行核对半屏
    // 2026-09-25 返修 47 / 47b：胶囊按服务端 noAdj 出（找不到那一行的只给维持、补发），盘螺读服务端 coil
    if (d.canResolve && d.manual) { this.setData({ dfOpen: true, dfId: d.id, dfT: d.code + ' ' + d.t, dfCoil: false, dfManual: true, dfRes: '', dfRs: ['维持暂停', '已线下处理'], dfN: '', dfWhy: '', dfRef: '', dfPh: [] }); return; }   // 2026-09-27 T5④
    if (d.canResolve) { this.setData({ dfOpen: true, dfId: d.id, dfT: d.code + ' ' + d.t, dfCoil: !!d.coil, dfManual: false, dfRes: '', dfRs: d.noAdj ? ['维持', '补发'] : ['维持', '补发', '退库', '调整'], dfN: '', dfWhy: '' }); return; }
  },
  dfClose() { if (!this.data.csBusy) this.setData({ dfOpen: false }); },
  dfPick(e) { this.setData({ dfRes: e.currentTarget.dataset.t }); },
  onDfN(e) { this.setData({ dfN: e.detail.value }); },
  onDfWhy(e) { this.setData({ dfWhy: e.detail.value }); },
  // 2026-09-27 T5④：已线下处理的凭据——线下单号，或照片（最多 9 张）
  onDfRef(e) { this.setData({ dfRef: e.detail.value }); },
  dfPhoto() {
    if (this.data.csBusy || (this.data.dfPh || []).length >= 9) return;
    wx.chooseMedia({ count: 9 - (this.data.dfPh || []).length, mediaType: ['image'], sizeType: ['compressed'], sourceType: ['album', 'camera'], success: res => {
      this.setData({ csBusy: true });
      UP.prepAll((res.tempFiles || []).map(f => f.tempFilePath)).then(ps => { if (!ps) return Promise.reject(null); return Promise.all(ps.map(fp => wx.cloud.uploadFile({ cloudPath: 'manual/' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + '.jpg', filePath: fp }).then(r => r.fileID))); })
        .then(ids => this.setData({ csBusy: false, dfPh: (this.data.dfPh || []).concat(ids).slice(0, 9) }), err => { this.setData({ csBusy: false }); if (err) alert('上传失败', err); });
    }, fail: () => {} });
  },
  dfSubmit() {
    // 2026-09-25 返修 42：盘螺按吨（可带小数、调整可负）
    const d = this.data, why = String(d.dfWhy || '').trim(), n = d.dfCoil ? Number((Number(d.dfN) || 0).toFixed(3)) : Math.round(Number(d.dfN) || 0);
    if (!d.dfId || !d.dfRes || why.length < 2 || d.csBusy) return;
    if ((d.dfRes === '退库' && !(n > 0)) || (d.dfRes === '调整' && !n)) return;
    if (d.dfManual) {   // 2026-09-27 T5④：只记处置，原单不动；没办成照旧留着填的
      const ref = String(d.dfRef || '').trim(), ph = d.dfPh || [];
      if (d.dfRes === '已线下处理' && !ref && !ph.length) return;
      this.setData({ csBusy: true });
      submitFlow('resolveDiff', { id: d.dfId, result: d.dfRes, reason: why, refNo: ref, photos: ph }).then(() => { this.setData({ csBusy: false, dfOpen: false }); this.okSign('已处置'); this.load(); })
        .catch(err => { this.setData({ csBusy: false }); alert('没办成', err); });
      return;
    }
    this.setData({ csBusy: true });
    submitFlow('resolveDiff', Object.assign({ id: d.dfId, result: d.dfRes, reason: why }, d.dfCoil ? { weight: n || undefined } : { pieces: n || undefined })).then(() => { this.setData({ csBusy: false, dfOpen: false }); this.okSign('已处置'); this.load(); })
      .catch(err => { this.setData({ csBusy: false }); alert('没办成', err); });
  },
  csPrimary() {
    const p = this.data.csPri, cs = this.data.cs;
    if (!p || !cs || this.data.csBusy) return;
    const done = t => { this.setData({ csBusy: false }); this.okSign(t); this.load(); };
    const fail = (t, err) => { this.setData({ csBusy: false }); wx.hideLoading(); alert(t, err); };
    // 2026-09-24 第 5 批 F5：处理客户的改单 / 变更 / 取消 / 暂停——同意带所见版本；退回要写一句（客户看得到）
    if (p.action === 'chgReview') {
      wx.showActionSheet({ itemList: ['同意', '退回'], success: r => {
        if (r.tapIndex === 0) { this.setData({ csBusy: true }); submitFlow('reviewCustChange', { id: cs.id, pass: true, seenRev: Number(cs.rev) || 0 }).then(() => done('已同意')).catch(err => fail('没办成', err)); return; }
        modal({ title: '退回', editable: true, placeholderText: '原因', confirmText: '退回', success: m => {
          if (!m.confirm) return; const n = String(m.content || '').trim();
          if (n.length < 2) { wx.showToast({ title: '写一句为什么', icon: 'none' }); return; }
          this.setData({ csBusy: true }); submitFlow('reviewCustChange', { id: cs.id, pass: false, note: n, seenRev: Number(cs.rev) || 0 }).then(() => done('已退回')).catch(err => fail('没办成', err)); } });
      } });
      return;
    }
    // 2026-09-25 审核 5i F5 暂停 P-4：现场已暂停 / 恢复执行——怎么通知的、通知了谁（恢复另写原因），同「现场已停用」
    if (p.action === 'pauseOnSite' || p.action === 'resumeOnSite') {
      const ways = ['电话', '微信', '当面'], resume = p.action === 'resumeOnSite';
      wx.showActionSheet({ itemList: ways, success: r => {
        modal({ title: '通知了谁', editable: true, placeholderText: '单位　姓名', confirmText: resume ? '下一步' : '现场已暂停', success: m => {
          if (!m.confirm) return; const w = String(m.content || '').trim();
          if (w.length < 2) { wx.showToast({ title: '写通知了谁', icon: 'none' }); return; }
          const go = why => { this.setData({ csBusy: true }); submitFlow(p.action, Object.assign({ id: cs.id, how: ways[r.tapIndex], who: w, seenRev: Number(cs.rev) || 0 }, resume ? { reason: why } : {})).then(() => done(resume ? '已恢复' : '已暂停')).catch(err => fail('没办成', err)); };
          if (!resume) { go(''); return; }
          modal({ title: '恢复执行', editable: true, placeholderText: '原因', confirmText: '恢复执行', success: m2 => {
            const why = String((m2 && m2.content) || '').trim();
            if (!m2.confirm) return; if (why.length < 2) { wx.showToast({ title: '写一句原因', icon: 'none' }); return; }
            go(why); } });
        } });
      } });
      return;
    }
    // F6：现场已停用——方式、通知了谁都要有
    if (p.action === 'stopNotice') {
      const ways = ['电话', '微信', '当面'];
      wx.showActionSheet({ itemList: ways, success: r => {
        modal({ title: '通知了谁', editable: true, placeholderText: '单位　姓名', confirmText: '现场已停用', success: m => {
          if (!m.confirm) return; const w = String(m.content || '').trim();
          if (w.length < 2) { wx.showToast({ title: '写通知了谁', icon: 'none' }); return; }
          this.setData({ csBusy: true }); submitFlow('stopNotice', { id: cs.id, how: ways[r.tapIndex], who: w, seenRev: Number(cs.rev) || 0 }).then(() => done('已停用')).catch(err => fail('没办成', err)); } });
      } });
      return;
    }
    // F6：导出新版——同导出通知单：先生成给他看，再转闻喜库
    if (p.action === 'noticeV2') {
      this.setData({ csBusy: true });
      wx.showLoading({ title: '生成通知单', mask: true });
      // 2026-09-25 审核 5f F6：生成也带所见版本；生成会加 rev，「导出新版」用生成回来的新版本号
      let rv = Number(cs.rev) || 0;
      wx.cloud.callFunction({ name: 'export', data: { type: 'custstocknotice', jobId: cs.id, seenRev: Number(rv) || 0 } }).then(r => {
        const d = r && r.result; if (!d || !d.ok) throw new Error((d && d.msg) || '生成失败');
        rv = Number(d.rev) || 0;
        this.setData({ 'cs.rev': rv });
        return openFile(d, 'xlsx');
      }).then(() => submitFlow('exportNoticeV2', { id: cs.id, seenRev: Number(rv) || 0 })).then(() => done('已导出新版'))
        .catch(err => fail('新版没能导出', err));
      return;
    }
    if (p.action === 'clearExc') {   // 2026-09-24 C8：解除异常要写一句怎么处理的，回到标之前那一步
      modal({ title: '解除异常', editable: true, placeholderText: '处理说明', confirmText: '解除', success: m => {
        if (!m.confirm) return;
        const note = String(m.content || '').trim();
        if (note.length < 2) { wx.showToast({ title: '写一句怎么处理的', icon: 'none' }); return; }
        this.setData({ csBusy: true });
        submitFlow('clearCustException', { id: cs.id, note: note, seenRev: Number(cs.rev) || 0 }).then(() => done('已解除')).catch(err => fail('没解除', err)); } });
      return;
    }
    if (p.action === 'reviewCustStock') {
      modal({ title: '批准入库', content: '批准后库管导出入库通知单。', confirmText: '批准', success: m => {
        if (!m.confirm) return; this.setData({ csBusy: true });
        submitFlow('reviewCustStock', { id: cs.id, pass: true }).then(() => done('已批准')).catch(err => fail('审批失败', err)); } });
      return;
    }
    if (p.action === 'confirmCustStock') {
      // 2026-09-23 F1：现场与申请不一致的，先问一句说明（选填，不拦入账——F1 返修）
      if (cs.mismatch && !this._csNote) {
        modal({ title: '现场与申请不一致', editable: true, placeholderText: '说明', confirmText: '下一步',
          success: m => {
            if (!m.confirm) return;
            const note = String(m.content || '').trim();
            // F1 返修（审核，用户铁律 §12.y 事后只能记）：说明选填，空着也照现场数入账
            this._csNote = note || ' '; this.csPrimary();
          } });
        return;
      }
      const cNote = String(this._csNote || '').trim(); this._csNote = '';
      const go2 = zone => { this.setData({ csBusy: true }); submitFlow('confirmCustStock', { id: cs.id, zone: zone || '', note: cNote }).then(() => done(cs.direction === 'in' ? '已入账' : '已出账')).catch(err => fail('确认失败', err)); };
      // 2026-09-23 待办 5.4（L4）：入库确认时填库区
      if (cs.direction === 'in') {
        wx.showModal({ title: '确认入账　放在哪个库区', editable: true, placeholderText: '库区', confirmText: '确认', success: m => {
          if (!m.confirm) return;
          const zone = String(m.content || '').trim();
          // 2026-09-23 5.4 返修（审核）：到货是已发生的事，不能因少填库区拦入账——库区选填，没填的显示「未填库区」、可事后「改库区」补
          go2(zone); } });
        return;
      }
      modal({ title: '确认出账', content: '确认后按闻喜库现场数量扣减客户存货，不能重复确认。', confirmText: '确认', success: m => { if (m.confirm) go2(''); } });
      return;
    }
    if (p.action === 'exportCustStock') {
      // 就地导出通知单：同存货页 exportNotice——先出文件给他看，再记「已导出」
      this.setData({ csBusy: true });
      wx.showLoading({ title: '生成通知单', mask: true });
      // 2026-09-25 审核 5f F6：生成也带所见版本；生成会加 rev，「转闻喜库」用生成回来的新版本号
      let rv = Number(cs.rev) || 0;
      wx.cloud.callFunction({ name: 'export', data: { type: 'custstocknotice', jobId: cs.id, seenRev: Number(rv) || 0 } }).then(r => {
        const d = r && r.result; if (!d || !d.ok) throw new Error((d && d.msg) || '生成失败');
        rv = Number(d.rev) || 0;
        this.setData({ 'cs.rev': rv });
        return openFile(d, 'xlsx');
      }).then(() => submitFlow('exportCustStock', { id: cs.id, seenRev: Number(rv) || 0 })).then(() => done('已导出'))   // 2026-09-24 第 1-2 批 F12：回传所见版本；老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒）
        .catch(err => fail('通知单没能导出', err));
    }
  },
  // 领导驳回：在「更多」里，必填原因（客户看得到）
  csRejOpen() { this.setData({ csRejOpen: true, csRejWhy: '' }); },
  csRejClose() { if (!this.data.csBusy) this.setData({ csRejOpen: false }); },
  onCsRejWhy(e) { this.setData({ csRejWhy: e.detail.value }); },
  csReject() {
    const why = String(this.data.csRejWhy || '').trim();
    if (!this.data.cs || why.length < 2 || this.data.csBusy) return;   // tapfuzz 抓到：没取到这张单时直接点
    this.setData({ csBusy: true });
    submitFlow('reviewCustStock', { id: this.data.cs.id, pass: false, note: why })
      .then(() => { this.setData({ csBusy: false, csRejOpen: false }); this.okSign('已驳回'); this.load(); })
      .catch(err => { this.setData({ csBusy: false }); alert('驳回失败', err); });
  },
  openSettleOrder(e) {
    const id = e.currentTarget.dataset.id;
    if (id) go('navigateTo', '/pages/detail/index?id=' + id + '&from=detail', { what: '出库单详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },
  openSettle() {
    const no = this.data.o && this.data.o.saleSettleNo;
    if (no && !this._guest) go('navigateTo', '/pages/detail/index?settle=' + encodeURIComponent(no) + '&from=detail', { what: '结算单', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },
  openPlanOrder(e) {
    const id = e.currentTarget.dataset.id;
    if (id) go('navigateTo', '/pages/detail/index?id=' + id + '&from=detail', { what: '出库单详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },

  // ── 2026-09-23 待办 3.3（规格-统一详情页模板 D1/D2/D3/D5/D6/D7） ──
  // ② 状态行：现在是什么 · 等谁 · 已多久 / 下一步（数据是服务端 stateView 给的 d.st，3.2）；
  // ⑨ 主按钮：只给当前处理人，按钮取自权限状态表（utils/permtable.js，1.3），页面不自己判「谁能点」；
  // ⑧ 操作记录：并进状态变更条目「{从} → {到} · {原因}」。
  // 2026-09-24 C13-1（地图 §4.0）：标题只管「到哪一步」，谁在状态行写；状态字读服务端 st，不写死
  _setTitle(obj, st, dir) {
    const s = require('../../utils/stview.js').short(st, dir);
    try { wx.setNavigationBarTitle({ title: s ? obj + '　' + s : obj }); } catch (e) {}
  },
  _applyState(d, meU) {
    const st = d && d.st;
    if (!st) { this.setData({ stRow: null, stPri: null }); return; }
    const STV = require('../../utils/stview.js');   // 2026-09-24 C6：点和「等谁」和各列表同一份（utils/stview.js）
    const dot = STV.dot(st);
    // 2026-09-23 返修 Q4（审核定，D10）：「已多久」和超时变琥珀按**工作日**算——周末、法定假流过的时间不计（utils/holiday.js，只读显示）
    const ms = st.enteredAt ? require('../../utils/holiday.js').workMsBetween(new Date(st.enteredAt).getTime(), Date.now()) : 0;
    // 2026-11-17 问1165：不满 1 小时写「已 N 分钟」（至少 1），1 小时起照旧「已 N 小时」，满 1 个工作日照旧；原式 Math.max(1, floor(ms/3600000)) 会把 6 分钟写成「已 1 小时」
    const age = (!st.done && ms > 0) ? ('已 ' + (ms >= 86400000 ? Math.floor(ms / 86400000) + ' 个工作日' : (ms < 3600000 ? Math.max(1, Math.floor(ms / 60000)) + ' 分钟' : Math.floor(ms / 3600000) + ' 小时'))) : '';
    const wait = STV.wait(st);
    const line2 = (st.code === 'rejected' && st.reason) ? ('驳回原因：' + st.reason) : ((!st.done && st.next) ? ('下一步：' + st.next) : '');
    // 超过提醒阈值（4.2 / D10：24 小时，按工作日算）变琥珀
    const stRow = { dot: dot, label: st.label, wait: wait, age: age, late: !st.done && ms > 86400000, line2: line2 };
    // V2 丙 06（设计 a23b3d6）：本页办完重取、状态真变了才放一次——变成通过 / 完成（绿）＝fxok，变成退回＝fxbk；首次进页不放
    const prevCode = this._fxStCode; this._fxStCode = st.code;
    if (prevCode && prevCode !== st.code) stRow.fx = st.code === 'rejected' ? 'fxbk' : (STV.tone(st) === 'green' ? 'fxok' : '');
    let stPri = null;
    try {
      const PT = require('../../utils/permtable.js');
      const ctx = Array.isArray(d.wbMissing) ? { wbDone: d.wbMissing.length === 0 } : undefined;
      const acts = meU ? PT.actionsFor(meU, 'order', d, ctx) : [];
      const pick = acts.filter(a => a.action === 'keeperConfirmBill' || a.action === 'issueSaleBill')[0];   // 2026-09-29 审核（用户：「库管不需要再拍照核实到货」）：钉底主按钮不再取「核实到货」
      if (pick) stPri = { action: pick.action, label: pick.label };   // 2026-09-23 第二类：入库 / 直发的「核实到货」（表里 when:inUnverified）；文案用表里的
    } catch (e) { stPri = null; }
    // ⑧ 状态变更条目并进操作记录（按时间倒序，和原来一样新的在上）
    const stLogs = (st.hist || []).map(h => ({ t: stamp(h.at), by: h.by || '', act: '状态 ' + (h.fromLabel || '—') + ' → ' + (h.toLabel || ''), note: h.reason || '', sign: '', st: true }));
    const logs = stLogs.length ? (this.data.logs || []).filter(l => !l.st).concat(stLogs).sort((a, b) => (a.t < b.t ? 1 : (a.t > b.t ? -1 : 0))) : (this.data.logs || []);
    this.setData({ stRow: stRow, stPri: stPri, logs: logs, logsShown: this.data.allLogs ? logs : logs.slice(0, 2) });
  },
  // ⑨ 主按钮：做完留在本页——重取本单、状态行立即变、描个对勾（D6，不跳走、不 reLaunch）
  doPrimary() {
    const p = this.data.stPri, id = this.data.id;   // 本页单号在 data.id（data.o 是整理过的显示数据，不带 _id）
    if (!p || !id || this._priBusy) return;
    if (p.action === 'keeperConfirmBill') {
      modal({ title: '确认无误', content: '这单实发与盖章单核对无误？确认后转业务经理开结算。', confirmText: '确认无误', success: m => {
        if (!m.confirm) return;
        this._priBusy = true;
        wx.showLoading({ title: '处理中', mask: true });
        submitFlow('keeperConfirmBill', { id: id }).then(() => {
          wx.hideLoading(); this._priBusy = false; this.okSign('已确认'); this.load();
        }).catch(err => { wx.hideLoading(); this._priBusy = false; alert('确认失败', err); });
      } });
      return;
    }
    if (p.action === 'issueSaleBill') this.openSale();
  },

  // ── 2026-09-23 待办 3.3（规格 §四-5「做完留在本页」）：开销售结算单就地开，不再跳提货页 ──
  // 行：按规格合并；吨数＝本单行上的（库房出库单传齐后就是实发，锁住只定价——同提货页 saleRowsOf），单价默认出库时的报价。
  // 确认文案、开单后提醒、导出分派走 utils/salebill.js，与提货页逐字同一份。
  openSale() {
    const o = this.data.o || {}, raw = this._items || [];
    const seen = {}, rows = [];
    raw.forEach(function (it) {
      const sp = String(it.spec || '');
      if (!sp) return;
      const w = Number(it.weight || 0);
      const q = Number(it.quotePrice !== undefined && it.quotePrice !== null && it.quotePrice !== '' ? it.quotePrice : (it.salePrice || 0));
      if (seen[sp] !== undefined) { rows[seen[sp]].planW += w; rows[seen[sp]].srcW.push(w); if (!rows[seen[sp]].planP && q) rows[seen[sp]].planP = q; return; }
      seen[sp] = rows.length;
      rows.push({ spec: sp, disp: /^[Φφ]/.test(sp) ? specShort(sp) : sp, planW: w, planP: q, wChg: false, pChg: false,
        srcW: [w] });   // 2026-10-03 清单 206：合并前各行吨数，金额按服务端 spreadBySpec 摊回各行再逐行到分（utils/salebill.js calc）
    });
    const locked = !!o.wbDone;
    rows.forEach(function (x) { x.locked = locked; x.wText = x.planW.toFixed(3); x.pText = x.planP > 0 ? String(x.planP) : ''; });
    const r = SB.calc(rows);
    // 2026-10-04 用户定第 2 条：分公司 / 科室领导不导财务对账表，「财务对账单」不出（服务端 export 同样拒）
    let finX = false;
    try { finX = !!require('../../utils/orgunits.js').scopeTag(peekMe()); } catch (e) { finX = true; }
    this.setData({ finX: finX, sbOpen: true, sbRows: r.rows, sbW: r.saleW, sbAmt: r.saleAmt, sbChg: r.saleChg, sbBusy: false });
  },
  closeSale() { if (this.data.sbBusy) return; this.setData({ sbOpen: false }); },
  _saleSet(rows) { const r = SB.calc(rows); this.setData({ sbRows: r.rows, sbW: r.saleW, sbAmt: r.saleAmt, sbChg: r.saleChg }); },
  onSaleW(e) {
    const i = Number(e.currentTarget.dataset.i), rows = (this.data.sbRows || []).slice();
    if (!rows[i]) return;
    const v = String(e.detail.value || '');
    rows[i] = Object.assign({}, rows[i], { wText: v, wChg: Math.abs((Number(v) || 0) - rows[i].planW) > 0.0005 });
    this._saleSet(rows);
  },
  onSaleP(e) {
    const i = Number(e.currentTarget.dataset.i), rows = (this.data.sbRows || []).slice();
    if (!rows[i]) return;
    const v = String(e.detail.value || '');
    rows[i] = Object.assign({}, rows[i], { pText: v, pChg: Math.abs((Number(v) || 0) - rows[i].planP) > 0.0005 });
    this._saleSet(rows);
  },
  resetSale() {
    this._saleSet((this.data.sbRows || []).map(r => Object.assign({}, r, { wText: r.planW.toFixed(3),
      pText: r.planP > 0 ? String(r.planP) : '', wChg: false, pChg: false })));
  },
  // 导出即结算：先把账定死，再出纸（顺序同提货页）。开完留在本页：重取本单、状态行变、对勾
  doSale(e) {
    if (this.data.sbBusy) return;
    const fmt = SB.normFmt(e.currentTarget.dataset.f), id = this.data.id, rows = this.data.sbRows || [];
    const bad = SB.badCount(rows);
    if (bad) { wx.showToast({ title: '还有 ' + bad + ' 行吨数或单价没填', icon: 'none' }); return; }
    modal({
      title: '开销售结算单',
      content: SB.confirmText(rows, this.data.sbW, this.data.sbAmt),
      confirmText: '开单导出',   // showModal 按钮最多 4 个字
      success: m => {
        if (!m.confirm) return;
        this.setData({ sbBusy: true });
        wx.showLoading({ title: '开单中', mask: true });
        askNotice().then(() => LGU.lossSubmit('issueSaleBill', SB.payload(id, rows), { card: true, dialog: true })).then(res => {
          wx.hideLoading();
          if (res && (res.lossPending || res.lossCancelled)) { this.setData({ sbBusy: false, sbOpen: false }); this.load(); return; }   // 2026-10-16 G08：亏损单送领导确认——没开成单，不导出
          this.setData({ sbBusy: false, sbOpen: false });
          this.okSign('已开单'); this.load();
          SB.afterIssue(res, modal);
          return SB.exportAs(fmt, id, this);
        }).catch(err => {
          wx.hideLoading();
          this.setData({ sbBusy: false });
          alert('开单失败', err);
        });
      }
    });
  },

  // ── 2026-09-23 待办 3.3 D5（规格-统一详情页模板 §五-3）：例外动作不进钉底栏，收进「更多」半屏 ──
  // 核实到货 / 放行（豁免盖章）/ 封账关闭 / 申请恢复 —— 「这单走不下去了」的出路，不是日常下一步。
  // 权限照现有（不新增）：每一项的显示条件与原来页中那一块逐字相同，服务端各自那道闸照旧。
  // 已豁免 / 已封账关闭 两块是**永久告知**（翻这单要一眼看出来），留在页中，不收。
  _applyMore() {
    const d = this.data, o = d.o || {};
    const list = [];
    const noteOk = !o.voided && !d.locked;   // 生成送货单：原来钉底栏的条件
    // 2026-09-23 待办 1.16 D42（用户定「提示语全部删掉」）：菜单项下的解释小字 note 删，只留 label
    if (noteOk) list.push({ key: 'note', label: '生成送货单' });
    if (d.canSeal && o.wbRequired && !o.wbDone && !o.wbWaived && o.isSale) list.push({ key: 'waive', label: '放行（不再要盖章出库单）', why: true });
    if (d.canSeal && !o.voided && !o.todoSealed && !(d.stRow && d.stRow.dot === 'ok')) list.push({ key: 'seal', label: '封账关闭', why: true });
    if (d.canApply && o.voided) list.push({ key: 'unvoid', label: '申请恢复', red: true });
    if (d.canManual) list.push({ key: 'manual', label: '转人工' });   // 2026-09-27 U5（第十一轮落实单；Codex E8）
    if (d.canBackSales) list.push({ key: 'sfix', label: '退回补充', why: true });   // 2026-10-05 甲-1 D08（定稿 4-1 ②）
    const exc = list.filter(x => x.key !== 'note').length;
    // 只有「生成送货单」一项时左钮照旧直接生成；有例外动作时左钮变「更多 ···」
    this.setData({ moreList: list, moreBtn: exc > 0 ? '更多…' : (noteOk ? '生成送货单' : ''), moreKey: '', moreWhy: '', moreErr: '', sfField: '', sfSeg: 'sales', sfType: '', sfTruck: '' });
  },
  tapMoreBtn() {
    const l = this.data.moreList || [];
    if (l.length === 1 && l[0].key === 'note') { this.genNote(); return; }
    this.setData({ moreOpen: true, moreKey: '', moreWhy: '', moreErr: '', sfField: '', sfSeg: 'sales', sfType: '', sfTruck: '' });
  },
  closeMore() { if (this.data.moreBusy) return; this.setData({ moreOpen: false }); },
  pickMore(e) {
    const it = (this.data.moreList || [])[Number(e.currentTarget.dataset.i)];
    if (!it) return;
    if (it.why) { this.setData({ moreKey: it.key, moreWhy: '', moreErr: '', sfField: '', sfSeg: 'sales', sfType: '', sfTruck: '' }); return; }   // 要写原因的在半屏里就地展开
    this.setData({ moreOpen: false });
    if (it.key === 'note') this.genNote();
    else if (it.key === 'unvoid') this.applyUnvoid();
    else if (it.key === 'manual') require('../../utils/api.js').openManual(this.data.id, '其他', { biz: 'order' }).then(r => { if (r) this.load(); });   // 2026-09-27 U5（第十一轮落实单；Codex E8）
  },
  // 2026-10-05 甲-1 D08 补：分段切换；问题类型、车号（多车才选）
  sfSegTap(e) { if (this.data.moreBusy) return; const g = e.currentTarget.dataset.s; if (g === 'wenxi' || g === 'sales') this.setData({ sfSeg: g, moreErr: '' }); },
  sfPickType(e) { const t = e.currentTarget.dataset.t; if (SF_TYPES.indexOf(t) >= 0) this.setData({ sfType: t, moreErr: '' }); },
  sfPickTruck(e) { this.setData({ sfTruck: String(e.currentTarget.dataset.t || ''), moreErr: '' }); },
  onMoreWhy(e) { this.setData({ moreWhy: e.detail.value, moreErr: '' }); },
  // 2026-10-05 甲-1 D08：「缺少 ›」选一项（服务端只收这四项：司机、司机电话、证件号、车号）
  sfPick() {
    if (this.data.moreBusy) return;
    wx.showActionSheet({ itemList: SF_FIELDS.map(x => x.t), success: r => { const f = SF_FIELDS[r.tapIndex]; if (f) this.setData({ sfField: f.k, sfFieldT: f.t, moreErr: '' }); }, fail() {} });
  },
  // 不弹确认：全部依靠「必填原因」这道关（同原来页中放行那块，设计定、审核认），服务端 why.length < 2 照旧拦
  submitMore() {
    const k = this.data.moreKey, why = String(this.data.moreWhy || '').trim();
    if (this.data.moreBusy || !k) return;
    if (k === 'sfix' && this.data.sfSeg === 'wenxi') {   // 2026-10-05 甲-1 D08 补：退闻喜库重拍（服务端 returnOrderToWenxi，retake 总开关关着回 manual，照重拍关闭那样弹原话＋转人工）
      const multi = (this.data.wbCars || []).length > 1;
      if (!this.data.sfType || why.length < 2 || (multi && !this.data.sfTruck)) return;
      this.setData({ moreBusy: true, moreErr: '' });
      submitFlow('returnForMore', Object.assign({ docKind: 'order', to: 'wenxi', id: this.data.id, type: this.data.sfType, note: why }, this.data.sfTruck ? { truck: this.data.sfTruck } : {})).then(() => {
        this.setData({ moreBusy: false, moreOpen: false });
        this.okSign('已退回'); this.load();
      }).catch(err => {
        if (err && err.manual) { this.setData({ moreBusy: false }); alert('没办成', err); return; }
        if (err && err.unknown) alert('', err, { form: true });   // 终版合并：结果未明接共用三条出路（提交三态，同 wsf ⑥）
        this.setData({ moreBusy: false, moreErr: String((err && err.message) || err) });
      });
      return;
    }
    if (k === 'sfix') {   // 2026-10-05 甲-1 D08：退给业务经理补资料（服务端 returnOrderToSales；缺关键事实的服务端自动转标异常，回 toException）
      if (!this.data.sfField || why.length < 2) return;
      this.setData({ moreBusy: true, moreErr: '' });
      submitFlow('returnForMore', { docKind: 'order', to: 'sales', id: this.data.id, type: '资料缺失', note: why, fields: [this.data.sfField], seenRev: Number(this.data.oRev) || 0 }).then(r => {
        this.setData({ moreBusy: false, moreOpen: false });
        this.okSign(r && r.toException ? '已标异常' : '已退回'); this.load();
      }).catch(err => {
        if (err && err.unknown) alert('', err, { form: true });   // 终版合并：结果未明接共用三条出路（提交三态，同 wsf ⑥）
        this.setData({ moreBusy: false, moreErr: String((err && err.message) || err) });
      });
      return;
    }
    if (why.length < 2) { this.setData({ moreErr: k === 'waive' ? '写一句为什么放行' : '写一句为什么关掉（半年后翻账要靠它）' }); return; }
    this.setData({ moreBusy: true, moreErr: '' });
    const p = k === 'waive' ? submitFlow('waiveWb', { id: this.data.id, why: why }) : submitFlow('sealTodo', { id: this.data.id, why: why });
    p.then(() => {
      this.setData({ moreBusy: false, moreOpen: false });
      this.okSign(k === 'waive' ? '已放行' : '已关闭'); this.load();
    }).catch(err => { if (err && err.unknown) alert('', err, { form: true });   // 2026-10-05 wsf ⑥补：结果未明，弹层里原字照留，另接共用三条出路，同结果未明共用提示
      this.setData({ moreBusy: false, moreErr: String((err && err.message) || err) }); });
  },

  // ---------- 车辆照片（按车：车头/车尾/卸货）----------
  tapCarSlot(e) {
    const src = e.currentTarget.dataset.src;
    if (src) { this.previewCarPhoto(e); return; }
    if (this.data.canCarMedia) { this.pickCarPhoto(e); return; }
    // 传不了就说清楚归谁传，别让人对着「＋」干点（马超 2026-09-13「入库照片无法上传」）
    wx.showToast({
      title: this.data.o && this.data.o.mode === 'in' ? '入库照片由库管或物采传' : '出库照片由库管或业务经理传',
      icon: 'none'
    });
  },
  pickCarPhoto(e) {
    if (!this.data.canCarMedia || this.data.carBusy) return;
    const truck = e.currentTarget.dataset.truck;
    const field = e.currentTarget.dataset.field;
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sizeType: ['original', 'compressed'], sourceType: ['album', 'camera'],
      success: res => {
        this.setData({ carBusy: true });
        UP.prep(res.tempFiles[0].tempFilePath).then(fp => {
          if (!fp) { this.setData({ carBusy: false }); return Promise.reject(null); }
          wx.showLoading({ title: '上传中', mask: true });
          return wx.cloud.uploadFile({ cloudPath: 'carphoto/' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + '.jpg', filePath: fp });
        })
          .then(r => call('carMedia', { id: this.data.id, op: 'set', truck: truck, field: field, files: [r.fileID] }))
          .then(() => { wx.hideLoading(); this.setData({ carBusy: false }); dropCache(); this.load(); })
          .catch(err => { wx.hideLoading(); this.setData({ carBusy: false }); if (err) alert('上传失败', err); });
      },
      fail: () => {}
    });
  },
  previewCarPhoto(e) {
    const src = e.currentTarget.dataset.src;
    if (!src) return;
    const urls = [];
    (this.data.carCars || []).forEach(function (c) {
      [c.head, c.tail, c.unload].forEach(function (x) { if (x) urls.push(x); });
    });
    wx.previewImage({ current: src, urls: urls.length ? urls : [src] });
  },

  // ---------- 物流轨迹（按车，可多张）----------
  addTracks(e) {
    if (!this.data.canCarMedia || this.data.carBusy) return;
    const truck = e.currentTarget.dataset.truck;
    wx.chooseMedia({
      count: 9, mediaType: ['image'], sizeType: ['original', 'compressed'], sourceType: ['album', 'camera'],
      success: res => {
        const raw = res.tempFiles || [];
        if (!raw.length) return;
        this.setData({ carBusy: true });
        const ids = [];
        let files = [];
        const up = (i) => {
          if (i >= files.length) {
            return call('carMedia', { id: this.data.id, op: 'addTracks', truck: truck, files: ids });
          }
          wx.showLoading({ title: '上传中 ' + (i + 1) + '/' + files.length, mask: true });
          return wx.cloud.uploadFile({ cloudPath: 'track/' + Date.now() + '-' + i + '.jpg', filePath: files[i] })
            .then(r => { ids.push(r.fileID); return up(i + 1); });
        };
        UP.prepAll(raw.map(f => f.tempFilePath)).then(ps => { if (!ps) return Promise.reject(null); files = ps; return up(0); })
          .then(() => { wx.hideLoading(); this.setData({ carBusy: false }); dropCache(); this.load(); })
          .catch(err => { wx.hideLoading(); this.setData({ carBusy: false }); if (err) alert('上传失败', err); });
      },
      fail: () => {}
    });
  },
  previewTrack(e) {
    const truck = e.currentTarget.dataset.truck;
    const src = e.currentTarget.dataset.src;
    let urls = [src];
    (this.data.carCars || []).forEach(function (c) { if (c.truck === truck) urls = c.tracks; });
    wx.previewImage({ current: src, urls: urls });
  },
  removeTrack(e) {
    if (!this.data.canCarMedia) return;
    const truck = e.currentTarget.dataset.truck;
    const src = e.currentTarget.dataset.src;
    modal({
      title: '删除这张轨迹', content: '确定删除这张物流轨迹截图？',
      confirmText: '删除', danger: true,   // 走查 E8
      success: m => {
        if (!m.confirm) return;
        wx.showLoading({ title: '处理中', mask: true });
        call('carMedia', { id: this.data.id, op: 'removeTrack', truck: truck, fileID: src })
          .then(() => { wx.hideLoading(); dropCache(); this.load(); })
          .catch(err => { wx.hideLoading(); alert('删除失败', err); });
      }
    });
  },
  exportTracks(e) {
    const truck = (e && e.currentTarget && e.currentTarget.dataset.truck) || '';
    wx.showLoading({ title: '打包中', mask: true });
    wx.cloud.callFunction({ name: 'export', data: { type: 'tracks', orderId: this.data.id, truck: truck } })
      .then(r => {
        const rr = (r && r.result) || {};
        if (!rr.ok) { wx.hideLoading(); alert('导出失败', rr.msg || '打包失败'); return; }
        // 问768：云端已随结果带回临时链接就不再换一趟；没带才退回向云端换
        return (rr.url ? Promise.resolve(rr.url) : wx.cloud.getTempFileURL({ fileList: [rr.fileID] }).then(u => (u.fileList && u.fileList[0] && u.fileList[0].tempFileURL) || '')).then(url => {
          wx.hideLoading();
          if (wx.saveFileToDisk) {
            wx.cloud.downloadFile({ fileID: rr.fileID })
              .then(dd => wx.saveFileToDisk({
                filePath: dd.tempFilePath, fileName: rr.fileName,
                success: () => this.okSign('已保存'),
                fail: () => this._trackLink(url, rr.count)
              }))
              .catch(() => this._trackLink(url, rr.count));
          } else {
            this._trackLink(url, rr.count);
          }
        });
      })
      .catch(err => { wx.hideLoading(); alert('导出失败', err); });
  },
  _trackLink(url, count) {
    if (url) wx.setClipboardData({ data: url, success: () => {} });
    modal({
      title: '物流轨迹已打包',
      content: '共 ' + (count || 0) + ' 张。下载链接已复制，2 小时内在电脑或手机浏览器打开即可下载 ZIP 压缩包。',
      showCancel: false, confirmText: '知道了'
    });
  },

  // §九：历史版本点开，看那一版全部照片
  previewCsHist(e) {
    const v = Number(e.currentTarget.dataset.v), h = ((this.data.cs && this.data.cs.photoHist) || []).filter(x => x.ver === v)[0];
    if (h && h.urls.length) wx.previewImage({ current: h.urls[0], urls: h.urls });
  },
  // C9：客户存货现场凭证点开大图，同一组内左右翻
  previewCs(e) {
    const k = e.currentTarget.dataset.k, g = ((this.data.cs && this.data.cs.photoGroups) || []).filter(x => x.k === k)[0];
    if (g && g.urls.length) wx.previewImage({ current: e.currentTarget.dataset.src, urls: g.urls });
  },
  preview(e) {
    const o = this.data.o;
    if (!o || !(o.photos && o.photos.length)) return;   // x_tapfuzz：单据还没 load 就点，别崩
    wx.previewImage({ current: e.currentTarget.dataset.src, urls: o.photos });
  },
  // 库房出库单照片：按车放大、同一辆车内左右翻
  // 2026-09-23 待办 3.3 D4：点车牌 → 本页半屏看这辆车（规格 §三：在当前业务上下文内看，不跳页）。
  // 「这辆车的全部记录 ›」：5.3 车辆记录页已有（openVehicle）。
  openCar(e) {
    const L = e.currentTarget.dataset.list;
    // 入库车（第二类）、计划里的车（第三类）各一份；计划里的车只看货，没有盖章单 / 核实那一行
    const list = L === 'in' ? this.data.inCars
      : (L === 'plan' ? (this.data.planTrucks || []).map(t => Object.assign({}, t, { planMode: true, rows: (t.rows || []).map(r => ({ spec: r.spec, w: r.w })) })) : this.data.wbCars);
    const car = (list || [])[Number(e.currentTarget.dataset.ci)];
    if (!car) return;
    this.setData({ carOpen: true, carIdx: Number(e.currentTarget.dataset.ci), carSheet: car });
  },
  closeCar() { this.setData({ carOpen: false }); },
  // 2026-09-23 待办 5.3：进车辆记录页；带上本单号，车辆页点回这一笔时 navigateBack，不重复开
  openVehicle() {
    const t = this.data.carSheet && this.data.carSheet.truck;
    if (!t) return;
    this.setData({ carOpen: false });
    go('navigateTo', '/pages/vehicle/index?truck=' + encodeURIComponent(t) + '&fromId=' + (this.data.id || this.data.csId || ''), { what: '车辆记录', hard: true });
  },

  previewWb(e) {
    const ds = e.currentTarget.dataset;
    const car = (this.data.wbCars || [])[Number(ds.ci)] || {};
    const urls = (car.files || []).length ? car.files : [ds.src];
    wx.previewImage({ current: ds.src, urls: urls });
  },

  showInvoice(e) {
    const no = e.currentTarget.dataset.no || '';
    const date = e.currentTarget.dataset.date || '';
    modal({
      title: '发票号',
      content: no + (date ? ('\n开票日期 ' + date) : ''),
      showCancel: false,
      confirmText: '知道了'
    });
  },

  // 一键生成送货单：前端 canvas 画一张只讲货物、不含金额的单据图片，
  // 生成后直接预览，长按可保存 / 转发给司机或对方。
  genNote() {
    const o = this.data.o, items = this.data.items || [];
    if (!o || o.voided) return;
    wx.showLoading({ title: '生成中', mask: true });
    wx.createSelectorQuery().select('#dnote').fields({ node: true }).exec(res => {
      if (!res || !res[0] || !res[0].node) { wx.hideLoading(); alert('生成失败', '画布未就绪，请重进本页再试'); return; }
      try {
        const canvas = res[0].node;
        let dpr = (wx.getSystemInfoSync && wx.getSystemInfoSync().pixelRatio) || 2;
        const W = 700, L = 36, R = W - 36, rowH = 58;
        const yTitle1 = 54, yTitle2 = 108;
        const yInfo0 = 194, infoRowH = 48;
        const yInfoEnd = yInfo0 + 3 * infoRowH - infoRowH + 30;   // 末行下方留白
        const yTableHead = yInfoEnd + 40;
        const yTable0 = yTableHead + 22;
        const nRows = items.length;
        const yTableEnd = yTable0 + (nRows + 1) * rowH;
        const ySign1 = yTableEnd + 66, ySign2 = ySign1 + 60;
        const H = ySign2 + 58;

        // 画布单边像素超过 ~4096 会被部分真机截断/白屏：明细多导致 H 偏大时，按比例压低 dpr
        // 让 H×dpr 落在上限内（整体等比缩小、不裁切），宁可清晰度略降也别把签名区截掉。
        const MAXDIM = 4096;
        if (H * dpr > MAXDIM) dpr = Math.max(1, MAXDIM / H);
        canvas.width = W * dpr; canvas.height = H * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        const T = (s, x, y, size, color, align, bold) => {
          ctx.font = (bold ? 'bold ' : '') + size + 'px sans-serif';
          ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(s == null ? '' : String(s), x, y);
        };
        const HL = (x1, x2, y, color, w) => {
          ctx.strokeStyle = color || '#e0ddd6'; ctx.lineWidth = w || 1;
          ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
        };

        // PURE-OK 纸面留白：这张是要打印/发给客户的单据，纸就是白的。
        // 上面那条灰阶是暖的（#1F1E1D/#3D3A35/#5C574E/#8C867C/#9C958A/#A8A199/#C4BDB2/#EBE6DD），
        // 对应界面上的 --ink/--ink2/--gray/--gray2/--faint/--line，明度不变、只去掉冷味。
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#3D3A35'; ctx.lineWidth = 2; ctx.strokeRect(6, 6, W - 12, H - 12);

        const noteType = o.mode === 'in' ? '入 库 单' : (o.mode === 'direct' ? '直 发 单' : '出 库 单');
        T('山晋国贸', W / 2, yTitle1, 26, '#8C867C', 'center', false);
        T(noteType, W / 2, yTitle2, 44, '#1F1E1D', 'center', true);
        // 走查 E9/E10：编号挪到第一行右对齐，不再跟大标题叠；小字统一 #766F65
        if (o.code) T('单据编号：' + o.code, R, yTitle1, 22, '#766F65', 'right', false);
        HL(L, R, 146, '#3D3A35', 2);

        // 文字超列宽就截断加省略号，避免长规格/长单位名压到相邻列
        const fit = (s, maxW, size) => {
          s = String(s == null ? '' : s);
          ctx.font = size + 'px sans-serif';
          if (ctx.measureText(s).width <= maxW) return s;
          while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
          return s + '…';
        };
        const cLl = L, cLv = L + 128, cRl = 372, cRv = 372 + 100;
        const info = [
          [o.partyLabel, o.party || '—', '司机', o.driver || '—'],
          ['车牌', o.truck || '—', o.dateLabel, o.date || '—'],
          ['提货单号', o.ticketNo || '—', o.timeLabel, o.opTime || '—']
        ];
        for (let i = 0; i < info.length; i++) {
          const y = yInfo0 + i * infoRowH;
          T(info[i][0] + '：', cLl, y, 24, '#766F65', 'left');
          T(fit(info[i][1], cRl - cLv - 12, 26), cLv, y, 26, '#1F1E1D', 'left');
          T(info[i][2] + '：', cRl, y, 24, '#766F65', 'left');
          T(fit(info[i][3], R - cRv - 4, 26), cRv, y, 26, '#1F1E1D', 'left');
        }
        HL(L, R, yInfoEnd + 6, '#3D3A35', 2);

        const cSpec = 40, cPcs = 372, cWt = 500, cHeat = 516;
        T('规格', cSpec, yTableHead, 24, '#766F65', 'left');
        if (!o.noPcs) T('件数', cPcs, yTableHead, 24, '#766F65', 'right');   // 问139：盘螺不设件数
        T('重量（吨）', cWt, yTableHead, 24, '#766F65', 'right');
        T('炉批号', cHeat, yTableHead, 24, '#766F65', 'left');
        HL(L, R, yTableHead + 20, '#C4BDB2');

        for (let i = 0; i < nRows; i++) {
          const it = items[i], yc = yTable0 + i * rowH + rowH / 2;
          // 走查 E9：件数右对齐在 cPcs，给数字留 80 宽；炉批号按到右框的宽度截
          T(fit(it.spec, cPcs - cSpec - 80, 26), cSpec, yc, 26, '#1F1E1D', 'left', true);
          if (!it.coil) T(it.pieces, cPcs, yc, 26, '#1F1E1D', 'right');
          T(it.weight, cWt, yc, 26, '#1F1E1D', 'right');
          T(fit(it.heat || '—', R - cHeat - 4, 24), cHeat, yc, 24, '#5C574E', 'left');
          HL(L, R, yTable0 + (i + 1) * rowH, '#EBE6DD');
        }
        const ys = yTable0 + nRows * rowH + rowH / 2;
        T('合计', cSpec, ys, 26, '#1F1E1D', 'left', true);
        if (!o.noPcs) T(o.pieces, cPcs, ys, 26, '#1F1E1D', 'right', true);
        T(o.weight, cWt, ys, 26, '#1F1E1D', 'right', true);
        HL(L, R, yTableEnd, '#3D3A35', 2);

        T('发货人：', L, ySign1, 26, '#3D3A35', 'left'); HL(L + 100, L + 300, ySign1 + 4, '#9C958A');
        T('承运司机：', 372, ySign1, 26, '#3D3A35', 'left'); HL(372 + 120, R, ySign1 + 4, '#9C958A');
        T('收货人：', L, ySign2, 26, '#3D3A35', 'left'); HL(L + 100, L + 300, ySign2 + 4, '#9C958A');
        T('日期：', 372, ySign2, 26, '#3D3A35', 'left'); T(o.date || '', 372 + 80, ySign2, 26, '#1F1E1D', 'left');

        // 走查 E10/E17：脚注加导出时间
        T(fit('本单仅记录货物明细，不含金额　经办：' + CUSTN.opLabel(o.operator, o.party) + '　导出 ' + today() + ' ' + nowTime(), W - 80, 22), W / 2, H - 30, 22, '#766F65', 'center');

        wx.canvasToTempFilePath({
          canvas: canvas,
          success: r => { wx.hideLoading(); wx.previewImage({ urls: [r.tempFilePath], current: r.tempFilePath }); },
          fail: err => { wx.hideLoading(); alert('生成失败', err); }
        });
      } catch (e) { wx.hideLoading(); alert('生成失败', e); }
    });
  },

  // 顶部那三块提示的文案与折叠（规格③A）。全在这里算，wxml 只负责显示。
  buildState(d) {
    const alerts = Array.isArray(d.actualAlerts) ? d.actualAlerts : [];
    const ed = Array.isArray(d.edits) ? d.edits : [];
    const n = ed.length;
    // 封账和「改过 N 次」都是"纯告知"，合成一条；有什么写什么
    const parts = [];
    if (settleFrozen(d) && d.unsealed !== true && !d.voided) parts.push('已封账');
    if ((d.editCount || 0) > 0) parts.push('改过 ' + d.editCount + ' 次' + (Array.isArray(d.unsealHistory) && d.unsealHistory.length ? '（曾解封修正）' : ''));
    this.setData({
      stateLine: parts.join('　'),
      // 未知悉时最多先露 3 条，免得一屏全是告警
      alertsShown: alerts.slice(0, 3),
      alertsMore: Math.max(0, alerts.length - 3),
      alertOpen: false,
      editsOpen: false,
      // 最近一次在最上；逐次对照的 diffs 和审批页 item.diffs 同形，一套渲染两处用
      edits: ed.map((x, i) => ({
        n: i + 1, at: stamp(x.at), by: x.by || '', approvedBy: x.approvedBy || '', reason: x.reason || '',
        reqId: x.reqId || ('e' + i),
        diffs: (x.diffs || []).map(dd => Object.assign({}, dd, {
          from: piiField(dd.label) ? piiVal(dd.label, dd.from) : dd.from, to: piiField(dd.label) ? piiVal(dd.label, dd.to) : dd.to,   // 口径审查 6；§101 复查 72：按字段类型打
          // 影响金额为负才用琥珀：涨价也是改，整行报警会让每条价格改动都像出事（设计 2026-09-18）
          down: /减少|下调|−|-\d/.test(String(dd.note || ''))
        }))
      })).reverse(),
      editsShown: [], editsMore: 0
    });
  },
  toggleEdits() {
    const open = !this.data.editsOpen;
    this.setData({ editsOpen: open,
      editsShown: open ? this.data.edits.slice(0, 3) : [],
      editsMore: open ? Math.max(0, this.data.edits.length - 3) : 0 });
  },
  moreEdits() { this.setData({ editsShown: this.data.edits, editsMore: 0 }); },
  toggleAlert() { this.setData({ alertOpen: !this.data.alertOpen }); },
  moreAlerts() { this.setData({ alertsShown: this.data.actualAlerts, alertsMore: 0 }); },

  // 领导「知道了」：不是审批，点一下这条提示就不再出现在待办里；不点也不卡任何人
  ackAlert() {
    if (this.data.ackBusy) return;
    this.setData({ ackBusy: true });
    submitFlow('ackActualAlert', { id: this.data.id })
      .then(() => { this.setData({ ackBusy: false, alertAck: true }); dropCache('qOrderDoc'); })
      .catch(err => { this.setData({ ackBusy: false }); alert('没能标记', err); });
  },

  applyEdit() { this.goRequest('edit'); },
  applyVoid() { this.goRequest('void'); },
  // 封账单要动吨数/价格/客户名/日期，先申请解封（领导批）；司机四项等不动账的直接走 applyEdit
  applyUnseal() { this.goRequest('unseal'); },
  // 作废了也有出口：不该作废的申请恢复（领导批）
  applyUnvoid() { this.goRequest('unvoid'); },
  // 领导：解封后没改、或改完想手动收口 → 一键重新封账（改单批准时系统也会自动重封）
  reseal() {
    if (!this.data.canApprove) return;
    modal({
      title: '重新封账',
      content: '这张单重新封账后，吨数、价格、客户名、日期又不能直接改了（司机、车牌这些照常）。',
      confirmText: '重新封账',
      success: m => {
        if (!m.confirm) return;
        wx.showLoading({ title: '处理中', mask: true });
        submitFlow('resealOrder', { id: this.data.id })
          .then(() => { wx.hideLoading(); dropCache('qOrderDoc'); this.load(); this.okSign && this.okSign('已重新封账'); })
          .catch(err => { wx.hideLoading(); alert('没能重新封账', err); });
      }
    });
  },
  // 撤回自己提的、还没批的申请（用户 2026-09-18：提错了要能收回，不用等领导驳回）
  cancelReq() {
    const r = this.data.pendingReq;
    if (!r || !r.mine || !r._id) return;
    modal({
      title: '撤回申请',
      content: '撤回这条' + r.typeText + '申请？单据保持原样，之后可以重新提。',
      confirmText: '撤回',
      success: m => {
        if (!m.confirm) return;
        wx.showLoading({ title: '撤回中', mask: true });
        submitFlow('cancelRequest', { id: r._id })
          .then(() => { wx.hideLoading(); this.loadReq(); wx.showToast({ title: '已撤回', icon: 'success' }); })
          .catch(err => { wx.hideLoading(); alert('没能撤回', err); });
      }
    });
  },

  goRequest(type) {
    if (this.data.o && this.data.o.voided && type !== 'unvoid') {
      modal({ title: '已作废', content: '这张单已经作废。如果不该作废，可以点「申请恢复」。', showCancel: false });
      return;
    }
    if (this.data.pendingReq) {
      modal({
        title: '已有待审批申请',
        content: '这张单已有一条待审批的' + this.data.pendingReq.typeText + '申请，先等它出结果。',
        showCancel: false
      });
      return;
    }
    go('navigateTo', '/pages/request/index?id=' + this.data.id + '&type=' + type, { what: '改单申请页', hard: true });
  },

  // ══ 改错压成三步（2026-09-20，规格 docs/规格-改错压成三步-20260920.md）══
  // 原来八步：流水 → 找那一车 → 进详情 → 滚到页底 → **判断该点「申请修改」还是「申请改吨数/价格」**
  //          → 跳申请页 → 在整张表单里找到那个数 → 填原因提交。**第 4–8 步全是界面造成的。**
  // 第 5 步最坏：他得先知道自己要改的字段属于哪一类，才知道点哪个按钮——那正是「把力气花在『不许你错』上」。
  // 现在：**改的入口长在错的数旁边**，点了就地弹半屏，系统自己判走 edit 还是 unseal，
  // **「封账/解封」这类内部状态一个字都不出现在界面上**（跟他要干的事无关，不该让他先学会）。
  // pages/request 整页保留不删（多字段一起改、从待办进来仍走它）；回退＝把「改」的 bindtap 改回 goRequest。
  // 服务端走的还是现成的 applyRequest，**校验一条不减**，只是前端不再让人选类型。
  _fixRoute(field) {
    const d = this.data.o || {};
    // 不动账的（司机四项、单号、仓库、备注）直接改；动账的（吨数/件数/价格/规格/客户名/日期）要批。
    // 封没封账只影响服务端走 edit 还是 unseal，**界面上他看到的完全一样**。
    const PLAIN = ['driver', 'driverPhone', 'driverIdNo', 'truck', 'ticketNo', 'warehouse', 'remark'];
    const plain = PLAIN.indexOf(field) >= 0;
    return { needApprove: !plain, type: (this.data.sealed && !plain) ? 'unseal' : 'edit' };   // sealed 由 load 里按 settleFrozen 算（:632）
  },
  openFix(e) {
    const ds = e.currentTarget.dataset;
    const field = String(ds.f || '');
    if (!field) return;
    const o = this.data.o || {};
    // 「改」那几个字是按 canApply/canFixItems 渲的，但 bindtap 是无条件挂着的：
    // 客户/领导点那一行的数字照样会开弹层，填完才被服务端拒（「不能点的别做成可点样」的反面）。
    // 闸在这里，不在 wxml —— 每行各写一遍 wx:if 必然漏一行。
    if (!this.data.canFix) return;
    if ((field === 'weight' || field === 'pieces') && !this.data.canFixItems) return;
    if (o.voided) { modal({ title: '已作废', content: '这张单已经作废，要改先点「申请恢复」。', showCancel: false }); return; }
    const r = this._fixRoute(field);
    const LABEL = { driver: '司机', driverPhone: '司机电话', driverIdNo: '司机身份证号', truck: '车牌',
                    ticketNo: o.ticketLabel || '单号', party: o.partyLabel || '单位', date: '日期',
                    weight: '吨数', pieces: '件数' };
    this.setData({
      fixOpen: true, fixField: field, fixLabel: LABEL[field] || field,
      fixIdx: ds.i === undefined ? -1 : Number(ds.i),
      fixWas: String(ds.was === undefined ? (o[field] || '') : ds.was),
      fixVal: '', fixWhy: '', fixErr: '', fixBusy: false,
      fixType: (field === 'weight' || field === 'pieces') ? 'digit' : (field === 'driverPhone' ? 'number' : 'text'),
      fixPh: r.needApprove ? '改成多少' : '改成什么',
      fixNeedApprove: r.needApprove,
      // 动账的必填原因（要留痕给领导判断）；不动账的选填——让 100% 的人为 1% 付代价不值
      fixWhyRequired: r.needApprove
    });
    // detail 是 navigateTo 进来的二级页，没有页签条要藏（别加一句调不到的死代码）
  },
  closeFix() { if (this.data.fixBusy) return; this.setData({ fixOpen: false }); },

  // ══ 追加订正（2026-09-20）：已封账的单，原始记录不能动，但数不对要有活路 ══
  // 他填「实际应该是多少」，差额由系统算——**不让他自己算要冲减几吨**（算错一次，
  // 账上就多一笔无中生有的货）。提交走 applyRequest type='correct'：会签 + 留痕，批了才落记录。
  openCorr() {
    if (!this.data.canApply) return;
    const items = this.data.items || [];
    if (!items.length) return;
    this.setData({ corrOpen: true, corrIdx: 0, corrWas: items[0].weight, corrVal: '', corrWhy: '', corrErr: '', corrDelta: '', corrBusy: false });
  },
  closeCorr() { if (this.data.corrBusy) return; this.setData({ corrOpen: false }); },
  pickCorrRow(e) {
    const i = Number(e.currentTarget.dataset.i);
    const it = (this.data.items || [])[i];
    if (!it) return;
    this.setData({ corrIdx: i, corrWas: it.weight, corrVal: '', corrDelta: '', corrErr: '' });
  },
  onCorrVal(e) {
    const v = e.detail.value;
    const d = Number(v) - Number(this.data.corrWas || 0);
    this.setData({ corrVal: v, corrErr: '',
      corrDelta: (v === '' || isNaN(Number(v)) || Math.abs(d) < 0.0005) ? '' : (d > 0 ? '+' : '−') + Math.abs(d).toFixed(3) });
  },
  onCorrWhy(e) { this.setData({ corrWhy: e.detail.value, corrErr: '' }); },
  submitCorr() {
    const d = this.data;
    if (d.corrBusy) return;
    const it = (d.items || [])[d.corrIdx];
    if (!it) { this.setData({ corrErr: '先选一行货' }); return; }
    const v = String(d.corrVal || '').trim();
    if (!v || isNaN(Number(v))) { this.setData({ corrErr: '实际应该是多少吨？填一下' }); return; }
    const delta = Number((Number(v) - Number(d.corrWas || 0)).toFixed(3));
    if (Math.abs(delta) < 0.0005) { this.setData({ corrErr: '跟现在一样，不用订正' }); return; }
    const why = String(d.corrWhy || '').trim();
    if (why.length < 2) { this.setData({ corrErr: '写一句为什么要订正（领导要据此判断）' }); return; }
    this.setData({ corrBusy: true, corrErr: '' });
    submitFlow('applyRequest', { orderId: d.id, type: 'correct', reason: why,
      correct: { items: [{ spec: it.spec, grade: it.grade || '', weight: delta, pieces: 0, salePrice: Number(it.salePrice) || 0 }] } })
      .then(() => {
        this.setData({ corrBusy: false, corrOpen: false });
        this.okSign('已提交' + (this.data.code ? '　' + this.data.code : '') + '，等领导批');
        this.loadReq(); this.load();
      })
      .catch(err => { if (err && err.unknown) alert('', err, { form: true });   // 2026-10-05 wsf ⑥补：结果未明，弹层里原字照留，另接共用三条出路，同结果未明共用提示
        this.setData({ corrBusy: false, corrErr: String((err && (err.msg || err.message)) || '没提交上去，再试一次') }); });
  },
  onFixVal(e) { this.setData({ fixVal: e.detail.value, fixErr: '' }); },
  onFixWhy(e) { this.setData({ fixWhy: e.detail.value, fixErr: '' }); },
  submitFix() {
    const d = this.data;
    if (d.fixBusy) return;
    const val = String(d.fixVal || '').trim();
    if (!val) { this.setData({ fixErr: '改成多少？填一下' }); return; }
    if (String(val) === String(d.fixWas)) { this.setData({ fixErr: '跟现在一样，没改动' }); return; }
    if (d.fixField === 'weight' || d.fixField === 'pieces') {
      if (!(Number(val) > 0)) { this.setData({ fixErr: '要填一个大于 0 的数' }); return; }
    }
    const why = String(d.fixWhy || '').trim();
    if (d.fixWhyRequired && why.length < 2) { this.setData({ fixErr: '写一句为什么要改（领导要据此判断）' }); return; }
    const r = this._fixRoute(d.fixField);
    const payload = { orderId: d.id, type: r.type, reason: why || ('改' + d.fixLabel) };
    if (r.type === 'edit') {
      // 载荷形状与 pages/request 那条路一模一样（changes.fields / changes.items + diffs），
      // 服务端不需要为这条近路开任何新口子
      if (d.fixIdx >= 0) {
        const items = (d.items || []).map((x, i) => ({
          spec: x.spec, grade: x.grade || '',
          pieces: Number(i === d.fixIdx && d.fixField === 'pieces' ? val : x.pieces) || 0,
          weight: Number(i === d.fixIdx && d.fixField === 'weight' ? val : x.weight) || 0
        }));
        payload.changes = { fields: {}, items: items };
      } else {
        payload.changes = { fields: { [d.fixField]: val }, items: null };
      }
      payload.diffs = [{ label: d.fixLabel, from: String(d.fixWas || '—'), to: val }];
    }
    this.setData({ fixBusy: true, fixErr: '' });
    submitFlow('applyRequest', payload)
      .then(() => {
        this.setData({ fixBusy: false, fixOpen: false });
        this.okSign('已提交' + (this.data.code ? '　' + this.data.code : '') + '，等领导批');
        this.loadReq();
        this.load();
      })
      .catch(err => {
        // 失败写在弹层里、表原样留着（他填的数一个不丢），不用 toast 一闪而过
        if (err && err.unknown) alert('', err, { form: true });   // 2026-10-05 wsf ⑥补：结果未明，弹层里原字照留，另接共用三条出路，同结果未明共用提示
        this.setData({ fixBusy: false, fixErr: String((err && (err.msg || err.message)) || '没提交上去，再试一次') });
      });
  },

  // 2026-09-23 待办 C1：approve()（「前往审批」跳审批页）随按钮撤掉——改单申请在本页 passPendReq / denyPendReq 就地批


  // 放行：这一单不再要求盖章出库单（领导/运维；必填原因、永久留痕、可撤销）
  onWaiveWhy(e) { this.setData({ waiveWhy: e.detail.value }); },
  // 不弹确认（设计定、审核认）：**全部依靠是"必填原因"那道关** ——
  // 所以原因框在按钮上面、空的时候按钮点不动，而服务端那道 `why.length < 2` 照旧拦着。
  // 缺任何一条，「必填」就成了空话，那时候该把弹确认加回来。
  waiveWb() {
    const why = String(this.data.waiveWhy || '').trim();
    if (why.length < 2) { wx.showToast({ title: '写一句为什么放行', icon: 'none' }); return; }
    wx.showLoading({ title: '处理中', mask: true });
    submitFlow('waiveWb', { id: this.data.id, why: why })
      .then(() => { wx.hideLoading(); this.okSign('已放行'); this.load(); })
      .catch(err => { wx.hideLoading(); alert('没能放行', err); });
  },
  unwaiveWb() {
    modal({
      title: '撤销豁免', confirmText: '撤销',
      content: '这一单会重新要求盖章出库单，没传齐之前开不了销售结算单。',
      success: m => {
        if (!m.confirm) return;
        wx.showLoading({ title: '处理中', mask: true });
        submitFlow('unwaiveWb', { id: this.data.id })
          .then(() => { wx.hideLoading(); this.okSign('已撤销'); this.load(); })
          .catch(err => { wx.hideLoading(); alert('没能撤销', err); });
      }
    });
  },

  // 重新打开（把封账关闭撤回来）：关错了要能开回来，**这个动作本身也留痕**
  unsealTodo() {
    modal({
      title: '重新打开', confirmText: '打开',
      content: '这张单会重新出现在相关岗位的待办里。',
      success: m => {
        if (!m.confirm) return;
        wx.showLoading({ title: '处理中', mask: true });
        submitFlow('unsealTodo', { id: this.data.id })
          .then(() => { wx.hideLoading(); this.okSign('已重新打开'); this.load(); })
          .catch(err => { wx.hideLoading(); alert('没能打开', err); });
      }
    });
  },

  // 撤销结算：清掉实际结算价，金额回到按当日指导价暂估
  // 撤销结算会把成本、税额、发票核销一起抹掉，不能直接改——和改单/作废一样走审批
  unsettle() { this.goRequest('unsettle'); },
  // 读这张单的 AI 核对结果（闻喜库上传后后台生成）；读不到就不显示
  aiPlates() {
    const id = this.data.id;
    if (!id || !(this.data.o && this.data.o.isSale)) return;
    AI.on().then(on => on && AI.plateChecks([id])).then(m => {
      if (!m) return;
      const list = Object.keys(m).map(k => Object.assign({ truck: k.slice(id.length + 1) }, m[k]));
      this.setData({ aiPlates: list });
    });
  }
});
