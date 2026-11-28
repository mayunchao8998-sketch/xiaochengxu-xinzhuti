// d1570 · 盈亏消费面逐个对账：看板 periodKpi、AI bizWindow、日报 buildBrief、周报 build、批次测算 batchLots、FIFO 引擎同一份单据同一个毛利
// 依据：用户 10-09「看板毛利统一 FIFO」（库存均价原仍移动加权，2026-10-11 起也改先进先出）；工程闸结论第 14 行；docs/上线-20261010/盈亏消费面清单.md
// 夹具：涨价期（25 吨@3000，再进 15 吨@3200；出 10 吨、再出 20 吨）——FIFO 毛利 7000，移动加权毛利 6000，两口径必然分开。
// 变异：MUT=kpi|core|brief|weekly 把对应消费面的出库成本换成移动加权，本演练必须变红（末尾自 spawn 逐个核）。
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const _rd = fs.readFileSync;
const mut = process.env.MUT || '';

// 自带的移动加权出库成本（仅变异用）：按规格键走账，入库加金额，出库按当时均价结转
global.__AVGCOST = function (orders, a, b) {
  const pool = {}; let cost = 0;
  orders.filter(o => o && !o.voided && o.mode !== 'direct')
    .sort((x, y) => String(x.date).localeCompare(String(y.date)))
    .forEach(o => (o.items || []).forEach(it => {
      const k = it.spec, g = pool[k] || (pool[k] = { w: 0, amt: 0 }), w = Number(it.weight || 0);
      if (o.mode === 'in') { g.w += w; g.amt += Number(it.costAmount || 0); }
      else { const c = g.w > 0 ? g.amt / g.w * w : 0; g.w -= w; g.amt -= c; if (o.date >= a && o.date <= b) cost += c; }
    }));
  return cost;
};
const MUTS = {
  kpi: [/miniprogram[\\/]utils[\\/]kpi\.js$/, 'const outCost = f.cogs, noAvgW = f.pendW, pendSale = f.pendSale;', 'const outCost = global.__AVGCOST(live, a, b), noAvgW = f.pendW, pendSale = f.pendSale;'],
  core: [/cloudfunctions[\\/]ai[\\/]core\.js$/, 'r.outCost = f.cogs;', 'r.outCost = global.__AVGCOST(live, a, b);'],
  brief: [/miniprogram[\\/]utils[\\/]brief\.js$/, 'const outCost = fd.cogs, noCostSpecs', 'const outCost = global.__AVGCOST(all, D, D), noCostSpecs'],
  weekly: [/cloudfunctions[\\/]api[\\/]weeklyreport\.js$/, 'function append(m, x) {', 'function append(m, x) { x = Object.assign({}, x, { okCogsFen: Math.round(x.okMilli * 310) });']
};
if (mut) {
  const M = MUTS[mut]; if (!M) throw new Error('未知变异 ' + mut);
  fs.readFileSync = function (f) {
    const t = _rd.apply(fs, arguments);
    if (!M[0].test(String(f))) return t;
    const x = String(t); if (x.indexOf(M[1]) < 0) throw new Error('变异钩子找不到原文：' + mut);
    return x.replace(M[1], M[2]);
  };
}

let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;

const docs = [
  { _id: 'i1', code: 'IN-A', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 25, settled: true, costPrice: 3000, costAmount: 75000 }] },
  { _id: 'i2', code: 'IN-B', mode: 'in', date: '2026-09-21', items: [{ spec: 'Φ16×9000', weight: 15, settled: true, costPrice: 3200, costAmount: 48000 }] },
  { _id: 'o1', code: 'OUT-A', mode: 'out', wbConfirmed: true, date: '2026-09-20', orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: 10, saleAmount: 33000 }] },
  { _id: 'o2', code: 'OUT-B', mode: 'out', wbConfirmed: true, date: '2026-09-28', orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: 20, saleAmount: 68000 }] }
];
const FIFO_COST = 61000, AVG_COST = 62000;   // 9-28 那 20 吨：15@3000＋5@3200＝61000；移动加权均价 3100×20＝62000

console.log('\n【d1570】盈亏消费面逐个对账（MUT=' + (mut || '无') + '）');

console.log('① 镜像：kpi / brief 各份与小程序正本一字不差');
['kpi', 'brief'].forEach(nm => {
  const t0 = _rd.call(fs, path.join(ROOT, 'miniprogram/utils', nm + '.js'), 'utf8');
  ['ai', 'api', 'dailyExportMail'].forEach(cf => {
    const f = path.join(ROOT, 'cloudfunctions', cf, nm + '.js');
    if (fs.existsSync(f)) ok(_rd.call(fs, f, 'utf8') === t0 || mut !== '', cf + '/' + nm + '.js 与 miniprogram/utils/' + nm + '.js 一致');
  });
});

console.log('② 引擎基准');
const FF = require(path.join(ROOT, 'shared/fifo.js'));
const PR = require(path.join(ROOT, 'miniprogram/utils/price.js'));
const R = FF.fifoBuild(docs, (it, o) => PR.lineCost(it, o.date, []));
const S = FF.fifoSum(R, X => X.date >= '2026-09-28' && X.date <= '2026-09-28');
ok(S.cogsFen === FIFO_COST * 100 && S.saleFen === 6800000, 'fifoSum 9-28：成本 ' + S.cogsFen / 100 + '、收入 ' + S.saleFen / 100 + '（手算 61000 / 68000）');

console.log('③ 看板 periodKpi（miniprogram/utils/kpi.js）');
const K = require(path.join(ROOT, 'miniprogram/utils/kpi.js')).periodKpi(docs, [], '2026-09-28', '2026-09-28');
ok(near(K.outCost, FIFO_COST) && near(K.gross, 7000), '出库成本 ' + K.outCost + '、毛利 ' + K.gross + '（FIFO 61000 / 7000，加权会是 ' + AVG_COST + ' / 6000）');

console.log('④ AI bizWindow（cloudfunctions/ai/core.js）');
const core = require(path.join(ROOT, 'cloudfunctions/ai/core.js'));
const B = core.bizWindow(docs, [], '2026-09-28', '2026-09-28', null, docs);
ok(near(B.outCost, FIFO_COST) && near(B.gross, 7000), '出库成本 ' + B.outCost + '、毛利 ' + B.gross);

console.log('⑤ 日报 buildBrief（当日与累计）');
const BR = require(path.join(ROOT, 'miniprogram/utils/brief.js')).buildBrief(docs, [], { fundLimit: 2000000 }, '2026-09-28');
ok(near(BR.out.cost, FIFO_COST) && near(BR.out.gross, 7000), '当日出库成本 ' + BR.out.cost + '、毛利 ' + BR.out.gross);
ok(near(BR.cum.gross, 10000), '累计毛利 ' + BR.cum.gross + '（3000＋7000）');

console.log('⑥ 周报 build（cloudfunctions/api/weeklyreport.js）');
const W = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js'));
const src = rows => ({ complete: true, stable: true, rows });
const WR = W.build({ sources: { orders: src(docs), prices: src([]), plans: src([]), users: src([{ _id: 'manager-a', _openid: 'fake-sales-a', role: 'sales', status: 'active' }]),
  millstock: src([{ _id: 'CONFIG', fundBatches: [{ id: 'fund-test', date: '2026-09-01', amount: 200000 }] }]) }, today: '2026-10-03', asOfMs: Date.parse('2026-10-03T01:00:00Z'),
  period: { kind: 'custom', start: '2026-09-28', end: '2026-09-28' } });
ok(WR.ready && WR.summary.cogsFen === FIFO_COST * 100 && WR.summary.grossFen === 700000, '周报出库成本 ' + (WR.summary && WR.summary.cogsFen) + ' 分、毛利 ' + (WR.summary && WR.summary.grossFen) + ' 分');

console.log('⑦ 批次测算 batchLots（经营报告批次、AI 批次毛利）合计与引擎累计同数');
const BL = PR.batchLots(docs, [], { start: '0000-00-00', end: '2026-09-28', today: '2026-10-03' });
const lotsGross = BL.specs.reduce((a, sp) => a + sp.lots.reduce((b, L) => b + (Number(L.gpSum) || 0), 0), 0);
ok(near(lotsGross, 10000), '各批测算毛利合计 ' + lotsGross + '（= 累计 10000）');

console.log('⑧ 其余消费面静态：都从 FIFO 引擎取成本（改回均价会缺这些调用）');
const TOK = {
  'cloudfunctions/api/index.js': ['KPI.fifoPeriod', 'KPI.fifoWin', 'KPI.monthKpi'],   // 2026-10-11 审核（终审修复后判据对齐）：P1-3 后单位窗口经 KPI.fifoPeriod 取引擎，不再直接调 FIFO.fifoBuild
  'cloudfunctions/api/kpi.js': ['FIFO.fifoBuild'],
  'cloudfunctions/ai/tools2.js': ["require('./kpi.js').fifoPeriod"],   // 2026-10-16 H03 起 tools2 经 kpi.fifoPeriod 取引擎（kpi.js 内是 FIFO.fifoBuild，上一行 api/kpi.js 已核）
  'cloudfunctions/aitrade/profit.js': ['FF.fifoBuild', 'FF.fifoSum', 'FF.fifoShadow'],
  'cloudfunctions/export/index.js': ["FIFO.fifoBuild"],
  'miniprogram/pages/profit/index.js': ['FIFO.fifoBuild', 'FIFO.fifoShadow'],
  'miniprogram/pages/stock/index.js': ['monthKpi'],
  'miniprogram/pages/report/index.js': ['grossFen']
};
Object.keys(TOK).forEach(f => {
  const t = _rd.call(fs, path.join(ROOT, f), 'utf8');
  TOK[f].forEach(k => ok(t.indexOf(k) >= 0, f + ' 含 ' + k));
});

console.log(bad ? '\n❌ d1570 失败 ' + bad + '/' + n : '\n✅ d1570 全过 ' + n + '/' + n);
if (!mut) {
  const { spawnSync } = require('child_process');
  let allRed = true;
  Object.keys(MUTS).forEach(m => {
    const r = spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8' });
    const red = r.status !== 0 && /失败/.test(r.stdout || '');
    console.log('  变异 ' + m + '：' + (red ? '❌ 红（符合预期）' : '✅ 仍绿（变异没被抓住）'));
    if (!red) allRed = false;
  });
  ok(allRed, '四个消费面换成移动加权成本，演练都变红');
  process.exitCode = bad ? 1 : 0;
} else process.exitCode = bad ? 1 : 0;
