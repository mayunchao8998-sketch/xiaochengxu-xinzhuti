// 纯投影函数（2026-10-23 问092-18，旧待办 N16）：从 index.js 原样搬来，只把输入的单据 / 行按岗位、字段裁成返回形状。
// 铁律：不访问数据库、不调云开发 SDK、不读时钟、无副作用；冻结区相关分支不搬。改这里先跑 lab/d3550。
const CN = require('./custname.js');

// 隐私打码（2026-09-18 走查 P1/P2）：操作记录、审批对比里的司机电话、证件号只留头尾；导出不走这里，保留全号
// 2026-09-24 口径审查（审核定 8）：不是 11 位手机号的也打码——4 位以上只露后 4 位，更短全星（同 fmt.js maskPhone）
function maskPhoneS(p) {
  const s = String(p == null ? '' : p).replace(/\s/g, '');
  if (s.indexOf('*') >= 0) return s;   // 2026-09-24 口径审查 9：已打过码的原样（同前端 maskPhone）
  if (/^1\d{10}$/.test(s)) return s.slice(0, 3) + '****' + s.slice(7);
  if (s.length >= 4) return '*'.repeat(s.length - 4) + s.slice(-4);
  return '*'.repeat(s.length);
}
// 2026-09-23 隐私返修：同 miniprogram/utils/fmt.js maskId——不足 15 位不再原样返回（4～14 位只露后 2 位，3 位及以下全星）
function maskIdS(v) {
  const s = String(v == null ? '' : v).replace(/\s/g, '');
  if (s.length >= 15) return s.slice(0, 6) + '********' + s.slice(-4);
  if (s.length <= 3) return '*'.repeat(s.length);
  return '*'.repeat(s.length - 2) + s.slice(-2);
}
function maskDrv(x) { return [x.truck || x.truckNo, x.driver, maskPhoneS(x.driverPhone), maskIdS(x.driverIdNo)].filter(Boolean).join(' / '); }
// 2026-09-26 审核 5bq 第 53 条：openid 打码（前 4 后 4）——审计、留痕里只存它；身份类字段在分发层审计的 before / after 里也打码
function maskOid(o) { o = String(o || ''); return o.length > 8 ? o.slice(0, 4) + '****' + o.slice(-4) : (o ? '****' : ''); }
// 2026-09-26 5dq 53d：revokedOpenids 每项是 { oid, from, at }，只打 oid
function maskOidAny(v) { return Array.isArray(v) ? v.map(maskOidAny) : (v === undefined || v === null ? v : (typeof v === 'object' && !(v instanceof Date) ? Object.assign({}, v, { oid: maskOid(v.oid) }) : maskOid(v))); }
// 按人隔离（2026-09-09 第 20 条，口径：待认领池）。
// 业务经理只看归自己的出库/直发单与计划：salesOpenid 是账号（09-09 起建单/确认时写）。
// 2026-09-23 待办 0.9（用户定 D3）：不再按 salesManager 名字认——重名、改名、离职都会认错人。
// 没有 salesOpenid 的老单业务经理一律不可见；上线前由运维一次性迁移补归属（lab/tools 迁移脚本，先 dry-run）。
// 客户提的（customer_submitted）是认领池，所有业务经理都看；谁确认谁认领。
function ownsSales(me, o) {
  if (!o) return false;
  const oid = String(o.salesOpenid || '');
  // 换过微信（搬家账号）的业务经理：老单上记的是 oldOpenid，同样算自己的（同 meIds）
  if (oid) return oid === me._openid || (!!me.oldOpenid && oid === me.oldOpenid) || (Array.isArray(me.retiredOpenids) && me.retiredOpenids.indexOf(oid) >= 0);   // 2026-09-26 审核 5cu 53b ①：换绑退役的旧微信（retiredOpenids）也算本人，旧单仍是他的；解除记的 revokedOpenids 不认
  return false;   // 2026-09-23 待办 0.9：无账号归属不按名字认
}
// 下发前擦字段：返回浅拷贝，只删「不归自己那一段的客户与销售价」，成本与吨数一律保留。
//   物采：出库/直发是业务那一段，客户与售价擦掉（进货单对方=建龙，保留）。
//   业务经理：上游已按 salesOpenid 过滤为本人单据，因此这里无需再擦本人字段。
//   领导/运维：看全。库管：单据上的进价、售价、金额、税、运费一律不下发（2026-10-10 M 路 K-5，同 qBoot 的 keeperNoMoney）。
function scrubOrder(me, o) {
  if (!o || !me) return o;
  const role = me.role || '';
  if (role === 'keeper') return keeperNoMoney(o);   // M 路 K-5
  if (role === 'admin' || role === 'boss') return o;
  if (o.scaleDiff) { o = Object.assign({}, o); delete o.scaleDiff; }   // G14：磅差事实只给领导运维（含本人名下的业务经理也不给）
  const isOut = (o.mode === 'out' || o.mode === 'direct');
  // 物采：出库侧不看客户、售价。业务经理（D3，2026-09-24 隔离复核改；原注「业务经理看全部流水」是 09-17 旧口径，作废）：
  // 别人名下的出库 / 直发只留实物字段——客户、售价、归属（salesOpenid）一律不给；自己名下照旧
  const stripSale = isOut && (role === 'purchase' || (role === 'sales' && !ownsSales(me, o)));
  if (!stripSale) return o;
  const out = Object.assign({}, o);
  if (Array.isArray(o.items)) {
    out.items = o.items.map(function (it) {
      if (!isOut) return it;
      const n = Object.assign({}, it);
      delete n.salePrice; delete n.saleAmount; delete n.quotePrice;
      return n;
    });
  }
  delete out.party; delete out.phone; delete out.customer; delete out.customerName; delete out.projectName; delete out.projectAddress;
  delete out.salesManager; delete out.salesOpenid; delete out.salesManagerLbl;
  delete out.saleSettlePrice; delete out.saleTotal; delete out.totalSale; delete out.saleQuoteTotal; delete out.saleDiffAmount;
  delete out.scaleDiff; delete out.lossPending; delete out.lossConfirm; delete out.saleSettleNo; delete out.saleInvoiceNo; delete out.saleInvoiceTotal; delete out.planId;
  return out;
}
// 2026-10-09 领导库存核查 A：库管不看钱——qBoot（库存页、看板共用的那条读路径）对库管拿掉单据上的进价、售价、金额、税、运费，指导价表、销售汇总不下发。
// 2026-10-10 M 路（Codex 0003 K-5）：扩到全部单据读口——scrubOrder（qOrders、qOrderDoc、qSearch、看板最近几车）、qFlow（flowOut）都过 keeperNoMoney；
//   qPrices 对库管回空表；qSettleDoc 对库管只给单号、吨数、车号，不给售价合计、报价合计、差额。车号、件数、吨数照给（作业要用）
function keeperCut(me, o) { return me && me.role === 'keeper' ? keeperNoMoney(o) : o; }
// 计划：行上（rows、trucks[].rows）的报价单价、金额不给库管；规格、件数、吨数、车号照给（导提货申请单要用）
function keeperPlanCut(me, p) {
  if (!me || me.role !== 'keeper' || !p || typeof p !== 'object') return p;
  const cut = function (rows) { return Array.isArray(rows) ? rows.map(function (it) { const n = Object.assign({}, it); KEEPER_ITEM_MONEY.forEach(function (f) { delete n[f]; }); return n; }) : rows; };
  const x = keeperNoMoney(p);
  // 审核 10-11（隔离审查）：rows、trucks 从深度清过的 x 上取，不再从原始 p 重拼（原先重拼只做浅层删，行里嵌套的钱字段会带回来）
  if (Array.isArray(x.rows)) x.rows = cut(x.rows);
  if (Array.isArray(x.trucks)) x.trucks = x.trucks.map(function (t) { return t && typeof t === 'object' ? Object.assign({}, t, { rows: cut(t.rows) }) : t; });
  return x;
}
function keeperSettleDoc(d) {
  const x = Object.assign({}, d);
  delete x.sale; delete x.quote; delete x.diff;
  x.rows = (d.rows || []).map(function (r) { const y = Object.assign({}, r); delete y.sale; delete y.quote; delete y.diff; return y; });
  return x;
}
const KEEPER_ITEM_MONEY = ['costPrice', 'costAmount', 'costPriceTax', 'costAmountNoTax', 'tax', 'taxRate', 'taxAmount', 'unitPrice', 'amount', 'price',
  'salePrice', 'saleAmount', 'quotePrice', 'saleSettlePrice', 'settlePrice', 'settleAmount', 'guidePrice', 'mill', 'spread', 'freight', 'freightAmount'];
const KEEPER_ORDER_MONEY = ['totalCost', 'totalAmount', 'totalSale', 'saleTotal', 'saleQuoteTotal', 'saleDiffAmount', 'saleInvoiceTotal', 'saleSettlePrice',
  'saleSettleTotal', 'scaleDiff', 'lossPending', 'lossConfirm', 'costTotal', 'freight', 'freightAmount', 'freightTotal', 'invoiceTotal', 'payAmount', 'paidAmount', 'unitPrice', 'amount'];
// 2026-10-10 L 路（Codex 终审 P1-1）：岗位日志 DTO。库管读单据时 logs 不原样下发：
//   只有下面白名单里的动作（系统按「车号、行数、吨数、单号」生成的备注，本身不含钱）保留 note；其余一律只留 t／by／byRole／act／sign（会签人姓名），去掉 note。
//   白名单外（含将来新增的动作）一律按钱类处理——结算价、价差、合计、订正前后值、申请原因都在这一类里。库里权威原日志不动，只改下发这一份。
const KEEPER_LOG_NOTE_OK = ['登记入库单', '登记出库单', '登记直发单', '导出提货申请单发库房', '补车辆信息', '库管确认出库单', '核实到货',
  '上传库房出库单', '补存库房出库单', '实发异常已知悉', '提交需用计划', '客户修改计划', '业务经理确认客户计划'];
// 审核 10-10：现场岗自己写下的日志（实发件数吨数、与计划是否相符、异常原因）原样留——现场岗本就看不到钱，写不出系统里的价；库管要靠它核实发。提货凭证那条按动作名结尾认
const KEEPER_LOG_ROLE_OK = ['keeper'];
function keeperLogs(logs) {
  if (!Array.isArray(logs)) return logs;
  return logs.map(function (l) {
    if (!l || typeof l !== 'object') return l;
    if (KEEPER_LOG_NOTE_OK.indexOf(String(l.act || '')) >= 0 || KEEPER_LOG_ROLE_OK.indexOf(String(l.byRole || '')) >= 0 || /上传提货凭证$/.test(String(l.act || ''))) { const y = { t: l.t, by: l.by, byRole: l.byRole, act: l.act, note: l.note }; if (l.sign) y.sign = l.sign; return y; }   // 留备注的也只给这几个字段，别的不带
    const x = { t: l.t, by: l.by, byRole: l.byRole, act: l.act };
    if (l.sign) x.sign = l.sign; // sign 只是会签人姓名（「审批：单位 · 姓名」），属经办人标识，不含钱
    return x;
  });
}
// 嵌套层兜底：库管下发体里任意深度的钱字段名一律删（items 之外还有 warehouseBill(s)、salesFix、申请快照等嵌套），Date 与数组按原样处理
const KEEPER_DEEP_MONEY = {};
KEEPER_ITEM_MONEY.concat(KEEPER_ORDER_MONEY, ['priceDiff', 'diffAmount', 'saleDiff', 'quoteAmount', 'quoteTotal', 'settleTotal', 'saleAmountTotal']).forEach(function (f) { KEEPER_DEEP_MONEY[f] = 1; });
function keeperDeep(v, depth) {
  if (!v || typeof v !== 'object' || v instanceof Date) return v;
  if (depth > 8) return Array.isArray(v) ? [] : {};   // 超过 8 层的嵌套不再往下发（原先原样放行，深处的钱字段删不到）
  if (Array.isArray(v)) return v.map(function (x) { return keeperDeep(x, depth + 1); });
  const out = {};
  Object.keys(v).forEach(function (k) { if (!KEEPER_DEEP_MONEY[k]) out[k] = (k === 'logs' && depth > 0 && Array.isArray(v[k])) ? keeperLogs(v[k]) : keeperDeep(v[k], depth + 1); });   // 嵌套单据上的 logs 同样过日志裁剪
  return out;
}
function keeperNoMoney(o) {
  if (!o || typeof o !== 'object') return o;
  const logs = o.logs;
  const out = keeperDeep(o, 0);
  if (Array.isArray(logs)) out.logs = keeperLogs(logs);
  return out;
}
function maskTel(p) { p = String(p || ''); return p.length === 11 ? p.slice(0, 3) + '****' + p.slice(7) : ''; }
// 2026-09-24 返修 22（审核 5e-22）：代办人看的计划改白名单——只给认单、报领导要的（客户、项目、日期、车和货的吨件、状态、能做的动作）；
// logs、reviewNote、freight、payMode、价格、金额一律不下发（原来按字段名匹配，运费、价格批注、操作记录里的价格照样漏）
function coverPlanView(o, cov) {
  const row = function (r) { return r ? { spec: String(r.spec || ''), cat: String(r.cat || ''), grade: String(r.grade || ''), pieces: Number(r.pieces || 0), weight: Number(r.weight || 0) } : r; };
  const v = { _id: String(o._id || ''), schemeCode: String(o.schemeCode || ''), status: String(o.status || ''), rev: Number(o.rev || 0),
    customerName: String(o.customerName || ''), projectName: String(o.projectName || ''), address: String(o.address || ''), planDate: String(o.planDate || ''),
    totalWeight: Number(o.totalWeight || 0), lockMode: o.lockMode === true, mode: String(o.mode || ''), salesManager: String(o.salesManager || ''),
    truckNo: String(o.truckNo || ''), driver: String(o.driver || ''), driverPhone: String(o.driverPhone || ''),
    driverIdNo: maskIdS(o.driverIdNo || ''),   // 2026-09-25 审核 5l 第 22 条：代办白名单补打码的证件号
    quoteReady: coverQuoteReady(o),   // 同上：报价齐不齐（代办报领导时价格按原单沿用，齐了才能报；页面据此给「确认报领导」）
    rows: (Array.isArray(o.rows) ? o.rows : []).map(row), st: o.st ? Object.assign({}, o.st, { reason: '', hist: [], changedBy: '' }) : null, acts: o.acts || [],   // 状态只给「到哪一步、等谁」，原因（审批批注）不给
    coverFor: CN.whoLabel(cov.name, cov.role, cov.company, cov.orgUnit) };
  if (Array.isArray(o.trucks)) v.trucks = o.trucks.map(function (t) { return { truckNo: String((t && t.truckNo) || ''), driver: String((t && t.driver) || ''), driverPhone: String((t && t.driverPhone) || ''), driverIdNo: maskIdS((t && t.driverIdNo) || ''), rows: ((t && t.rows) || []).map(row) }; });
  return v;
}
// 2026-09-25 审核 5l 第 22 条：原单每个有吨数的规格都有报价（同 actConfirmPlan 代办那一支的判法：逐规格取第一个 > 0 的价）
function coverQuoteReady(o) {
  const all = (Array.isArray(o.rows) ? o.rows : []).concat([].concat.apply([], (Array.isArray(o.trucks) ? o.trucks : []).map(function (t) { return (t && t.rows) || []; })));
  const px = {};
  all.forEach(function (r) { const q = Number(r && r.quotePrice) || 0; if (r && r.spec && q > 0 && px[r.spec] === undefined) px[r.spec] = q; });
  const live = all.filter(function (r) { return r && r.spec && (Number(r.weight) || 0) > 0; });
  return live.length > 0 && live.every(function (r) { return px[r.spec] > 0; });
}
function handoverView(h) { return (Array.isArray(h) ? h : []).map(function (x) { return x ? { fromName: x.fromName || '', toName: x.toName || '', at: x.at || null, kind: x.kind || '', reason: x.reason || '', by: x.by || '' } : x; }); }   // 返修 21：交接记录下发不带 openid
// 2026-09-25 审核 5i 第 3 条：改单页的单头——车号、司机、司机电话、计划时间、备注
const CS_HEAD = ['truck', 'driver', 'driverPhone', 'planTime', 'remark'];
// 2026-09-25 审核 5z 49f：客户页拿到的是打码电话，原样交回来的（带 *）、空的，都按「没改」——打码值、空值不写进单头
// 2026-09-27 66：空电话不再在这里静默丢——原有电话删空由调用处拒；原本就空的回传空串，合并后还是空，照旧按没改
function csHeadPick(e) { const o = {}; CS_HEAD.forEach(function (k) { if (e && typeof e[k] === 'string' && !(k === 'driverPhone' && /\*/.test(e[k]))) o[k] = e[k]; }); return o; }
function csHeadDiff(a, b) {
  return CS_HEAD.filter(function (k) { return String(a[k] || '') !== String(b[k] || ''); })
    .map(function (k) { return k === 'driverPhone' ? { field: k, from: maskPhoneS(a[k] || ''), to: maskPhoneS(b[k] || '') } : { field: k, from: a[k] || '', to: b[k] || '' }; });
}
function csRowsDiff(a, b) {
  const out = [], x = Array.isArray(a) ? a : [], y = Array.isArray(b) ? b : [];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i] || {}, q = y[i] || {};
    ['spec', 'pieces', 'weight'].forEach(function (k) {
      const f = k === 'spec' ? String(p[k] || '') : Number(p[k] || 0), t = k === 'spec' ? String(q[k] || '') : Number(q[k] || 0);
      if (f !== t) out.push({ field: 'rows.' + i + '.' + k, from: x[i] ? f : null, to: y[i] ? t : null });
    });
  }
  return out;
}
// 2026-09-27 T3：计划重复确认（dupAck 操作者）不属额度，照旧给公司领导和运维（10-04 额度收口不动它）
// 分公司/科室领导的成本汇总（qBoot unitCost / unitCostInv、qUnitCost、qUnitWeek）里额度相关的：额度已用 used、分批已用余额 fb、
//   看板额度块的采购合计 / 直发金额 / 直发未回款（board.buy / directAll / directOcc）——不在 fundSeeOk 内，一律不下发（吨、行数、在库成本、本月利润照给）
function fundStripUc(uc) {
  if (!uc || typeof uc !== 'object') return uc;
  const o = Object.assign({}, uc);
  delete o.used; delete o.fb;
  if (o.board && typeof o.board === 'object') { o.board = Object.assign({}, o.board); delete o.board.buy; delete o.board.directAll; delete o.board.directOcc; }
  return o;
}
function fundBatchLite(b) { const o = { id: b.id, date: b.date, amount: b.amount, note: b.note, byName: b.byName, at: b.at }; ['kind', 'of', 'pairId', 'reason'].forEach(function (k) { if (b[k]) o[k] = b[k]; }); return o; }   // 2026-10-03 A2-3：事件类型照带（额度页按类型分摊），退款凭证同 payRef 只给核账岗
function fundBatchUnit(b) { return { id: b.id, date: b.date, amount: b.amount }; }   // 2026-10-02 待办 1.7 越5

module.exports = {
  maskPhoneS,
  maskIdS,
  maskDrv,
  maskOid,
  maskOidAny,
  ownsSales,
  scrubOrder,
  keeperCut,
  keeperPlanCut,
  keeperSettleDoc,
  keeperLogs,
  keeperDeep,
  keeperNoMoney,
  maskTel,
  coverPlanView,
  coverQuoteReady,
  handoverView,
  csHeadPick,
  csHeadDiff,
  csRowsDiff,
  fundStripUc,
  fundBatchLite,
  fundBatchUnit,
  KEEPER_ITEM_MONEY,
  KEEPER_ORDER_MONEY,
  KEEPER_LOG_NOTE_OK,
  KEEPER_LOG_ROLE_OK,
  KEEPER_DEEP_MONEY,
  CS_HEAD
};
