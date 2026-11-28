// ★ 本文件由 lab/pgmod.py 从 index.js 生成，别手改——改 index.js 后重跑 `python3 lab/pgmod.py`（preflight【四十九】核一致）
// 流水：一车一条
const { SPEC_NAMES, specShort } = require('../../utils/specs.js');
const { specSeg } = require('../../utils/specseg.js');   // 问1257：规格名拆段对齐
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { today: fmtToday, month: cnMonth, stampShort, mdOf } = require('../../utils/fmt.js');
const { exportXls } = require('../../utils/xls.js');
const { makeSaleBillPdf } = require('../../utils/salebillpdf.js');
const { loadPriced, lineCost, normSpec, specKey, stockRemain } = require('../../utils/price.js');
const { isCoil } = require('../../utils/speckey.js');
const { call, dropCache, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7（桩里没有 modal 时退回系统弹窗）
const { getRole, isSales, isKeeper, isPurchase } = require('../../utils/role.js');
const { takeLocate } = require('../../utils/todolocate.js');
const live = require('../../utils/live.js');
const { ownsSale } = require('../../utils/user.js');
const { aiKey } = require('../../utils/draft.js');
const FV = require('../list/flowview.js');   // 问106-7：领导流水「一车账」纯函数（数格、时间线、讲解层）
// 问163：运维选单位清单＝ORG_UNITS 去「公司领导」「建投物贸用户」（与 settle 的 ADMIN_CONSIGN_UNITS、export 的 ADMIN_RECON_UNITS 同文），显示用 unitShort 简称、提交用全称
function adminReconUnits() { const O = require('../../utils/orgunits.js'); return O.ORG_UNITS.filter(function (x) { return x !== '公司领导' && x !== '建投物贸用户' && !O.isCancelledUnit(x) && !(O.ORG_ALIAS && O.ORG_ALIAS[x]); }).map(function (x) { return { v: x, t: O.unitShort(x) }; }); }
// 标记销项发票是销售侧的活，只有业务经理（和运维）能点。
// **不能在模块顶层求值**：那样整个小程序进程生命周期内只算一次，领导给某人改完岗、
// 或者运维切了页签视图，这次运行内都不生效（2026-08-30 巡检抓到）。
// role.js 的注释、planexport 和 add 页都特意把判定挪进了 onShow，唯独这里漏了。
let CAN_WRITE = false;
// 2026-10-10 F 路：qFlow 游标协议回 { list, hasMore, next }；客户端拼接前按 _id 去重兜底
const FLOW_EMPTY_MAX = 5;
const FLOW_SHORT = '流水没读全，上拉接着读';
// 2026-10-10 F 路（Codex 0003 F-3）：返回原地重取的安全上限——最多 200 条（10 页）、最多 4 次请求（每次至多 60 张、只要还差的条数）
const FLOW_KEEP_ROWS = 200, FLOW_KEEP_CALLS = 4;
function flowOk(r) { return !!r && typeof r === 'object' && Array.isArray(r.list) && typeof r.hasMore === 'boolean'; }
function uniqById(head, more) {
  const seen = {}, out = head.slice();
  head.forEach(x => { if (x && x._id) seen[x._id] = 1; });
  more.forEach(x => { const k = x && x._id; if (k && seen[k]) return; if (k) seen[k] = 1; out.push(x); });
  return out;
}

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

// 走查 G28：筛选谓词 + 按日分组
// 2026-10-09 周报 E：经营报告「暂估没转实际价」带来的编号集合（服务端给的有权编号），flt==='rp' 时只留这些单
let RPSET = null;
function fltHit(r, flt) {
  if (flt === 'rp') return !!RPSET && RPSET[r._id] === true;
  if (flt === 'wb') return r.mode === 'out' && r.pound !== 'g';          // 磅单没核实
  // 2026-09-29 审核⑦：原来读 r.moneyText / r.invText，那两个字段只在详情浮层 sheetOf 里有，列表行（fmt）没有，两类永远筛成空。
  // 改读 fmt 里算好的 fSettle / fInv（口径见 fmt）
  if (flt === 'settle') return r.fSettle === true;   // 未结算
  if (flt === 'invoice') return r.fInv === true;     // 未开票
  if (flt === 'unpaid') return r.fUnpaid === true;   // 问106-7-06：领导岗「未回款」（出库/直发、没作废、回款状态不是已回款）
  if (flt === 'stuck') return r.fStuck === true;     // 问106-7-06：领导岗「卡住超 7 天」（没办完且在当前环节停够 FV.STUCK_DAYS 天）
  return true;   // 全部、最近录入（只换排序和分组，不筛）
}
// 2026-10-04 审核派（预览 五页预览-20261005/流水-录入时间与最近录入.png）：这两类筛的是本月全量，要把本月页加载完；
// 「最近录入」不筛、qFlow 本来就按 createTime 倒序分页，不用一口气加载完
function fltNeedAll(flt) { return flt === 'rp' || flt === 'wb' || flt === 'settle' || flt === 'invoice' || flt === 'unpaid' || flt === 'stuck'; }
// 「最近录入」：按录入时间（createTime）倒序，分组标签换成录入日「10-04 录入」；不改业务日期含义。
// 旧记录没有可信 createTime 的不伪造、不回填（实施计划 3.9），归到最后一组，组名「—」
function buildRecent(allList) {
  const rows = (allList || []).slice().sort(function (a, b) { return (b.cts - a.cts) || (a._id < b._id ? -1 : (a._id > b._id ? 1 : 0)); });
  const out = [], idx = {};
  rows.forEach(function (r) {
    const k = r.cday || '';
    if (idx[k] === undefined) { idx[k] = out.length; out.push({ date: 'c' + (k || '-'), label: k ? k + ' 录入' : '—', items: [] }); }
    out[idx[k]].items.push(r);
  });
  return out;
}
// 2026-10-15 E03：流水页「客户」「规格」两个筛选，只在已有可见流水上再收窄（行是服务端按本人范围发来的，筛选只会让它变少）
function fHit(r, f) {
  if (!f) return true;
  if (f.cust && String(r.party || '') !== f.cust) return false;
  if (f.spec && (r.specKeys || []).indexOf(f.spec) < 0) return false;
  return true;
}
function fOf(d) { return { cust: String((d && d.fCust) || ''), spec: String((d && d.fSpec) || '') }; }
// 筛后的行数、合计吨：选了规格就只数该规格的行，吨数取该规格的吨
function fView(allList, flt, f) {
  const rows = (allList || []).filter(function (r) { return fltHit(r, flt || 'all') && fHit(r, f); });
  let n = 0, t = 0;
  rows.forEach(function (r) {
    if (f && f.spec) { (r.iw || []).forEach(function (x) { if (x.s === f.spec) { n++; t += x.w; } }); }
    else { n++; t += Math.abs(Number(r.wnum || 0)); }
  });
  // 问106-7-R2：金额合计销售、采购拆两格，各加各方向的行，不混加；选了规格只加该规格的行金额
  const m = FV.sumMoney(rows, f && f.spec);
  const all = FV.sumMoney(allList, '');
  // 问285-02／问422：笔数数格——只数当前筛后可见的行（出库／入库笔数，未结算笔数），数全部取自已有行字段；作废行不计
  const live = rows.filter(function (r) { return r.voided !== true; });
  const cnt = function (md) { return live.filter(function (r) { return r.mode === md; }).length; };
  const unset = live.filter(function (r) { return r.fSettle === true; }).length;
  // 问422 甲：标题只留「流水」，三个笔数另起数格（出库／入库／未结算，单位写进标签）
  // 二轮修1102 项7：有直发时加第四格「直发（笔）」，没有直发不出这一格
  const fCnt = { show: live.length > 0, out: cnt('out'), inn: cnt('in'), unset: unset, direct: cnt('direct') };
  return { days: buildDays(allList, flt, f), fCnt: fCnt, fRows: n, fTon: t.toFixed(3), fSale: m.saleText, fBuy: m.buyText, fHasSale: all.hasSale, fHasBuy: all.hasBuy };
}
function buildDays(allList, flt, f) {
  if (flt === 'recent') return buildRecent((allList || []).filter(function (r) { return fHit(r, f); }));
  const dayMap = {};
  (allList || []).forEach(function (r) {
    if (!fltHit(r, flt || 'all') || !fHit(r, f)) return;
    var d = r.date || '';
    if (!dayMap[d]) dayMap[d] = { date: d, label: dayLabel(d), items: [] };
    dayMap[d].items.push(r);
  });
  return Object.keys(dayMap).sort().reverse().map(function (d) { return dayMap[d]; });
}

function dayLabel(dateStr) {
  // '2026-09-08' → '09-08'（定稿 流水-录入时间与最近录入：默认分组标签「10-03」）
  if (!dateStr || dateStr.length < 10) return dateStr || '';
  return dateStr.slice(5, 10);
}
// 流水行规格写法照定稿「Φ16 × 12m」（只在本页流水行；底层规格串不动）
function specLine(s) {
  return String(s || '').replace(/\s*×\s*(\d+)000(?!\d)/, ' × $1m').replace(/\s*×\s*(\d+)\s*米/, ' × $1m');
}

function fmt(o) {
  const items = o.items || [];
  const d = docStates(o);
  const now = Date.now();
  const mny = FV.rowMoney(o);                 // 服务端按岗位已擦钱字：没有就是没权看，行上退回原三格
  const fl = FV.flagsOf(o, o.st || null, now);
  const sv = FV.isOutDoc(o) ? FV.saleOf(o) : null, bv = o.mode === 'in' ? FV.buyOf(o) : null;
  return {
    _id: o._id,
    code: o.code || '',
    saleCode: o.saleCode || '',
    mode: o.mode,
    modeText: MODE_TEXT[o.mode] || '',
    truck: o.truck || '—',
    plateTxt: String(o.truck || '—').replace(/·/g, ' '),   // 问285-02：车牌「·」改空格（只列表行；半屏、单据原样）
    party: o.party || '',
    // 问1015／问1018：出库行写明出货单位（自营＝贸易分公司；物资贸易总部叫物贸本部）；入库行由入库那组另做，这里不给
    unitName: o.mode === 'in' ? '' : require('../../utils/bookunits.js').outUnit(o.stockOwner).name,
    inUnit: o.mode === 'in' ? require('../../utils/inunit.js').ownerName(o.stockOwner) : '',   // 问1015 入库流水行单位胶囊
    unitTone: o.mode === 'in' ? '' : require('../../utils/bookunits.js').outUnit(o.stockOwner).tone,
    mny: mny.has ? mny : null,                                   // 问106-7-05：金额／单价／业务经理(供应商)三格
    stLabel: o.st ? String(o.st.label || '') : '', stTone: FV.stTone(o.st || null) + (fl.stuck ? ' stuck' : ''),   // 状态胶囊（13 态原文）
    ms: sv && sv.has ? sv.amt : null, mb: bv && bv.has ? bv.amt : null,   // 列表顶部销售、采购合计用（元）
    ia: FV.lineRows(o).map(r => ({ s: r.spec, sale: FV.isOutDoc(o) ? r.amt : null, buy: o.mode === 'in' ? r.cost : null })),
    fUnpaid: fl.unpaid, fStuck: fl.stuck,
    specKeys: items.map(i => String(i.spec || '')),   // 2026-10-15 E03：规格筛选用
    iw: items.map(i => ({ s: String(i.spec || ''), w: Math.abs(Number(i.weight || 0)) })),
    wnum: Math.abs(Number(o.totalWeight || 0)),
    date: o.date || '',
    // 月份已在页头显示，行内只留月-日；原来整行「单号 日期 · 往来 · N 项」挤在一起，往来单位被截断
    dateShort: String(o.date || '').slice(5) || (o.date || ''),
    // 2026-10-04 审核派：录入时间＝服务端 createTime（北京时间 MM-DD HH:mm）；没有的旧单显示「—」，不回填（实施计划 3.9）
    ctime: stampShort(o.createTime) || '—',
    cday: mdOf(o.createTime),
    cts: o.createTime ? (new Date(o.createTime).getTime() || 0) : 0,
    sign: Number(o.totalWeight || 0) < 0 ? '−' : o.mode === 'in' ? '+' : o.mode === 'out' ? '−' : '',   // 负吨只一个「−」
    weight: Math.abs(Number(o.totalWeight || 0)).toFixed(3),
    pieces: o.totalPieces || 0,
    noPcs: items.length > 0 && items.every(i => isCoil(i.spec)),   // 问139：整单只有盘螺，件数格不渲染
    rows: items.length,
    specs: items.map(i => specLine(i.spec)).join('、'),
    dPound: d.pound, dMoney: d.money, dInv: d.inv,
    salesManager: FV.personName(o.salesLabel || o.salesManager),   // 业务经理只显示姓名，单位不再和姓名串在一起
    fromSettle: o.source === 'settle',
    voided: o.voided === true,
    dDiff: !!(o.st && (o.st.flags || []).indexOf('差异待处置') >= 0),
    // 2026-09-29 审核⑦ 筛选口径（作废单不算）：未结算＝入库未结算（部分结算不算）、出库/直发销售结算没开；
    // 未开票＝入库已结算未收进项票、出库/直发销项票没开
    fSettle: o.voided !== true && (o.mode === 'in' ? (o.settleStatus !== 'settled' && o.settleStatus !== 'part') : o.saleSettleStatus !== 'settled'),
    fInv: o.voided !== true && (o.mode === 'in' ? d.inv === 'r' : d.inv !== 'g'),   // 2026-09-27 U5（第十一轮落实单；Codex E8）：出库单有没办完的转人工件
    // 浮层数据瘦身:qFlow 全文档带 photos/logs,不能整个塞进 data
    _raw: {
      _id: o._id, mode: o.mode, truck: o.truck, code: o.code, saleCode: o.saleCode,
      planCode: o.planCode, date: o.date, party: o.party, source: o.source,
      totalWeight: o.totalWeight,
      // 问106-7-02：放行金额字段（服务端 scrubOrder 已按岗位擦过，库管等没有就是 undefined，前端不猜）
      totalSale: o.totalSale, saleQuoteTotal: o.saleQuoteTotal, saleDiffAmount: o.saleDiffAmount, saleSettlePrice: o.saleSettlePrice,
      saleSettleDate: o.saleSettleDate, saleInvoiceDate: o.saleInvoiceDate, saleInvoiceTotal: o.saleInvoiceTotal, totalCost: o.totalCost,
      channel: o.channel, salesManager: o.salesManager, salesLabel: o.salesLabel, voided: o.voided === true,
      st: o.st ? { code: o.st.code, label: o.st.label, role: o.st.role, roleName: o.st.roleName, next: o.st.next, done: o.st.done, enteredAt: o.st.enteredAt, approx: o.st.approx } : null,
      items: (o.items || []).map(i => ({ spec: i.spec, settled: i.settled, weight: i.weight, salePrice: i.salePrice, saleAmount: i.saleAmount, costAmount: i.costAmount })),
      photos: (o.photos && o.photos.length) ? ['1'] : [], verified: o.verified,
      settleStatus: o.settleStatus, invoiceStatus: o.invoiceStatus, stockOwner: o.stockOwner, stockHost: o.stockHost,
      payStatus: o.payStatus, saleInvoiceStatus: o.saleInvoiceStatus, saleInvoiceNo: o.saleInvoiceNo,
      // 瘦身时漏抄了这个字段，导出销售单永远弹「该单尚未开销售结算单」（2026-09-02 通篇查抓到）
      saleSettleStatus: o.saleSettleStatus, saleSettleNo: o.saleSettleNo,
      // 2026-09-29 审核急件（真机 SJTH-202609-034 已导出却显示「提货单 · 未导出」）：sheetOf 读 exported / ticketNo 判导出、读 mine 判本人名下，瘦身时同样漏抄——
      // 库里 exported:true 是写了的，浮层拿不到就每张出库单都成「未导出」；mine 拿不到业务经理退回 ownsSale 对瘦身单恒真
      exported: o.exported, ticketNo: o.ticketNo, mine: o.mine
    }
  };
}

// 行详情浮层的数据
// 问106-7-03：半屏重做成「一车账」——头部、数格、分规格、可点时间线、差异、单据详情。钱字出不出由服务端按岗位擦字段决定，前端按字段在不在来出格，不按岗位猜。
const ST_TXT = { g: '已核对', a: '未核对', r: '缺', x: '未到' };
function sheetOf(o, cx) {
  cx = cx || {};
  const now = cx.now || Date.now();
  const isBuy = o.mode === 'in';   // 直发也是销售单（2026-09-11：原来 !== 'out' 把直发当成入库）
  const d = docStates(o);
  const st = o.st || null;
  const sale = FV.saleOf(o), buy = FV.buyOf(o);
  const money = isBuy ? buy.has : sale.has;
  const w = Math.abs(Number(o.totalWeight || 0));
  const rows = FV.lineRows(o);
  const paid = o.payStatus === 'paid', invd = o.saleInvoiceStatus === 'invoiced';
  const cells = [{ k: 'ton', l: '吨数（吨）', v: FV.ton3(w), tone: '', sub: '' }];
  if (money && !isBuy) {
    cells.push({ k: 'sale', l: sale.basis === 'quote' ? '销售金额（按报价，万元）' : '销售金额（万元）', v: FV.wan3(sale.amt), tone: '', sub: '' });
    cells.push({ k: 'unit', l: '结算单价（元/吨）', v: w > 0 ? FV.yuan2(sale.amt / w) : '—', tone: '', sub: '' });
    if (cx.lead) cells.push({ k: 'gross', l: 'FIFO 毛利', v: '—', tone: '', sub: '' });   // 异步：qOrderGross 回来前显示「—」
    cells.push({ k: 'pay', l: '回款', v: paid ? '已回款' : '未回款', tone: paid ? 'g' : 'a', sub: '' });
    cells.push({ k: 'inv', l: '销项发票', v: invd ? '已开票' : '未开票', tone: invd ? 'g' : 'a', sub: invd ? String(o.saleInvoiceDate || '') : '' });
  } else if (money && isBuy) {
    cells.push({ k: 'buy', l: '采购金额（万元）', v: FV.wan3(buy.amt), tone: '', sub: '' });
    cells.push({ k: 'buyUnit', l: '采购单价（元/吨）', v: w > 0 ? FV.yuan2(buy.amt / w) : '—', tone: '', sub: '' });
    cells.push({ k: 'settle', l: '结算', v: o.settleStatus === 'settled' ? '已结算' : o.settleStatus === 'part' ? '部分结算' : '未结算', tone: o.settleStatus === 'settled' ? 'g' : 'a', sub: '' });
  }
  // 提货单导出与否原来在「这一车的单据」链里，改后不丢：保留 chain 数据，时间线「出库单」行补「未导出」
  const chain = [];
  if (o.mode === 'out') chain.push({ t: '提货单 ' + (o.code || '') + ((o.exported || o.ticketNo) ? '' : '　未导出'), st: (o.exported || o.ticketNo) ? 'g' : 'a' });
  else if (o.mode === 'direct') chain.push({ t: '直发 ' + (o.code || ''), st: 'g' });
  const tl = FV.timeline(o, st, now).map(r => Object.assign(r, {
    waitText: r.wait !== undefined ? '已等' + (r.approx ? '约' : '') + ' ' + r.wait + ' 天' : '',
    stuck: r.wait !== undefined && r.wait >= FV.STUCK_DAYS,
    tag: (r.key === 'keeper_export' && o.mode === 'out' && !(o.exported || o.ticketNo)) ? '未导出' : ''
  }));
  const specs = rows.map((r, i) => {
    let price = '—', amt = '—';
    if (money && !isBuy) { price = r.price !== null ? FV.yuan2(r.price) : '—'; amt = r.amt !== null ? FV.wan3(r.amt) : '—'; }
    else if (money && isBuy) { price = r.cost !== null && r.w > 0 ? FV.yuan2(r.cost / r.w) : '—'; amt = r.cost !== null ? FV.wan3(r.cost) : '—'; }
    return { i: i, name: specShort(r.spec), w: FV.ton3(r.w), price: price, amt: amt };
  });
  return {
    id: o._id, isBuy: isBuy, mode: o.mode, truck: o.truck || '—', party: o.party || '',
    modeText: MODE_TEXT[o.mode] || '',
    weight: FV.ton3(w),
    ids: [{ k: '单号', v: o.code || '—' }, { k: '业务日期', v: o.date || '—' }, { k: '类型', v: MODE_TEXT[o.mode] || '—' }],   // 原来的点号串 meta 拆成数格
    stLabel: st ? String(st.label || '') : '', stTone: FV.stTone(st),
    heroK: cells.length > 1 ? cells[1].k : '', chain: chain, money: money, cells: cells, specs: specs, specMoney: money, timeline: tl,
    wantGross: !!(cx.lead && !isBuy && sale.has),
    raw: o, scope: cx.scope || '',
    // 没有钱字（库管等）：保留原来的结算／发票两行状态
    plain: !money,
    payState: d.money,
    moneyLabel: isBuy ? '结算' : '回款',
    moneyText: isBuy
      ? (o.settleStatus === 'settled' ? '已结算' : o.settleStatus === 'part' ? '部分结算' : '未结算，按指导价暂估')
      : (paid ? '已回款' : '未回款'),
    inv: d.inv,
    invLabel: isBuy ? '进项发票' : '销项发票',
    invText: isBuy
      ? (d.inv === 'g' ? '已核销' : d.inv === 'a' ? '部分核销' : d.inv === 'r' ? '未收票' : '结算后核销')
      : (d.inv === 'g' ? '已开票' : '未开票'),
    invNo: (!isBuy && d.inv === 'g') ? String(o.saleInvoiceNo || '') : '',
    // 标销项发票是业务经理（和运维）的活，而且只能标**自己名下**的单：
    // 服务端 api:4400 `if (!isSales(me)) return fail('销项发票由业务经理标记')`，归属另由 ownsSale 卡。
    // 本页 :394 `CAN_WRITE = isSales()` 与之一致。不加这道，别的岗点下去只能看到「标记失败」。
    // （2026-09-20 改：原注释写成「只有库管/运维能做」，与服务端和本文件 :12 都矛盾——
    //   照它去把库管放进来，库管就会看到一个点了必被拒的按钮，正是这条注释声称要防的事。）
    saleCode: o.saleCode || '', saleSettleNo: o.saleSettleNo || '',
    // 开没开销售结算单：导出那张纸的前提。没开就导，导出去的是单价空白、
    // 吨数还是计划数的一张废纸，而抬头盖的是我们公司（2026-08-31 补）
    saleSettled: o.saleSettleStatus === 'settled',
    canMarkInv: !isBuy && o.saleInvoiceStatus !== 'invoiced' && CAN_WRITE && (typeof o.mine === 'boolean' ? o.mine : ownsSale(o))   // 2026-09-26 53d ①：先看服务端 mine
  };
}

// 2026-09-24 C2 外壳（施工单 3-2 / 3-4 / 3-6，审核同意本岗保留原页、别岗挂模块）：slothost 按本机岗位此刻这个槽代表的逻辑页挂模块，本岗照原页跑
const slothost = require('../../utils/slothost.js');
const HOST = ['/pages/list/index', {'/pages/myplan/index': 'myplan'}];
module.exports = function () { return {
  data: {
    // 全局动效字段，由 app.js 的 Page 包装统一喂（utils/motion.js）：
    // gx/gy = 光斑跟手机倾斜的位移（L7）；pin = 切页签的进页转场（T1）
    gx: 0, gy: 0, pin: '',
    lite: require('../../utils/lite.js').lite(),

    view: 'flow',
    lError: '',   // 台账加载错误提示（setData 时才填，先声明）
    list: [], days: [], page: 0, done: false, loading: false, error: '', keepCutId: '',
    rpTag: '', rpGoneText: '',
    fCust: '', fSpec: '', fOpen: '', fSel: '', fOpts: [], fCnt: { show: false, out: 0, inn: 0, unset: 0, direct: 0 }, fRows: 0, fTon: '0.000',   // 2026-10-15 E03：流水客户、规格筛选
    flt: 'all',   // 走查 G28：全部 / 待补磅单(wb) / 未结算(settle) / 未开票(invoice)
    // 台账
    ym: '', ymLabel: '', ledger: [], lLoading: false, ymTouched: false,   // 用户手动选过月份没有；没选过就每次进来对到当月（跨月防呆）
    sumIn: '0.000', sumOut: '0.000', sumEnd: '0.000', sumAmount: '0.00', sumAmountW: '0.000', estShare: '0.00', ledgerNoPrice: 0,
    docOpen: false, docStart: '', docEnd: '', docErr: '',   // 按日导单：自选起止日期
    canAdminRecon: false, uOpen: false, uSel: '', uList: [],   // 问163：运维单位销售收款对账，选单位半屏
    canPickup: false, canArrival: false, canSaleDoc: false,   // 两张对库房文书的入口，按岗给
    canLedgerXls: false,   // 2026-10-05 wfc（规格 04 §0）：台账 Excel，分公司领导不给
    sheetOpen: false, sheet: null,   // 行详情浮层
    lead: false,                     // 问106-7：领导岗（boss／admin）——换筛选、半屏出毛利格
    sCanSaleDoc: false, sCanPickup: false,   // 问106-7-01：半屏里的两颗导出钮（领导不要；按日导单面板的 canPickup／canSaleDoc 不动）
    fSale: '0.000', fBuy: '0.000', fHasSale: false, fHasBuy: false,   // 问106-7-R2：列表顶部销售、采购合计（万元）分两格
    expOpen: false, exOpen: false, ex: null,         // 问106-7-03：数格讲解层
    _firstShow: true
  },

  // 问1300-11：流水、台账只跟看板当前账（curbook），页内不再自己分账、没有「全部」；自营不带 book，服务端按本人自营账收窄
  _bk() { let b = 'self'; try { b = require('../../utils/curbook.js').get(); } catch (e) { /* 演练环境无 curbook：按自营 */ } return b && b !== 'self' ? { book: b } : {}; },
  // 走查 G28：按筛选建日期分组。筛选对**已加载**的记录生效——从看板「待补磅单/未结算」
  // 跳过来时带上对应筛选，一眼就能找到那几单，不用在整月流水里翻。
  pickFlt(e) {
    const flt = e.currentTarget.dataset.f || 'all';
    if (this.data.flt === 'rp' && flt !== 'rp') { this._rpExit(flt); return; }
    this.setData(Object.assign({ flt: flt }, fView(this.data.list, flt, fOf(this.data))));
    this._fltFill();
  },
  // 2026-09-29 审核⑦：选了「未结算」「未开票」就把本月一页页加载完再筛，不停在已加载的前几页上
  _fltFill() {
    if (this.data.view === 'flow' && (fltNeedAll(this.data.flt) || this.data.fCust || this.data.fSpec) && !this.data.done && !this.data.loading && !this.data.error) this.loadMore();
  },

  // 2026-10-05 E13：搜索入口 → 分包搜索页
  goSearch() { go('navigateTo', '/pages/search/index', { what: '搜索' }); },
  onLoad(options) {
    wx.setNavigationBarTitle({ title: '' }); this._navTtl = false;   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    const d = new Date();
    const ym = monthOf(d);
    const today = fmtToday();          // 固定按北京时间，不看手机时区
    this.setData({ ym: ym, ymLabel: ym.replace('-', ' 年 ') + ' 月', docStart: today, docEnd: today });
    // 问837：孪生二级页（pages/list-tool）带 ?spec= 进来＝只看这个规格的流水；页签本身没有参数，行为不变
    if (options && options.spec) { let sp = String(options.spec); try { sp = decodeURIComponent(sp); } catch (e) {} if (sp) this.setData({ fSpec: sp }); }
  },

  // 段控：出入库流水 / 库存台账 切换（之前文件损坏时丢了，补回）
  switchView(e) {
    const v = e.currentTarget.dataset.v;
    if (!v || v === this.data.view) return;
    if (v === 'ledger' && this.data.scopeTag) return;   // 2026-10-05 wfc（规格 04 §0.1）：分公司领导没有台账视图
    if (this.data.flt === 'rp') this._rpClear(true);
    this.setData({ view: v });
    if (v === 'flow') this.reload(); else this.loadLedger();
  },

  // 月份切换：重载当前视图数据
  pickMonth(e) {
    const ym = e.detail.value;
    if (!ym || (ym === this.data.ym && this.data.flt !== 'rp')) return;
    if (this.data.flt === 'rp') this._rpClear(false);
    this.setData({ ym: ym, ymLabel: ym.replace('-', ' 年 ') + ' 月', ymTouched: true, fCust: '', fSpec: '', fOpen: '', fSel: '' });   // 2026-10-15 E03：换月清空客户、规格筛选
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
  doExportUnitRecon() { if (!this.data.canUnitRecon) return; this.runDocExport('unitrecon'); },
  // 问163：运维先选单位再导出（日期沿用按日导单里选好的）；未选单位不可导
  openUnitPick() {
    if (!this.data.canAdminRecon) return;
    const { docStart, docEnd } = this.data;
    if (!docStart || !docEnd) { this.setData({ docErr: '请选择日期区间' }); return; }
    if (docEnd < docStart) { this.setData({ docErr: '结束日期不能早于开始日期' }); return; }
    this.setData({ docOpen: false, uOpen: true, uSel: '', uList: adminReconUnits() });
  },
  closeUnitPick() { this.setData({ uOpen: false, uSel: '' }); this._tabHide(false); },
  pickUnit(e) { const v = e.currentTarget.dataset.v; this.setData({ uSel: this.data.uSel === v ? '' : v }); },
  doExportAdminRecon() {
    if (!this.data.canAdminRecon || !this.data.uSel) return;
    const { docStart, docEnd, uSel } = this.data;
    this.setData({ uOpen: false, uSel: '' }); this._tabHide(false);
    exportXls({ type: 'unitrecon', start: docStart, end: docEnd, unit: uSel });
  },
  doExportSheet() { if (this.data.view === 'ledger' && !this.data.canLedgerXls) return; this.runDocExport(this.data.view === 'ledger' ? 'ledger' : 'flow'); },

  runDocExport(type) {
    const { docStart, docEnd } = this.data;
    if (!docStart || !docEnd) { this.setData({ docErr: '请选择日期区间' }); return; }
    if (docEnd < docStart) { this.setData({ docErr: '结束日期不能早于开始日期' }); return; }
    this.setData({ docOpen: false }); this._tabHide(false);
    const ex = { type: type, start: docStart, end: docEnd };
    if (type === 'flow') { if (this.data.fCust) ex.cust = this.data.fCust; if (this.data.fSpec) ex.spec = this.data.fSpec; }
    if (type !== 'unitrecon') { const u = this._exUnit(); if (u) ex.unit = u; }   // 问1305-03：按日导单也跟看板当前账，不再落回自营账
    exportXls(ex);
  },

  // 台账：按规格算期初、本期进出、期末；货值与看板/库存/盈亏统一 —— FIFO 在库批次实际成本
  loadLedger(opts) {
    const identity = aiKey();
    const quietL = live.quiet(this, opts) && (this.data.ledger || []).length > 0;   // 2026-10-16 R14：已有台账就静默刷新，不转圈、失败留旧数
    const ym = this.data.ym;
    const start = ym + '-01';
    const end = monthEnd(ym);
    if (!quietL) this.setData({ lLoading: true });
    // 防竞态：快速切月时两个请求并发、返回顺序不定，旧月响应会覆盖新月。用递增令牌，只认最后一次。
    const seq = (this._ledgerSeq || 0) + 1; this._ledgerSeq = seq;

    Promise.all([
      call('qLedger', Object.assign({ start: start, end: end }, this._bk())),
      // 截至期末的全量单据（必须含出库）：FIFO 靠提货单扣减，只取入库会算成「全部入库成本」
      loadPriced(Object.assign({ dateTo: end }, this._bk()))
    ])
    // 2026-10-02 待办 1.7 补丁乙（审核 10-02）：分公司/科室领导拿到的入库单是裁过的（_trim，没进价），前端 FIFO 算不出货值——
    // 改由服务端 qUnitCost 按真实进价算好截至期末的按规格汇总（rem[end]：结存、成本、取到价的吨、暂估行数），不退回暂估
    .then(([L, buyData]) => {
      if (seq !== this._ledgerSeq || identity !== aiKey()) return [L, buyData, null];
      if (!L || !Array.isArray(L.pre) || !Array.isArray(L.cur) || !buyData || !Array.isArray(buyData.orders) || !Array.isArray(buyData.prices)) throw new Error('台账数据未读完整，请重试');
      const trim = ((buyData && buyData.orders) || []).some(o => o && o._trim);
      if (!trim) return [L, buyData, null];
      // 2026-10-02 越1：服务端只认固定时点（月末合规；本月月末还没到的吸到今天），按 uc.snap 换键再取
      return call('qUnitCost', Object.assign({ dates: [end] }, this._bk())).then(uc => { const k = (uc && uc.snap && uc.snap.dates && uc.snap.dates[end]) || end; return [L, buyData, (uc && uc.rem && uc.rem[k]) || {}]; });
    })
    .then(([L, buyData, ucRem]) => {
      if (seq !== this._ledgerSeq || identity !== aiKey()) return;   // 换月、换身份旧结果不回填
      const pre = { list: (L && L.pre) || [] };
      // 2026-10-03 待办 1.7 清单 187 补 收紧 6：服务端实际取的起止和本月不一样（分公司/科室领导吸附过）时，标题写实际起止
      const md = d => Number(d.slice(5, 7)) + ' 月 ' + Number(d.slice(8, 10)) + ' 日';
      const ledRange = (L && L.start && L.end && (L.start !== start || L.end !== end)) ? md(L.start) + '～' + md(L.end) : '';
      const cur = { list: (L && L.cur) || [] };

      // 货值口径（与看板/库存/盈亏同一函数 stockRemain）：截至期末结存 × 该规格加权进价。
      // est（含暂估）单独轻扫一趟：有任何一行入库未结算，这一档就是暂估口径。
      // 问1172：选了寄存账（本部／集采）时，单据货主就是这本账自己——先清货主标记再进 FIFO（stockLayers 默认把带货主的单当寄存货整批挡掉，本部账货值就成了「待定价」）；
      //   口径同服务端 ownerWorthBySpec、unitCostCalc 的 bookView。自营账、「全部」不清（自营照旧不混入别的账）。
      const bkOwner = String((this._bk() || {}).book || '');
      const ledOrders = buyData.orders;   // 问1201：不再清货主标记；按所选账取层（自营／全部＝自营账）
      const rem = ucRem || stockRemain(ledOrders, buyData.prices, undefined, (bkOwner && bkOwner !== 'self') ? bkOwner : '');
      const estBy = {};
      if (ucRem) Object.keys(ucRem).forEach(k => { if (ucRem[k].estN > 0) estBy[k] = true; });
      else (buyData.orders || []).forEach(o => {
        if (o.mode !== 'in' || o.voided === true) return;
        (o.items || []).forEach(it => { if (it.settled !== true) estBy[specKey(it.spec)] = true; });   // 2026-10-04 R6 Q1：同 stockRemain 的桶键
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
        const key = specKey(r.spec);   // 2026-10-04 R6 Q1：分桶键用规格键 specKey（「×12米」并进 ×12000，同 FIFO）；显示照旧用原规格串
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
        const costOff = !!ucRem && rr.cost === null;      // 2026-10-03 V1-3 甲①：分公司/科室领导非封存周的时点服务端不给成本（null），均价、货值空着，不算缺价
        const avg = !costOff && rr.pricedW > 0 ? rr.cost / rr.pricedW : 0;   // 均价=在库成本÷取到价的在库吨
        const val = !costOff && end2 > 0 ? rr.cost : 0;   // 货值=结存×加权进价（超卖/零结存不计正货值）
        const noP = !costOff && end2 > 0.0005 && !(avg > 0);   // 有结存却取不到价 → 缺价
        if (noP) noPrice += 1;
        return {
          spec: r.spec,
          sshort: specShort(r.spec),
          sseg: specSeg(specShort(r.spec)),
          begin: r.begin.toFixed(3),
          inW: r.inW.toFixed(3),
          outW: r.outW.toFixed(3),
          end: end2.toFixed(3),
          neg: end2 < 0,
          unit: avg > 0 ? thousands(Math.round(avg)) : '',      // 在库均价 元/吨（与库存页同一 FIFO 口径）
          amt: val > 0.005 ? val.toFixed(2) : '',
          est: !!estBy[key] && val > 0.005,
          noP: noP,
          // 问106-7-10：五列数格（期初、进、出、在库货值万元、FIFO 均价元/吨）＋估价拆分；单位写进标签，数格里只放数
          amtW: val > 0.005 ? FV.wan3(val) : '',
          unitY: avg > 0 ? FV.yuan2(avg) : '',
          pricedW: FV.ton3(Math.max(0, rr.pricedW || 0)),
          estW: FV.ton3(Math.max(0, end2 - (rr.pricedW || 0))),
          name: specShort(r.spec),
          costOff: costOff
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
      const amtAll = ledger.reduce((s, r) => s + Number(r.amt || 0), 0), amtEst = ledger.reduce((s, r) => s + (r.est ? Number(r.amt || 0) : 0), 0);
      this.setData({
        sumAmountW: FV.wan3(amtAll), estShare: amtAll > 0 ? (amtEst / amtAll * 100).toFixed(2) : '0.00',
        ledger: ledger, lLoading: false, ledgerNoPrice: noPrice, lError: '', error: '', ledRange: ledRange,
        sumIn: sum('inW'), sumOut: sum('outW'), sumEnd: sum('end'),
        sumAmount: ledger.reduce((s, r) => s + Number(r.amt || 0), 0).toFixed(2)
      });
      live.ok(this);
    })
    .catch(err => {
      if (seq !== this._ledgerSeq || identity !== aiKey()) return;
      console.error('台账读取失败', err);
      if (quietL) { this.setData({ lLoading: false }); return; }   // 静默刷新失败：保留旧台账
      // 必须清空：换月失败时旧数据会原样挂在新月份的标题下面，一声不吭。
      this.setData({
        lLoading: false, ledger: [], ledgerNoPrice: 0, ledRange: '',
        sumIn: '0.000', sumOut: '0.000', sumEnd: '0.000', sumAmount: '0.00', sumAmountW: '0.000', estShare: '0.00',
        lError: '加载失败：' + (err.errMsg || err),
        error: '加载失败：' + (err.errMsg || err)
      });
    });
  },

  // 2026-10-09 周报 E 跨月：报告给的一批编号一次取回（服务端按现有可见规则重算，没权的不回）
  _loadRp(cb, opts) {
    const seq = this._flowSeq || 0, identity = aiKey(), ids = this._rpIds;
    const quietR = live.quiet(this, opts) && (this.data.list || []).length > 0;
    if (!quietR) this.setData({ loading: true, error: '' });
    call('qFlow', { ids: ids })
      .then(data => {
        if (seq !== (this._flowSeq || 0) || identity !== aiKey() || ids !== this._rpIds) { cb && cb(); return; }
        if (!Array.isArray(data)) throw new Error('流水数据未读完整，请重试');
        const rows = data.map(fmt);
        this.setData({ list: rows, days: buildDays(rows, 'rp'), page: 1, done: true, loading: false });
        live.ok(this);
        cb && cb();
      })
      .catch(err => {
        if (seq !== (this._flowSeq || 0) || identity !== aiKey()) { cb && cb(); return; }
        if (quietR) { this.setData({ loading: false }); cb && cb(); return; }
        this.setData({ loading: false, done: true, error: '加载失败：' + String((err && (err.message || err.errMsg)) || err) });
        cb && cb();
      });
  },
  // 清掉这批单的状态；back 为真时恢复进来前的月份（滚动位置由 _rpExit 负责）
  _rpClear(back) {
    const b = this._rpBack || null;
    RPSET = null; this._rpIds = null; this._rpBack = null;
    const up = { flt: 'all', rpTag: '' };
    if (back && b) { up.ym = b.ym; up.ymLabel = b.ymLabel; up.ymTouched = b.ymTouched; }
    this.setData(up);
    return b;
  },
  // 退出这批单：回到进来前的月份和筛选，翻回原来那几页，再滚回原位置
  _rpExit(flt) {
    const b = this._rpClear(true);
    const to = flt || (b && b.flt !== 'rp' ? b.flt : 'all');
    this.setData({ flt: to });
    const want = Math.min(3, (b && b.page) || 1), top = (b && b.scrollTop) || 0;
    const more = () => {
      if (this.data.page < want && !this.data.done && !this.data.error) { this.loadMore(more); return; }
      if (top) setTimeout(() => { try { wx.pageScrollTo({ scrollTop: top, duration: 0 }); } catch (e) {} }, 0);
    };
    this._lastLoadKey = aiKey() + '@flow@' + this.data.ym; this._lastLoadAt = Date.now();
    this.reload(more);
  },
  onReady() {   // 量页内大标题字底：滚过这条线才让顶栏出标题（量不到按 56px 兜底，375 宽实测字底约 54px）
    wx.createSelectorQuery().select('.sumtx').boundingClientRect(r => { if (r && r.bottom > 0) this._navEdge = Math.ceil(r.bottom) + 2; }).exec();
  },
  onPageScroll(e) {
    this._scrollTop = (e && e.scrollTop) || 0;
    const on = this._scrollTop > (this._navEdge || 56);   // 大标题整行滚出视口才算，同一个标题不同时出现两遍
    if (on !== this._navTtl) { this._navTtl = on; wx.setNavigationBarTitle({ title: on ? '流水' : '' }); }
  },

  onHide() { this._flowSeq = (this._flowSeq || 0) + 1; this._ledgerSeq = (this._ledgerSeq || 0) + 1; this._lastLoadAt = 0; this.setData({ pin: '', loading: false, lLoading: false }); this._tabHide(false); live.stop(this._live); this._live = null; },
  onUnload() { this.onHide(); },

  onShow() {
    try { if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh(); } catch (e) {}   // 问1096：底栏高亮放 onShow 第一句，后面任何一句抛错或提前 return 都不影响
    require('../../utils/route.js').restoreCtx(this, '/pages/list/index');   // 2026-10-04 乙组 E10：父页被重建时恢复筛选 / 滚动 / 定位（一次性钥匙）
    const identity = aiKey();
    if (this._identity !== undefined && identity !== this._identity) {
      this._flowSeq = (this._flowSeq || 0) + 1; this._ledgerSeq = (this._ledgerSeq || 0) + 1; this._lastLoadAt = 0;
      this.setData({ list: [], days: [], ledger: [], page: 0, done: false, loading: false, lLoading: false, sheetOpen: false, sheet: null, exOpen: false, expOpen: false, ex: null, docOpen: false, uOpen: false, uSel: '', error: '', lError: '' });
      if (this.data.flt === 'rp') this._rpClear(true);
    }
    this._identity = identity;
    // 2026-09-23 待办 1.7 U6/U7：范围小标（分公司/科室领导才有；未结算、未开票两个筛选是入库侧的，他那里没有，一起藏掉）
    try { this.setData({ scopeTag: require('../../utils/orgunits.js').scopeTag(require('../../utils/user.js').peekMe()) }); } catch (e) {}
    // 2026-10-05 wfc（规格 04 §0.1，审核定）：分公司领导（scopeTag 非空）不给台账视图和台账 Excel；从别处带 view=ledger / 恢复现场进来也落回流水
    this.setData({ canLedgerXls: !this.data.scopeTag });
    if (this.data.scopeTag && this.data.view === 'ledger') this.setData({ view: 'flow' });
    // 2026-10-03 V1-3 甲④ 入口（用户 10-03「甲 4 通过」）：分公司 / 科室领导才有「本单位销售收款对账」钮；公司领导、贸易分公司领导、其他岗不出（服务端 0cc7464 另有门）
    try { const _me5 = require('../../utils/user.js').peekMe(); this.setData({ canAdminRecon: !!_me5 && _me5.role === 'admin' }); } catch (e) { this.setData({ canAdminRecon: false }); }   // 问163：运维入口
    try { const _me4 = require('../../utils/user.js').peekMe(); this.setData({ canUnitRecon: !!_me4 && _me4.role === 'boss' && require('../../utils/orgunits.js').scopeTag(_me4) !== '' }); } catch (e) { this.setData({ canUnitRecon: false }); }
    if (this.data._firstShow) { this.setData({ pin: 'pagein', _firstShow: false }); }
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
    if (this.data.sheetOpen || this.data.docOpen || this.data.exOpen || this.data.expOpen || this.data.uOpen) this._tabHide(true);   // 走查 V1
    // 库管从「入库 → 导出到货通知单」过来：直接把按日导单面板展开，别让他自己找。
    // switchTab 不能带参数，只能靠这个一次性标记传话（用完即删）。
    // 走查 G28：从看板「待补磅单/未结算/未开票」跳过来，带上对应筛选，一眼定位
    try {
      const fk = wx.getStorageSync('openDocFilter');
      // 认三个键 wb/settle/invoice：看板只喂 wb(待补磅单)、settle(未结算) 两个；
      // invoice(销项未开票) 没有看板 pill 喂、靠手动进 list 选，不是漏——看板「未核发票」是进项、去 invoice 页，另一回事
      if (fk && ['wb', 'settle', 'invoice'].indexOf(fk) >= 0) {
        wx.removeStorageSync('openDocFilter');
        this.setData(Object.assign({ view: 'flow', flt: fk }, fView(this.data.list, fk, fOf(this.data))));
        this._fltFill();
      }
    } catch (e) {}
    // 2026-10-09 周报 E：从经营报告「暂估没转实际价」跳来（一次性钥匙，取一次就删）：只看服务端给的那些单
    try {
      const rf = require('../../utils/reportjump.js').take('/pages/list/index');
      if (rf) {
        // 2026-10-09 跨月：按服务端给的编号直接取（qFlow ids，不受当前月份限制，权限服务端重算）；进来前的月份、筛选、滚动位置记下，退出这批单时原样恢复
        if (this.data.flt !== 'rp') this._rpBack = { ym: this.data.ym, ymLabel: this.data.ymLabel, ymTouched: this.data.ymTouched, flt: this.data.flt, view: this.data.view, page: this.data.page || 0, scrollTop: this._scrollTop || 0 };
        RPSET = require('../../utils/reportjump.js').setOf(rf);
        this._rpIds = rf.ids.slice(0, 300);
        this._flowSeq = (this._flowSeq || 0) + 1; this._lastLoadAt = 0;
        this.setData({ view: 'flow', flt: 'rp', rpTag: '暂估 ' + rf.total + ' 张', rpGoneText: require('../../utils/reportjump.js').GONE, list: [], days: [], page: 0, done: false, loading: false, error: '' });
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
      canSaleDoc: _r !== 'keeper',   // 2026-10-10 M2 路：销售单据整张是售价，库管不给入口（服务端 export 同样拒）
      // 问106-7-01（用户令「领导不需要导出销售和提货」）：半屏里的两颗钮领导（boss）不出；运维（admin）和其他岗位照旧。按日导单面板里的 canPickup／canSaleDoc 不动
      lead: _r === 'boss' || _r === 'admin',
      sCanSaleDoc: _r === 'sales' || _r === 'admin',   // 问106-7-R3：与服务端 export 的 salebill 白名单一致（sales／boss／admin；boss 按问106-7-01 不出），物采、库管不出
      sCanPickup: isKeeper(_r),
      canArrival: (isPurchase(_r) || isKeeper(_r) || _r === 'boss') && !this.data.scopeTag   // 2026-10-05 wfc（规格 04 §0）：分公司领导不给到货通知单
    });
    // 流水页是 tabBar 常驻页，ym 是 onLoad 算死的；app 跨月不关、用户没手动选过月份时，
    // 默认月份会停在上个月。没触碰过就每次进来对到当月。
    if (!this.data.ymTouched) {
      const ym = monthOf(new Date());
      if (ym !== this.data.ym) this.setData({ ym: ym, ymLabel: ym.replace('-', ' 年 ') + ' 月', fCust: '', fSpec: '', fOpen: '', fSel: '' });
    }
    // 切页节流（马超 2026-09-16 卡顿）：同月且 20 秒内刚取过就不重取——列表还在、实时推送
    // 会在真有变化时自动刷新，快速来回切页不再清空+转圈。换月/下拉刷新/远端变更照常取。
    const key = identity + '@' + this.data.view + '@' + (this.data.flt === 'rp' && this._rpIds ? 'rp' : this.data.ym);
    const fresh = this._lastLoadKey === key && (Date.now() - (this._lastLoadAt || 0) < 20000 || (live.fresh(this) && !this.data.error));   // 2026-10-16 R14：onHide 会清 _lastLoadAt，另认「15 秒内刚成功读过」（10-17 审核：上次重取失败挂着「加载失败」就不算新鲜，回来照取，d1211 w2）
    if (!fresh) {
      this._lastLoadKey = key; this._lastLoadAt = Date.now();
      // 2026-09-20：从详情返回走 refreshKeep（原地换数据、不清空、不回顶），不再走 reload
      if (this.data.view === 'flow') this.refreshKeep(null, { silent: true }); else this.loadLedger({ silent: true });
    }
    live.stop(this._live);
    this._live = live.start((o) => { this._lastLoadAt = 0; if (this.data.view === 'flow') this.refreshKeep(null, o); else this.loadLedger(o); });
  },
  onPullDownRefresh() {
    dropCache();
    if (this.data.view === 'ledger') { this.loadLedger(); wx.stopPullDownRefresh(); return; }
    this.reload(() => wx.stopPullDownRefresh());
  },
  onReachBottom() { this.loadMore(); },

  reload(cb) {
    this._flowSeq = (this._flowSeq || 0) + 1;   // 换月/重载令牌，旧请求晚回作废
    this._cur = null;   // 2026-10-10 F 路：游标从头
    this.setData({ list: [], days: [], page: 0, done: false, loading: false, keepCutId: '' }, () => this.loadMore(cb));
  },

  // 原地重取（2026-09-20）：从详情页返回、或远端推来变更时用这个，**不清空列表**。
  // 原来这两条路都走 reload()，而 reload 第一件事就是 `list: [], page: 0` ——
  // 在详情页待够 20 秒再返回，流水就被清空重画：已经翻的页全丢、滚动条弹回顶部。
  // 依据：微信官方《设计指南》2.1「导航需要告诉用户……如何回去」（SKILL.md §0.5 二「从哪来，回哪去」）。
  // （"大厂列表返回停在原位"是行业通行惯例，未能对实物核验，不作依据。）
  // 做法：把**已经翻过的那几页**原样重取一遍，凑齐了一次性换上去，中间不出现空列表。
  // 2026-10-10 F 路（Codex 0003 F-3）：原来只重取前 3 页（最多 60 条），翻得更深回来就整页 reload 回第一页。
  // 改：从头按游标接着取，直到上次翻到的那张（until）为止；上限 FLOW_KEEP_ROWS 条 / FLOW_KEEP_CALLS 次。
  // 上限到了还没取到原处：只放已取到的这一段（是准确的前缀），游标停在最后一张，滚到这张、出「没读全」状态，上拉从这里接着读——不静默回第一页。
  // 中途一次请求失败（弱网）：原列表、原游标都不动，出加载失败状态，下次回来再重取。
  refreshKeep(cb, opts) {
    if (this.data.view === 'flow' && this.data.flt === 'rp' && this._rpIds) { this._loadRp(cb, opts); return; }   // 原地换：不清空
    const pages = this.data.page || 0;
    const quietF = live.quiet(this, opts) && (this.data.list || []).length > 0;   // 2026-10-16 R14：已有列表静默刷新
    if (quietF && this.data.view === 'flow' && pages > 0 && !this._cur) { this._swapFirst(cb); return; }   // 没有游标＝整月一页读完了，原地换，不走 reload 清空
    if (this.data.view !== 'flow' || pages === 0 || !this._cur) { this.reload(cb); return; }
    const seq = (this._flowSeq || 0) + 1; this._flowSeq = seq;   // 和 reload 共用令牌：换月后回来的旧结果照样作废
    const identity = aiKey();
    const ym = this.data.ym, start = ym + '-01', end = monthEnd(ym);
    const until = this._cur;
    let acc = [], c = null, n = 0;
    const stale = () => seq !== (this._flowSeq || 0) || identity !== aiKey();
    const step = () => call('qFlow', Object.assign({ start: start, end: end, cur: c, until: until, lim: Math.min(60, FLOW_KEEP_ROWS - acc.length) }, this._bk()))
      .then(res => {
        if (stale()) { cb && cb(); return; }   // 期间换了月/身份，丢弃
        if (!flowOk(res)) throw new Error('流水数据未读完整，请重试');
        n++;
        acc = uniqById(acc, res.list.map(fmt));
        c = res.next || c;
        const reach = res.reach !== false;
        if (!reach && acc.length < FLOW_KEEP_ROWS && n < FLOW_KEEP_CALLS) return step();
        const cut = !reach;
        this._cur = c || null;
        this.setData({
          list: acc,
          days: buildDays(acc, this.data.flt, fOf(this.data)),   // 筛选沿用当前的，不动
          page: cut ? Math.ceil(acc.length / 20) : pages,
          done: !res.hasMore,
          loading: false, error: cut ? FLOW_SHORT : '',
          keepCutId: cut && acc.length ? acc[acc.length - 1]._id : ''
        }, () => { if (cut && acc.length) { try { wx.pageScrollTo({ selector: '#keepcut', duration: 0 }); } catch (e) {} } });
        live.ok(this);
        if (!cut && fltNeedAll(this.data.flt) && !this.data.done) { this.loadMore(cb); return; }   // 审核⑦：筛着那两类就接着加载完本月
        cb && cb();
      });
    step().catch(err => {
      if (stale()) { cb && cb(); return; }
      console.error('原地重取流水失败', err);
      this._lastLoadAt = 0;
      // 2026-10-17 审核：静默刷新失败照样保留旧列表（R14），但底部出「加载失败」短状态（d1211 w1：不让旧数冒充当前），下次成功清掉
      this.setData({ loading: false, error: '加载失败：' + String((err && (err.message || err.errMsg)) || err) });
      cb && cb();
    });
  },

  // 2026-10-16 R14：整月一页读完（没有下一页游标）时的静默刷新——原地换掉列表；服务端说还有下一页就不动，交给下次正常重载
  _swapFirst(cb) {
    const seq = this._flowSeq || 0, identity = aiKey(), ym = this.data.ym;
    call('qFlow', Object.assign({ start: ym + '-01', end: monthEnd(ym), cur: null }, this._bk())).then(res => {
      if (seq !== (this._flowSeq || 0) || identity !== aiKey() || ym !== this.data.ym) { cb && cb(); return; }
      if (!flowOk(res) || res.hasMore) { cb && cb(); return; }
      const rows = uniqById([], res.list.map(fmt));
      this.setData({ list: rows, days: buildDays(rows, this.data.flt, fOf(this.data)), fCnt: fView(rows, this.data.flt, fOf(this.data)).fCnt, fRows: fView(rows, this.data.flt, fOf(this.data)).fRows, fTon: fView(rows, this.data.flt, fOf(this.data)).fTon, fSale: fView(rows, this.data.flt, fOf(this.data)).fSale, fBuy: fView(rows, this.data.flt, fOf(this.data)).fBuy, fHasSale: fView(rows, this.data.flt, fOf(this.data)).fHasSale, fHasBuy: fView(rows, this.data.flt, fOf(this.data)).fHasBuy, done: true, loading: false });
      live.ok(this);
      cb && cb();
    }).catch(() => { cb && cb(); });
  },

  loadMore(cb) {
    if (this.data.loading || this.data.done) { cb && cb(); return; }
    if (this.data.flt === 'rp' && this._rpIds) { this._loadRp(cb); return; }
    const seq = this._flowSeq || 0;
    const identity = aiKey();
    if (!this.data.page && !this.data.list.length) this._cur = null;   // 列表被清空过（换身份 / 退出这批单）就从头翻
    this.setData({ loading: true, error: '' });

    const ym = this.data.ym;
    const start = ym + '-01', end = monthEnd(ym);
    // 2026-10-10 F 路：复合游标翻页；到没到底看服务端 hasMore（按原始查询），不看过滤后行数。
    // 某页过滤后一张不剩但后面还有，自动接着翻，最多 FLOW_EMPTY_MAX 次；超了明说没读全，不当到底
    let empties = 0;
    const step = () => call('qFlow', Object.assign({ start: start, end: end, cur: this._cur || null }, this._bk()))
      .then(res => {
        if (seq !== (this._flowSeq || 0) || identity !== aiKey()) { cb && cb(); return; }   // 换月、换身份丢弃旧结果
        if (!flowOk(res)) throw new Error('流水数据未读完整，请重试');
        this._cur = res.next || this._cur || null;
        const allList = uniqById(this.data.list, res.list.map(fmt));
        const added = allList.length - this.data.list.length;
        if (!added && res.hasMore && empties < FLOW_EMPTY_MAX) { empties++; return step(); }
        const short = !added && res.hasMore;
        this.setData({
          list: allList,
          days: buildDays(allList, this.data.flt, fOf(this.data)), fCnt: fView(allList, this.data.flt, fOf(this.data)).fCnt, fRows: fView(allList, this.data.flt, fOf(this.data)).fRows, fTon: fView(allList, this.data.flt, fOf(this.data)).fTon,
          fSale: fView(allList, this.data.flt, fOf(this.data)).fSale, fBuy: fView(allList, this.data.flt, fOf(this.data)).fBuy, fHasSale: fView(allList, this.data.flt, fOf(this.data)).fHasSale, fHasBuy: fView(allList, this.data.flt, fOf(this.data)).fHasBuy,
          page: this.data.page + 1,
          done: !res.hasMore,
          loading: false,
          error: short ? FLOW_SHORT : ''
        });
        live.ok(this);
        if (!short && (fltNeedAll(this.data.flt) || this.data.fCust || this.data.fSpec) && !this.data.done) { this.loadMore(cb); return; }   // 审核⑦：筛着那两类就接着加载完本月
        cb && cb();
      });
    step()
      .catch(err => {
        if (seq !== (this._flowSeq || 0) || identity !== aiKey()) { cb && cb(); return; }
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

  // 问381-2：导出半屏（台账无 Excel 权限时只剩按日导单）
  // 问1123：导出半屏的账分段；多账才出、才带 unit（单账同现状）
  exportMenu() {
    this.setData({ expOpen: true }); this._tabHide(true);   // 问1300-11：导出跟看板当前账，不在半屏里另选账
  },
  closeExp() { this.setData({ expOpen: false }); this._tabHide(false); },
  expDoc() { this.setData({ expOpen: false }); this.openDocRange(); },
  expXls() { this.setData({ expOpen: false }); this._tabHide(false); this.exportNow(); },

  // 问1305-03：所导的账＝看板当前账（exportNow 与按日导单 runDocExport 共用）；自营且本人有多本账时点名自营，单账本岗位不带
  _exUnit() { const bk = this._bk().book; if (bk) return bk; return require('../../utils/bookunits.js').booksFor(require('../../utils/user.js').peekMe()).length > 1 ? require('../../utils/bookunits.js').SELF_UNIT : ''; },
  exportNow() {
    if (this.data.view === 'ledger' && !this.data.canLedgerXls) return;   // 2026-10-05 wfc：钮已不渲染，这里再挡一道
    const ym = this.data.ym;
    const start = ym + '-01';
    const [y, m] = ym.split('-').map(Number);
    const end = ym + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0');
    const ex = { type: this.data.view === 'ledger' ? 'ledger' : 'flow', start: start, end: end };
    if (ex.type === 'flow') { if (this.data.fCust) ex.cust = this.data.fCust; if (this.data.fSpec) ex.spec = this.data.fSpec; }   // 2026-10-15 E03：导出与屏上同一收窄
    { const u = this._exUnit(); if (u) ex.unit = u; }   // 问1300-11：所导的账＝看板当前账
    exportXls(ex);
  },

  // 2026-10-15 E03：流水「客户」「规格」单选半屏；只在已发来的可见流水里选，选项来自当前列表
  openF(e) {
    const k = e.currentTarget.dataset.k;   // cust | spec
    const seen = {}, opts = [];
    (this.data.list || []).forEach(r => {
      (k === 'cust' ? [r.party] : (r.specKeys || [])).forEach(v => { v = String(v || ''); if (v && !seen[v]) { seen[v] = 1; opts.push(v); } });
    });
    opts.sort();
    const cur = k === 'cust' ? this.data.fCust : this.data.fSpec;
    this.setData({ fOpen: k, fOpts: opts, fSel: cur || '' }); this._tabHide(true);
  },
  pickF(e) { const v = e.currentTarget.dataset.v; this.setData({ fSel: this.data.fSel === v ? '' : v }); },
  closeF() { this.setData({ fOpen: '' }); this._tabHide(false); },
  okF() {
    const k = this.data.fOpen;
    const d = k === 'cust' ? { fCust: this.data.fSel } : { fSpec: this.data.fSel };
    this.setData(Object.assign({ fOpen: '' }, d), () => {
      this.setData(fView(this.data.list, this.data.flt, fOf(this.data)));
      this._fltFill && this._fltFill();
    });
    this._tabHide(false);
  },

  tapItem(e) {
    const id = e.currentTarget.dataset.id;
    const row = this.data.list.find(x => x._id === id);
    if (!row || !row._raw) { go('navigateTo', '/pages/detail/index?id=' + id + '&from=list', { what: '单据详情', hard: true }); return; }   // 2026-09-24 C13-2：进详情带 from=（地图 R4）
    this._gross = null; this._gseq = (this._gseq || 0) + 1;
    const sh = Object.assign(sheetOf(row._raw, { now: Date.now(), lead: this.data.lead, scope: this.data.scopeTag }), { diff: row.dDiff === true });   // 2026-10-10 Pa 路 P004：行内标签撤了，差异待处置在半屏出
    this.setData({ sheetOpen: true, sheet: sh, exOpen: false, ex: null }); this._tabHide(true);
    if (sh.wantGross) this._loadGross(id);
  },
  // 问106-7-04：本单 FIFO 毛利异步取（只读出口 qOrderGross）。回来前格里显示「—」，失败显示「待核」＋原因
  _loadGross(id) {
    const seq = this._gseq, identity = aiKey();
    const done = (g) => {
      if (seq !== this._gseq || identity !== aiKey() || !this.data.sheetOpen || !this.data.sheet || this.data.sheet.id !== id) return;
      this._gross = g;
      this._paintGross(g);
    };
    call('qOrderGross', { id: id })
      .then(g => done(g && typeof g === 'object' ? g : { status: 'ERROR', reason: 'ERROR' }))
      .catch(() => done({ status: 'ERROR', reason: 'ERROR' }));
  },
  _paintGross(g) {
    const sh = this.data.sheet;
    if (!sh) return;
    const cells = sh.cells.map(c => {
      if (c.k !== 'gross') return c;
      const ok = g && g.status === 'ok' && g.grossFen !== null && g.grossFen !== undefined;
      return Object.assign({}, c, {
        v: ok ? FV.grossText(g) : (g && g.status === 'WEEK_PENDING' ? '待周结' : '—'),
        tone: ok ? (Number(g.grossFen) < 0 ? 'a' : '') : 'a',
        sub: ok ? '' : (FV.GROSS_SHORT[g && (g.reason || g.status)] || FV.GROSS_SHORT.ERROR)
      });
    });
    this.setData({ 'sheet.cells': cells });
  },
  closeSheet() { this._gseq = (this._gseq || 0) + 1; this.setData({ sheetOpen: false, exOpen: false, ex: null }); this._tabHide(false); },

  // 讲解层：点数格开，两段（数格、为什么）；点分规格行开该规格配次明细
  openX(e) {
    const sh = this.data.sheet;
    if (!sh || !sh.raw) return;
    const ex = FV.explain(e.currentTarget.dataset.k, { o: sh.raw, gross: this._gross, scope: sh.scope, diff: sh.diff });
    this.setData({ ex: ex, exOpen: true }); this._tabHide(true);
  },
  openSpec(e) {
    const sh = this.data.sheet;
    if (!sh || !sh.raw || !sh.specMoney) return;
    const ex = FV.specExplain(sh.raw, this._gross, Number(e.currentTarget.dataset.i), sh.scope);
    if (ex) { this.setData({ ex: ex, exOpen: true }); this._tabHide(true); }
  },
  // 台账讲解层：idx>=0 一个规格，-1 合计
  openLed(e) {
    const i = Number(e.currentTarget.dataset.i), L = this.data.ledger || [];
    const r = i >= 0 ? L[i] : { total: true, amtW: this.data.sumAmountW, end: this.data.sumEnd, estShare: this.data.estShare };
    if (!r) return;
    this.setData({ ex: FV.ledExplain(r), exOpen: true }); this._tabHide(true);
  },
  closeX() { this.setData({ exOpen: false, ex: null }); if (!this.data.sheetOpen && !this.data.docOpen && !this.data.fOpen && !this.data.uOpen) this._tabHide(false); },
  // 时间线每行可点：单据号行进本单详情，销售结算行进同号结算单，需用计划行进本单详情（计划挂在这张单上）
  tapStep(e) {
    const g = e.currentTarget.dataset.go, sh = this.data.sheet;
    if (!sh || !g) return;
    this.setData({ sheetOpen: false, exOpen: false, ex: null }); this._tabHide(false);
    if (g === 'settle' && sh.saleSettleNo) { go('navigateTo', '/pages/detail/index?settle=' + encodeURIComponent(sh.saleSettleNo) + '&from=list', { what: '结算单', hard: true }); return; }
    go('navigateTo', '/pages/detail/index?id=' + sh.id + '&from=list', { what: '单据详情', hard: true });
  },

  goDetail() {
    const sh = this.data.sheet;
    if (!sh) return;
    this._gseq = (this._gseq || 0) + 1;
    this.setData({ sheetOpen: false, exOpen: false, ex: null }); this._tabHide(false);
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
            if (ok) ok.play('已标记' + (sh.code ? '　' + sh.code : '') + '，已生效'); else wx.showToast({ title: '已标记', icon: 'success' });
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
    // 2026-10-04 用户定第 2 条：分公司 / 科室领导不导财务对账表（由公司领导或运维代导），入口不出；服务端 export 同样拒
    let unitBossX = false;
    try { unitBossX = !!require('../../utils/orgunits.js').scopeTag(require('../../utils/user.js').peekMe()); } catch (e) { unitBossX = true; }
    const items = ['导出 Excel 销售结算单', '导出 PDF 销售结算单', '导出出库单（建投格式）'];
    if (!unitBossX) items.push('导出出库单　给财务（入库价）');
    wx.showActionSheet({
      itemList: items,
      success: function (r) {
        if (r.tapIndex === 0) exportXls({ type: 'salebill', orderId: sh.id });
        else if (r.tapIndex === 1) makeSaleBillPdf(self, sh.id);
        else if (r.tapIndex === 2) exportXls({ type: 'jtoutbill', orderId: sh.id });
        // 财务对账表：入库价那张，给财务对成本，别发客户
        else if (r.tapIndex === 3 && !unitBossX) exportXls({ type: 'finrecon', orderId: sh.id });
      }
    });
  }
}; };
