// d6522 问841②「比上周同期」只比过完的整天：周一不出比较块；周三只比周一周二对上周同两天；每条带「把实现改回去」的反证，必须报红
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const tmps = [];
process.on('exit', () => tmps.forEach(f => { try { fs.unlinkSync(f); } catch (e) {} }));
function mutate(rel, from, to) { const s = rd(rel); assert(s.includes(from), '反证锚点没找到：' + from); return s.split(from).join(to); }
function loadMut(rel, src) { const tmp = path.join(ROOT, path.dirname(rel), '_d6522_' + path.basename(rel)); fs.writeFileSync(tmp, src); tmps.push(tmp); delete require.cache[tmp]; return require(tmp); }
let n = 0;
const ok = (c, m) => { n++; assert(c, m); console.log('PASS', m); };
const red = (fn, m) => { n++; let t = false; try { fn(); } catch (e) { t = true; } assert(t, '反证应报红却通过：' + m); console.log('PASS 反证红：' + m); };

const src = rows => ({ complete: true, stable: true, rows });
const out = (id, date, w) => ({ _id: id, code: id, mode: 'out', wxStatus: 'done', date, orgUnit: '集采分公司', salesOpenid: 'fake-sales-a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: w, saleAmount: w * 3300 }] });
// 2026-09-28 是周一。进货 1000 吨 @3000；每吨毛利固定 300 元，吨数就是毛利的标尺
const docs = [
  { _id: 'in1', code: 'IN1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 1000, settled: true, costPrice: 3000, costAmount: 3000000 }] },
  out('a1', '2026-09-28', 10), out('a2', '2026-09-29', 20), out('a3', '2026-09-30', 40),   // 上周一、二、三
  out('b1', '2026-10-05', 1), out('b2', '2026-10-06', 2), out('b3', '2026-10-07', 4),       // 本周一、二、三（周三是「今天」）
  out('m1', '2026-10-01', 100), out('m2', '2026-10-02', 200)
];
const input = today => ({ sources: { orders: src(docs), prices: src([]), plans: src([]), users: src([{ _id: 'm', _openid: 'fake-sales-a', role: 'sales', status: 'active' }]),
  millstock: src([{ _id: 'CONFIG', fundBatches: [{ id: 'f', date: '2026-09-01', amount: 2000000 }] }]) }, today, asOfMs: Date.parse(today + 'T01:00:00Z') });
function pageView(psrc, say) {
  const c = { require: m => /weeklysay/.test(m) ? (say || require('../miniprogram/pages/report/weeklysay.js')) : (/reportjump/.test(m) ? { canJump: () => true } : { specShort: s => s }), Page() {} };
  vm.runInNewContext(psrc + '\nthis.render = view;', c, { filename: 'report.js' });
  return c.render;
}
const WR = 'cloudfunctions/api/weeklyreport.js', PG = 'miniprogram/pages/report/index.js', DT = 'miniprogram/pages/report/detail.js', SAY = 'miniprogram/pages/report/weeklysay.js';

function checks(Wm, psrc, say, detMod) {
  const pv = x => pageView(psrc, say)(x[0] || x, x[1]);
  const pvv = (r, o) => pageView(psrc, say)(r, o);
  // —— 周一（2026-10-05）：本周一个过完的整天都没有 → 整块比较不出
  const mon = Wm.build(Object.assign(input('2026-10-05'), { period: { kind: 'week' } }));
  ok(mon.ready && mon.summary.quantityMilli === 1000, '周一：本期合计含义不动（含今天 1 吨）');
  ok(mon.period.cmpCur === null && mon.period.cmpPrev === null, '周一：服务端标明没有可比的整天');
  ok(mon.comparison === null && mon.factors === null && mon.comparisonSpecs === null && mon.comparisonManagers === null, '周一：比较、三因素、比较规格、比较经理全不给');
  const vm1 = pvv(mon, { fundOk: true });
  ok(vm1.cards.every(c => c.cmp === '' && c.cmpL === '' && c.cmpV === ''), '周一：四宫格没有比较行，也没有说明字');
  ok(vm1.factors === null && vm1.noSplit === '' && vm1.chg === null && vm1.con === null && vm1.alerts.every(a => !/同期/.test(a)), '周一：三因素、变了什么、结论句都不出，也没有「暂不拆分」说明');
  ok(vm1.cw === '' && vm1.managers.every(m => m.cmp === ''), '周一：谁卖的表头和比较列为空');
  ok(vm1.inv.every(x => !x.cmp), '周一：库存比较行也不出');
  ok(vm1.stamps.cmpStd === undefined, '周一：顶部「较上周」胶囊也不出（问856：无用的开关不留）');
  // —— 周三（2026-10-07）：本周一、二 对 上周一、二；周三（今天）和上周三都不进比较
  const wed = Wm.build(Object.assign(input('2026-10-07'), { period: { kind: 'week' } }));
  ok(pvv(wed, { fundOk: true }).stamps.cmpStd === undefined, '周三：比较块在，页顶不再有「较上周」胶囊（问976）');
  ok(wed.summary.quantityMilli === 7000, '周三：本期合计仍含今天（1＋2＋4＝7 吨）');
  ok(wed.period.cmpCur.join('|') === '2026-10-05|2026-10-06' && wed.period.cmpPrev.join('|') === '2026-09-28|2026-09-29', '周三：比较窗口＝本周一二 对 上周一二');
  ok(wed.comparisonCurrent.quantityMilli === 3000, '周三：比较用的本期只含周一周二（1＋2＝3 吨），不含今天 4 吨');
  ok(wed.comparison.quantityMilli === 30000, '周三：比较期只含上周一二（10＋20＝30 吨），不含上周三 40 吨');
  ok(wed.comparisonCurrent.grossFen === 3 * 300 * 100, '周三：比较用本期毛利 3 吨×300 元');
  const vw = pvv(wed, { fundOk: true });
  const tons = vw.cards.filter(c => c.key === 'tons')[0];
  ok(tons.val === '7.000' && /^比上周同期 −27\.000$/.test(tons.cmp), '周三：出库吨显示本期 7.000，差额＝3−30＝−27.000 吨');
  const gross = vw.cards.filter(c => c.key === 'gross')[0];
  ok(/−8,100\.00$/.test(gross.cmp), '周三：毛利差额＝(3−30)×300＝−8,100.00 元');
  ok(vw.chg.cells[0].v === '−8,100.00' && vw.factors && /−8,100\.00/.test(vw.factors.sum), '周三：「变了什么」「为什么变」同一差额');
  ok(vw.con && /少 0\.810 万元/.test(vw.con.text), '周三：结论句差额 0.810 万元（8,100 元）');
  // 详情半屏的差额同口径
  const det = (detMod || require('../' + DT)).build(wed, vw, 'tons', null);
  ok(det && det.seg1.map(c => c.k).join('|') === '本期（吨）|比较期（吨）|差额（吨）', '周三：详情半屏格子不新增（仅本期、比较期、差额）');
  ok(det && det.seg1.some(c => /差额/.test(c.k) && /27\.000/.test(c.v)), '周三：详情半屏差额按不含今天的口径算');
  // —— 本月（2026-10-03，周六）：10-01、10-02 对 9-01、9-02
  const mo = Wm.build(Object.assign(input('2026-10-03'), { period: { kind: 'month' } }));
  ok(mo.period.cmpCur.join('|') === '2026-10-01|2026-10-02' && mo.period.cmpPrev.join('|') === '2026-09-01|2026-09-02', '本月：10-01～10-02 对上月同样两天');
  ok(mo.comparisonCurrent.quantityMilli === 300000, '本月：比较用本期＝10-01、10-02 共 300 吨（不含今天）');
  // —— 月初 1 号：整块比较不出
  const d1 = Wm.build(Object.assign(input('2026-10-01'), { period: { kind: 'month' } }));
  ok(d1.period.cmpCur === null && d1.comparison === null, '月初 1 号：本月没有过完的整天，不出比较块');
  ok(pvv(d1, { fundOk: true }).stamps.cmpStd === undefined, '月初 1 号：顶部「较上月」胶囊也不出（问856）');
  // —— 已过完的期不缩：上周、上月、止日早于今天的自选
  const lw = Wm.periods({ kind: 'lastWeek' }, '2026-10-07');
  ok(lw.cmpCur.join('|') === lw.current.join('|') && lw.cmpPrev.join('|') === lw.compare.join('|'), '上周：两边都不缩');
  const lm = Wm.periods({ kind: 'lastMonth' }, '2026-10-07');
  ok(lm.cmpCur.join('|') === lm.current.join('|') && lm.cmpPrev.join('|') === lm.compare.join('|'), '上月：两边都不缩（30 天对 31 天照旧）');
  const cu = Wm.periods({ kind: 'custom', start: '2026-10-01', end: '2026-10-07' }, '2026-10-07');
  ok(cu.cmpCur.join('|') === '2026-10-01|2026-10-06' && cu.cmpPrev.join('|') === '2026-09-24|2026-09-29', '止于今天的自选：同样去掉今天、比较期同天数');
  const cu2 = Wm.periods({ kind: 'custom', start: '2026-10-01', end: '2026-10-05' }, '2026-10-07');
  ok(cu2.cmpCur.join('|') === cu2.current.join('|'), '止日早于今天的自选不缩');
  // 单位领导走 projectUnit：周一也要不出
  const un = Wm.build(Object.assign(input('2026-10-05'), { period: { kind: 'week' }, inScope: o => o.orgUnit === '电商分公司', scopeKey: 'unit:电商分公司' }));
  ok(un.comparison === null && un.period.cmpCur === null, '按单位算：周一同样没有比较');
}
checks(require('../' + WR), rd(PG));

// —— 反证：把实现改回「整周比整周／含今天」，必须有断言报红
red(() => checks(loadMut(WR, mutate(WR, 'if (end > yest) {', 'if (false) {')), rd(PG)), '服务端改回含今天不缩窗口');
red(() => checks(require('../' + WR), mutate(PG, "const Sd = ok ? (r.comparisonCurrent || r.summary) : null;", "const Sd = ok ? r.summary : null;")), '页面差额改回用含今天的本期');
red(() => checks(require('../' + WR), mutate(PG, "if (cmpEmpty) return { t: '', c: '' };", '')), '页面周一仍写说明字');
red(() => checks(require('../' + WR), mutate(PG, "      cmpOdd: !!(period", "      cmpStd: '较上周', cmpOdd: !!(period")), '页面周一仍出「较上周」胶囊');
red(() => checks(require('../' + WR), rd(PG), loadMut(SAY, mutate(SAY, 'const S = r.comparisonCurrent || r.summary, C = r.comparison;', 'const S = r.summary, C = r.comparison;'))), '结论句差额改回含今天');
red(() => checks(require('../' + WR), rd(PG), null, loadMut(DT, mutate(DT, 'Sd = r.comparisonCurrent || S,', 'Sd = S,'))), '详情半屏差额改回含今天');
red(() => checks(require('../' + WR), rd(PG), null, loadMut(DT, mutate(DT, "if (C) out.seg1.push({ k: '比较期（吨）'", "if (C) out.seg1.push({ k: '至昨天（吨）', v: '0' }, { k: '比较期（吨）'"))), '详情半屏多出新格子');
console.log('d6522 通过 ' + n + ' 条');
