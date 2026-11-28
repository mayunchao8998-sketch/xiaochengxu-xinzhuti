// 2026-10-16 G05 周报亏损风险排行 + G09 盈亏注意点：只从「封存的周报快照」里的 risk 事实算（api weeklyreport.riskFacts 封存），
// 读不到封存快照／快照没带 risk（旧快照、补封）就整块暂不可算，不回落实时数据。公司级专用（boss 全单位、admin）；调用方负责挡分公司／科室领导。
// 卖还是压测算复用 core.sellOrHold（G03 同一份纯算层，不另写第二套）；现价取封存日指导价（mark），只在本路径认作估算报价，页面标「估算，非成交报价」。
// 账本仍是先进先出；排序与建议只是提示，不是价格承诺，也不改任何账。
'use strict';
const core = require('./core.js');
const RMD = require('./remind_order.js');
const LD = require('./weeklive.js');   // 问094-6-24：实时快照也认
const PRICE = require('./price.js');
const { bjDayNo } = require('./bjday.js');

const RISK_VER = 'g05-1';
const SRC_NOTE = '周报封存快照（先进先出剩余层，账面成本层，不是实物批次）';
const AGE_LONG = 60, TONS_LONG = 30, WEEK_DAYS = 7;
const yuan = f => Math.round(f / 100);                       // 分 → 整元
const money = n => String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const sgn = n => (n < 0 ? '−' : '') + money(n);
const m2f = fen => (Math.abs(fen) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');   // 问1194：元 2 位加千分位
const sgn2f = fen => (fen < 0 ? '−' : '+') + m2f(fen);

// 资金成本费率：与 G00 保本价、审批详情同一个来源（price.js 的 HOLD_RATE，元/吨/天）；取不到不写死，压库利息整项暂不可算
function holdRateFen() {
  const v = PRICE.HOLD_RATE;
  return typeof v === 'number' && isFinite(v) && v > 0 ? Math.round(v * 100) : null;
}
function sealedRisk(doc) {
  if (!doc || typeof doc !== 'object') return { ok: false, reason: 'NO_SNAPSHOT' };
  if (!LD.snapOk(doc)) return { ok: false, reason: 'SNAPSHOT_INVALID' };
  const r = doc.risk;
  if (!r || r.ver !== RISK_VER) return { ok: false, reason: 'NO_RISK_IN_SNAPSHOT' };
  if (r.status !== 'ok') return { ok: false, reason: (r.reasons && r.reasons[0]) || 'RISK_UNAVAILABLE' };
  return { ok: true, risk: r };
}
function wAge(layers, endNo) {
  let m = 0, md = 0;
  layers.forEach(l => { if (Number.isFinite(l.dayNo)) { m += l.leftMilli; md += l.leftMilli * Math.max(0, endNo - l.dayNo); } });
  return m > 0 ? md / m : 0;
}
// doc ＝ 封存周报快照原文。返回 { status, reason?, asOfText, cutoff, revision, rows, skipped, items }
function fromSnapshot(doc) {
  const sr = sealedRisk(doc);
  if (!sr.ok) return { status: 'unavailable', reason: sr.reason, label: '暂不可算', rows: [], items: [] };
  const r = sr.risk, endNo = bjDayNo(r.cutoff), rateFen = holdRateFen();
  const rows = [], skipped = [];
  let interestFen = 0, interestSpecs = 0, longSpecs = 0, dropN = 0;
  (r.specs || []).forEach(sp => {
    const layers = (sp.layers || []).map((l, i) => ({ date: l.date, dayNo: l.dayNo, id: 'L' + (i + 1), leftMilli: l.leftMilli, leftFen: l.leftFen, est: !!l.est }));
    const remM = layers.reduce((a, l) => a + l.leftMilli, 0);
    // 压库利息：封存日剩余层 × 资金成本费率（G00 同源）× 本周在库天数（入库不足一周按实际天数），按剩余层估算；费率取不到不算
    let fen = 0;
    if (rateFen !== null) layers.forEach(l => { if (Number.isFinite(l.dayNo)) fen += Math.round(l.leftMilli * rateFen * Math.min(WEEK_DAYS, Math.max(0, endNo - l.dayNo)) / 1000); });
    if (fen > 0) { interestFen += fen; interestSpecs++; }
    const longM = layers.filter(l => Number.isFinite(l.dayNo) && endNo - l.dayNo > AGE_LONG).reduce((a, l) => a + l.leftMilli, 0);
    if (longM >= TONS_LONG * 1000) longSpecs++;
    if (Number(sp.pendingMilli) > 0) { skipped.push({ spec: sp.specKey, reason: 'PENDING' }); return; }
    if (!(sp.markFen > 0)) { skipped.push({ spec: sp.specKey, reason: 'NO_MARK' }); return; }
    if (layers.some(l => l.leftFen === null)) { skipped.push({ spec: sp.specKey, reason: 'NO_COST' }); return; }
    const costFen = layers.reduce((a, l) => a + l.leftFen, 0);
    const floatFen = Math.round(sp.markFen * remM / 1000) - costFen;     // 浮亏＝封存日指导价 × 剩余吨 − 剩余层成本（不含运费、利息）
    if (!(floatFen < 0)) return;
    dropN++;
    const mark = sp.markFen / 100, band = core.g04Band(wAge(layers, endNo));
    const pr = core.specPriority({ specs: [{ spec: sp.specKey, layers, claims: [], tons: 0, quote: mark, quoteSource: 'mark', feePerTon: 0 }], todayNo: endNo, unit: false, fifoReady: true, allowMark: true });
    const tons = pr.rows[0] ? pr.rows[0].tons : remM / 1000;
    // 挂牌区间：封存时随快照封进来的 G03 挂牌价统计；旧快照没有这个字段就没有区间（range 为 null，页面该格不出）
    const rg = sp.band && sp.band.low > 0 && sp.band.high > 0 ? { low: sp.band.low, high: sp.band.high } : null;
    const test = rateFen === null ? { status: 'unavailable', reasons: ['NO_RATE'], cases: [], range: rg, rangeLabel: '挂牌价统计，不是成交预测' }
      : core.sellOrHold({ tons, quote: mark, quoteSource: 'mark', allowMark: true, layers, claims: [], feePerTon: 0, fifoReady: true, todayNo: endNo, unit: false, spec: sp.specKey, range: rg, rateFen });
    delete test.sources;
    rows.push({ spec: sp.specKey, tons: remM / 1000, band, floatFen, floatYuan: yuan(floatFen), dailyFen: rateFen === null ? 0 : Math.round(remM * rateFen / 1000), mark, range: rg, testTons: tons, test });
  });
  rows.sort((a, b) => a.floatFen - b.floatFen || b.dailyFen - a.dailyFen || (a.spec < b.spec ? -1 : 1));
  rows.forEach((x, i) => { x.rank = i + 1; });
  const items = [];
  const lo = r.lossOrders || [];
  if (lo.length) {
    const sum = lo.reduce((a, x) => a + x.grossFen, 0);
    items.push({ code: 'lossOrders', title: '本周有亏损单', sub: '', cells: [{ k: '亏损单（张）', v: String(lo.length) }, { k: '合计（元）', v: sgn2f(sum), c: sum < 0 ? 'dn' : '' }], how: '到待确认页，知道亏照出或退回', source: '周报封存快照 · 本周出库先进先出毛利为负的单', n: lo.length, sumYuan: yuan(sum) });
  }
  if (rows.length) {
    items.push({ code: 'lossRisk', title: '有亏损风险规格', sub: rows[0].spec + ' 最重', cells: [{ k: '规格（个）', v: String(rows.length) }], how: '看卖还是压测算，定先处理哪个规格', source: SRC_NOTE + ' · 现价为封存日指导价估算，非成交报价', n: rows.length, spec: rows[0].spec, test: rows[0].test, testTons: rows[0].testTons });
    items.push({ code: 'priceDrop', title: '有跌价风险规格', sub: '在库成本高于现价', cells: [{ k: '规格（个）', v: String(dropN) }], how: '复核挂牌价，决定是否停止补进', source: SRC_NOTE + ' · 现价为封存日指导价估算', n: dropN });
  }
  if (rateFen === null && (r.specs || []).length) {
    items.push({ code: 'interest', title: '压库利息', sub: '暂不可算', how: '资金成本费率取不到，先查资金成本配置', source: '资金成本费率与保本价同一来源，当前读不到', n: 0, unavailable: true });
  } else if (interestSpecs) {
    items.push({ code: 'interest', title: '压库利息', sub: '', cells: [{ k: '规格（个）', v: String(interestSpecs) }, { k: '本周累计利息（元）', v: m2f(interestFen) }], how: longSpecs ? TONS_LONG + ' 吨以上库龄超 ' + AGE_LONG + ' 天的规格先卖' : '库龄最长的规格先卖', source: '周报封存快照 · 封存日剩余层 × 0.45 元/吨/天 × 本周在库天数（估算）', n: interestSpecs, yuan: yuan(interestFen) });
  }
  const cf = r.conflicts || [];
  if (cf.length) {
    const c = cf[0], bl = c.direction === 'book_loss_whole_gain';
    items.push({ code: 'conflict', title: '有两账打架的单', sub: '', cells: [{ k: '打架（单）', v: String(cf.length) }, { k: '账面（元）', v: sgn2f(c.bookFen), c: c.bookFen < 0 ? 'dn' : 'up' }, { k: '整规格（元）', v: sgn2f(c.wholeFen), c: c.wholeFen < 0 ? 'dn' : 'up' }],
      how: bl ? '按账面出账，向领导说明卖价在整体加权成本之上' : '按账面出账，说明便宜层先出、剩下的货成本更高', source: '周报封存快照 · 封存时待审／锁定的计划，先进先出对整规格加权成本', n: cf.length });
  }
  return { status: 'ok', label: '', asOfText: '数据截至 ' + (LD.isLive(doc) ? (typeof doc.asOfBJ === 'string' ? doc.asOfBJ : r.cutoff) : doc.period.current[1] + ' 24:00') + (LD.isLive(doc) ? '（实时，未封存）' : '（已封存）'), cutoff: r.cutoff, period: doc.period.current.slice(), revision: doc.revision, live: LD.isLive(doc),
    markBasis: r.markBasis, rows, skipped, items, conflictsStatus: r.conflictsStatus, spread: spreadOf(r.spread) };
}
// 2026-10-16 G12：封存的业务经理价差；旧快照没带 spread 就是 null（该节不出，不写 0）。名字只在这里给公司领导／运维
function spreadOf(sp) {
  if (!sp || sp.ver !== RMD.VER || !sp.top) return null;
  const top = RMD.g12Top(sp), strip = RMD.g12(sp);
  return { title: top.title, cells: top.cells, strip: strip ? { title: strip.title, cells: strip.cells, label: strip.label, act: strip.act } : null };
}
// 每日批量里的「亏损风险」摘要：只引封存周报快照，必带「数据截至」；暂不可算时只留状态，不带数
function digest(doc) {
  const r = fromSnapshot(doc);
  if (r.status !== 'ok') return { status: 'unavailable', reason: r.reason || '', label: r.label };
  const lines = r.items.map(i => i.title + (i.sub ? '：' + i.sub : '') + (i.cells && i.cells.length ? '：' + i.cells.map(x => x.k + ' ' + x.v).join('，') : ''));
  // 问1228-04-03：程序算出来的数（规格个数、压库利息等）一律进备料，判分器核稿时有处可对
  const nums = Array.from(new Set((lines.join(' ').replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(Number)));
  return { status: 'ok', asOfText: r.asOfText, cutoff: r.cutoff, period: r.period,
    rows: r.rows.slice(0, 3).map(x => ({ spec: x.spec, floatYuan: x.floatYuan, rank: x.rank })),
    lines, nums, source: SRC_NOTE };
}
module.exports = { digest, fromSnapshot, sealedRisk, RISK_VER };
