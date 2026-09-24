// 流水：一车一条
const { SPEC_NAMES, specShort } = require('../../utils/specs.js');
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { today: fmtToday, month: cnMonth } = require('../../utils/fmt.js');
const { exportXls } = require('../../utils/xls.js');
const { makeSaleBillPdf } = require('../../utils/salebillpdf.js');
const { loadPriced, lineCost, normSpec, stockRemain } = require('../../utils/price.js');
const { call, dropCache, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
const { getRole, isSales, isKeeper, isPurchase } = require('../../utils/role.js');
const { takeLocate } = require('../../utils/todolocate.js');
const live = require('../../utils/live.js');
const { ownsSale } = require('../../utils/user.js');
// 标记销项发票是销售侧的活，只有业务经理（和运维）能点。
// **不能在模块顶层求值**：那样整个小程序进程生命周期内只算一次，领导给某人改完岗、
// 或者运维切了页签视图，这次运行内都不生效（2026-08-30 巡检抓到）。
// role.js 的注释、planexport 和 add 页都特意把判定挪进了 onShow，唯独这里漏了。
let CAN_WRITE = false;
const PAGE = 20;

function monthOf(d) {
  // 一律按北京时间的月份，不看设备时区（马超 2026-09-16：时间全部北京）
  return cnMonth(d ? d.getTime() : undefined);
}
function monthEnd(ym) {
  const [y, m] = ym.split('-').map(Number);
  return ym + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0');
}

const MODE_TEXT = { in: '入库', out: '出库', direct: '直发' };

// 三枚单据图标的状态点：g 绿=已核对 / a 琥珀=有但未核(或待办) / r 红=缺 / x 灰=未到环节
function docStates(o) {
  const isBuy = o.mode === 'in';   // 直发也是销售单（2026-09-11：原来 !== 'out' 把直发当成入库）
  const hasPhoto = !!(o.photos && o.photos.length);
  let pound = '';
  if (isBuy) pound = o.verified === true ? 'g' : (hasPhoto ? 'a' : 'r');
  let money;
  if (isBuy) money = o.settleStatus === 'settled' ? 'g' : 'a';
  else money = o.payStatus === 'paid' ? 'g' : 'a';
  let inv;
  if (isBuy) {
    inv = o.invoiceStatus === 'invoiced' ? 'g'
        : (o.invoiceStatus === 'part' ? 'a'
        : (o.settleStatus === 'settled' ? 'r' : 'x'));
  } else {
    inv = o.saleInvoiceStatus === 'invoiced' ? 'g' : 'a';
  }
  return { pound: pound, money: money, inv: inv };
}

var WEEKDAYS = ['周日','周一','周二','周三','周四','周五','周六'];
// 走查 G28：筛选谓词 + 按日分组
function fltHit(r, flt) {
  if (flt === 'wb') return r.mode === 'out' && r.pound !== 'g';          // 磅单没核实
  if (flt === 'settle') return /未结算/.test(String(r.moneyText || ''));  // 未结算
  if (flt === 'invoice') return /未开票|未收票|未核销/.test(String(r.invText || '')); // 未开票
  return true;
}
function buildDays(allList, flt) {
  const dayMap = {};
  (allList || []).forEach(function (r) {
    if (!fltHit(r, flt || 'all')) return;
    var d = r.date || '';
    if (!dayMap[d]) dayMap[d] = { date: d, label: dayLabel(d), items: [] };
    dayMap[d].items.push(r);
  });
  return Object.keys(dayMap).sort().reverse().map(function (d) { return dayMap[d]; });
}

function dayLabel(dateStr) {
  // '2026-09-08' → '9月8日 周一'
  if (!dateStr || dateStr.length < 10) return dateStr || '';
  var m = parseInt(dateStr.slice(5, 7), 10);
  var d = parseInt(dateStr.slice(8, 10), 10);
  var dt = new Date(dateStr.replace(/-/g, '/'));
  var w = isNaN(dt.getTime()) ? '' : ' ' + WEEKDAYS[dt.getDay()];
  return m + '月' + d + '日' + w;
}

function fmt(o) {
  const items = o.items || [];
  const d = docStates(o);
  return {
    _id: o._id,
    code: o.code || '',
    saleCode: o.saleCode || '',
    mode: o.mode,
    modeText: MODE_TEXT[o.mode] || '',
    truck: o.truck || '—',
    party: o.party || '',
    date: o.date || '',
    // 月份已在页头显示，行内只留月-日；原来整行「单号 日期 · 往来 · N 项」挤在一起，往来单位被截断
    dateShort: String(o.date || '').slice(5) || (o.date || ''),
    weight: Number(o.totalWeight || 0).toFixed(3),
    pieces: o.totalPieces || 0,
    rows: items.length,
    specs: items.map(i => specShort(i.spec)).join('、'),
    dPound: d.pound, dMoney: d.money, dInv: d.inv,
    salesManager: o.salesLabel || o.salesManager || '',   // 2026-09-23 待办 1.10（D13）：显示「单位 · 姓名」（服务端给的 salesLabel）
    fromSettle: o.source === 'settle',
    voided: o.voided === true,
    // 浮层数据瘦身:qFlow 全文档带 photos/logs,不能整个塞进 data
    _raw: {
      _id: o._id, mode: o.mode, truck: o.truck, code: o.code, saleCode: o.saleCode,
      planCode: o.planCode, date: o.date, party: o.party, source: o.source,
      totalWeight: o.totalWeight, items: (o.items || []).map(i => ({ spec: i.spec, settled: i.settled })),
      photos: (o.photos && o.photos.length) ? ['1'] : [], verified: o.verified,
      settleStatus: o.settleStatus, invoiceStatus: o.invoiceStatus,
      payStatus: o.payStatus, saleInvoiceStatus: o.saleInvoiceStatus, saleInvoiceNo: o.saleInvoiceNo,
      // 瘦身时漏抄了这个字段，导出销售单永远弹「该单尚未开销售结算单」（2026-09-02 通篇查抓到）
      saleSettleStatus: o.saleSettleStatus, saleSettleNo: o.saleSettleNo
    }
  };
}

// 行详情浮层的数据
const ST_TXT = { g: '已核对', a: '未核对', r: '缺', x: '未到' };
function sheetOf(o) {
  const isBuy = o.mode === 'in';   // 直发也是销售单（2026-09-11：原来 !== 'out' 把直发当成入库）
  const d = docStates(o);
  const settledN = (o.items || []).filter(i => i.settled === true).length;
  const chain = [];
  if (isBuy) {
    chain.push({ t: (o.source === 'settle' ? '结算单补录' : (o.source === 'field' ? '现场登记' : '发货表导入')) + ' ' + (o.date || ''), st: 'g' });
    chain.push({ t: (MODE_TEXT[o.mode] || '') + ' ' + (o.code || ''), st: 'g' });
    // 磅单环撤（2026-09-19 用户定：磅单不再在界面体现）。抽掉后链条 导入→入库单→结算→进项票 仍连续；d.pound 数据保留不删
    chain.push({ t: '结算' + (o.settleStatus === 'settled' ? '' : o.settleStatus === 'part' ? ' · 部分(' + settledN + '/' + (o.items || []).length + ')' : ' · 未到'), st: o.settleStatus === 'settled' ? 'g' : (o.settleStatus === 'part' ? 'a' : 'x') });
    chain.push({ t: '进项发票' + (d.inv === 'g' ? '' : d.inv === 'a' ? ' · 部分' : d.inv === 'r' ? ' · 未收' : ' · 未到'), st: d.inv });
  } else {
    if (o.planCode) chain.push({ t: '需用计划 ' + o.planCode, st: 'g' });
    // 2026-09-11 审计：提货单原来恒绿；按导出与否上色（老手工单靠 ticketNo），并补「销售结算」一环，跟详情页、待办同口径
    if (o.mode === 'direct') chain.push({ t: '直发 ' + (o.code || ''), st: 'g' });   // 直发不走提货单
    else chain.push({ t: '提货单 ' + (o.code || '') + ((o.exported || o.ticketNo) ? '' : ' · 未导出'), st: (o.exported || o.ticketNo) ? 'g' : 'a' });
    chain.push({ t: '销售结算' + (o.saleSettleStatus === 'settled' ? (o.saleCode ? ' ' + o.saleCode : '') : ' · 未开'),
                 st: o.saleSettleStatus === 'settled' ? 'g' : 'a' });
    chain.push({ t: '回款' + (o.payStatus === 'paid' ? '' : ' · 未回'), st: o.payStatus === 'paid' ? 'g' : 'a' });
    chain.push({ t: '销项发票' + (d.inv === 'g' ? '' : ' · 未开'), st: d.inv });
  }
  return {
    id: o._id, isBuy: isBuy, mode: o.mode, truck: o.truck || '—',
    sign: o.mode === 'in' ? '+' : o.mode === 'out' ? '−' : '',
    weight: Number(o.totalWeight || 0).toFixed(3),
    spec1: (o.items || []).map(i => specShort(i.spec)).join('、'),
    meta: (MODE_TEXT[o.mode] || '') + ' · ' + (o.code || '') + ' · ' + (o.date || '') + (o.party ? ' · ' + o.party : ''),
    pound: d.pound, poundText: d.pound === 'g' ? '已核实' : d.pound === 'a' ? '已传 · 待核实' : '缺 · 去补传',
    money: d.money,
    moneyLabel: isBuy ? '结算' : '回款',
    moneyText: isBuy
      ? (o.settleStatus === 'settled' ? '已结算' : o.settleStatus === 'part' ? '部分结算' : '未结算 · 按指导价暂估')
      : (o.payStatus === 'paid' ? '已回款' : '未回款'),
    inv: d.inv,
    invLabel: isBuy ? '进项发票' : '销项发票',
    invText: isBuy
      ? (d.inv === 'g' ? '已核销' : d.inv === 'a' ? '部分核销' : d.inv === 'r' ? '未收票' : '结算后核销')
      : (d.inv === 'g' ? '已开票' + (o.saleInvoiceNo ? ' · ' + o.saleInvoiceNo : '') : '未开票'),
    // 标销项发票是业务经理（和运维）的活，而且只能标**自己名下**的单：
    // 服务端 api:4400 `if (!isSales(me)) return fail('销项发票由业务经理标记')`，归属另由 ownsSale 卡。
    // 本页 :394 `CAN_WRITE = isSales()` 与之一致。不加这道，别的岗点下去只能看到「标记失败」。
    // （2026-09-20 改：原注释写成「只有库管/运维能做」，与服务端和本文件 :12 都矛盾——
    //   照它去把库管放进来，库管就会看到一个点了必被拒的按钮，正是这条注释声称要防的事。）
    saleCode: o.saleCode || '',
    // 开没开销售结算单：导出那张纸的前提。没开就导，导出去的是单价空白、
    // 吨数还是计划数的一张废纸，而抬头盖的是我们公司（2026-08-31 补）
    saleSettled: o.saleSettleStatus === 'settled',
    canMarkInv: !isBuy && o.saleInvoiceStatus !== 'invoiced' && CAN_WRITE && ownsSale(o),
    chain: chain
  };
}

// 2026-09-24 C2 外壳（施工单 3-2 / 3-4 / 3-6，审核同意本岗保留原页、别岗挂模块）：slothost 按本机岗位此刻这个槽代表的逻辑页挂模块，本岗照原页跑
const slothost = require('../../utils/slothost.js');
const HOST = ['/pages/list/index', {'/pages/myplan/index': 'myplan'}];
Page(slothost({
  data: {
    // 全局动效字段，由 app.js 的 Page 包装统一喂（utils/motion.js）：
    // gx/gy = 光斑跟手机倾斜的位移（L7）；pin = 切页签的进页转场（T1）
    gx: 0, gy: 0, pin: '',

    view: 'flow',
    lError: '',   // 台账加载错误提示（setData 时才填，先声明）
    list: [], days: [], page: 0, done: false, loading: false, error: '',
    flt: 'all',   // 走查 G28：全部 / 待补磅单(wb) / 未结算(settle) / 未开票(invoice)
    // 台账
    ym: '', ymLabel: '', ledger: [], lLoading: false, ymTouched: false,   // 用户手动选过月份没有；没选过就每次进来对到当月（跨月防呆）
    sumIn: '0.000', sumOut: '0.000', sumEnd: '0.000', sumAmount: '0.00', ledgerNoPrice: 0,
    docOpen: false, docStart: '', docEnd: '', docErr: '',   // 按日导单：自选起止日期
    canPickup: false, canArrival: false,   // 两张对库房文书的入口，按岗给
    sheetOpen: false, sheet: null,   // 行详情浮层
    _firstShow: true
  },

  // 走查 G28：按筛选建日期分组。筛选对**已加载**的记录生效——从看板「待补磅单/未结算」
  // 跳过来时带上对应筛选，一眼就能找到那几单，不用在整月流水里翻。
  pickFlt(e) {
    const flt = e.currentTarget.dataset.f || 'all';
    this.setData({ flt: flt, days: buildDays(this.data.list, flt) });
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '流水' });   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    const d = new Date();
    const ym = monthOf(d);
    const today = fmtToday();          // 固定按北京时间，不看手机时区
    this.setData({ ym: ym, ymLabel: ym.replace('-', ' 年 ') + ' 月', docStart: today, docEnd: today });
  },

  // 段控：出入库流水 / 库存台账 切换（之前文件损坏时丢了，补回）
  switchView(e) {
    const v = e.currentTarget.dataset.v;
    if (!v || v === this.data.view) return;
    this.setData({ view: v });
    if (v === 'flow') this.reload(); else this.loadLedger();
  },

  // 月份切换：重载当前视图数据
  pickMonth(e) {
    const ym = e.detail.value;
    if (!ym || ym === this.data.ym) return;
    this.setData({ ym: ym, ymLabel: ym.replace('-', ' 年 ') + ' 月', ymTouched: true });
    if (this.data.view === 'flow') this.reload(); else this.loadLedger();
  },

  // 按日导单：自选起止日期 → 导出该期间的提货申请单(出库)/到货通知单(入库)
  openDocRange() { this.setData({ docOpen: true, docErr: '' }); this._tabHide(true); },
  closeDocRange() { this.setData({ docOpen: false }); this._tabHide(false); },
  noop() {},
  // 走查 V1：弹层开着时让悬浮页签条和问AI按钮退场，免得弹层开着还能切页
  _tabHide(on) {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ hide: !!on });
  },

  onDocStart(e) {
    const v = e.detail.value;
    // 开始晚于结束时，把结束一并顺到开始，避免出现空区间
    const end = (this.data.docEnd && v > this.data.docEnd) ? v : this.data.docEnd;
    this.setData({ docStart: v, docEnd: end, docErr: '' });
  },
  onDocEnd(e) {
    const v = e.detail.value;
    if (this.data.docStart && v < this.data.docStart) {
      this.setData({ docErr: '结束日期不能早于开始日期' });
      return;
    }
    this.setData({ docEnd: v, docErr: '' });
  },

  doExportPickup() { this.runDocExport('pickup'); },
  doExportArrival() { this.runDocExport('arrival'); },
  doExportSheet() { this.runDocExport(this.data.view === 'ledger' ? 'ledger' : 'flow'); },

  runDocExport(type) {
    const { docStart, docEnd } = this.data;
    if (!docStart || !docEnd) { this.setData({ docErr: '请选择日期区间' }); return; }
    if (docEnd < docStart) { this.setData({ docErr: '结束日期不能早于开始日期' }); return; }
    this.setData({ docOpen: false }); this._tabHide(false);
    exportXls({ type: type, start: docStart, end: docEnd });
  },

  // 台账：按规格算期初、本期进出、期末；货值与看板/库存/盈亏统一 —— FIFO 在库批次实际成本
  loadLedger() {
    const ym = this.data.ym;
    const start = ym + '-01';
    const end = monthEnd(ym);
    this.setData({ lLoading: true });
    // 防竞态：快速切月时两个请求并发、返回顺序不定，旧月响应会覆盖新月。用递增令牌，只认最后一次。
    const seq = (this._ledgerSeq || 0) + 1; this._ledgerSeq = seq;

    Promise.all([
      call('qLedger', { start: start, end: end }),
      // 截至期末的全量单据（必须含出库）：FIFO 靠提货单扣减，只取入库会算成「全部入库成本」
      loadPriced({ dateTo: end })
    ])
    .then(([L, buyData]) => {
      if (seq !== this._ledgerSeq) return;   // 已有更新的月份请求发出，丢弃这次旧结果
      const pre = { list: (L && L.pre) || [] };
      const cur = { list: (L && L.cur) || [] };

      // 货值口径（与看板/库存/盈亏同一函数 stockRemain）：截至期末结存 × 该规格加权进价。
      // est（含暂估）单独轻扫一趟：有任何一行入库未结算，这一档就是暂估口径。
      const rem = stockRemain(buyData.orders, buyData.prices);
      const estBy = {};
      (buyData.orders || []).forEach(o => {
        if (o.mode !== 'in' || o.voided === true) return;
        (o.items || []).forEach(it => { if (it.settled !== true) estBy[normSpec(it.spec)] = true; });
      });

      const begin = {};
      pre.list.forEach(r => { begin[r._id] = (r.inW || 0) - (r.outW || 0); });

      const map = {};
      cur.list.forEach(r => {
        map[r._id] = { spec: r._id, begin: begin[r._id] || 0, inW: r.inW || 0, outW: r.outW || 0 };
        delete begin[r._id];
      });
      // 本月没动但有期初的规格也要出现
      Object.keys(begin).forEach(k => {
        if (Math.abs(begin[k]) > 0.0001) {
          map[k] = { spec: k, begin: begin[k], inW: 0, outW: 0 };
        }
      });

      const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      let noPrice = 0;
      // qLedger 是按**原始** spec 分行的，而在库成本 rem 是按**归一化** spec 存的。
      // 同一档货只要有两种写法（Ф/Φ、带不带 mm、多个空格），两行会各自领走整档的
      // 全部 FIFO 成本，台账货值直接翻倍——看板不出这个错，是因为它先按 normSpec
      // 合并再算。这里补上同一步：先合并，再算货值。
      const merged = {};
      Object.keys(map).forEach(k => {
        const r = map[k];
        const key = normSpec(r.spec);
        const m = merged[key] || (merged[key] = { spec: r.spec, key: key, begin: 0, inW: 0, outW: 0 });
        m.begin += r.begin; m.inW += r.inW; m.outW += r.outW;
        // 展示用哪种写法：取规格清单里认得的那个，认不出就保留先到的
        if (SPEC_NAMES.indexOf(r.spec) >= 0) m.spec = r.spec;
      });
      const ledger = Object.keys(merged).map(mk => {
        const r = merged[mk];
        const end2 = r.begin + r.inW - r.outW;
        const key = r.key;
        const rr = rem[key] || { cost: 0, pricedW: 0 };
        const avg = rr.pricedW > 0 ? rr.cost / rr.pricedW : 0;   // 均价=在库成本÷取到价的在库吨
        const val = end2 > 0 ? rr.cost : 0;               // 货值=结存×加权进价（超卖/零结存不计正货值）
        const noP = end2 > 0.0005 && !(avg > 0);          // 有结存却取不到价 → 缺价
        if (noP) noPrice += 1;
        return {
          spec: r.spec,
          sshort: specShort(r.spec),
          begin: r.begin.toFixed(3),
          inW: r.inW.toFixed(3),
          outW: r.outW.toFixed(3),
          end: end2.toFixed(3),
          neg: end2 < 0,
          unit: avg > 0 ? thousands(Math.round(avg)) : '',      // 在库均价 元/吨（与库存页同一 FIFO 口径）
          amt: val > 0.005 ? val.toFixed(2) : '',
          est: !!estBy[key] && val > 0.005,
          noP: noP
        };
      }).sort((a, b) => {
        const ia = SPEC_NAMES.indexOf(a.spec), ib = SPEC_NAMES.indexOf(b.spec);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });

      // 结存占比条：按本期最大结存归一化，给整页一点结构（原来通篇灰字没有节奏）。
      // 负结存（超卖）不画条，那一行的数字本身已是红的。
      const maxEnd = ledger.reduce((m, r) => Math.max(m, Number(r.end) || 0), 0);
      ledger.forEach(r => {
        const v = Number(r.end) || 0;
        r.bar = (maxEnd > 0 && v > 0) ? Math.max(2, Math.round(v / maxEnd * 100)) : 0;
      });

      const sum = (k) => ledger.reduce((s, r) => s + Number(r[k] || 0), 0).toFixed(3);
      this.setData({
        ledger: ledger, lLoading: false, ledgerNoPrice: noPrice, lError: '', error: '',
        sumIn: sum('inW'), sumOut: sum('outW'), sumEnd: sum('end'),
        sumAmount: ledger.reduce((s, r) => s + Number(r.amt || 0), 0).toFixed(2)
      });
    })
    .catch(err => {
      if (seq !== this._ledgerSeq) return;
      console.error('台账读取失败', err);
      // 必须清空：换月失败时旧数据会原样挂在新月份的标题下面，一声不吭。
      this.setData({
        lLoading: false, ledger: [], ledgerNoPrice: 0,
        sumIn: '0.000', sumOut: '0.000', sumEnd: '0.000', sumAmount: '0.00',
        lError: '加载失败：' + (err.errMsg || err),
        error: '加载失败：' + (err.errMsg || err)
      });
    });
  },

  onHide() { this.setData({ pin: '' }); this._tabHide(false); live.stop(this._live); this._live = null; },

  onShow() {
    // 2026-09-23 待办 1.7 U6/U7：范围小标（分公司/科室领导才有；未结算、未开票两个筛选是入库侧的，他那里没有，一起藏掉）
    try { this.setData({ scopeTag: require('../../utils/orgunits.js').scopeTag(require('../../utils/user.js').peekMe()) }); } catch (e) {}
    if (this.data._firstShow) { this.setData({ pin: 'pagein', _firstShow: false }); }
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
    if (this.data.sheetOpen || this.data.docOpen) this._tabHide(true);   // 走查 V1
    // 库管从「入库 → 导出到货通知单」过来：直接把按日导单面板展开，别让他自己找。
    // switchTab 不能带参数，只能靠这个一次性标记传话（用完即删）。
    // 走查 G28：从看板「待补磅单/未结算/未开票」跳过来，带上对应筛选，一眼定位
    try {
      const fk = wx.getStorageSync('openDocFilter');
      // 认三个键 wb/settle/invoice：看板只喂 wb(待补磅单)、settle(未结算) 两个；
      // invoice(销项未开票) 没有看板 pill 喂、靠手动进 list 选，不是漏——看板「未核发票」是进项、去 invoice 页，另一回事
      if (fk && ['wb', 'settle', 'invoice'].indexOf(fk) >= 0) {
        wx.removeStorageSync('openDocFilter');
        this.setData({ view: 'flow', flt: fk, days: buildDays(this.data.list, fk) });
      }
    } catch (e) {}
    try {
      const rg = wx.getStorageSync('openDocRange');
      if (rg) {
        wx.removeStorageSync('openDocRange');
        // 马超 2026-09-13：从待办进来时带着那批单的日期跨度，直接对准；
        // 没带就维持原样（默认今天），别让人导出一张空表。
        if (rg && typeof rg === 'object' && (rg.from || rg.to)) {
          const f = rg.from || rg.to, t2 = rg.to || rg.from;
          this.setData({ docStart: f, docEnd: t2 });
        }
        this.openDocRange();
      }
    } catch (e) { /* 存储不可用就退回手动点，不影响页面本体 */ }
    takeLocate('list');
    CAN_WRITE = isSales();   // 每次进页重算，别在模块顶层算死
    // 发给库房的两张文书按接力链给入口：提货申请单归库管，到货通知单归入库那一头。
    // 领导看全链，也给他。服务端另有兜底，前端这层只是别留死按钮。
    const _r = getRole();
    this.setData({
      canPickup: isKeeper(_r) || _r === 'boss',
      canArrival: isPurchase(_r) || isKeeper(_r) || _r === 'boss'
    });
    // 流水页是 tabBar 常驻页，ym 是 onLoad 算死的；app 跨月不关、用户没手动选过月份时，
    // 默认月份会停在上个月。没触碰过就每次进来对到当月。
    if (!this.data.ymTouched) {
      const ym = monthOf(new Date());
      if (ym !== this.data.ym) this.setData({ ym: ym, ymLabel: ym.replace('-', ' 年 ') + ' 月' });
    }
    // 切页节流（马超 2026-09-16 卡顿）：同月且 20 秒内刚取过就不重取——列表还在、实时推送
    // 会在真有变化时自动刷新，快速来回切页不再清空+转圈。换月/下拉刷新/远端变更照常取。
    const key = this.data.view + '@' + this.data.ym;
    const fresh = this._lastLoadKey === key && (Date.now() - (this._lastLoadAt || 0) < 20000);
    if (!fresh) {
      this._lastLoadKey = key; this._lastLoadAt = Date.now();
      // 2026-09-20：从详情返回走 refreshKeep（原地换数据、不清空、不回顶），不再走 reload
      if (this.data.view === 'flow') this.refreshKeep(); else this.loadLedger();
    }
    live.stop(this._live);
    this._live = live.start(() => { this._lastLoadAt = 0; if (this.data.view === 'flow') this.refreshKeep(); else this.loadLedger(); });
  },
  onUnload() { this._tabHide(false); live.stop(this._live); this._live = null; },
  onPullDownRefresh() {
    dropCache();
    if (this.data.view === 'ledger') { this.loadLedger(); wx.stopPullDownRefresh(); return; }
    this.reload(() => wx.stopPullDownRefresh());
  },
  onReachBottom() { this.loadMore(); },

  reload(cb) {
    this._flowSeq = (this._flowSeq || 0) + 1;   // 换月/重载令牌，旧请求晚回作废
    this.setData({ list: [], days: [], page: 0, done: false, loading: false }, () => this.loadMore(cb));
  },

  // 原地重取（2026-09-20）：从详情页返回、或远端推来变更时用这个，**不清空列表**。
  // 原来这两条路都走 reload()，而 reload 第一件事就是 `list: [], page: 0` ——
  // 在详情页待够 20 秒再返回，流水就被清空重画：已经翻的页全丢、滚动条弹回顶部。
  // 依据：微信官方《设计指南》2.1「导航需要告诉用户……如何回去」（SKILL.md §0.5 二「从哪来，回哪去」）。
  // （"大厂列表返回停在原位"是行业通行惯例，未能对实物核验，不作依据。）
  // 做法：把**已经翻过的那几页**原样重取一遍，凑齐了一次性换上去，中间不出现空列表。
  // 上限 3 页（60 条）：再多就不自动重取了——那本是 2026-09-16 加 20 秒节流要解决的卡顿，
  // 别为了刷新把卡顿换回来。真有变更时实时推送仍会走到这里，翻得很深的人下拉刷新即可。
  refreshKeep(cb) {
    const pages = this.data.page || 0;
    if (this.data.view !== 'flow' || pages === 0 || pages > 3) { this.reload(cb); return; }
    const seq = (this._flowSeq || 0) + 1; this._flowSeq = seq;   // 和 reload 共用令牌：换月后回来的旧结果照样作废
    const ym = this.data.ym, start = ym + '-01', end = monthEnd(ym);
    const jobs = [];
    for (let i = 0; i < pages; i++) jobs.push(call('qFlow', { start: start, end: end, page: i }));
    Promise.all(jobs)
      .then(res => {
        if (seq !== (this._flowSeq || 0)) { cb && cb(); return; }   // 期间换了月/又发了一次，丢弃
        const rows = [].concat.apply([], res.map(x => (x || []).map(fmt)));
        const last = res[res.length - 1] || [];
        this.setData({
          list: rows,
          days: buildDays(rows, this.data.flt),   // 筛选沿用当前的，不动
          done: last.length < PAGE,
          loading: false, error: ''
        });
        cb && cb();
      })
      .catch(() => { this.reload(cb); });   // 取失败退回老路，宁可清一次也不要停在过期数据上
  },

  loadMore(cb) {
    if (this.data.loading || this.data.done) { cb && cb(); return; }
    const seq = this._flowSeq || 0;
    this.setData({ loading: true, error: '' });

    const ym = this.data.ym;
    const start = ym + '-01', end = monthEnd(ym);
    call('qFlow', { start: start, end: end, page: this.data.page })   // 流水按当前月份、分页走云函数
      .then(data => {
        if (seq !== (this._flowSeq || 0)) { cb && cb(); return; }   // 已换月，丢弃旧结果
        const rows = (data || []).map(fmt);
        const allList = this.data.list.concat(rows);
        this.setData({
          list: allList,
          days: buildDays(allList, this.data.flt),
          page: this.data.page + 1,
          done: rows.length < PAGE,
          loading: false
        });
        cb && cb();
      })
      .catch(err => {
        console.error('查流水失败', err);
        // done:true 会让 loadMore 直接 return，第 2 页抖一下就再也加载不了（走查）。
        // 只有第一页失败才算到头，后面的保留触底重试。
        this.setData({
          loading: false, done: this.data.list.length === 0,   // x_tapfuzz 抓到：原来写 this.data.rows（不存在），加载失败时错误处理器自己崩
          error: '加载失败：' + String((err && (err.message || err.errMsg)) || err)
        });
        cb && cb();
      });
  },

  exportNow() {
    const ym = this.data.ym;
    const start = ym + '-01';
    const [y, m] = ym.split('-').map(Number);
    const end = ym + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0');
    exportXls({
      type: this.data.view === 'ledger' ? 'ledger' : 'flow',
      start: start, end: end
    });
  },

  tapItem(e) {
    const id = e.currentTarget.dataset.id;
    const row = this.data.list.find(x => x._id === id);
    if (!row || !row._raw) { go('navigateTo', '/pages/detail/index?id=' + id + '&from=list', { what: '单据详情', hard: true }); return; }   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
    this.setData({ sheetOpen: true, sheet: sheetOf(row._raw) }); this._tabHide(true);
  },
  closeSheet() { this.setData({ sheetOpen: false }); this._tabHide(false); },

  goDetail() {
    const sh = this.data.sheet;
    if (!sh) return;
    this.setData({ sheetOpen: false }); this._tabHide(false);
    go('navigateTo', '/pages/detail/index?id=' + sh.id + '&from=list', { what: '单据详情', hard: true });   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
  },

  // 销项发票打标（出库销售单，库管）
  markInvoice() {
    const sh = this.data.sheet;
    if (!sh || sh.isBuy) return;
    modal({
      // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
      title: '标记销项已开票', editable: true, placeholderText: '发票号',
      success: m => {
        if (!m.confirm) return;
        // 2026-09-20 加 busy 守卫：这是个**打标动作**，重复点会重复提交；
        // 而弹框关掉到列表刷新之间有一段空窗，他很容易再点一次。
        if (this.data.marking) return;
        this.setData({ marking: true });
        submitFlow('markSaleInvoice', { id: sh.id, on: true, no: String(m.content || '').trim() })
          .then(() => {
            this.setData({ marking: false, sheetOpen: false }); this._tabHide(false);
            const ok = this.selectComponent('#ok');
            if (ok) ok.play('已标记' + (sh.code ? ' · ' + sh.code : '') + '，已生效'); else wx.showToast({ title: '已标记', icon: 'success' });
            this.reload();
          })
          .catch(err => { this.setData({ marking: false }); alert('标记失败', err); });   // 2026-09-24 F11 话术（设计复核 202，审核定）①
      }
    });
  },

  exportOutBill() {
    const sh = this.data.sheet;
    if (!sh || sh.isBuy || sh.mode === 'direct') return;   // 直发没有提货申请单
    exportXls({ type: 'outbill', orderId: sh.id });
  },
  // 销售结算单有两种格式：Excel 给对方财务改着用，PDF 给微信里直接发、直接打印。
  // 版式数据同源（export 的 saleBillHead），两个格式印出来的数必然一样。
  exportSaleBill() {
    const sh = this.data.sheet;
    if (!sh || sh.isBuy) return;
    if (!sh.saleSettled) {
      // 2026-09-11 马超：「流水这个页面无法开销售单，但是在计划这个页面能开」——
      // 开单（定单价、按盖章单定吨数）只在计划页那张表里做；这里原来只弹一句就断了，改成直接带过去
      if (isSales()) {
        modal({
          title: '该单尚未开销售结算单',
          content: '开销售结算单在「计划单」页填单价开出，开完这里就能导出。现在带你过去？',
          confirmText: '去开单', cancelText: '取消',
          success: function (m) {
            // 提货页是 tabBar 页了（2026-09-18）：switchTab 带不了参数，要定位到哪一单先落本地，
            // planexport 的 onShow 取一次就清掉。
            if (m.confirm) {
              try { wx.setStorageSync('planexportFocus', String(sh.id)); } catch (e) {}
              // 2026-09-24 C2 口径审核 2（R12）：业务经理的「提货」不是页签——进非页签工具页 pickup-tool（同一份提货逻辑，定位钥匙照样取）；库管照旧 switchTab
              if (require('../../utils/role.js').getRole() === 'sales') go('navigateTo', '/pages/pickup-tool/index?from=list', { what: '提货开单页', hard: true });
              else go('switchTab', '/pages/planexport/index', { what: '提货开单页', hard: true });
            }
          }
        });
      } else {
        modal({
          title: '该单尚未开销售结算单',
          content: '销售结算单由业务经理在「计划单」页开出，开完这里就能导出。',
          confirmText: '知道了', showCancel: false
        });
      }
      return;
    }
    const self = this;
    wx.showActionSheet({
      itemList: ['导出 Excel 销售结算单', '导出 PDF 销售结算单', '导出出库单（建投格式）', '导出出库单·给财务（入库价）'],
      success: function (r) {
        if (r.tapIndex === 0) exportXls({ type: 'salebill', orderId: sh.id });
        else if (r.tapIndex === 1) makeSaleBillPdf(self, sh.id);
        else if (r.tapIndex === 2) exportXls({ type: 'jtoutbill', orderId: sh.id });
        // 财务对账表：入库价那张，给财务对成本，别发客户
        else exportXls({ type: 'finrecon', orderId: sh.id });
      }
    });
  }
}, HOST[0], HOST[1]));
