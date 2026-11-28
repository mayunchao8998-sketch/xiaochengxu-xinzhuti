// d1915 · 2026-10-16 G09（并入 G05）盈亏注意点：五类条目各带出处与处理办法，数全部来自封存快照
// 样本见 g56_fixture.js，纸笔：
//   本周亏损单：O1（Φ25 出 10 吨 售 8500，成本 9000）亏 500 元；
//   亏损风险规格 2 个（Φ20 −7850、Φ16 −100）；跌价风险同集合 2 个；
//   压库利息：封存日 10-11，本周在库天数 min(7, 封存日−入库日)：A 09-15→7、B 09-25→7、C 10-05→6、Φ16 10-01→7、Φ25 09-20→7；
//     Φ20：40×0.45×7＋25×0.45×7＋60×0.45×6＝126＋78.75＋162＝366.75；Φ16：10×0.45×7＝31.5；Φ25 剩 10 吨：31.5；合计 429.75→430 元，3 个规格；
//   两账打架：P1（Φ20 30 吨@950）账面先出 A 层 900：赚 30×50＝1500；整规格均价 972.8：30×(950−972.8)＝−684，账面赚、整规格亏。
//   没有应收、逾期条目（先款后货）。conflictsStatus 为 unavailable（没有待审计划可对）时不出两账条目。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const by = r => { const o = {}; r.items.forEach(i => { o[i.code] = i; }); return o; };
async function suite(WK, tag) {
  const r = WK.fromSnapshot(F.sealed()), I = by(r);
  ok(r.items.map(i => i.code).join() === 'lossOrders,lossRisk,priceDrop,interest,conflict', tag + '1 五类条目顺序：亏损单、亏损风险、跌价风险、压库利息、两账打架（实得 ' + r.items.map(i => i.code) + '）');
  ok(r.items.every(i => i.source && i.how && i.title && (i.sub || (i.cells && i.cells.length))), tag + '2 每条都有出处、处理办法、标题，说明或数格（问1194：标题不带数，数进数格）');
  ok(I.lossOrders && I.lossOrders.title === '本周有亏损单' && !I.lossOrders.sub && I.lossOrders.cells.map(c => c.k + '=' + c.v).join() === '亏损单（张）=1,合计（元）=−500.00' && I.lossOrders.cells[1].c === 'dn', tag + '3 亏损单 1 张合计 −500.00 元进数格（实得 ' + (I.lossOrders && JSON.stringify(I.lossOrders.cells)) + '）');
  ok(I.lossRisk && I.lossRisk.title === '有亏损风险规格' && I.lossRisk.sub === 'Φ20×12000 最重' && I.lossRisk.cells.map(c => c.k + '=' + c.v).join() === '规格（个）=2' && !/\d/.test(I.lossRisk.title), tag + '4 亏损风险标题不带数，规格 2 个进数格，Φ20 最重');
  ok(I.priceDrop && I.priceDrop.n === 2, tag + '5 跌价风险 2 个');
  ok(I.interest && I.interest.yuan === 430 && I.interest.n === 3 && !I.interest.sub && I.interest.cells.map(c => c.k + '=' + c.v).join() === '规格（个）=3,本周累计利息（元）=429.75', tag + '6 压库利息 3 个规格合计 429.75 元（四舍五入前的真值）进数格（实得 ' + (I.interest && JSON.stringify(I.interest.cells)) + '）');
  ok(I.conflict && I.conflict.title === '有两账打架的单' && !I.conflict.sub && I.conflict.cells.map(c => c.k + '=' + c.v).join() === '打架（单）=1,账面（元）=+1,500.00,整规格（元）=−684.00' && /便宜层先出/.test(I.conflict.how), tag + '7 两账打架：打架 1 单、账面 +1,500.00、整规格 −684.00 进数格，处理办法点明便宜层先出（实得 ' + (I.conflict && JSON.stringify(I.conflict.cells)) + '）');
  ok(!r.items.some(i => /应收|逾期|欠款/.test(JSON.stringify(i))), tag + '8 没有应收、逾期条目（先款后货）');
  const nop = F.sealed({ plans: [] }), r2 = WK.fromSnapshot(nop);
  ok(!by(r2).conflict, tag + '9 没有待审计划：不出两账打架条目（实得 ' + r2.items.map(i => i.code) + '）');
  const unk = F.sealed({ mut: d => { d.risk.conflictsStatus = 'unavailable'; d.risk.conflicts = []; return d; } }), r3 = WK.fromSnapshot(unk);
  ok(r3.conflictsStatus === 'unavailable' && !by(r3).conflict, tag + '10 两账对照读不出：标 unavailable，不出条目');
}
(async () => {
  console.log('\n【d1915】G09 盈亏注意点');
  const WK = load('cloudfunctions/ai/weekrisk.js');
  await suite(WK, '');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, from, to) => {
    let w2; try { w2 = load('cloudfunctions/ai/weekrisk.js', { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(w2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('利息天数不封顶 7 天', 'Math.min(WEEK_DAYS, Math.max(0, endNo - l.dayNo))', 'Math.max(0, endNo - l.dayNo)');
  await rev('不出两账条目', 'if (cf.length) {', 'if (false) {');
  await rev('亏损单不出条目', 'if (lo.length) {', 'if (false) {');
  await rev('条目不带出处', "source: '周报封存快照 · 封存时待审／锁定的计划", "source0: '周报封存快照 · 封存时待审／锁定的计划");
  console.log(bad ? ('\n❌ d1915 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1915 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
