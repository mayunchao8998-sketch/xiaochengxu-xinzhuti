// 【d1200 按用户 11-03 原话（问520 员工也看利润）改口径，不是放宽】库管 qBoot 现在允许多出「本单位本月利润、毛利率、销售额、周转」kpiBook 汇总数；
//   价格表、进价、单价、逐单金额、额度、别家的数一律不得出现——对 qBoot 回包改成两侧断言：正侧 kpiBook 在、只有汇总键；反侧去掉 kpiBook 后的回包仍按原子串／字段名扫无钱，
//   并按键名、按值（含千分位）整包再扫一遍；别家单位的单（价、成本）改变，库管回包完全不变；撤修反证：往回包塞单价字段／价格数，扫描必红。其余读口断言照旧、一字未松。
// d1200 · 2026-10-10 M 路（Codex 0003 K-5）：库管服务端裁钱闭合
//   人工 1 吨进价 3122（入库 RK-M1，已结算），出库一车售价 4321（已开销售结算 XS-M1），指导价表挂牌 3911／指导 3901。
//   m1 库管经 api 每个读口（qFlow 三种调法、qOrders、qOrderDoc、qSearch、qBoot、qPrices、qSettleDoc、qPlanDoc 等）都拿不到 3122／4321／3911／3901，也不出钱字段名
//   m2 反证：公司领导 qFlow／qOrders／qOrderDoc／qPrices／qSettleDoc 仍拿得到 3122、4321、3911；业务经理本人出库单 qFlow 仍有 4321；物采入库单仍有 3122
//   m3 导出：库管导「出入库流水表」「库存台账」无采购单价／金额、销售单价／金额、在库均价；公司领导导同两张仍有 3122
//   m4 AI：库管问挂牌／指导价（guidePrice）拒；问价格走势（priceHistory）不出任何一天的绝对价；公司领导照旧有 3911
//   m5 必要作业文书照旧：库管 qFlow／qOrderDoc／qPlanDoc 仍有件数、吨数、车号
// 撤修再红：D1200_REVERT=1 时把本次修复在内存里换回原文再跑（盘上不动），必须红
// 用法：node lab/d1200_keeper_money_cut.js
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D1200_REVERT === '1';
// 撤修表：[文件尾, 修后原文, 修前原文]
const UNDO = [
  ['cloudfunctions/api/proj.js', "  if (role === 'keeper') return keeperNoMoney(o);   // M 路 K-5\n", ''],
  ['cloudfunctions/api/index.js', "function flowOut(me, o) { const x = PII.piiScrub(me, withShowCode(keeperCut(me, o)), { fk: 'order' });", "function flowOut(me, o) { const x = PII.piiScrub(me, withShowCode(o), { fk: 'order' });"],
  ['cloudfunctions/api/index.js', "  if (me.role === 'keeper') return done([]);   // M 路 K-5：库管不看指导价（同 qBoot prices:[]）\n", ''],
  ['cloudfunctions/api/index.js', "  if (me.role === 'keeper') return done(keeperSettleDoc(out));   // M 路 K-5\n", ''],
  ['cloudfunctions/api/index.js', "saleAgg: me.role === 'keeper' ? [] : (sale.list || []),", 'saleAgg: sale.list || [],'],
  ['cloudfunctions/api/proj.js', "function keeperPlanCut(me, p) {\n  if (!me || me.role !== 'keeper'", "function keeperPlanCut(me, p) {\n  if (true"],
  ['cloudfunctions/export/index.js', "const NOMONEY = _role === 'keeper' || CSNM;   // M 路 K-5", "const NOMONEY = false || CSNM;   // M 路 K-5"],
  ['cloudfunctions/ai/assistant.js', "  guidePrice: { roles: ['boss', 'admin', 'purchase', 'sales'] },", "  guidePrice: { roles: ['boss', 'admin', 'keeper', 'purchase', 'sales'] },"],
  ['cloudfunctions/ai/assistant.js', "((role === 'guest' || role === 'keeper') && GUEST_DESC[n])", "(role === 'guest' && GUEST_DESC[n])"],
  ['cloudfunctions/ai/tools2.js', "  if (me.role === 'guest' || me.role === 'keeper') {   // M 路 K-5", "  if (me.role === 'guest') {"]
];
if (REVERT) {
  const hit = f => { const fp = String(f).replace(/\\/g, '/'); return UNDO.filter(u => fp.endsWith(u[0])); };
  const swap = (t, us) => { for (const u of us) { if (t.indexOf(u[1]) < 0) { console.log('撤修锚点没找到：' + u[0] + ' ' + u[1].slice(0, 60)); process.exit(3); } t = t.split(u[1]).join(u[2]); } return t; };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments), us = typeof f === 'string' ? hit(f) : [];
    if (!us.length) return s;
    const t = swap(String(s), us);
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    const us = hit(filename);
    if (!us.length) return js(mod, filename);
    mod._compile(swap(orig.call(fs, filename, 'utf8'), us), filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx-js-style');
const SC = require('./_keeper_reply_scan');
const L = require('./load');
const { load, stub, S, as } = L;
const ROOTP = path.join(__dirname, '..');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  k: { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  p: { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true }
};
const SPEC = 'Φ16×9000';
const NUMS = ['3122', '4321', '3911', '3901'];
const KEYS = ['"costPrice"', '"costAmount"', '"salePrice"', '"saleAmount"', '"totalSale"', '"saleQuoteTotal"', '"saleDiffAmount"', '"quotePrice"'];
function seed() {
  const T0 = new Date(Date.now() - 3600000), T1 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [
    { _id: 'i1', code: 'RK-M1', mode: 'in', voided: false, date: sh(-3), party: '建龙供应商甲', truck: '晋M88990', createTime: T0, totalWeight: 1, totalPieces: 7,
      settleStatus: 'settled', items: [{ spec: SPEC, weight: 1, pieces: 7, settled: true, costPrice: 3122, costAmount: 3122 }] },
    { _id: 'o1', code: 'TH-M1', mode: 'out', voided: false, date: sh(-1), party: '客户甲', customerName: '客户甲', truck: '晋A77660', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导',
      createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', saleSettleStatus: 'settled', saleSettleNo: 'XS-M1', saleSettleDate: sh(-1),
      totalSale: 4321, saleQuoteTotal: 4321, saleDiffAmount: 0, items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 4321, saleAmount: 4321 }], wenxiBills: [], logs: [] }];
  S.plans = [{ _id: 'pl1', code: 'JH-M1', status: 'approved', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导', customerName: '客户甲', date: sh(-2), truckNo: '晋A77660',
    rows: [{ spec: SPEC, pieces: 7, weight: 1, quotePrice: 4321 }], trucks: [{ truckNo: '晋A77660', rows: [{ spec: SPEC, pieces: 7, weight: 1, quotePrice: 4321 }] }], orderIds: ['o1'], createTime: T0 },
    { _id: 'pl2', code: 'JH-M2', status: 'pending', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导', customerName: '客户甲', date: sh(-2),
    rows: [{ spec: SPEC, pieces: 7, weight: 1, quotePrice: 4321 }], createTime: T0 }];
  // 2026-10-11 审核：取价只认工作日（法定假日的价不算），sh(-10) 落在假日里这条价就取不到（10-11 起 m4 两项红）；改取不晚于 sh(-10) 的最近工作日
  const HOL = require('../miniprogram/utils/holiday.js'), PD = HOL.isWorkday(sh(-10)) ? sh(-10) : HOL.prevWorkday(sh(-10));
  S.prices = [{ _id: 'pr1', date: PD, spread: 10, items: [{ diameter: 16, category: '螺纹钢', mill: 3911, price: 3901 }], createTime: T0 }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'customer_stock_jobs', 'notices', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF] });
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
async function raw(who, a, d) { as(U[who]._openid); return api.main(Object.assign({ action: a }, d || {})); }
// 2026-10-28 问150：时间戳毫秒数（13 位）与 ISO 时间串里偶尔会碰出 3122／3911 等子串，导致全量偶发假红；比对前只抹掉这两类，价格、金额（含分为单位的 6 位数）照旧按子串查，判据不放宽。
const unts = s => String(s).replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, 'T').replace(/\d{10,}/g, 'N');
const leak = s0 => { const s = unts(s0); return NUMS.filter(n => s.indexOf(n) >= 0).concat(KEYS.filter(k => s.indexOf(k) >= 0)); };
async function sheet(who, ev) {
  as(U[who]._openid);
  const r = await exFn.main(ev);
  if (!r || !r.ok) return { err: (r && r.msg) || '失败', aoa: [] };
  const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
  return { aoa: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }) };
}

async function main() {
  seed();
  const m = sh(-1).slice(0, 7);
  // m1 库管各读口（能读的都要无钱；被拒的算不漏，列出来）
  console.log('m1 库管各读口');
  const PROBES = [
    ['qFlow 老翻页', 'qFlow', { start: sh(-30), end: today, page: 0 }],
    ['qFlow 游标', 'qFlow', { start: sh(-30), end: today, cur: null }],
    ['qFlow ids', 'qFlow', { ids: ['i1', 'o1'] }],
    ['qOrders', 'qOrders', {}],
    ['qOrders 日期', 'qOrders', { modeIn: ['in', 'direct'], dateFrom: sh(-3), dateTo: sh(-3) }],
    ['qOrderDoc 入库', 'qOrderDoc', { id: 'i1' }],
    ['qOrderDoc 出库', 'qOrderDoc', { id: 'o1' }],
    ['qSearch 单号', 'qSearch', { q: 'RK-M1' }],
    ['qSearch 出库', 'qSearch', { q: 'TH-M1' }],
    ['qSearch 结算', 'qSearch', { q: 'XS-M1' }],
    ['qBoot', 'qBoot', { today: today }],
    ['qPageBoot', 'qPageBoot', { today: today }],
    ['qPrices', 'qPrices', {}],
    ['qSettleDoc', 'qSettleDoc', { no: 'XS-M1' }],
    ['qSettled', 'qSettled', { start: sh(-30), end: today }],
    ['qStock', 'qStock', { start: sh(-30), end: today }],
    ['qLedger', 'qLedger', { start: sh(-30), end: today }],
    ['qUnitCost', 'qUnitCost', { today: today }],
    ['qUnitWeek', 'qUnitWeek', { today: today }],
    ['qMonthStats', 'qMonthStats', { month: m }],
    ['qTodo', 'qTodo', {}],
    ['qBinder', 'qBinder', { ym: m }],
    ['qLastIn', 'qLastIn', {}],
    ['qBatchPnl', 'qBatchPnl', { start: sh(-30), end: today }],
    ['qSaleUnsettled', 'qSaleUnsettled', {}],
    ['qSaleUninvoiced', 'qSaleUninvoiced', {}],
    ['qSaleInvoiceDone', 'qSaleInvoiceDone', {}],
    ['qEditedSince', 'qEditedSince', {}],
    ['qSealable', 'qSealable', {}],
    ['qQuoteStock', 'qQuoteStock', {}],
    ['qGuestQuotes', 'qGuestQuotes', {}],
    ['getConfig', 'getConfig', {}],
    ['qVehicle', 'qVehicle', { truck: '晋A77660' }],
    ['qMyRecentOps', 'qMyRecentOps', {}],
    ['qNotices', 'qNotices', {}],
    ['qPlans 已批', 'qPlans', { status: 'approved' }],
    ['qPlans 待批', 'qPlans', { status: 'pending' }],
    ['qPlanDoc', 'qPlanDoc', { id: 'pl1' }]
  ];
  const deny = [];
  for (const [name, a, d] of PROBES) {
    seed();
    let x; try { x = await raw('k', a, d); } catch (err) { x = { ok: false, msg: '抛错：' + err.message }; }
    if (!x || !x.ok) { deny.push(name); continue; }
    let s = JSON.stringify(x.data);
    if (name === 'qBoot') {   // 问520：只豁免本单位汇总 kpiBook（正侧在 m6 钉），其余照旧扫
      const dd = Object.assign({}, x.data); delete dd.kpiBook; s = JSON.stringify(dd);
      const kk = SC.scanKeys(dd), vv = SC.scanVals(dd, NUMS);   // 汇总 kpiBook 另按键名单钉（m6）：本单位销售额 4321 元恰等于一吨售价，是汇总数不是单价
      ok('m1', !kk.length && !vv.length, '库管 qBoot 整包按键名、按值（含千分位）再扫：无价格类字段、无 3122／4321／3911／3901' + (kk.length || vv.length ? '：' + kk.concat(vv).join('、') : ''));
    }
    const l = leak(s);
    ok('m1', !l.length, '库管 ' + name + (l.length ? ' 漏：' + l.join('、') : ' 无钱'));
  }
  console.log('  （库管被拒、不算漏：' + deny.join('、') + '）');
  // m6 问520：库管 qBoot 的本单位汇总（正侧：在、只有汇总键；反侧：别家的数不出现、价格不出现；撤修反证）
  {
    seed();
    const base = (await raw('k', 'qBoot', { today: today })).data || {};
    const kb = base.kpiBook;
    ok('m6', !!kb && SC.scanKpi(base).ok && typeof kb.sale === 'number' && typeof kb.gross === 'number', '正侧：库管 qBoot 带本单位汇总 kpiBook（利润、销售额、周转），键只在许可名单内');
    seed();
    S.orders.push({ _id: 'x1', code: 'RK-X1', mode: 'in', voided: false, date: sh(-3), party: '别家供方', truck: '晋X1', createTime: new Date(), totalWeight: 5, totalPieces: 9, orgUnit: '集采分公司', stockOwner: '集采分公司', settleStatus: 'settled', items: [{ spec: SPEC, weight: 5, pieces: 9, settled: true, costPrice: 5555, costAmount: 27775 }] },
      { _id: 'x2', code: 'TH-X2', mode: 'out', voided: false, date: sh(-1), party: '别家客户', customerName: '别家客户', truck: '晋X2', salesOpenid: 'o-zz', salesManager: '别家业务', orgUnit: '集采分公司', stockOwner: '集采分公司', createTime: new Date(), totalWeight: 5, totalPieces: 9, exported: true, payStatus: 'paid', totalSale: 33330,
        items: [{ spec: SPEC, weight: 5, pieces: 9, salePrice: 6666, saleAmount: 33330 }], wenxiBills: [], logs: [] });
    const other = (await raw('k', 'qBoot', { today: today })).data || {};
    ok('m6', JSON.stringify(other.kpiBook) === JSON.stringify(kb), '反侧：别家账（集采寄存货的单，进价 5555、售价 6666）进账后，贸易库管本单位汇总一个数都不变（别家的数不出现）');
    ok('m6', !SC.scanVals(other, ['5555', '27775', '6666', '33330']).length && !JSON.stringify(other).match(/5555|6666|33330|27775/), '反侧：别家的进价、售价、金额都不在库管回包里');
    const bad = JSON.parse(JSON.stringify(base)); bad.kpiBook.unitPrice = 3122; bad.extra = { v: '4,321' };
    ok('m6', SC.scanKeys(bad).length > 0 && SC.scanVals(bad, NUMS).length > 0 && !SC.scanKpi(bad).ok, '撤修反证：往回包塞单价字段和千分位价格，键名、取值、汇总名单三道扫描都变红');
    const bb = (await raw('b', 'qBoot', { today: today })).data || {};
    ok('m6', SC.scanVals(bb, NUMS).length > 0 || SC.scanKeys(bb).length > 0, '反证：公司领导回包仍带价格，同一扫描必红（扫描没睡）');
  }
  // m5 作业字段还在
  {
    seed();
    const f = await raw('k', 'qFlow', { ids: ['i1', 'o1'] });
    const rows = (f && f.ok && f.data) || [];
    const ri = rows.find(o => o._id === 'i1') || {}, ro = rows.find(o => o._id === 'o1') || {};
    ok('m5', ri.truck === '晋M88990' && ro.truck === '晋A77660' && ((ri.items || [])[0] || {}).pieces === 7 && ((ri.items || [])[0] || {}).weight === 1 && ((ro.items || [])[0] || {}).weight === 1,
      '库管 qFlow 仍有车号、件数、吨数（' + ri.truck + '／' + ro.truck + '／' + ((ri.items || [])[0] || {}).pieces + ' 件）');
    const d = await raw('k', 'qOrderDoc', { id: 'o1' });
    const dd = d && d.ok && d.data && (d.data.order || d.data), it = dd && (dd.items || [])[0];
    ok('m5', !!it && it.weight === 1 && it.pieces === 7 && dd.truck === '晋A77660', '库管 qOrderDoc 出库单仍有吨数、件数、车号');
    const pd = await raw('k', 'qPlanDoc', { id: 'pl1' }), pp = pd && pd.ok && pd.data && pd.data.plan, pr = pp && (pp.rows || [])[0], tr = pp && ((pp.trucks || [])[0] || {});
    ok('m5', !!pr && pr.pieces === 7 && pr.weight === 1 && pp.truckNo === '晋A77660' && ((tr.rows || [])[0] || {}).pieces === 7, '库管 qPlanDoc 仍有规格行件数、吨数、车号');
  }
  // m2 反证
  console.log('m2 反证：领导、业务经理照旧');
  for (const [name, a, d, want] of [['qFlow ids', 'qFlow', { ids: ['i1', 'o1'] }, ['3122', '4321']], ['qFlow 游标', 'qFlow', { start: sh(-30), end: today, cur: null }, ['3122', '4321']],
    ['qOrders', 'qOrders', {}, ['3122', '4321']], ['qOrderDoc 入库', 'qOrderDoc', { id: 'i1' }, ['3122']], ['qPrices', 'qPrices', {}, ['3911', '3901']], ['qSettleDoc', 'qSettleDoc', { no: 'XS-M1' }, ['4321']], ['qPlanDoc', 'qPlanDoc', { id: 'pl1' }, ['4321']], ['qPlans 已批', 'qPlans', { status: 'approved' }, ['4321']]]) {
    seed();
    const x = await raw('b', a, d); const s = JSON.stringify((x && x.data) || null);
    ok('m2', x && x.ok && want.every(n => s.indexOf(n) >= 0), '公司领导 ' + name + ' 有 ' + want.join('、'));
  }
  {
    seed();
    const x = await raw('s', 'qFlow', { start: sh(-30), end: today, cur: null }); const s = JSON.stringify((x && x.data) || null);
    ok('m2', x && x.ok && s.indexOf('4321') >= 0, '业务经理 qFlow 本人出库单有售价 4321');
    const y = await raw('p', 'qOrderDoc', { id: 'i1' }); const t = JSON.stringify((y && y.data) || null);
    ok('m2', y && y.ok && t.indexOf('3122') >= 0, '物采 qOrderDoc 入库单有进价 3122');
    const z = await raw('p', 'qFlow', { start: sh(-30), end: today, cur: null }); const u = JSON.stringify((z && z.data) || null);
    ok('m2', z && z.ok && u.indexOf('3122') >= 0, '物采 qFlow 入库单有进价 3122');
  }
  // m3 导出
  console.log('m3 导出');
  for (const [nm, ev] of [['出入库流水表', { type: 'flow', start: sh(-30), end: today }], ['库存台账', { type: 'ledger', start: sh(-30), end: today }]]) {
    seed();
    const k = await sheet('k', ev), kb = JSON.stringify(k.aoa.slice(4));
    ok('m3', !k.err && k.aoa.length > 4 && !NUMS.some(n => unts(kb).indexOf(n) >= 0), '库管导' + nm + '：无 3122／4321／3911／3901' + (k.err ? '（' + k.err + '）' : ''));
    seed();
    const b = await sheet('b', ev), bb = JSON.stringify(b.aoa.slice(4));
    ok('m3', !b.err && bb.indexOf('3122') >= 0, '公司领导导' + nm + '：仍有 3122');
    if (nm === '出入库流水表') {
      const hd = k.aoa[3] || [], row = k.aoa.slice(4).find(r => String(r[1]) === 'RK-M1') || [];
      ok('m5', row[hd.indexOf('车牌号')] === '晋M88990' && Number(row[hd.indexOf('件数')]) === 7, '库管流水表仍有车号、件数');
    }
  }
  // m4 AI
  console.log('m4 AI');
  {
    seed();
    const P = require(path.join(ROOTP, 'cloudfunctions/ai/price.js'));
    const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
    const ps = P.expandPrices(S.prices);
    const env = { orders: async () => S.orders, prices: async () => ps, plans: async () => [] };
    ok('m4', asst.INTENTS.guidePrice.roles.indexOf('keeper') < 0, '库管不在挂牌／指导价意图岗位里（快捷问题、工具白名单都按它裁）');
    const tools = typeof asst.toolsFor === 'function' ? asst.toolsFor('keeper') : null;
    if (tools) {
      const tp = tools.find(t => t.name === 'getPriceHistory');
      ok('m4', !tools.some(t => t.name === 'getPrices') && (!tp || !/挂牌价|指导价/.test(tp.description)), '库管工具表没有今日取价工具，涨跌工具说明不提挂牌价、指导价');
    }
    const ph = await asst.answer(Object.assign({}, U.k), 'priceHistory', { spec: SPEC, from: sh(-9), to: today }, today, env);
    const phs = JSON.stringify(ph);
    ok('m4', !/3911|3901/.test(phs), '库管问价格走势不出绝对价（' + String(ph.text).slice(0, 60) + '）');
    const phb = await asst.answer(Object.assign({}, U.b), 'priceHistory', { spec: SPEC, from: sh(-9), to: today }, today, env);
    ok('m4', /3911/.test(JSON.stringify(phb)), '公司领导问价格走势照旧有挂牌 3911');
    const gb = await asst.answer(Object.assign({}, U.b), 'guidePrice', { spec: SPEC }, today, env);
    ok('m4', /3911/.test(JSON.stringify(gb)), '公司领导问挂牌／指导价照旧有 3911');
  }
  console.log(bad ? ('d1200 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d1200 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
