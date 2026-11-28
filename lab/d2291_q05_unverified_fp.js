// d2291 · 2026-10-17 Q05a 核数 unverifiedNumbers 三处误报修复（审核查实 pp14/pp32/pp39）
//   m1 ① 资料里单独的「N月」（07月）算月份出处；月后紧跟别的数字（07月    3000）不读成 7月30日
//   m2 ② a±b 的结果也认元↔万元（资料 10、12 万元数，回答「涨 2.000 万元」）
//   m3 ③ ≤31 的整数认「出处数一步加减」（跌 1 个百分点、差 2 吨）
//   m4 编数仍判出：乘积、凭空 3,403.00、除法、资料没有的日期区间、两步、客户（noArith）
//   m5 反证：内存里把三处修复换回 HEAD 旧写法，三处正例必须变红、m4 的判出结果不变
// 用法：node lab/d2291_q05_unverified_fp.js
const fs = require('fs'), path = require('path'), Module = require('module');
require('./d2050_common');   // 装好本地桩（wx-server-sdk 等）和固定的今天
const FILE = path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js');
const SRC = fs.readFileSync(FILE, 'utf8');
function loadWith(src) { const m = new Module(FILE, null); m.filename = FILE; m.paths = Module._nodeModulePaths(path.dirname(FILE)); m._compile(src, FILE); return m.exports; }
const cur = loadWith(SRC);
// 撤修：三处（含两处 ① 的子改动）换回 HEAD 旧写法
const REVERTS = {
  '① 月出处': [["  texts.forEach(t => { String(t).replace(/(?<![\\d.\\-])(\\d{1,2})\\s*月/g, (m, mo) => { if (Number(mo) >= 1 && Number(mo) <= 12) ev.months.add(Number(mo)); return ' '; }); });", "  /*off*/"]],
  '① 月后日数字边界': [["\\s*[-/月]\\s*(\\d{1,2})(?![\\d.])\\s*[日号]?|(?<![\\d-])(\\d{1,2})\\s*月\\s*(\\d{1,2})(?![\\d.])\\s*[日号]?|", "\\s*[-/月]\\s*(\\d{1,2})\\s*[日号]?|(?<![\\d-])(\\d{1,2})\\s*月\\s*(\\d{1,2})\\s*[日号]?|"]],
  '② a±b 换算': [["        if (same((a + b) / 10000, n) || same(Math.abs(a - b) / 10000, n) || same((a + b) * 10000, n) || same(Math.abs(a - b) * 10000, n)) return true;", "        /*off*/"]],
  '③ ≤31 一步加减': [["&& !smallStep(v) && !dayStep(n);", " && !dayStep(n);"]]
};
function reverted(names) {
  let s = SRC;
  names.forEach(k => REVERTS[k].forEach(([f, t]) => { if (s.indexOf(f) < 0) { console.log('撤修锚点没找到：' + k); process.exit(3); } s = s.split(f).join(t); }));
  return loadWith(s);
}
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TODAY = '2026-09-20';
const run = (asst, t, src, extra) => asst.unverifiedNumbers(t, [].concat(src), [], Object.assign({ q: '', today: TODAY }, extra || {}));
// 正例：好回答，应判 []（条件 = 修复后），每条标属于哪处修复
const POS = [
  ['① 07月 → 7月', '7月挂牌 3500', '07月 挂牌 3500', '① 月出处'],
  ['① 08月 → 8月', '8月涨到 3300', '08月    3300', '① 月出处'],
  ['① 7月 回答里有 7月3日 资料有 07月 03日', '7月3日 挂牌 3500', '07月03日 挂牌 3500', null],
  ['② 万元数 10/12 → 涨 2.000 万元', '涨 2.000 万元', '{"lastWan":10,"nowWan":12}', '② a±b 换算'],
  ['② 万元数 50/30 → 能先发 20.000 万元', '能先发 20.000 万元', '{"limitWan":50,"usedWan":30}', '② a±b 换算'],
  ['② 万元数 8/5 → 合计 13.000 万元', '合计 13.000 万元', '{"aWan":8,"bWan":5}', '② a±b 换算'],
  ['③ 5.5%/4.5% → 跌 1 个百分点', '跌 1 个百分点', '上周涨幅 5.5%，本周 4.5%', '③ ≤31 一步加减'],
  ['③ 10 吨/8 吨 → 差 2 吨', '差 2 吨', '计划 10 吨，实发 8 吨', '③ ≤31 一步加减'],
  ['③ 12.5/9.5 → 差 3 个点', '差 3 个点', '均价 12.5，对比 9.5', '③ ≤31 一步加减']
];
// 编数：应判出（>0 条），修复前后都一样
const NEG = [
  ['乘积 0.45×50＝22.50', '金额 22.50', '单价 0.45 数量 50'],
  ['乘积 80×3200＝256,000.00（资料只有 3200）', '合计 256,000.00', '价 3200'],
  ['凭空 3,403.00', '是 3,403.00', '价 3500 吨 10'],
  ['除法日均 6.67（资料没有天数）', '日均 6.67', '共 100 吨'],
  ['日期区间 10月5日至10月11日（资料只有 07月）', '10月5日至10月11日', '07月 3000'],
  ['② 万元：涨 3.000 万元（10/12 差 2）', '涨 3.000 万元', '{"lastWan":10,"nowWan":12}'],
  ['② 万元：凭空 77.000 万元', '余 77.000 万元', '{"limitWan":50,"usedWan":30}'],
  ['③ 差 3 吨（10/8 差 2）', '差 3 吨', '计划 10 吨，实发 8 吨'],
  ['③ 变价 12 次（均价 3312 与最低 3300 巧合差 12，次数不认）', '这段变价 12 次', '均价 3312，最低 3300，变价 1 次'],
  ['③ 3 辆车（10、7 差 3，车数不认）', '共 3 辆车', '10 吨 7 吨'],
  ['③ 共 30 吨（5×6 乘积，不认）', '共 30 吨', '5 吨 6 吨'],
  ['③ 两步 5.5+4.5−2 → 8（不叠两步）', '多 8 个点', '5.5% 4.5% 2%'],
  ['③ 共 23 吨（100、78 差 22，不是 23）', '共 23 吨', '100 吨 78 吨']
];
// 修复后才判出（HEAD 旧写法会把「07月    3000」读成 7月30日而放过）：这是收紧，不是放宽
const TIGHT = [['07月    3000 不读成 7月30日', '7月30日 3000', '07月    3000']];
(async () => {
  console.log('m1~m3 正例（修复后应转绿）');
  POS.forEach(([n, t, s]) => { const r = run(cur, t, s); ok(r.length === 0, n + '  → ' + JSON.stringify(r)); });
  console.log('m3 客户 noArith 不认一步加减');
  ok(run(cur, '差 2 吨', '计划 10 吨，实发 8 吨', { noArith: true }).length > 0, '客户：差 2 吨仍判编数');
  ok(run(cur, '涨 2.000 万元', '{"lastWan":10,"nowWan":12}', { noArith: true }).length > 0, '客户：万元差仍判编数');
  console.log('m4 编数仍判出');
  NEG.forEach(([n, t, s]) => { const r = run(cur, t, s); ok(r.length > 0, n + '  → ' + JSON.stringify(r)); });
  TIGHT.forEach(([n, t, s]) => { const r = run(cur, t, s); ok(r.length > 0, '（收紧）' + n + '  → ' + JSON.stringify(r)); });
  console.log('m5 反证（撤修后）');
  let red = 0, tot = 0;
  const ALL = Object.keys(REVERTS);
  ALL.forEach(k => {
    const old = reverted([k]);
    POS.filter(p => p[3] === k).forEach(([n, t, s]) => { tot++; const r = run(old, t, s); if (r.length > 0) red++; else console.log('  ❌ 撤修“' + k + '”后仍绿：' + n); });
  });
  const oldAll = reverted(ALL);
  TIGHT.forEach(([n, t, s]) => { tot++; const r = run(oldAll, t, s); if (r.length === 0) red++; else console.log('  ❌ 撤修后收紧项仍判出：' + n); });   // 撤修后放过 = 这条收紧确实来自本次修复
  // 撤修后编数仍判出（结果不变 = 修复前也判出，说明这些反证样例没被修复放过）
  NEG.forEach(([n, t, s]) => { tot++; const r = run(oldAll, t, s); if (r.length > 0) red++; else console.log('  ❌ 撤修后该编数反而放过：' + n); });
  // 同一批编数，修复后与撤修后判出的条目逐字相同
  NEG.forEach(([n, t, s]) => { const a = run(cur, t, s).join('|'), b = run(oldAll, t, s).join('|'); ok(a === b, '修复前后判出条目一致：' + n + '  [' + a + ']'); });
  console.log('反证 ' + red + '/' + tot + ' 全红');
  if (red !== tot) bad++;
  console.log(bad ? '\n❌ d2291 有 ' + bad + ' 处不对' : '\n✅ d2291 全过');
  process.exit(bad ? 1 : 0);
})();
