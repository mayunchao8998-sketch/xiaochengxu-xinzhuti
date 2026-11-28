// d1930 · 2026-10-16 G05/G09 补两处：压库利息费率不写死（G00 同源 HOLD_RATE，取不到整项暂不可算）；挂牌区间封进周报快照（G03 同一套 priceBand）
// 纸笔：
//   费率 0.45 时压库利息 429.75→430 元（d1915 已算）；费率 0.5（50 分/吨/天）：Φ20 40吨×50×7＋25吨×50×7＋60吨×50×6＝14000＋8750＋18000＝40750 分；
//     Φ16 10吨×50×7＝3500；Φ25 10吨×50×7＝3500；合计 47750 分＝477.5 元→478 元。证明不是写死 0.45。
//   费率取不到：利息项 sub「暂不可算」、无金额；卖还是压 test.status=unavailable（NO_RATE），不出盈亏数。
//   挂牌区间：Φ20 挂牌价 mill 序列 09-28 973、09-29 983、09-30 993、10-08 1003、10-09 1013（周末假期不发布），逐期涨 10，drift 10、σ 取下限 10、h=5：
//     中值 1013＋10×5＝1063；半宽 1.28×10×√5＝28.62；低 r10(1034.38)＝1030，高 r10(1091.62)＝1090。
//   旧快照无 band 字段、样本不足（不到 3 个发布日）：区间不出（range 为 null）。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const root = path.join(__dirname, '..');
const mill = (dia, date, m) => ({ diameter: dia, category: '螺纹钢', date, mill: m, spread: 103 });
const series = () => [973, 983, 993, 1003, 1013].map((m, i) => mill(20, ['2026-09-28', '2026-09-29', '2026-09-30', '2026-10-08', '2026-10-09'][i], m))
  .concat([mill(16, '2026-10-09', 1043), mill(25, '2026-10-09', 1023)]);
const by = r => { const o = {}; r.items.forEach(i => { o[i.code] = i; }); return o; };
function suite(WK, WR, tag) {
  const d = F.sealed({ prices: series() }, WR), p20 = d.risk.specs.filter(s => /Φ20/.test(s.specKey))[0], p16 = d.risk.specs.filter(s => /Φ16/.test(s.specKey))[0];
  ok(p20 && p20.band && p20.band.low === 1030 && p20.band.high === 1090, tag + '1 封存时 Φ20 挂牌区间 1030～1090（实得 ' + JSON.stringify(p20 && p20.band) + '）');
  ok(p16 && p16.band === null, tag + '2 样本不足（Φ16 只 1 个发布日）：封 null，不编');
  const r = WK.fromSnapshot(d), t = r.rows[0].test;
  ok(r.rows[0].range && r.rows[0].range.low === 1030 && t.range && t.range.high === 1090 && t.rangeLabel === '挂牌价统计，不是成交预测', tag + '3 卖还是压带区间 1030～1090 与「挂牌价统计，不是成交预测」');
  const old = JSON.parse(JSON.stringify(d)); old.risk.specs.forEach(s => { delete s.band; });
  const ro = WK.fromSnapshot(old);
  ok(ro.status === 'ok' && ro.rows[0].range === null && ro.rows[0].test.range === null && ro.rows[0].test.cases.length === 3, tag + '4 旧快照无 band 字段：区间不出，其余照常');
  const rr = WK.fromSnapshot(F.sealed({}, WR));
  ok(rr.status === 'ok' && rr.rows[0].range === null, tag + '5 默认夹具（每规格一个发布日）无区间');
}
function rate(WK, tag, want) {
  const r = WK.fromSnapshot(F.sealed());
  const I = by(r).interest;
  if (want === null) ok(I && I.unavailable === true && I.sub === '暂不可算' && I.yuan === undefined && r.rows[0].test.status === 'unavailable' && r.rows[0].test.reasons[0] === 'NO_RATE' && r.rows[0].test.cases.length === 0, tag + '费率取不到：压库利息暂不可算、无金额，卖还是压也不出盈亏（实得 ' + (I && I.sub) + '）');
  else ok(I && I.yuan === want && !I.unavailable, tag + '费率改变压库利息跟着变：期望 ' + want + ' 元（实得 ' + (I && I.yuan) + '）');
}
(async () => {
  console.log('\n【d1930】G05 补：费率同源、挂牌区间封存');
  const WR = F.WR, WK = load('cloudfunctions/ai/weekrisk.js');
  suite(WK, WR, '');
  rate(WK, '6 默认费率 0.45：', 430);
  const wk5 = load('cloudfunctions/ai/weekrisk.js', { replace: [{ from: 'const v = PRICE.HOLD_RATE;', to: 'const v = 0.5;' }] });
  rate(wk5, '7 ', 478);
  const wkN = load('cloudfunctions/ai/weekrisk.js', { replace: [{ from: 'const v = PRICE.HOLD_RATE;', to: 'const v = undefined;' }] });
  rate(wkN, '8 ', null);
  const a = fs.readFileSync(path.join(root, 'cloudfunctions/api/priceband.js')), b = fs.readFileSync(path.join(root, 'cloudfunctions/ai/priceband.js'));
  ok(Buffer.compare(a, b) === 0, '9 priceband.js 在 api 与 ai 逐字相同（同一套挂牌价统计）');
  const core = load('cloudfunctions/ai/core.js'), pb = core.priceBand(require(path.join(root, 'cloudfunctions/api/price.js')).expandPrices(series()), 'Φ20×12000', '2026-10-11', 5);
  ok(pb.low === 1030 && pb.high === 1090, '10 G03 的 core.priceBand 对同一序列给 1030～1090，与封存值同一结果');
  const wsrc = fs.readFileSync(path.join(root, 'miniprogram/pages/report/weekrisk.js'), 'utf8'), wxml = fs.readFileSync(path.join(root, 'miniprogram/pages/report/index.wxml'), 'utf8');
  const mod = t => { const m = { exports: {} }; new Function('module', 'exports', t)(m, m.exports); return m.exports; };
  const pv = (W) => W.view(WK.fromSnapshot(F.sealed({ prices: series() }, WR))).rows[0].range;
  ok(pv(mod(wsrc)) === '1030～1090 元/吨' && /挂牌区间/.test(wxml) && /wx:if="\{\{rkSel\.range\}\}"/.test(wxml), '11 页面格：挂牌区间 1030～1090 元/吨，无区间时该格不出（wx:if）');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (tag, fn) => {
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { fn(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 48) + '…）');
  };
  rev('利息写死 45', () => { const w = load('cloudfunctions/ai/weekrisk.js', { replace: [{ from: 'const v = PRICE.HOLD_RATE;', to: 'const v = 0.45;' }] }); rate(w, '', 478); });
  rev('费率取不到仍出数', () => { const w = load('cloudfunctions/ai/weekrisk.js', { replace: [{ from: 'const v = PRICE.HOLD_RATE;', to: 'const v = undefined;' }, { from: 'return typeof v === \'number\' && isFinite(v) && v > 0 ? Math.round(v * 100) : null;', to: 'return 45;' }] }); rate(w, '', null); });
  rev('封存不带区间', () => { const w = load('cloudfunctions/api/weeklyreport.js', { replace: [{ from: 'PB.priceBand(prices, k, cutDay, 5)', to: 'null' }] }); suite(WK, w, ''); });
  rev('ai 不认封存区间', () => { const w = load('cloudfunctions/ai/weekrisk.js', { replace: [{ from: 'const rg = sp.band &&', to: 'const rg = null &&' }] }); suite(w, WR, ''); });
  rev('页面丢区间', () => { ok(pv(mod(wsrc.replace("range: x.range && x.range.low > 0", "range: '' && x.range.low > 0"))) === '1030～1090 元/吨', '页面区间'); });
  console.log(bad ? ('\n❌ d1930 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1930 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
