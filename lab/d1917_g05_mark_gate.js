// d1917 · 2026-10-16 G05 封存日指导价（quoteSource 'mark'）只在周报封存快照路径认作估算现价
//   1 sellOrHold／specPriority 不带 allowMark：'mark' 不算报价（暂不可算／无盈亏数），同 d1890 对指导价的口径
//   2 带 allowMark:true：'mark' 当报价，算出盈亏（同一份层：40 吨@900 售 910 → +400）
//   3 allowMark 为非 true（'true'、1）也不放行
//   4 manual／plan／customer 来源行为不变（d1890 管）
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load } = require('./load');
const { bjDayNo } = require('../cloudfunctions/api/bjday.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TN = bjDayNo('2026-10-11');
const layers = [{ date: '2026-09-15', dayNo: bjDayNo('2026-09-15'), id: 'L1', leftMilli: 40000, leftFen: 3600000, est: false }];
const call = (core, extra) => core.sellOrHold(Object.assign({ tons: 40, quote: 910, quoteSource: 'mark', layers, claims: [], feePerTon: 0, fifoReady: true, todayNo: TN, spec: 'Φ20×12000' }, extra || {}));
const pri = (core, extra) => core.specPriority(Object.assign({ specs: [{ spec: 'Φ20×12000', layers, claims: [], tons: 0, quote: 910, quoteSource: 'mark', feePerTon: 0 }], todayNo: TN, unit: false, fifoReady: true }, extra || {}));
function suite(core, tag) {
  const a = call(core), b = call(core, { allowMark: true }), c = call(core, { allowMark: 'true' }), d = call(core, { allowMark: 1 });
  ok(a.status === 'unavailable' && (a.cases || []).length === 0, tag + '1 不带 allowMark：mark 不算报价（' + a.status + '）');
  ok(b.status === 'ok' && b.cases[0].pnl === 400, tag + '2 带 allowMark:true：现在卖 +400（实得 ' + (b.cases && b.cases[0] && b.cases[0].pnl) + '）');
  ok(c.status === 'unavailable' && d.status === 'unavailable', tag + '3 allowMark 为 \'true\'／1 也不放行');
  const p1 = pri(core), p2 = pri(core, { allowMark: true });
  ok(p1.rows[0] && p1.rows[0].basis !== 'quote' && p2.rows[0] && p2.rows[0].basis === 'quote', tag + '3b specPriority：不带 allowMark 不按报价排，带了才按（' + (p1.rows[0] && p1.rows[0].basis) + ' / ' + (p2.rows[0] && p2.rows[0].basis) + '）');
}
(async () => {
  console.log('\n【d1917】G05 mark 来源闸');
  suite(load('cloudfunctions/ai/core.js'), '');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (tag, from, to) => {
    let c2; try { c2 = load('cloudfunctions/ai/core.js', { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { suite(c2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  rev('sellOrHold 无条件认 mark', "if (!quote && o.allowMark === true && o.quoteSource === 'mark'", "if (!quote && o.quoteSource === 'mark'");
  rev('specPriority 无条件认 mark', "if (!q && o.allowMark === true && sp.quoteSource === 'mark'", "if (!q && sp.quoteSource === 'mark'");
  rev('allowMark 宽松判断', "o.allowMark === true && o.quoteSource === 'mark'", "o.allowMark && o.quoteSource === 'mark'");
  console.log(bad ? ('\n❌ d1917 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1917 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
