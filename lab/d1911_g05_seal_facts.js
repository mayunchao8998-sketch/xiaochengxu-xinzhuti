// d1911 · 2026-10-16 G05/G09 封存事实（api/weeklyreport.riskFacts）
// 1 封存快照 risk.status ok，三个规格有剩余层，Φ20 三层剩余吨 40/25/60；2 本周亏损单只有 O1（亏 500 元＝−50000 分）；
// 3 两账对照：P1 账面赚、整规格亏（book_gain_whole_loss）；4 周报接口 serve 的输出里没有 risk（成本层不进周报接口）；
// 5 分公司领导快照（inScope）没有 risk；6 补封（backfillScrub）risk 标不可算。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const F = require('./g56_fixture');
const { load } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
async function suite(WR, tag) {
  const d = F.sealed(null, WR), r = d.risk;
  ok(r && r.ver === 'g05-1' && r.status === 'ok' && r.cutoff === '2026-10-11', '1 封存快照带 risk（ok，截至 10-11）（实得 ' + (r && [r.ver, r.status, r.cutoff]) + '）');
  const s20 = (r ? r.specs : []).filter(x => x.specKey === F.P20)[0];
  ok(s20 && s20.layers.map(l => l.leftMilli).join() === '40000,25000,60000' && s20.markFen === 91000, '2 Φ20 三层剩余吨 40/25/60、封存日指导价 910（实得 ' + (s20 && s20.layers.map(l => l.leftMilli) + ' / ' + s20.markFen) + '）');
  ok(r.lossOrders.length === 1 && r.lossOrders[0].code === 'O1' && r.lossOrders[0].grossFen === -50000, '3 本周亏损单只有 O1，−50000 分（实得 ' + JSON.stringify(r.lossOrders) + '）');
  ok(r.conflictsStatus === 'ok' && r.conflicts.length === 1 && r.conflicts[0].direction === 'book_gain_whole_loss' && r.conflicts[0].bookFen > 0 && r.conflicts[0].wholeFen < 0, '4 两账对照：P1 账面赚、整规格亏（实得 ' + JSON.stringify(r.conflicts) + '）');
  const mkSrc = rows => ({ complete: true, stable: true, rows });
  const deps = (doc, t) => ({ today: t || '2026-10-12', asOfMs: Date.parse((t || '2026-10-12') + 'T02:00:00Z'), readSnapshot: async () => doc, loadSources: async () => ({ orders: mkSrc(F.orders()), prices: mkSrc(F.prices()), plans: mkSrc(F.plans()), users: mkSrc([]), millstock: mkSrc([{ _id: 'CONFIG', fundBatches: [] }]) }) });
  const sv = await WR.serve({ role: 'boss', status: 'active', orgUnit: '公司领导' }, { period: { kind: 'lastWeek' } }, deps(d)).catch(e => ({ err: String(e.message) }));
  // 2026-10-24 d1911：问088 L435 预览通过——库存货值「怎么算」要逐层剩余吨数，leftMilli 只在库存层 fifoLayers 一处放行；risk、markFen（指导价）仍一律不许出现
  const svJ = sv ? JSON.stringify(sv) : '', outLayers = sv ? JSON.stringify(sv, (k, v) => k === 'fifoLayers' ? undefined : v) : '';   // 不论 fifoLayers 嵌在哪一层，只摘掉这一个键
  ok(sv && !svJ.includes('"risk"') && !/leftMilli|markFen/.test(outLayers) && !/markFen/.test(svJ), '5 周报接口封存路径输出里没有 risk、没有指导价，层剩余吨数只在 fifoLayers 里（实得 ' + Object.keys(sv || {}).slice(0, 6) + '…）');
  const sv2 = await WR.serve({ role: 'boss', status: 'active', orgUnit: '公司领导' }, { period: { kind: 'week' } }, deps(null, '2026-10-15')).catch(e => ({ err: String(e.message) }));
  ok(sv2 && sv2.ready && !JSON.stringify(sv2).includes('"risk"'), '5b 周报接口实时路径输出里也没有 risk（且确实走了实时：ready）');
  const u = WR.build({ sources: { orders: mkSrc(F.orders()), prices: mkSrc(F.prices()), plans: mkSrc(F.plans()), users: mkSrc([]), millstock: mkSrc([{ _id: 'CONFIG', fundBatches: [] }]) }, today: '2026-10-12', asOfMs: Date.parse('2026-10-12T01:00:00Z'), approvalHours: 24, period: { kind: 'custom', start: '2026-10-05', end: '2026-10-11' }, scopeKey: 'unit:电商分公司', inScope: () => true });
  ok(u && u.risk === undefined, '6 单位范围（inScope）的快照没有 risk（实得 ' + (u && typeof u.risk) + '）');
}
(async () => {
  console.log('\n【d1911】G05/G09 封存事实');
  const WR = load('cloudfunctions/api/weeklyreport.js');
  await suite(WR, '');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, from, to) => {
    let w2; try { w2 = load('cloudfunctions/api/weeklyreport.js', { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(w2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('封存路径不剥 risk', 'delete out.snapshotHash; delete out.risk;', 'delete out.snapshotHash;');
  await rev('实时路径不剥 risk', 'if (r && r.risk) delete r.risk;', '');
  await rev('单位快照也带 risk', 'risk: q.inScope ? undefined : riskFacts(', 'risk: riskFacts(');
  await rev('亏损单不算', 'if (byCode[c] < 0) out.lossOrders.push', 'if (byCode[c] < -1e15) out.lossOrders.push');
  await rev('两账方向不记', "if (g.status === 'ok' && g.conflict) out.conflicts.push", "if (false) out.conflicts.push");
  console.log(bad ? ('\n❌ d1911 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1911 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
