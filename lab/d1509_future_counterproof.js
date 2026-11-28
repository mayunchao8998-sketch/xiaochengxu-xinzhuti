// d1509 · 「未来单不算在库」反证：对各入口的过滤逐处内存里注入「去掉过滤」，d1505 的手算（10 吨）必须变红；再核镜像一致、静态落点、对照组。
// 源文件不动（变异只在内存里编译）。
// 用法：node lab/d1509_future_counterproof.js
const C = require('./g2_future_common');
const { path, fs, ROOT, ok, near, inn, out, mutant, PRICE_FILES, SPEC } = C;
const { load, S } = require('./load');
const sdk = require('wx-server-sdk');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
(async () => {
  const orders = [inn('2026-10-01', 10, 3000), inn('2026-10-12', 20, 3200), out('2026-10-11', 4)];   // 好的结果＝10 吨（未来入库、未来出库都不算）
  const P0 = require(path.join(ROOT, 'cloudfunctions/api/price.js')), k = P0.specKey(SPEC);
  const seed = () => { Object.keys(S).forEach(x => { if (!/^__/.test(x)) delete S[x]; }); S.users = []; S.plans = []; S.oplogs = []; S.counters = []; S.orders = JSON.parse(JSON.stringify(orders)); };

  console.log('A 对照：真本这组样本在库 10 吨');
  ok(near(P0.stockRemain(orders, [])[k].weight, 10), 'price.js 真本 10 吨');

  console.log('\nB 反证：去掉某处过滤，对应入口必须变成不是 10 吨');
  const PF = 'cloudfunctions/api/price.js';
  const mp = mutant(PF, ["(o.mode === 'in' || o.mode === 'out') && !(String(o.date || '') > cutDay)", "booking ? { attribution: 'booking', asOf: cutDay } : { asOf: cutDay }"], ["(o.mode === 'in' || o.mode === 'out')", "booking ? { attribution: 'booking' } : {}"]);   // 2026-10-11：stockRemain 改走 stockLayers，过滤与引擎截止日两道一起拆
  ok(!near(mp.stockRemain(orders, [])[k].weight, 10), 'B1 price.js stockLayers 去掉日期截止 → 在库不再是 10（实得 ' + mp.stockRemain(orders, [])[k].weight + '）');
  const mc = mutant(PF, "return (ymdOk(asOf) && asOf <= t) ? asOf : t;", "return ymdOk(asOf) ? asOf : '9999-12-31';");
  ok(!near(mc.stockRemain(orders, [])[k].weight, 10), 'B2 price.js 截止日改成不封顶 → 在库不再是 10（实得 ' + mc.stockRemain(orders, [])[k].weight + '）');
  const hdo = [inn('2026-10-01', 10, 3000), inn('2026-10-12', 20, 3200)];
  const mh = mp;   // 问894-3：库龄改取引擎层，去掉引擎层的日期截止（同 B1）库龄就变
  ok(!near(mh.holdDaysOf(hdo)[k], 9) && near(P0.holdDaysOf(hdo)[k], 9), 'B3 holdDaysOf 去掉未来过滤 → 库龄不再是 9 天（实得 ' + mh.holdDaysOf(hdo)[k] + '；真本 ' + P0.holdDaysOf(hdo)[k] + '）');
  const mb = mutant(PF, ["const end = String(o0.end || stockCutDay())", "return (ymdOk(asOf) && asOf <= t) ? asOf : t;"], ["const end = String(o0.end || '9999-12-31')", "return ymdOk(asOf) ? asOf : '9999-12-31';"]);   // 问894：批次改取引擎层后，缺省截止放开还得连引擎的今天封顶一起放开才算去掉过滤
  const lotsM = (mb.batchLots(orders, [], { all: true }).specs[0] || { lots: [] }).lots;
  const lotsReal = (P0.batchLots(orders, [], { all: true }).specs[0] || { lots: [] }).lots;
  ok(lotsReal.length === 1 && near(lotsReal[0].left, 10), 'B4 对照：真本批次只有 10-01 那批、余量 10');
  ok(lotsM.length !== 1, 'B4 batchLots 缺省截止改回 9999 → 批次多出未来那批（批数 ' + lotsM.length + '）');
  const SA = mutant('cloudfunctions/api/stockagg.js', "{ date: _.lte(cut) }", "{ date: _.lte('9999-12-31') }");
  seed(); const sa = (await SA.stockBySpec(sdk.database())).filter(x => x.key === k)[0];
  ok(!near(sa.inW - sa.outW, 10), 'B5 stockagg 去掉截止 → 结存不再是 10（实得 ' + (sa.inW - sa.outW) + '）');
  const SA2 = mutant('cloudfunctions/ai/stockagg.js', "{ date: _.lte(cut) }", "{ date: _.lte('9999-12-31') }");
  seed(); const sb = (await SA2.stockBySpec(sdk.database())).filter(x => x.key === k)[0];
  ok(!near(sb.inW - sb.outW, 10), 'B6 ai/stockagg 去掉截止 → 结存不再是 10（实得 ' + (sb.inW - sb.outW) + '）');
  const st = load('cloudfunctions/settle/index.js'); S.__env = 'cloud-test';
  seed(); const sr = await st.__stockBySpec(); const tr = Object.keys(sr).reduce((s, x) => s + sr[x].weight, 0);
  ok(near(tr, 10), 'B7 对照：settle stockBySpec 真本 10 吨');
  const fsrc = read('cloudfunctions/settle/index.js');
  ok(fsrc.indexOf('_.lte(stockToday)') > 0, 'B7 settle 过滤点在（_.lte(stockToday)）');
  const tmp = path.join(ROOT, 'lab', '_g2_settle_mut.js');
  fs.writeFileSync(tmp, fsrc.split('_.lte(stockToday)').join("_.lte('9999-12-31')").replace(/require\('\.\//g, "require('../cloudfunctions/settle/"));
  let tm = NaN;
  try { const mm = load('lab/_g2_settle_mut.js'); S.__env = 'cloud-test'; seed(); const r2 = await mm.__stockBySpec(); tm = Object.keys(r2).reduce((s, x) => s + r2[x].weight, 0); } finally { fs.unlinkSync(tmp); }
  ok(!near(tm, 10), 'B7 settle stockBySpec 去掉截止 → 结存不再是 10（实得 ' + tm + '）');
  const core = mutant('cloudfunctions/ai/core.js', "    if (String(o.date || '') > cutDay) return;\n", '');
  const cc = core.stockBySpec([inn('2026-10-01', 10, 3000), inn('2026-10-12', 20, 3200)], [], C.T.today)[k];
  ok(!cc || !near(cc.age, 9), 'B8 ai core.stockBySpec 去掉未来过滤 → 库龄不再是 9 天（实得 ' + (cc ? cc.bal + '吨／' + cc.age + '天' : '无') + '）');

  console.log('\nC 镜像一致：七份 price.js 逐字一致（runtime 只多生成头一行）、两份 stockagg 逐字一致、两份 brief 逐字一致');
  const base = read(PF);
  PRICE_FILES.forEach(f => { const t = read(f).replace(/^\/\/ 生成文件，禁止手改[^\n]*\n/, ''); ok(t === base, f + ' 与正本逐字一致'); });
  ok(read('cloudfunctions/api/stockagg.js') === read('cloudfunctions/ai/stockagg.js'), 'api/stockagg.js 与 ai/stockagg.js 逐字一致');
  ok(read('miniprogram/utils/brief.js') === read('cloudfunctions/dailyExportMail/brief.js'), '两份 brief.js 逐字一致');

  console.log('\nD 静态落点：每个「当前在库」入口都带截止（去掉任一处，这里红）');
  const api = read('cloudfunctions/api/index.js');
  const cnt = (s, re) => (s.match(re) || []).length;
  ok(cnt(api, /\.match\(notFutureDay\(/g) === 5, 'api qStock 按规格结存、qStock 在库走势、actGuestQuotes、actPublicStock、voidInShortSpec（问1081-10）五处聚合带 notFutureDay（' + cnt(api, /\.match\(notFutureDay\(/g) + '）');
  ok(/ledToday = beijingToday\(\)/.test(api) && /_\.lt\(start\)\.and\(_\.lte\(ledToday\)\)/.test(api) && /_\.lte\(ledEnd\)/.test(api), 'api qLedger 期初、本期带今天截止');
  ok(/PRICE\.stockRemain\(list, ps, cut, bkUC\)/.test(api) && /end: cut/.test(api) && /remOf\(upto\(d\), false, d\)/.test(api) && /const remOf = function \(list, exact, asOf\)/.test(api), 'api qBoot/qUnitCost remOf 按截止日（当前＝今天、历史时点＝该时点）');
  ['cloudfunctions/export/index.js', 'cloudfunctions/dailyExportMail/exportCore.js'].forEach(f => {
    const t = read(f);
    ok(/endQ = end > cap \? cap : end/.test(t) && /_\.lt\(start\)\.and\(_\.lte\(cap\)\)/.test(t) && (t.match(/_\.lte\(endQ\)/g) || []).length === 3, f + ' 台账期初、本期、采购额、结存单据都带今天截止');
  });
  ok(/PRICE\.stockLayers\(orders, prices, cutDay, bk\)/.test(read('cloudfunctions/api/weeklyreport.js')), '周报在库 stockRemain 带 min(报告截止日, 今天)');
  ok(/stockRemain\(all, prices, D\)/.test(read('miniprogram/utils/brief.js')), '日报简报在库带简报日截止');
  ok(/stockRemain\(os, ps, day\)/.test(read('cloudfunctions/ai/index.js')), 'AI 日报在库货值带日截止');
  ok(/stockCutDay\(\)\) return;/.test(read('miniprogram/pages/inventory/index.js')), '库存页在库堆跳过未来单');

  console.log('\nE 对照组：不是未来的照旧算');
  const ctl = [inn('2026-10-10', 3, 3000), inn('', 2, 3000), out('2026-10-10', 1), { date: '2026-10-11', mode: 'direct', items: [{ spec: SPEC, weight: 9 }] }, inn('2026-10-01', 50, 3000, { voided: true })];
  ok(near(P0.stockRemain(ctl, [])[k].weight, 4), '今天的单算、无日期的算、作废不算、直发不进库：3+2−1＝4 吨');
  C.done();
})().catch(e => { console.log('❌ 失败（演练抛错：' + e.message + '）'); process.exit(1); });
