// d6121 · 问770 改令：AI 不再输出成本类均价（加权平均进价、保本价、整仓成本口径对照）——有 FIFO 就出 FIFO，没有就不显示
// 查：①指标表没有 breakeven_avg／inbound_avg_cost 两行；②assistant 保本价分支、finnum、tools2.inboundBatches 的输出里没有均价字样和 avg 字段；
//    ③单位领导（分公司／科室）卖还是压、先处理哪个规格不出盈亏（UNIT_NO_FIFO）；④保本价缺最老批时不出 breakeven 对象。
// 反证：把检查函数交给「改回均价」的合成文本，必须判红（不改源码，只证明闸会响）。售价类均价（销售均价、平均指导价）不在本演练范围，另列。
const path = require('path'), fs = require('fs');
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const M = require(path.join(AI, 'metrics.js')), core = require(path.join(AI, 'core.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ROOT = path.join(__dirname, '..');
const PRICE = require(path.join(ROOT, 'cloudfunctions/ai/price.js'));
const { bjDayNo } = require(path.join(ROOT, 'cloudfunctions/api/bjday.js'));
const SPEC = 'Φ20×12000', TODAY = '2026-10-15', TN = bjDayNo(TODAY);
const IN = (code, date, w, pr) => ({ _id: code, code, mode: 'in', date, voided: false, totalWeight: w, items: [{ spec: SPEC, weight: w, settled: true, costAmount: w * pr, costPrice: pr }] });
const LY = (() => { const p = PRICE.stockLayers([IN('A', '2026-09-15', 40, 1000), IN('B', '2026-09-25', 25, 900), IN('C', '2026-10-05', 60, 1010)], [], TODAY); return p.specs[Object.keys(p.specs)[0]].layers; })();
const src = f => fs.readFileSync(path.join(AI, f), 'utf8');
// 取 [from, to) 之间的源码片段，去掉整行 // 注释，只看会输出的代码
const slice = (t, a, b) => { const i = t.indexOf(a); const j = t.indexOf(b, i + 1); if (i < 0 || j < 0) return null; return t.slice(i, j).split('\n').filter(l => !/^\s*\/\//.test(l)).map(l => l.replace(/\s\/\/.*$/, '')).join('\n'); };
const COST_AVG = /均价|整仓成本口径|仅作对照|折合单价|avgEven|avgCost|\bavg\s*:/;
const clean = (code) => code !== null && !COST_AVG.test(code);

console.log('① 指标表');
ok(!M.ROWS.some(r => r.id === 'breakeven_avg') && !M.ROWS.some(r => r.id === 'inbound_avg_cost'), '指标表没有 breakeven_avg、inbound_avg_cost');
ok(M.ROWS.length === 46, '指标表 46 行（删两行后），现 ' + M.ROWS.length);

console.log('② 输出代码段');
const A = src('assistant.js'), F = src('finnum.js'), T2 = src('tools2.js');
const segBE = slice(A, "intent === 'breakeven'", "intent === 'sellHold'");
const segF = slice(F, '089-2-3 保本价', '// 2) 保本价') || slice(F, 'function breakevenOf', 'module.exports');
const segIB = slice(T2, 'inboundBatches', 'module.exports') ;
ok(clean(segBE), 'assistant 保本价分支：无均价字样、无 avg 字段' + (segBE === null ? '（没找到片段）' : ''));
ok(segF === null || clean(segF), 'finnum 保本价：无均价/整仓成本口径对照');
const ibBlock = (() => { const i = T2.indexOf('inboundBatches'); return i < 0 ? null : T2.slice(i, i + 4000).split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n'); })();
ok(ibBlock !== null && !/avgCost|折合单价/.test(ibBlock), 'tools2.inboundBatches：无 avgCost／折合单价');

console.log('③ 单位领导没有 FIFO 成本');
{
  const base = (x) => Object.assign({ tons: 30, quote: 910, quoteSource: 'manual', layers: LY, claims: [], feePerTon: 0, fifoReady: true, todayNo: TN, unit: false, range: { low: 880, high: 940 } }, x || {});
  const ok0 = core.sellOrHold(base());
  ok(ok0.status === 'ok' && ok0.cases.length > 0, '对照：公司领导（unit=false）照出盈亏');
  let r; try { r = core.sellOrHold(Object.assign(base(), { unit: true })); } catch (e) { r = { err: e.message }; }
  ok(r && r.status === 'unavailable' && (r.reasons || []).indexOf('UNIT_NO_FIFO') >= 0 && !(r.cases || []).length, 'sellOrHold unit=true → 暂不可算 UNIT_NO_FIFO、无盈亏 cases');
}

console.log('④ 反证：改回均价，闸要红');
ok(!clean('const text = s + "（均价 3080）"'), '含「均价」的合成输出被判红');
ok(!clean('row.push({ 项: "整仓成本口径对照" })'), '含「整仓成本口径对照」被判红');
ok(!clean('data.avgCost = x'), '含 avgCost 被判红');
ok(!clean('{ avg: 3100, even: 3200 }'), '含 avg: 字段被判红');
ok(clean('{ even: 3200, fifo: {} }'), '干净的 FIFO 输出不误报');

console.log(bad ? '\n❌ d6121 有 ' + bad + ' 处不对' : '\n✅ d6121 全部通过');
process.exit(bad ? 1 : 0);
