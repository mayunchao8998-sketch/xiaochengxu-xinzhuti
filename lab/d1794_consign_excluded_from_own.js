// d1794 · 2026-10-15 审核裁定 1：寄存货（stockOwner 非空）不是公司自营货，没有公司采购成本；
//   看板营收／应收、单位成本与 FIFO、批次盈亏、周报来源、每日简报、导出收发存、AI 数据、智能体来源 都只算自营。
// 做法：同一份自营单，加不加寄存单，各口径数字逐字相同；反证：用 load drop 去掉对应过滤，数字立刻变（判定不松）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', U = '贸易分公司', HO = '集采分公司', DAY = '2026-10-07';   // 问1085：华东分公司已撤销（问1081-45-22 起其领导不出数），领导改用贸易分公司，寄存货主改用现行内部寄存单位集采分公司
const io = (id, mode, w, pr, x) => Object.assign({ _id: id, code: id, mode: mode, date: DAY, voided: false, totalWeight: w,
  items: [Object.assign({ spec: SPEC, weight: w, pieces: 0, settled: true, costPrice: 3400 }, mode === 'out' ? { saleAmount: w * pr } : {})],
  totalSale: mode === 'out' ? w * pr : 0, payStatus: 'unpaid', orgUnit: U, photos: [] }, mode === 'out' ? { wxStatus: 'done' } : {}, x || {});   // 问1081-05：FIFO 出库需闻喜库 wxStatus
const OWN = [io('in1', 'in', 10), io('o1', 'out', 4, 3600)];
const HD = [io('hin', 'in', 20, 0, { stockOwner: HO }), io('hout', 'out', 6, 3800, { stockOwner: HO })];
const J = x => JSON.stringify(x);
// ── 1 api：qStock 营收／应收／在库，qUnitCost 在库与 FIFO，qBatchPnl 批次 ──
const DROP_SALE = ".match(SA.ownerQ(_, ownS))   // 2026-10-15 应收／营收只算自营销售，寄存货出库不是公司销售";
async function apiNums(api, orders) {
  S.users = [{ _id: 'u-b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: U },
    { _id: 'u-c', _openid: 'o-c', name: '总领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  S.orders = orders.map(o => JSON.parse(J(o))); S.prices = []; S.plans = []; S.counters = []; S.oplogs = [];
  as('o-b');
  const st = await api.main({ action: 'qStock', start: '2026-10-01', end: '2026-10-31' });
  const uc = await api.main({ action: 'qUnitCost' });
  as('o-c');
  const bp = await api.main({ action: 'qBatchPnl', all: true });
  return { sale: st.ok && st.data.saleAgg, spec: st.ok && st.data.specAgg, 
    rem: uc.ok && uc.data.rem, fifo: uc.ok && uc.data.fifo, win: uc.ok && uc.data.win,
    lots: bp.ok && bp.data.specs.map(s => ({ lots: s.lots.map(l => l.code + ':' + l.inW + ':' + l.left), pending: s.pending.map(p => p.code) })), ok: [st.ok, uc.ok, bp.ok] };
}
(async () => {
  console.log('\n【d1794】寄存货不进自营口径');
  const api = load('cloudfunctions/api/index.js');
  const a = await apiNums(api, OWN), b = await apiNums(api, OWN.concat(HD));
  ok(a.ok.every(Boolean), '1 三个接口都能调（' + J(a.ok) + '）');
  ok(J(a.sale) === J([{ _id: 'unpaid', s: 14400 }]), '2 自营应收／营收＝4 吨×3600＝14400（' + J(a.sale) + '）');
  ok(J(a) === J(b), '3 加上寄存入库 20 吨、寄存出库 6 吨：qStock 营收／在库、qUnitCost 在库与 FIFO、qBatchPnl 批次 全部逐字不变');
  ok(b.rem.all[SPEC].weight === 6, '4 单位成本在库 6 吨（10−4），不含寄存的 14（' + b.rem.all[SPEC].weight + '）');
  ok(J(b.lots) === J([{ lots: ['in1:10:6'], pending: ['o1'] }]), '5 批次盈亏只有自营 in1 一批（' + J(b.lots) + '）');
  // 反证：去掉过滤，数字变
  const apiNoSale = load('cloudfunctions/api/index.js', { drop: [DROP_SALE] });
  const c1 = await apiNums(apiNoSale, OWN.concat(HD));
  ok(J(c1.sale) !== J(a.sale) && c1.sale[0].s === 14400 + 22800, '6 反证：去掉营收过滤，应收变成 ' + (c1.sale && c1.sale[0].s) + '（含寄存出库 22800）→ 判定会红');
  // 2026-10-15：price.js stockLayers 另加了一道同样的剔寄存（兜住 AI 等没自己剔的调用方），会遮住 api 这道；反证两道一起去掉才证明过滤是靠这两处在起作用
  const fsX = require('fs'), pricePath = require('path').join(__dirname, '..', 'cloudfunctions/api/price.js'), origRead = fsX.readFileSync;
  let c2;
  try {
    fsX.readFileSync = function (p) { const t = origRead.apply(this, arguments); return (String(p) === pricePath && typeof t === 'string') ? t.replace('    return (orders || []).filter(o => o && !o.stockOwner);\n  }\n  const b = String(book || \'\');', '    return orders || [];\n  }\n  const b = String(book || \'\');').replace('  return (orders || []).filter(o => o && String((o && o.stockOwner) || \'\') === b);', '  return (orders || []).filter(o => !!o);') : t; };
    delete require.cache[pricePath];
    const apiNoSelf = load('cloudfunctions/api/index.js', { drop: [".filter(function (x) { const c = consignUnitOf(me); return c ? String(x.stockOwner || '') === c : selfOwned(x); })"], replace: [{ from: 'orders0.filter(ownBook(me))', to: 'orders0' }] });
    c2 = await apiNums(apiNoSelf, OWN.concat(HD));
  } finally { fsX.readFileSync = origRead; delete require.cache[pricePath]; }
  ok(J(c2.rem) !== J(a.rem) && J(c2.lots) !== J(a.lots), '7 反证：去掉单位成本／批次的自营过滤，在库与批次都变（' + (c2.rem && c2.rem.all && c2.rem.all[SPEC] && c2.rem.all[SPEC].weight) + ' 吨）→ 判定会红');

  // 待办计数不剔寄存：缺照片／未结算／已结算未开票 是要人办的活，寄存入库单照样要补照片、走结算和开票
  const todo = async ap => { S.users = [{ _id: 'u-b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: U }];
    S.orders = OWN.concat(HD).map(o => JSON.parse(J(o))); S.prices = []; S.plans = []; S.counters = []; S.oplogs = []; as('o-b');
    const r = await ap.main({ action: 'qStock', start: '2026-10-01', end: '2026-10-31' });
    return r.ok ? [r.data.pendTotal, r.data.unbilledTotal] : r; };
  const t0 = await todo(api);
  ok(J(t0) === J([1, 0]), '21 问199 戊8：待办计数按人选账，自营账只数自营 in1，寄存入库单(hin)不进（' + J(t0) + '）');
  { const src = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8'); const lines = src.split('\n').filter(l => /todoSealed: _\.neq\(true\), mode: _\.neq\('out'\)/.test(l) && /\.count\(\)/.test(l));
    ok(lines.length === 3 && lines.every(l => /SA\.ownerQ\(_, ownS\)/.test(l)), '21b 缺照片／未结算／未开票 三个待办计数源码里都带 SA.ownerQ(_, ownS)（桩按引用比数组，缺照片 photos: [] 在桩里数不到，所以这条看源码；未结算、未开票走运行）'); }
  S.orders = OWN.concat(HD).map(o => JSON.parse(J(o))); S.orders.forEach(o => { if (o.mode === 'in') { o.settleStatus = 'settled'; o.photos = ['x']; } });
  const rr = await api.main({ action: 'qStock', start: '2026-10-01', end: '2026-10-31' });
  ok(rr.ok && rr.data.unbilledTotal === 1, '22 已结算未开票：自营账只数自营入库单 1（' + (rr.ok && rr.data.unbilledTotal) + '）');
  const addOwner = c => "where(_.and([{ voided: _.neq(true), todoSealed: _.neq(true), mode: _.neq('out'), " + c + " }, nonExtQ()])).count()";
  const rep = (c) => ({ from: "where(_.and([{ voided: _.neq(true), todoSealed: _.neq(true), mode: _.neq('out'), " + c + " }, SA.ownerQ(_, ownS)])).count()", to: addOwner(c) });   // 2026-10-17 外部寄存：待办计数现带 nonExtQ()（只剔外部货主，内部寄存单照计），反证锚点跟着新原文；仍是「换成 ownerQ 把寄存单剔掉」
  const reps = ["photos: []", "settleStatus: _.neq('settled')", "settleStatus: 'settled', invoiceStatus: _.neq('invoiced')"].map(rep);
  const apiBadSrc = () => { let t = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8'); reps.forEach(r => { t = t.split(r.from).join(r.to); }); return t; };
  const apiBad = load('cloudfunctions/api/index.js', { replace: reps });
  const t1 = await todo(apiBad);
  ok(J(t1) !== J(t0) && t1[0] === 2, '23 反证：把三个待办计数的账本过滤换成只剔外部货主，寄存单混进自营账，未结算变 2，且 21b 的源码检查也会红（' + J(t1) + '）→ 断言 21 会红');
  { const lines2 = apiBadSrc().split('\n').filter(l => /todoSealed: _\.neq\(true\), mode: _\.neq\('out'\)/.test(l) && /\.count\(\)/.test(l)); ok(lines2.length === 3 && lines2.every(l => !/SA\.ownerQ\(_, ownS\)/.test(l)), '23b 反证：换掉后三条计数行都不带 SA.ownerQ(_, ownS)，21b 的判定条件不成立 → 会红'); }

  // ── 2 周报来源 ──
  const WS = 'cloudfunctions/api/weekly_sources.js';
  const mkD = rows => ({ readAll: async n => ({ data: n === 'orders' ? rows : [] }), db: { collection: n => ({ where: () => ({ count: async () => ({ total: n === 'orders' ? rows.length : 0 }) }) }) }, stableJson: J });
  const w1 = await load(WS).load(mkD(OWN.concat(HD)));
  ok(w1.orders.complete && w1.orders.stable && J(w1.orders.rows.map(o => o._id)) === J(['in1', 'o1']), '8 周报来源 orders 不含寄存单，完整性、稳定性照原始全量核（' + J(w1.orders.rows.map(o => o._id)) + '）');
  const w2 = await load(WS, { drop: ["name === 'orders' && Array.isArray(rows) ? rows.filter(o => !(o && o.stockOwner)) : "] }).load(mkD(OWN.concat(HD)));
  ok(w2.orders.rows.length === 4, '9 反证：去掉周报来源过滤，四张单都进来 → 判定会红');

  // ── 3 每日简报（api 与小程序两份同一份）──
  for (const rel of ['cloudfunctions/dailyExportMail/brief.js', 'miniprogram/utils/brief.js']) {
    const f = JSON.stringify;
    const br = load(rel), x = f(br.buildBrief(OWN, [], {}, DAY)), y = f(br.buildBrief(OWN.concat(HD), [], {}, DAY));
    ok(x === y && /14400/.test(x), '10 ' + rel + '：加上寄存单，简报逐字不变（累计销售 14400）');
    const nb = load(rel, { drop: ["orders = (orders || []).filter(function (o) { return !!o && String(o.stockOwner || '') === MAIL_BOOK; });"] });
    ok(f(nb.buildBrief(OWN.concat(HD), [], {}, DAY)) !== x, '11 反证：去掉简报过滤，数字变 → 判定会红');
  }

  // ── 4 导出收发存 ──
  const EX = 'cloudfunctions/export/index.js';
  const tot = r => J(r);
  const e0 = load(EX)._t.sfcRows(OWN, [], '2026-10-01', '2026-10-31'), e1 = load(EX)._t.sfcRows(OWN.concat(HD), [], '2026-10-01', '2026-10-31');
  ok(tot(e0) === tot(e1), '12 导出收发存 sfcRows 加上寄存单逐字不变');
  // 2026-11-02 问452：sfcRows 自营过滤收进 bookOwnOk(o, owner)（owner 空＝只算自营，照旧），反证同样整条去掉
  const e2 = load(EX, { drop: ['bookOwnOk(o, owner) && '] })._t.sfcRows(OWN.concat(HD), [], '2026-10-01', '2026-10-31');
  ok(tot(e2) !== tot(e0), '13 反证：去掉导出过滤，收发存变 → 判定会红');

  // ── 5 AI 数据、智能体来源 ──
  S.orders = OWN.concat(HD).map(o => JSON.parse(J(o))); S.prices = []; S.users = [];
  const ai = load('cloudfunctions/ai/data.js');
  ok(J((await ai.orders()).map(o => o._id)) === J(['in1', 'o1']), '14 AI data.orders 只给自营');
  ok((await ai.ordersAll()).length === 4, '15 AI data.ordersAll（查车牌等）仍是全部，车牌查询不丢寄存车');
  const ai2 = load('cloudfunctions/ai/data.js', { drop: [".filter(o => String(o.stockOwner || '') === String(book || ''))"] });
  ok((await ai2.orders()).length === 4, '16 反证：去掉 AI 过滤，四张都进 → 判定会红');
  const sr = await load('cloudfunctions/aitrade/source.js').readAll('orders', {}, { maxRows: 100 });
  ok(sr.complete && sr.stable && J(sr.rows.map(o => o._id)) === J(['in1', 'o1']), '17 智能体来源 orders 只给自营，完整性照原始全量核');
  const sr2 = await load('cloudfunctions/aitrade/source.js', { drop: ["coll === 'orders' && !(opts && opts.keepConsign) ? b.rows.filter(o => !(o && o.stockOwner)) : "] }).readAll('orders', {}, { maxRows: 100 });
  ok(sr2.rows.length === 4, '18 反证：去掉智能体来源过滤，四张都进 → 判定会红');
  const sr3 = await load('cloudfunctions/aitrade/source.js').readAll('orders', {}, { maxRows: 100, keepConsign: true });
  ok(sr3.complete && sr3.rows.length === 4, '18b 问774 G30 显式 keepConsign 才带出寄存账本（四张都在），其余调用方不带它仍只见自营（上面第 17 条）');

  // ── 6 镜像与冻结 ──
  const fs = require('fs'), R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  ok(R('miniprogram/utils/brief.js') === R('cloudfunctions/dailyExportMail/brief.js'), '19 简报两份镜像逐字一致');
  ok(R('cloudfunctions/api/stockagg.js') === R('cloudfunctions/ai/stockagg.js'), '20 stockagg 两份逐字一致（本轮不改它）');
  console.log(bad ? '\n❌ d1794 有 ' + bad + ' 处不对' : '\n✅ d1794 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
