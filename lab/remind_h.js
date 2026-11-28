// G15～G20 演练共用小工具（不是演练编号）：环境、夹具、断言、撤修反证
const path = require('path');
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const F = require('./g56_fixture');
const { load } = require('./load');
const { bjDayNo } = require('../cloudfunctions/ai/bjday.js');
const FILE = 'cloudfunctions/ai/remind_stock.js';
const T = { bad: 0, n: 0 };
const ok = (c, m) => { T.n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) T.bad++; };
const day = d => bjDayNo(Date.parse(d + 'T04:00:00Z'));
const specs = () => F.sealed().risk.specs;
async function run(tag, suite, revs) {
  console.log('\n【' + tag + '】');
  await suite(load(FILE));
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  for (const [name, from, to] of revs) {
    let R2; try { R2 = load(FILE, { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + name + ' 加载失败：' + e.message); continue; }
    const b0 = T.bad, n0 = T.n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(R2); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); T.bad = b0; T.n = n0;
    ok(red.length > 0, '反证 ' + name + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  }
  console.log(T.bad ? ('\n❌ ' + tag + ' 有 ' + T.bad + ' 处不对（共 ' + T.n + ' 条）') : ('\n✅ ' + tag + ' 全部通过（共 ' + T.n + ' 条）'));
  process.exit(T.bad ? 1 : 0);
}
module.exports = { F, ok, day, specs, run, T };
