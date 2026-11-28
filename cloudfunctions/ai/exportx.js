'use strict';
// 2026-10-16 E01：问 AI 里一句话导出。
// 规矩：AI 以**用户本人身份**调 export 云函数（cloud.callFunction 沿用调用者 OPENID），权限、隔离、不看钱全由 export 把关；
// 这里**不另开口子、不预判谁能导**，无权就把 export 的拒绝原话回给用户。AI 侧只做三件事：认是哪张表、列候选单号、到货表先确认。
const CN = require('./custname.js');
const T2 = require('./tools2.js');

const t3 = n => Number(n || 0).toFixed(3);
// kind → export 的参数。dates：吃起止日；per：逐单（要先找单号）；confirm：导出前先确认一次（会给到货单打已导出戳）
const CATALOG = {
  flow:       { type: 'flow', title: '出入库流水表', dates: true },
  ledger:     { type: 'ledger', title: '库存台账', dates: true },
  sfc:        { type: 'sfc', title: '收发存报表', dates: true },
  binder_out: { type: 'binder', book: 'out', title: '出库单装订清单', ym: true },
  binder_pickup: { type: 'binder', book: 'pickup', title: '提货单装订清单', ym: true },
  pickup:     { type: 'pickup', title: '提货申请单（批量）', dates: true },
  inbill:     { type: 'inbill', title: '入库单', dates: true },
  arrival:    { type: 'arrival', title: '到货通知单', dates: true, confirm: true },
  unitrecon:  { type: 'unitrecon', title: '本单位销售收款对账', dates: true },
  outbill:    { type: 'outbill', title: '提货申请单', per: 'out' },
  salebill:   { type: 'salebill', title: '销售结算单', per: 'settled' },
  jtoutbill:  { type: 'jtoutbill', title: '建投出库单', per: 'settled' },
  finrecon:   { type: 'finrecon', title: '财务对账出库单', per: 'settled' },
  tracks:     { type: 'tracks', title: '物流轨迹', per: 'out' },
  // 补接（审核退回 1）：salebilldata 是给前端画 PDF 的数据（saleBillHead），服务端画不了 PDF——落成同一份 saleBillHead 排的 Excel（等同 salebill，闸一样）
  salebilldata: { type: 'salebill', title: '销售结算单', per: 'settled' },
  // 批次价格涨跌：先问 export 闸（含 E02 的 formalReport 开关）过没过，过了才以本人身份取 api.qBatchPnl 的服务端凭证，再让 export 按凭证排版
  batchpnl:   { type: 'batchpnl', title: '批次价格涨跌', dates: true, voucher: true },
  // 这三张的内容来自页面（上传的对账单、经营报告页算好的各节、具体一张客户存货单的所见版本），AI 手里没有源数据：只替用户问 export 的闸，过了也不另做
  settle:     { type: 'settle', title: '结算对账表', probe: '结算对账表要先上传对账单解析之后在结算页导出，这里不能代做。' },
  report:     { type: 'report', title: '经营报告', probe: '经营报告要在报告页算好各节才能排版，这里不能代做。' },
  custstocknotice: { type: 'custstocknotice', title: '客户存货通知单', probe: '客户存货通知单要在那张单的详情里导出（对着它当前的版本），这里不能代做。' }
};
// export listx 的 12 类（岗位放行由 export 的 listx.js 判定，这里只认名字）
const LISTX = { settle_todo: '待结算', settle_done: '已结算', inv_todo: '未开票', inv_done: '已开票', inventory: '库存', unit_bal: '寄存余额', unit_flow: '寄存流水',
  mill: '钢厂库存', profit: '在库规格毛利', climit: '授信额度', prices: '指导价', vehicle: '车辆' };
Object.keys(LISTX).forEach(k => { CATALOG[k] = { type: 'listx', kind: k, title: LISTX[k] }; });
const KINDS = Object.keys(CATALOG);
const VOUCHER_WAIT = '数据已过期，请回到报告页刷新后再导出';   // export 的 batchpnl 过完所有闸、只差凭证时回的这一句（用它认「闸都过了」）
const TIERED = { unitrecon: 1, pickup: 1 };   // 2026-10-19 问088 L333／L368：带确认卡的两类（到货表另有 confirm 标志，固定永远问）
const DAY = /^\d{4}-\d{2}-\d{2}$/, YM = /^\d{4}-\d{2}$/;
const own = Object.prototype.hasOwnProperty;
const lite = v => String(v == null ? '' : v).trim().slice(0, 40);

// 取要传给 export 的参数：只收白名单字段、格式不对的丢（export 自己还会再验）
function paramsOf(kind, a, today) {
  const c = CATALOG[kind], p = { type: c.type };
  if (c.kind) p.kind = c.kind;
  if (c.book) p.book = c.book;
  if (c.dates) {
    if (DAY.test(String(a.start || ''))) p.start = a.start;
    if (DAY.test(String(a.end || ''))) p.end = a.end;
    if (kind === 'flow') { if (lite(a.cust)) p.cust = lite(a.cust); if (lite(a.spec)) p.spec = lite(a.spec); }
    if (kind === 'arrival' && lite(a.noticeNo)) p.noticeNo = lite(a.noticeNo);
  }
  if (c.kind) {   // 列表类的几个可选收窄项：同页面（购买方、单位、车牌、天数）
    if (lite(a.buyer)) p.buyer = lite(a.buyer);
    if (lite(a.unit)) p.unit = lite(a.unit);
    if (lite(a.truck)) p.truck = lite(a.truck);
    if (Number(a.days) > 0) p.days = Math.min(365, Math.floor(Number(a.days)));
  }
  if (c.ym) p.ym = YM.test(String(a.ym || '')) ? a.ym : String(today).slice(0, 7);
  return p;
}
// 日期段显示（文件卡「日期段」格）
function periodOf(kind, p, today) {
  const c = CATALOG[kind];
  if (c.ym) return p.ym;
  if (c.dates) return (p.start || String(today).slice(0, 8) + '01') + '～' + (p.end || today);
  return today;
}
// 调 export；成功回文件卡，失败把 export 的话原样带回
async function run(env, kind, params, today, extra) {
  if (!env || typeof env.exportCall !== 'function') return { ok: false, msg: '导出暂时不可用' };
  let r;
  try { r = await env.exportCall(Object.assign({}, params, { withSrc: true })); } catch (e) { return { ok: false, msg: '导出失败，请稍后重试。' }; }   // 问088 L075：带出处页
  r = r && r.result !== undefined ? r.result : r;   // callFunction 的包装
  if (!r || r.ok !== true || !r.fileID) return { ok: false, msg: String((r && r.msg) || '导出失败，请稍后重试。') };
  if (!require('./secx.js').exportFileOk(r.fileID)) return { ok: false, msg: '导出失败，请稍后重试。' };   // 问088 L274：只回传系统生成的导出，落在前端上传目录下的原件一律不回传
  return { ok: true, file: Object.assign({ fileID: r.fileID, fileName: r.fileName, title: CATALOG[kind].title, period: periodOf(kind, params, today), rows: Number.isFinite(Number(r.rows)) ? Number(r.rows) : null }, extra || {}) };
}

// 到货表确认卡的岗位 / 单位闸：和 export 的 DOC_ROLE.arrival + 「分公司领导不导入库单据」同口径、同文案，**取数之前**先判，无权的拿不到全公司到货车数吨数
function arrivalDenied(me) {
  const role = me && me.role === 'settle' ? 'keeper' : (me && me.role);
  if (['purchase', 'keeper', 'boss', 'admin'].indexOf(role) < 0) return '该单据由物采或库管导出。';
  if (role === 'boss' && !require('./orgunits.js').isFullUnit(String(me.orgUnit || ''))) return '无权限或不存在。';
  return '';
}
// 到货表确认卡数：同 export 的取单口径（入库单、未作废、按日期段或通知单号）。数只用来给人看，导不导由 export 判
async function arrivalPreview(env, p, today) {
  const a = p.start || String(today).slice(0, 8) + '01', b = p.end || today;
  const rows = (await env.orders()).filter(o => o && !o.voided && o.mode === 'in'
    && (p.noticeNo ? String(o.noticeNo || '') === p.noticeNo : (String(o.date || '') >= a && String(o.date || '') <= b)));
  return { notice: p.noticeNo || '', cars: rows.length, tons: t3(rows.reduce((s, o) => s + Number(o.totalWeight || 0), 0)), start: a, end: b };
}

// 批次涨跌：1 先不带凭证问 export——岗位闸、E02 开关关着都在凭证之前，原话回；只有回「凭证过期」才说明闸全过；2 以本人身份取凭证；3 带凭证再导
async function runBatch(env, kind, p, today) {
  if (!env || typeof env.exportCall !== 'function' || typeof env.apiCall !== 'function') return { ok: false, msg: '导出暂时不可用' };
  const pr = await run(env, kind, p, today);
  if (pr.ok) return pr;   // 不会发生（没凭证导不出），真发生了就是文件
  if (pr.msg !== VOUCHER_WAIT) return pr;
  let q;
  try { q = await env.apiCall({ action: 'qBatchPnl', start: p.start, end: p.end }); } catch (e) { return { ok: false, msg: '导出失败，请稍后重试。' }; }
  q = q && q.result !== undefined ? q.result : q;
  const v = q && q.ok === true && q.data && typeof q.data.voucher === 'string' ? q.data.voucher : '';
  if (!v) return { ok: false, msg: String((q && q.msg) || '这一段的数没算出来，请稍后重试') };
  return run(env, kind, Object.assign({}, p, { voucher: v }), today);
}

async function answer(me, args, today, env) {
  const a = args || {};
  const kind = String(a.kind || '');
  if (!own.call(CATALOG, kind)) {
    return { text: '这张表我还不会导。能导的有：' + KINDS.map(k => CATALOG[k].title).filter((x, i, arr) => arr.indexOf(x) === i).join('、') + '。kind 只能取：' + KINDS.join('、') + '；flow 可带 cust、spec，arrival 可带 noticeNo（会先让用户确认），逐单类带 code，批次涨跌 batchpnl 带起止日。', table: [], exportFail: true };
  }
  const c = CATALOG[kind], p = paramsOf(kind, a, today);
  if (c.per) {
    // 先找单号再导：只在本岗位读得到的单里找（keeper 同出库口径看全部，其余按 ownOrders 的单位 / 归属范围）
    // 2026-10-16 H05：库管逐单找出库单连寄存货出库一起看（export 支持寄存货出库单）
    const os = (me.role === 'keeper' || me.role === 'admin') ? await (typeof env.ordersAll === 'function' ? env.ordersAll() : env.orders()) : await (env.ownOrders ? env.ownOrders() : env.orders());
    // 问454：运维同库管看三家的单（ordersAll）
    // 问452：集采、本部的库管只列货主＝本单位的单（同 export 逐单闸、api ownerReadOk 戊3）；山晋库管照「库房共用」看三家
    const csuK = me.role === 'keeper' && require('./orgunits.js').isConsignUnit(String(me.orgUnit || '')) ? String(me.orgUnit) : '';
    // 问499／527：两家库管的 env 已是本单位账（envLazy 源头换账，stockOwner 已抹）——再按货主筛必空；有本单位账取数就直接用，没有才退回按货主筛
    const osK0 = csuK ? (typeof env.ledgerOrders === 'function' ? await env.ledgerOrders() : os.filter(o => o && String(o.stockOwner || '') === csuK)) : os;
    // 问1025：注册在贸易分公司的库管碰自营＋本部、永不碰集采（同 bookgate.keeperBookDenied）——逐单找单时把集采货主的单剔掉
    const osK = me.role === 'keeper' && require('./bookgate.js').tradeTwo(me) ? osK0.filter(o => o && String(o.stockOwner || '') !== '集采分公司') : osK0;
    const q = lite(a.code), cust = lite(a.cust);
    const fits = osK.filter(o => o && !o.voided && (c.per === 'out' ? o.mode === 'out' : (o.mode === 'out' || o.mode === 'direct') && o.saleSettleStatus === 'settled')
      && (!q || String(T2.showCode(o)).indexOf(q) >= 0 || String(o.code || '').indexOf(q) >= 0)
      && (!cust || CN.custOf(o).indexOf(cust) >= 0)
      && (!DAY.test(String(a.start || '')) || String(o.date || '') >= a.start) && (!DAY.test(String(a.end || '')) || String(o.date || '') <= a.end))
      .sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')));
    if (!fits.length) return { text: '没找到可以导「' + c.title + '」的单。', table: [], exportFail: true };
    const list = fits.slice(0, 8).map(o => ({ id: String(o._id), code: T2.showCode(o), cust: CN.custOf(o), date: String(o.date || '').slice(5), spec: String(((o.items || [])[0] || {}).spec || ''),
      tons: t3((o.items || []).reduce((s, it) => s + Number(it.weight || 0), 0)) }));
    return { text: (cust ? cust + ' ' : '') + '近期有 ' + fits.length + ' 张可导「' + c.title + '」，勾选要导的：', table: [], pick: { kind: kind, title: c.title, total: fits.length, items: list } };
  }
  if (c.probe) {
    // 只问闸：过不了把 export 的原话回；过了也没有源数据可做，给一句程序话
    let r;
    try { r = await env.exportCall({ type: c.type, dryRun: true }); } catch (e) { return { text: '导出失败，请稍后重试。', table: [], exportFail: true, refused: true }; }
    r = r && r.result !== undefined ? r.result : r;
    if (!r || r.ok !== true) return { text: String((r && r.msg) || '导出失败，请稍后重试。'), table: [], exportFail: true, refused: true };
    return { text: c.probe, table: [], exportFail: true };
  }
  if (c.voucher) {
    const rb = await runBatch(env, kind, p, today);
    if (!rb.ok) return { text: rb.msg, table: [], exportFail: true, refused: true };
    return { text: '好了，' + c.title + '在这：', table: [], file: rb.file };
  }
  if (c.confirm) {
    // 到货表不在这里直接导：先回确认卡，用户点「确认导出」才由 exportDo 去调 export
    const deny = arrivalDenied(me);
    if (deny) return { text: deny, table: [], exportFail: true, refused: true };   // 先判权再取数
    const pv = await arrivalPreview(env, p, today);
    const bg = await require('./x088_budget.js').budget(kind, p, today, env);   // 问088 L333：导出（行）／涉及客户（家），算不出为 null
    return { text: '导出前请确认：', table: [], confirm: { kind: kind, title: c.title, notice: pv.notice, cars: pv.cars, tons: pv.tons, period: pv.start + '～' + pv.end, rows: bg.rows, custs: bg.custs,
      params: { start: p.start, end: p.end, noticeNo: p.noticeNo } } };
  }
  if (TIERED[kind]) {
    // 2026-10-19 问088 L333／L368：对账单、提货计划导出先回确认卡（只带日期段；确认方式的偏好由前端按人存）。点确认才由 exportDo 去调 export
    const bg = await require('./x088_budget.js').budget(kind, p, today, env);
    return { text: '导出前请确认：', table: [], confirm: { kind: kind, title: c.title, period: periodOf(kind, p, today), rows: bg.rows, custs: bg.custs, params: { start: p.start, end: p.end } } };
  }
  const r = await run(env, kind, p, today);
  if (!r.ok) return { text: r.msg, table: [], exportFail: true, refused: true };
  return { text: '好了，' + c.title + '在这：', table: [], file: r.file };
}
// 问1226-11：这一问按哪本账答——点名账（_lv）或本人所在寄存单位＝集采／本部，其余＝自营；导出表头据此带账本名
function bookTag(me) {
  const u = require('./data.js').ledgerUnit(me);
  return u === '集采分公司' ? '集采' : u === '物资贸易总部' ? '本部' : '自营';
}
module.exports = { arrivalDenied, bookTag, CATALOG, KINDS, answer, run, runBatch, paramsOf, periodOf };
