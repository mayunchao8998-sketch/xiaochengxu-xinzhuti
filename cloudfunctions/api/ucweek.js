// 2026-10-03 V1-3 甲①（Codex 定，用户 10-03 随定稿同意）：分公司 / 科室领导的敏感经营汇总（成本、利润、成本均价、在库成本、采购额、额度已用）
//   只给已封存的上一完整自然周快照。这里是纯函数：取哪一周、快照编号、快照长什么样；读库、封存在 index.js。
//   同一快照封存后不再重算（不日更重估）；更正按固定节奏发新版本（ver 递增），不提供随时重算接口。
//   残余（不宣称绝不可推）：相邻两周快照相减仍能推算周级平均成本；全库库存吨照常下发时，稀疏周仍可能推算某批成本。
'use strict';

const COLL = 'uc_week_snap';
const BASIS = '出库成本先进先出（全公司一本账，钱只算本单位）；在库成本、先进先出单价截至周日；金额取到千元、单价取到 10 元';

const ymdOk = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z'))
  && new Date(Date.parse(d + 'T00:00:00Z')).toISOString().slice(0, 10) === d;
const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dow = d => new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay();   // 0＝周日

// 上一完整自然周（周一～周日）：周日当天还没过完，不算完整；今天周一 → 上周一～昨天
function lastFullWeek(today) {
  if (!ymdOk(today)) return null;
  const mon = shift(today, -((dow(today) + 6) % 7));   // 本周一
  return [shift(mon, -7), shift(mon, -1)];
}

const snapId = (unit, mon, ver) => 'ucw_' + Buffer.from(String(unit), 'utf8').toString('hex') + '_' + mon + '_v' + ver;

// unitCostCalc（week 模式）的结果 → 封存文档；只留快照字段，不带今天、不带吸附表
function shapeSnap(calc, unit, week, ver, sealedAt) {
  const sun = week[1], k = week[0] + '|' + week[1];
  return {
    _id: snapId(unit, week[0], ver), unit: String(unit), weekFrom: week[0], weekTo: sun, asOf: sun, ver: ver,
    basis: BASIS, sealedAt: sealedAt,
    avg: (calc.avg && calc.avg[sun]) || {}, rem: (calc.rem && calc.rem[sun]) || {}, bal: (calc.bal && calc.bal[sun]) || {},
    used: calc.used ? calc.used.all : null,
    win: (calc.win && calc.win[k]) || null, fifo: (calc.fifo && calc.fifo[k]) || null,
    fb: calc.fb || null,   // 额度页分批已用、余额也截至周日（资金可用 / 占用恒等式那条旁路）
    board: calc.board || null, kpi: calc.kpi || null   // V1-3 甲②（审核返修 A）：qBoot 看板的采购合计、直发金额、直发未回款、本月利润（周日所在月 1 日～周日），千元
  };
}

// 下发形状：没有就「待周结」，不拿别的周、更不拿实时数顶
function view(doc, week) {
  if (!doc) return { ready: false, state: '待周结', weekFrom: week ? week[0] : null, weekTo: week ? week[1] : null };
  return { ready: true, weekFrom: doc.weekFrom, weekTo: doc.weekTo, asOf: doc.asOf, ver: doc.ver, basis: doc.basis,
    sealedAt: doc.sealedAt, avg: doc.avg, rem: doc.rem, bal: doc.bal, used: doc.used, win: doc.win, fifo: doc.fifo };
}

// qUnitCost 给分公司 / 科室领导的出口：敏感的钱（均价、在库成本、区间采购额、FIFO 成本 / 毛利、额度已用、分批已用余额）只认封存周；
//   别的时点、区间只留吨、车数、行数（库存数量照常及时），钱给 null；本月利润（kpi）、看板块（board）不从这里出；库龄分档（hold）照给
//   live：unitCostCalc 现算的结果（已吸附）；doc：封存快照，没有＝待周结
function serve(live, doc, week) {
  const L = live || {}, sun = week ? week[1] : '', wk = week ? week[0] + '|' + week[1] : '';
  const out = { today: L.today, snap: L.snap, bal: L.bal || {}, avg: {}, rem: {}, win: {}, used: {},
    week: { ready: !!doc, state: doc ? '' : '待周结', weekFrom: week ? week[0] : null, weekTo: sun || null, asOf: doc ? doc.asOf : null, ver: doc ? doc.ver : null, basis: BASIS } };
  const noCost = function (m) { const o = {}; Object.keys(m || {}).forEach(function (k) { o[k] = Object.assign({}, m[k], { cost: null }); }); return o; };
  Object.keys(L.rem || {}).forEach(function (d) {
    if (d === 'all') { out.rem.all = noCost(L.rem.all); return; }
    out.rem[d] = (doc && d === sun) ? doc.rem : noCost(L.rem[d]);
  });
  Object.keys(L.avg || {}).forEach(function (d) { if (doc && d === sun) out.avg[d] = doc.avg; });
  Object.keys(L.win || {}).forEach(function (k) {
    out.win[k] = (doc && k === wk && doc.win) ? doc.win : Object.assign({}, L.win[k], { inAmt: null });
  });
  if (L.fifo) { out.fifo = {}; Object.keys(L.fifo).forEach(function (k) { if (doc && k === wk && doc.fifo) out.fifo[k] = doc.fifo; }); }
  if (doc && typeof doc.used === 'number') out.used.all = doc.used;
  // 封存周本身一律带上；前端正好要的是封存周日 / 封存周，吸附表指回这一份（不管吸附把它吸去了哪）
  if (doc) {
    out.rem[sun] = doc.rem; out.avg[sun] = doc.avg;
    if (doc.win) out.win[wk] = doc.win;
    if (doc.fifo) { out.fifo = out.fifo || {}; out.fifo[wk] = doc.fifo; }
    const sn = { dates: Object.assign({}, (L.snap && L.snap.dates) || {}), wins: Object.assign({}, (L.snap && L.snap.wins) || {}) };
    if (sn.dates[sun] !== undefined || Object.keys(L.rem || {}).indexOf(sun) >= 0) sn.dates[sun] = sun;
    if (sn.wins[wk] !== undefined) sn.wins[wk] = wk;
    out.snap = sn;
  }
  if (L.fb) out.fb = doc && doc.fb ? doc.fb : null;
  if (L.hold) out.hold = L.hold;
  return out;
}

// 2026-10-03 V1-3 甲②（审核 10dc971 核后返修 A）：qBoot 给分公司 / 科室领导的看板份（unitCost）、库存页份（unitCostInv）——冻结页只读这几处，形状、字段不变：
//   rem.all.<规格>.cost、used.all、board.buy / directAll / directOcc、kpi 各金额（含毛利率、待核吨）换成封存周快照；吨、行数、库龄分档照实时。
//   live：unitCostCalc(forBoard) 现算；doc：封存快照，没有＝待周结，钱一律 null（同 serve；冻结页 null 按 0 / 「—」画，额度块由 index.js 落「暂不可用」）
// 2026-10-10 x1010：补 gSale（计毛利收入）、pendSale（待核收入）——b19f818b 看板毛利统一 FIFO 时 periodKpi 新增，gross = gSale − cost；漏了它俩，分公司领导拿到的是实时值、与快照 gross 对不上
const KPI_MONEY = ['sale', 'cost', 'gross', 'gSale', 'pendSale', 'outSale', 'outCost', 'directSale', 'directCost', 'rate', 'noAvgW'];
function bootServe(live, doc) {
  // 审核 1635 K1：就绪＝有快照且带 board、kpi；老版本快照（返修 A 前封的，没这两块）按待周结走 fundDown，不拿它出全 null 的钱
  const L = live || {}, D = (doc && doc.board && doc.kpi) ? doc : null;
  // 快照里没有的规格（周日后才进的）钱给 0：周日那天该规格确实不在库，0 属实（审核 1635 仅记录）
  const remOf = function (m) {
    const o = {};
    // 2026-10-09 K 路 6（Codex 10-10 §一 分公司/科室领导隔离）：封存的钱不能拿实时吨去除——均价随快照带（sealAvg，快照里的移动加权均价，取到 10 元）；没封上＝null
    Object.keys(m || {}).forEach(function (k) { const s = D && D.rem ? D.rem[k] : null, a = D && D.avg ? D.avg[k] : undefined;
      o[k] = Object.assign({}, m[k], { cost: D ? ((s && typeof s.cost === 'number') ? s.cost : 0) : null, sealAvg: D ? (typeof a === 'number' && a > 0 ? a : null) : null }); });
    return o;
  };
  const used = D && typeof D.used === 'number' ? D.used : null;
  const uc = {};
  Object.keys(L).forEach(function (k) { if (k !== 'inv') uc[k] = L[k]; });
  uc.rem = Object.assign({}, L.rem || {}, { all: remOf(L.rem && L.rem.all) });
  uc.used = Object.assign({}, L.used || {}, { all: used });
  if (L.board) {
    const b = D && D.board;
    uc.board = Object.assign({}, L.board, { buy: b ? b.buy : null, directAll: b ? b.directAll : null, directOcc: b ? b.directOcc : null });
  }
  if (L.kpi) {
    const kk = D && D.kpi;
    uc.kpi = Object.assign({}, L.kpi);
    // 2026-10-11 终审 P1-X2：实时指标先进先出不可靠（ready:false，钱已是 null）→ 整块保持待核，不拿封存周的钱去顶
    if (L.kpi.ready !== false) KPI_MONEY.forEach(function (f) { uc.kpi[f] = (kk && kk[f] !== undefined) ? kk[f] : null; });
  }
  const inv = L.inv ? { rem: { all: remOf(L.inv.rem && L.inv.rem.all) }, used: { all: used } } : undefined;
  return { ready: !!D, unitCost: uc, unitCostInv: inv };
}

module.exports = { COLL, BASIS, lastFullWeek, snapId, shapeSnap, view, serve, bootServe, ymdOk };
