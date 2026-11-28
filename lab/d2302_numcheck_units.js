// d2302 · 2026-10-17 Codex 复核 AI 第 2 条：数字核验的一步运算按单位/字段语义限定
// 反例（必须判出）：两个单价相加冒充吨数；吨与金额相减/相加冒充差额；毛利率错分母（毛利÷吨）；两个吨数相乘冒充金额；
//                 万元差写成吨；5 元借数组长度/别的单位的 5 冒充；8 吨借 12 元−4 元；客户 noArith 仍拦两数相加
// 正例（必须放）：吨×元每吨→元；元÷吨→元每吨；同单位差额（吨、元、万元、元每吨）；毛利÷营收＝毛利率；比值；单价差写「元」；5 吨对源里的 5 吨
// 反证：内存里撤掉对应闸，必须有断言变红
const fs = require('fs'), path = require('path'), Module = require('module');
require('./d2050_common');   // 装好本地桩和固定的今天
const FILE = path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js');
const SRC = fs.readFileSync(FILE, 'utf8');
function loadWith(src) { const m = new Module(FILE, null); m.filename = FILE; m.paths = Module._nodeModulePaths(path.dirname(FILE)); m._compile(src, FILE); return m.exports; }
const MUTS = {
  rUnit_lenient: ["const rUnit = (ua, ub) => ua === ub ? ua : ua === 'unk' ? ub : ub === 'unk' ? ua : null;", "const rUnit = (ua, ub) => ua === ub ? ua : 'unk';"],
  unit_ignored: ["const unitHit = (list, n, u) => list.some(c => same(c[0], n) && (u == null ||", "const unitHit = (list, n, u) => list.some(c => same(c[0], n) && (true ||"],
  pct_any_denominator: ["if (pct && b !== 0 && (ua === ub || ua === 'unk' || ub === 'unk')) {", "if (pct && b !== 0) {"],
  mul_any_pair: ["else if ((ua === 'unk' || ub === 'unk') && [ua, ub].every(u => u === 'unk' || u === 't' || u === 'ypt') && (Math.abs(a) >= 1000) !== (Math.abs(b) >= 1000))", "else if ((Math.abs(a) >= 1000) !== (Math.abs(b) >= 1000))"],
  small_any_source: ["const smallFits = v => ansList(v).every(u => {", "const smallFits = v => true || ansList(v).every(u => {"],
  small_step_unit: ["us.every(u => r === 'unk' || r === u || (r === 'ypt' && u === 'yuan'))", "true"],
  mul_old_gate: ["if (((ua === 't' && ub === 'ypt') || (ua === 'ypt' && ub === 't')) && (Math.abs(a) >= 1000) !== (Math.abs(b) >= 1000))", "if ((ua === 't' && ub === 'ypt') || (ua === 'ypt' && ub === 't'))"],
  small_mixed_off: ["if (i === j || mixedAcct(vals[i], vals[j])) continue;", "if (i === j) continue;"],
  mixed_acct_off: ["const futOnly = v => FUT.has(v) && !STK.has(v) && !OTH.has(v), stkOnly", "const futOnly = v => false && FUT.has(v) && !STK.has(v) && !OTH.has(v), stkOnly"],
  scale_gate: ["if (r && !mixedAcct(a, b) && (r === 'unk' || isMon(r)) && (u == null || u === 'wan' || u === 'yuan')) {", "if (r) {"]
};
const MUT = process.env.D2302_MUT || '';
let src = SRC;
if (MUT) { const m = MUTS[MUT]; if (!m || src.indexOf(m[0]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); } src = src.split(m[0]).join(m[1]); }
const asst = loadWith(src);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const run = (t, s, extra) => asst.unverifiedNumbers(t, [].concat(s), [], Object.assign({ q: '', today: '2026-09-20' }, extra || {}));
const caught = (m, t, s, extra) => { const r = run(t, s, extra); ok(r.length > 0, '反例 ' + m + ' → ' + JSON.stringify(r)); };
const passes = (m, t, s, extra) => { const r = run(t, s, extra); ok(r.length === 0, '正例 ' + m + ' → ' + JSON.stringify(r)); };
console.log('\n【d2302】核数：一步运算按单位限定' + (MUT ? '（撤修：' + MUT + '）' : ''));
const price = { 螺纹钢25售价元每吨: 1000, 螺纹钢28售价元每吨: 2000 };
caught('价格相加冒充吨数（1000＋2000＝库存增加 3000 吨）', '库存增加 3000 吨。', price);
caught('价格相加冒充元（总额）', '共 3000 元。', price);
caught('吨与金额相减冒充差额', '差额 479,880 元。', { 库存吨: 120, 货值元: 480000 });
caught('吨与金额相加冒充吨数', '合计 480,120 吨。', { 库存吨: 120, 货值元: 480000 });
caught('毛利率错分母（毛利÷吨）', '毛利率 20.50%。', { 毛利元: 2460, 库存吨: 12000 });
caught('毛利率错分母（毛利÷单价）', '毛利率 6.15%。', { 毛利元: 246, 售价元每吨: 4000 });
caught('两个吨数相乘冒充金额', '货值 360,000 元。', { 库存吨: 120, 报废吨: 3000 });
caught('吨数差÷10000 冒充元（换算闸）', '差 12.2456 元。', { 入库吨: 123456, 出库吨: 1000 });
caught('万元差写成吨', '涨 2.000 吨。', { 甲万元: 12, 乙万元: 10 });
caught('5 元借数组长度', '少收 5 元。', { 明细: ['a', 'b', 'c', 'd', 'e'] });
caught('5 元借源里 5 吨', '少收 5 元。', { 在库吨: 5 });
caught('8 吨借 12 元−4 元', '多 8 吨。', { 甲元: 12, 乙元: 4 });
caught('客户 noArith 两数相加', '共 3000 元/吨。', price, { noArith: true });
// 10-17 口径复审：三处不得比旧口径松
caught('吨×单价两边都 ≥1000（旧口径不放）', '货值 4,200,000.00 元。', { 库存吨: 1200, 售价元每吨: 3500 });
caught('万元÷吨换算成元每吨（旧口径不放）', '均价 1,200.00 元/吨。', { 货值万元: 12, 在库吨: 100 });
caught('万元与元混算百分比（旧口径不放）', '占 50.00%。', { 甲万元: 12, 乙元: 240000 });
passes('吨×元每吨→元', '货值 480,000.00 元。', { 在库吨: 120, 售价元每吨: 4000 });
passes('元÷吨→元每吨', '均价 4,000.00 元/吨。', { 在库吨: 120, 货值元: 480000 });
passes('元÷元每吨→吨', '折合 120.000 吨。', { 货值元: 480000, 售价元每吨: 4000 });
passes('同单位吨差', '差 12.500 吨。', { 入库吨: 20.5, 出库吨: 8 });
passes('同单位元差', '差 24,600.00 元。', { 营收元: 342000, 成本元: 317400 });
passes('同单位万元差', '涨 2.000 万元。', { 甲万元: 12, 乙万元: 10 });
passes('元差换算万元', '差 2.460 万元。', { 营收元: 342000, 成本元: 317400 });
passes('单价差写元每吨', '价差 1,000.00 元/吨。', price);
passes('单价差写「元」', '要涨 1,000.00 元才持平。', price);
passes('毛利÷营收＝毛利率', '毛利率 7.19%。', { 毛利元: 24600, 营收元: 342000 });
passes('吨÷吨同单位百分比', '占 3.33%。', { 入库吨: 10, 出库吨: 300 });
passes('比值无单位', '是 2.50 倍。', { 甲元: 5000, 乙元: 2000 });
passes('5 吨对源里的 5 吨', '共 5 吨。', { 在库吨: 5 });
passes('5 元对源里的 5 元', '少收 5 元。', { 差元: 5 });
passes('差 2 吨（同单位）', '差 2 吨。', { 入库吨: 10, 出库吨: 8 });
// 问049-2：未来单与在库两本账，跨账相加相减不算一步算出
caught('在库 150＋未来单 200＝350 吨（跨账相加）', '合计 350 吨。', { 在库吨: 150, 未来单吨: 200 });
caught('未来单 200−在库 150＝50 吨（跨账相减）', '差 50 吨。', { 在库吨: 150, 未来单吨: 200 });
caught('问049-3 小整数：在库 12 吨＋未来单 15 吨＝27 吨', '合计 27 吨。', { 在库吨: 12, 未来单吨: 15 });
passes('问049-3 对照：在库甲 12＋在库乙 15＝27 吨', '在库合计 27 吨。', { 在库甲吨: 12, 在库乙吨: 15 });
passes('对照：未来单＋未来单', '未来单合计 350 吨。', { 未来单甲吨: 150, 未来单乙吨: 200 });
passes('对照：在库＋在库', '在库合计 350 吨。', { 在库甲吨: 150, 在库乙吨: 200 });
passes('对照：原样报未来合计', '未来单合计 350 吨。', { 在库吨: 150, 未来单吨: 200, 未来单合计吨: 350 });
passes('客户 noArith 工具给的两数之和（sumOnly）', '合计 3000。', price, { noArith: true, sumOnly: [1000, 2000] });
if (!MUT) {
  const reds = Object.keys(MUTS).map(k => {
    const o = require('child_process').spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2302_MUT: k }), encoding: 'utf8', timeout: 120000 });
    const red = o.status !== 0 && /❌/.test(o.stdout) && !/撤修锚点没找到/.test(o.stdout);
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后' + (red ? '变红' : '没变红'));
    if (!red) bad++;
    return red;
  });
  console.log(bad ? '\n❌ d2302 有 ' + bad + ' 处不过' : '\n✅ d2302 正例反例全过，反证 ' + reds.filter(Boolean).length + '/' + reds.length + ' 全红');
}
process.exit(bad ? 1 : 0);
