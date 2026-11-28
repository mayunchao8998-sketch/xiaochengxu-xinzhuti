// d2199 N16 数的范围与不编：分公司领导拿不到明细行与规格货值；非岗位不能调；没数据的格不显示；老封存无明细照旧
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const W = require('../cloudfunctions/api/weeklyreport');
const snapDoc = (extra) => Object.assign({ ready: true, complete: true, scopeKey: 'unit:建投物贸用户', snapshotStatus: 'sealed', revision: 1, calculationVersion: W.VERSION,
  period: { kind: 'lastWeek', current: ['2026-09-21', '2026-09-27'], compare: ['2026-09-14', '2026-09-20'] },
  summary: { quantityMilli: 10000, pendingMilli: 0, saleFen: 3322222, cogsFen: 3012345, fundingFen: 12345, grossFen: 309877 },
  specs: [{ specKey: 'Φ16×9000', quantityMilli: 10000, saleFen: 3322222, cogsFen: 3012345, fundingFen: 12345 }],
  inventory: { quantityMilli: 10000, bookValueFen: 3123456, fundUsedFen: 5123456, fundLimitFen: 20000000, specs: [{ specKey: 'Φ16×9000', quantityMilli: 10000, valueFen: 3123456 }] },
  blocks: [], managers: [],
  bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 5000, ref: { ids: ['SECRETID'], total: 1 }, rows: [{ id: 'SECRETID', code: 'RK-SECRET', priceFenPerTon: 382000 }] }] }, extra || {});
(async () => {
  // 2026-10-17 审核：9612951e W3 封存周的卡点改读现在的数据——传了 loadSources 却读不全时，ESTIMATE_NOT_SETTLED 等三条整条去掉并标 LIVE_STUCK_UNAVAILABLE；
  // 投影白名单这几条用不传 loadSources 的老路径（保持封存原样）来钉，读不全的路径另钉不留旧卡点
  const deps = { today: '2026-10-03', readSnapshot: async () => snapDoc() };
  const dLive = { today: '2026-10-03', readSnapshot: async () => snapDoc(), loadSources: async () => { throw Error('no'); } };
  const uL = await W.serve({ role: 'boss', status: 'active', orgUnit: '建投物贸用户' }, {}, dLive);
  ok('W3 现读失败：封存的暂估卡点去掉、标 LIVE_STUCK_UNAVAILABLE，不留明细', uL.ready && !uL.bottlenecks.some(b => b.code === 'ESTIMATE_NOT_SETTLED') && uL.missing.indexOf('LIVE_STUCK_UNAVAILABLE') >= 0 && !/SECRETID|RK-SECRET|382000/.test(JSON.stringify(uL)));
  const u = await W.serve({ role: 'boss', status: 'active', orgUnit: '建投物贸用户' }, {}, deps);
  const js = JSON.stringify(u);
  ok('分公司领导：回包里没有明细行、单号、规格货值', u.ready && !/SECRETID|RK-SECRET|382000|priceFenPerTon|"rows"/.test(js) && !(u.inventory && u.inventory.specs));
  ok('分公司领导：瓶颈只有 code／吨／数', u.bottlenecks.length > 0 && (JSON.stringify(Object.keys(u.bottlenecks[0]).sort()) === JSON.stringify(['code', 'count', 'hours', 'quantityMilli'].sort()) || Object.keys(u.bottlenecks[0]).every(k => ['code', 'quantityMilli', 'estInStockMilli', 'count', 'hours'].includes(k))));
  for (const role of ['sales', 'purchase', 'keeper', 'guest', 'wenxi']) {
    const r = await W.serve({ role, status: 'active', orgUnit: '建投物贸用户' }, {}, deps);
    ok('岗位 ' + role + ' 调不了', r.code === 'NO_PERMISSION');
  }
  // 2026-10-24 问094-6-26：estInStockMilli 是按单位过滤后的合计吨——整数，等于本单位范围算出的值，不等于公司级的值（d3652 的数据：电商 0、华东 10.000、公司级 10.000 吨里电商那份不同）
  { const FX = require('./q094_est_fixture.js'), dd = FX.deps();
    const adm = FX.estOf(await W.serve(FX.ADM, { period: { kind: 'week' } }, dd)), bE = FX.estOf(await W.serve(FX.E, { period: { kind: 'week' } }, dd)), bH = FX.estOf(await W.serve(FX.H, { period: { kind: 'week' } }, dd));
// 问1081-37 后续：以下期望都是夹具原始单据手工推出的数（自营账暂估吨 8.000、暂估层剩余 10.000、建投物贸用户剩余 0；推演过程见 d3652 头部注释），夹具新增的集采寄存账两张单不进自营账，所以这些数不变
    ok('分公司领导：estInStockMilli 是整数', Number.isSafeInteger(bE.estInStockMilli) && Number.isSafeInteger(bH.estInStockMilli));
    ok('电商领导：estInStockMilli 等于本单位范围算出的 0，不等于公司级的 10000（实得 ' + bE.estInStockMilli + '／公司级 ' + adm.estInStockMilli + '）', bE.estInStockMilli === 0 && adm.estInStockMilli === 10000 && bE.estInStockMilli !== adm.estInStockMilli);
    // 问1081-34/问1085：单位只剩集采、本部、贸易三家，贸易分公司是全看单位（同公司级），原「华东」本单位 10000／暂估吨 0 的样本已无非寄存的第二个单位可承接；改钉现行口径：贸易领导的暂估吨、剩余在库都等于公司级
    ok('贸易分公司领导（全看单位）：estInStockMilli 10000、暂估吨 8000，都同公司级（不被单位筛选压成本单位数）', bH.estInStockMilli === 10000 && bH.quantityMilli === 8000 && bH.estInStockMilli === adm.estInStockMilli && bH.quantityMilli === adm.quantityMilli);
    ok('分公司领导回包不带暂估明细行', !/"rows"/.test(JSON.stringify([bE]))); }
  // 前端：缺格不显示，不用别的数顶
  const js2 = rd('miniprogram/pages/report/index.js');
  ok('暂估价缺＝空格，不用指导价顶', /num\(x\.priceFenPerTon\) \? grp\(String\(roundYuanFen\(x\.priceFenPerTon\)\)\) : ''/.test(js2));
  ok('结算金额缺＝空格（万元三位，10-17 统一）', /num\(x\.saleFen\) \? wanOf\(x\.saleFen, 3\) \+ ' 万' : ''/.test(js2));
  { const DTm = require('../miniprogram/pages/report/detail.js'), dj = rd('miniprogram/pages/report/detail.js');
    const base = { ready: true, summary: {}, detail: {}, inventory: { quantityMilli: 1000, bookValueFen: 5000000, specs: [{ specKey: 'A', quantityMilli: 1000, valueFen: 5000000 }] } };
    const w = DTm.build(Object.assign({ inventoryComparison: { bookValueFen: 100000 } }, base), { cw: '比上周同期' }, 'val'), wo = DTm.build(base, { cw: '比上周同期' }, 'val');
    ok('比上周／比上月缺＝不出格（问094-8-08 并入统一半屏：有比较期才多一格，标签取 v.cw；缺时只有两格）', w.seg1.length === 3 && w.seg1[2].k === '比上周同期' && wo.seg1.length === 2 && /if \(ic && num\(ic\.bookValueFen\)\) out\.seg1\.push/.test(dj)); }
  // 2026-10-25 审核：问108-18（ba324e88）已授权看板新增未结算四格，基线由 0cc6a9bd 换到 ba324e88；仍要求本批 n16 不在其上再新加，判定不放宽
  // 2026-10-17 审核：0cc6a9bd 之后看板有已定改动（K1/K2、提速、删车流块等），零差异基线过时；改钉 N16 不做的那件——看板不出「未结算」
  const cnt = t => (String(t).match(/未结算/g) || []).length, base = f => require('child_process').execSync('git show ba324e88:miniprogram/pages/stock/' + f, { cwd: root }).toString();
  ok('看板「未结算」（冻结屏）本批没做：stock 页「未结算」处数与 ba324e88 相同（问108-18 已授权的四格在 ba324e88 内，本批 n16 没在看板新加）', ['index.wxml', 'index.js'].every(f => cnt(rd('miniprogram/pages/stock/' + f)) === cnt(base(f))));
  // 反证：若白名单放开 rows，分公司领导会拿到 → 本检查会失败
  const src = rd('cloudfunctions/api/weeklyreport.js');
  ok('反证：projectUnit 把 rows 放进白名单 → 泄漏（本检查应能抓到）', /bottlenecks: \(doc\.bottlenecks \|\| \[\]\)\.map\(b => \(\{ code: b\.code, quantityMilli: b\.quantityMilli, count: b\.count, hours: b\.hours \}\)\)/.test(src) && !/b\.rows/.test(src.slice(src.indexOf('function projectUnit'), src.indexOf('function sealedOk'))));
  console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
  process.exit(bad ? 1 : 0);
})();
