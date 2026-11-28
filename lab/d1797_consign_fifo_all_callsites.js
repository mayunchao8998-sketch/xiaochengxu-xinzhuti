// d1797 · 2026-10-15 审核裁定：寄存货（stockOwner 非空）不进任何 FIFO 调用点。
// 匿名样本（Codex 复现）：同规格 寄存入库 10 吨（每吨 1000）＋自营入库 10 吨（每吨 3000）＋自营出库 5 吨（售 17500）。
//   混池算：成本 5000、毛利 12500（错）；正确：成本 15000、毛利 2500，自营在库 5 吨、货值 15000。
// 每个出口：①混合单据喂进去，数字等于正确值；②反证：去掉该出口的过滤，数字变（判定会红）。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', U = '华东分公司';
const mk = (id, mode, date, w, x) => Object.assign({ _id: id, code: id, mode, wxStatus: (mode === 'out' ? 'done' : undefined),  date, voided: false, totalWeight: w, orgUnit: U, photos: [], payStatus: 'unpaid' }, x);
const CI = mk('CI', 'in', '2026-10-01', 10, { stockOwner: U, items: [{ spec: SPEC, weight: 10, pieces: 0, settled: true, costPrice: 1000, costAmount: 10000 }] });
const OI = mk('OI', 'in', '2026-10-02', 10, { items: [{ spec: SPEC, weight: 10, pieces: 0, settled: true, costPrice: 3000, costAmount: 30000 }] });
const OO = mk('OO', 'out', '2026-10-05', 5, { totalSale: 17500, items: [{ spec: SPEC, weight: 5, pieces: 0, settled: true, saleAmount: 17500, salePrice: 3500 }] });
const MIX = () => JSON.parse(JSON.stringify([CI, OI, OO]));
const A = '2026-10-01', B = '2026-10-31';
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;
// 反证替换：把「带过滤的原文」换成「不带」
const KPI_FILT = { from: "return o && String(o.stockOwner || '') === String(book || ''); }", to: 'return o; }' };
// 2026-11-11 问954：price.js 的过滤已内联进 live 的 filter 链末尾，锚点跟着改（反证仍是整条去掉 !o.stockOwner）
// 2026-11-20 问1201：寄存货不再整批排除（集采、本部与自营同算法）；price.js 里留的是「混账不传 book 只算自营」的隔离兜底，反证改为去掉这道兜底
const LIVE_FILT = { from: '    return (orders || []).filter(o => o && !o.stockOwner);\n  }', to: '    return orders || [];\n  }' };

(async () => {
  console.log('\n【d1797】寄存货不进任何 FIFO 调用点（正确：成本 15000、毛利 2500）');

  // 1 kpi.fifoPeriod ×4 份（api、ai、dailyExportMail、小程序）
  const gw = (rel, rep) => { const K = load(rel, rep ? { replace: [KPI_FILT] } : {}); const FP = K.fifoPeriod(MIX(), [], B); const f = K.fifoWin(FP.R, A, B); return { cogs: f.cogs, sale: f.okSale, ready: FP.ready }; };
  for (const rel of ['cloudfunctions/api/kpi.js', 'cloudfunctions/ai/kpi.js', 'cloudfunctions/dailyExportMail/kpi.js', 'miniprogram/utils/kpi.js']) {
    const g = gw(rel, false), r = gw(rel, true);
    ok(g.ready !== false && near(g.cogs, 15000) && near(g.sale - g.cogs, 2500), rel + ' fifoPeriod+fifoWin：成本 ' + g.cogs + '、毛利 ' + (g.sale - g.cogs));
    ok(near(r.cogs, 5000), '  反证（去掉过滤）：成本变成 ' + r.cogs + '（混池）→ 判定会红');
  }

  // 2 price.stockLayers／stockRemain ×7 份（含 aitrade 运行副本）
  for (const rel of ['miniprogram/utils/price.js', 'cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/settle/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/dailyExportMail/price.js', 'cloudfunctions/aitrade/runtime/price.js']) {
    const rem = (rp) => load(rel, rp ? { replace: [LIVE_FILT] } : {}).stockRemain(MIX(), [], B);
    const g = rem(false), r = rem(true);
    const gs = JSON.stringify(g), rs = JSON.stringify(r);
    const sum = x => Object.keys(x).reduce((a, k) => a + (x[k] && x[k].cost || 0), 0), w = x => Object.keys(x).reduce((a, k) => a + (x[k] && x[k].weight || 0), 0);
    ok(near(w(g), 5) && near(sum(g), 15000), rel + ' stockRemain：在库 ' + w(g) + ' 吨、货值 ' + sum(g));
    ok(gs !== rs && near(w(r), 15), '  反证：去掉过滤，在库变 ' + w(r) + ' 吨 → 判定会红');
  }

  // 3 周报 build
  // 2026-10-17 审核：周报 FIFO 入口多了坏单隔开 badSet（9612951e），撤修锚点跟着改
  const W = (rep) => load('cloudfunctions/api/weeklyreport.js', rep ? { replace: [{ from: 'inBk(o, bkOf(sources)) && !badSet.has(o) && o.date <=', to: 'o && !badSet.has(o) && o.date <=' }] } : {});
  const src = rows => ({ rows, complete: true, stable: true });
  const weekly = M => M.build({ today: '2026-10-09', asOfMs: Date.parse('2026-10-09T02:00:00Z'), period: { kind: 'custom', start: A, end: '2026-10-09' }, comparePeriod: ['2026-09-20', '2026-09-30'],
    sources: { orders: src(MIX()), prices: src([]), users: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 4800000 }]) } });
  { const w = weekly(W(false)), r = weekly(W(true));
    ok(w.ready && w.summary.cogsFen === 1500000 && w.summary.grossFen === 250000, '周报 build：成本 ' + (w.summary && w.summary.cogsFen) + ' 分、毛利 ' + (w.summary && w.summary.grossFen) + ' 分');
    ok(r.ready && r.summary.cogsFen === 500000, '  反证：去掉过滤，成本变 ' + (r.summary && r.summary.cogsFen) + ' 分 → 判定会红'); }

  // 4 导出收发存 sfcRows
  // 2026-11-02 问452：sfcRows 自营过滤收进 bookOwnOk(o, owner)（owner 空＝只算自营，照旧），反证同样整条去掉
  { const out = rep => load('cloudfunctions/export/index.js', rep ? { drop: ['bookOwnOk(o, owner) && '] } : {})._t.sfcRows(MIX(), [], A, B).rows || [];
    const tot = rs => rs.reduce((a, r) => a + (Number(r.outAmt) || 0), 0);
    const g = out(false), r = out(true);
    ok(near(tot(g), 15000), '导出收发存 sfcRows：出库金额合计 ' + tot(g));
    ok(near(tot(r), 5000), '  反证：去掉过滤，出库金额变 ' + tot(r) + ' → 判定会红'); }

  // 5 智能体 profit.actual／inventoryFacts
  { const P = rep => load('cloudfunctions/aitrade/profit.js', rep ? { replace: [{ from: 'FF.fifoBuild(S.orders.rows.filter(o => !(o && o.stockOwner)), (it, o)', to: 'FF.fifoBuild(S.orders.rows, (it, o)' }] } : {});
    const deps = () => ({ sources: { orders: { rows: MIX(), complete: true, stable: true }, prices: { rows: [], complete: true, stable: true } }, actor: { role: 'admin' } });
    const act = async M => M.actual({ scope: 'role:admin', asOf: B, businessRefs: ['OO'] }, deps());
    const g = await act(P(false)), r = await act(P(true));
    ok(g.ready && g.cogsFen === 1500000 && g.grossFen === 250000, '智能体 profit.actual：成本 ' + g.cogsFen + ' 分、毛利 ' + g.grossFen + ' 分（' + (g.code || '') + '）');
    ok(r.cogsFen === 500000, '  反证：去掉过滤，成本变 ' + r.cogsFen + ' → 判定会红');
    const F = rep => load('cloudfunctions/aitrade/profit.js', rep ? { replace: [{ from: 'FF.fifoBuild(orderSource.rows.filter(o => !(o && o.stockOwner)), () =>', to: 'FF.fifoBuild(orderSource.rows, () =>' }] } : {});
    const fa = JSON.stringify(F(false).inventoryFacts({ complete: true, stable: true, rows: MIX() }, B)), fo = JSON.stringify(F(false).inventoryFacts({ complete: true, stable: true, rows: [OI, OO].map(x => JSON.parse(JSON.stringify(x))) }, B)), fr = JSON.stringify(F(true).inventoryFacts({ complete: true, stable: true, rows: MIX() }, B));
    ok(fa === fo && fa.length > 2, '智能体 inventoryFacts：混合单据＝只有自营单据（' + fa.slice(0, 80) + '）');
    ok(fr !== fo, '  反证：去掉过滤，库龄事实变 → 判定会红'); }

  // 6 AI 按维度毛利 tools2.margin
  { // 2026-10-16 H03：margin 的先进先出池改为直接用 kpi.fifoPeriod 的 R，寄存剔除只剩 kpi 一处；反证改在 ai/kpi.js 去掉该过滤后再加载 tools2
    const KP = require('path').join(__dirname, '..', 'cloudfunctions/ai/kpi.js'), Mod = require('module'), js0 = Mod._extensions['.js'];
    const T = rep => { delete require.cache[KP]; const keep = js0;
      if (rep) { Mod._extensions['.js'] = function (mod, fn) { if (fn !== KP) return js0(mod, fn); const u = require('fs').readFileSync(fn, 'utf8'), f = "return o && String(o.stockOwner || '') === String(book || ''); });"; if (u.indexOf(f) < 0) throw new Error('撤修锚点不在 kpi.js'); mod._compile(u.split(f).join('return o; });'), fn); }; }
      try { const M = load('cloudfunctions/ai/tools2.js'); Mod._load(KP, module); return M; } finally { Mod._extensions['.js'] = keep; } };
    const env = { orders: async () => MIX(), prices: async () => [], ownOrders: async () => MIX(), asOf: () => '' };
    const me = { role: 'boss', name: '领导', bookAll: true };   // 2026-11-11 问954：问499 起 boss 无单位得空哨兵，公司领导要 bookAll／TOP_UNIT 才算全公司
    const ask = M => M.ANSWER.margin(me, { groupBy: 'spec', start: A, end: B }, B, env);
    const g = await ask(T(false)); const r = await ask(T(true)); delete require.cache[KP];   // 撤修版 kpi 用完即清，免得带进后面的段   // 顺序不可换：kpi 是按需加载的，先问完正常的再换成撤修的
    const pick = x => JSON.stringify(x.data || x.table);
    ok(JSON.stringify(g.table).indexOf('15000') >= 0 || /15000|1\.5/.test(g.text), 'AI margin：成本含 15000（' + String(g.text).slice(0, 60) + '）');
    ok(pick(g) !== pick(r), '  反证：去掉 tools2 过滤，输出变 → 判定会红（fifoPeriod 那一句另由 kpi 过滤兜住）'); }

  // 7 AI bizWindow（core.js 经 kpi.fifoPeriod）
  { const core = load('cloudfunctions/ai/core.js'); const Bz = core.bizWindow(MIX(), [], A, B, null, MIX());
    ok(near(Bz.outCost, 15000) && near(Bz.gross, 2500), 'AI bizWindow：出库成本 ' + Bz.outCost + '、毛利 ' + Bz.gross); }

  // 8 日报 buildBrief（api 与小程序两份）
  for (const rel of ['cloudfunctions/dailyExportMail/brief.js', 'miniprogram/utils/brief.js']) {
    const BR = load(rel).buildBrief(MIX(), [], { fundLimit: 2000000 }, '2026-10-05');
    ok(near(BR.out.cost, 15000) && near(BR.out.gross, 2500), rel + '：当日出库成本 ' + BR.out.cost + '、毛利 ' + BR.out.gross);
  }

  // 9 出库定价页 pages/profit buildStock
  { const { mkPage } = require('./mpload');
    const realRead = fs.readFileSync; let revert = false;
    fs.readFileSync = function (f, ...a) { let t = realRead.call(fs, f, ...a); if (revert && typeof t === 'string' && /pages[\\/]profit[\\/]index\.js$/.test(String(f))) { const k = '(orders || []).filter(function (o) { return o && !o.stockOwner; })'; if (t.indexOf(k) < 0) throw new Error('反证锚点找不到'); t = t.split(k).join('(orders || [])'); } return t; };
    const stockOf = () => mkPage('pages/profit/index.js', {}).buildStock(MIX(), []);
    const st = stockOf();
    const all = [].concat.apply([], st.map(g => g.batches));
    ok(st.length === 1 && near(st[0].bal, 5) && all.length === 1 && all[0].code === 'OI' && near(all[0].unitP, 3000), '出库定价页 buildStock：自营在库 ' + (st[0] && st[0].bal) + ' 吨，只有 OI 一层，层价 ' + (all[0] && all[0].unitP));
    revert = true; const st2 = stockOf(); revert = false; fs.readFileSync = realRead;
    ok(near(st2[0].bal, 15), '  反证：去掉页面过滤，在库变 ' + (st2[0] && st2[0].bal) + ' 吨 → 判定会红'); }

  // 10 镜像：kpi 4 份、price 6 份逐字一致，运行副本 SHA 以 build_aitrade_runtime --check 为准
  { const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
    const kp = ['miniprogram/utils/kpi.js', 'cloudfunctions/api/kpi.js', 'cloudfunctions/ai/kpi.js', 'cloudfunctions/dailyExportMail/kpi.js'].map(R);
    ok(new Set(kp).size === 1, 'kpi.js 四份逐字一致');
    const pp = ['miniprogram/utils/price.js', 'cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/settle/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/dailyExportMail/price.js'].map(R);
    ok(new Set(pp).size === 1, 'price.js 六份逐字一致');
    const rt = R('cloudfunctions/aitrade/runtime/price.js');
    ok(rt.slice(rt.indexOf('\n') + 1) === pp[0], 'aitrade 运行副本 price.js ＝ 正本（去掉生成头）'); }

  console.log(bad ? '\n❌ d1797 有 ' + bad + ' 处不对' : '\n✅ d1797 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
