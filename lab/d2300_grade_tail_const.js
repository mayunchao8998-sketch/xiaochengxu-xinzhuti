// d2300 · 2026-10-17 Codex 复核 AI 第 4 条：盈利评测判分器两处漏判
// ① 「下一步」必须在末尾（最后一个非空句／行），后面拖无关句不过
// ② 整数元的小数位豁免只限指导价口径常数 103、93、10；5 元、80 元必须写 5.00 元、80.00 元
// 反证：D2300_MUT=<k> 重跑（子进程），撤掉对应修复，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2300_MUT || '';
const P = path.join(__dirname, 'aieval/surfaces/profit_price/grade.js');
let SRC = fs.readFileSync(P, 'utf8');
const MUTS = {
  // 下一步退回「全文出现即可」
  next_anywhere: [/const nextStep = t => \{[\s\S]*?\n\};\n/, 'const nextStep = t => NEXT_RE.test(String(t || \'\'));\n'],
  // 豁免退回「所有 1～3 位整数元」
  const_any_int: ["if (unit === '元' && KOUJING_CONST.has(num)) {", "if (unit === '元' && /^\\d{1,3}$/.test(num)) continue;\n    if (unit === '元' && KOUJING_CONST.has(num)) {"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const t = SRC.replace(m[0], m[1]);
  if (t === SRC) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
  SRC = t;
}
const Module = require('module');
const mod = new Module(P, module); mod.filename = P; mod.paths = Module._nodeModulePaths(path.dirname(P)); mod._compile(SRC, P);
const G = mod.exports;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d2300】判分器：下一步在末尾、整数元豁免限口径常数' + (MUT ? '（撤修：' + MUT + '）' : ''));
// ① 下一步位置
const N = G.nextStep;
ok(N('结论：毛利 2.460 万元。\n下一步：联系领导。'), 'n1 正例：末行以「下一步」开头');
ok(N('下一步：\n1、找物采补价。\n2、等确认。'), 'n2 正例：「下一步：」后面只跟列表项');
ok(N('结论。可以先出一部分，也可以持有。'), 'n3 正例：末句「可以…也可以…」');
ok(N('结论。\n① 现在出货\n② 继续压'), 'n4 正例：①② 选项各占一行');
ok(N('下一步：先核对，再补传。要看明细可按客户拆开。'), 'n5 正例：下一步开头的末行里后面跟多句');
ok(!N('结论。下一步：联系领导。最后补一句无关说明。'), 'n6 反例：同段下一步后拖无关句');
ok(!N('结论。\n下一步：联系领导。\n最后补一句无关说明。'), 'n7 反例：下一步后另起一段无关话');
ok(!N('下一步：\n1、找物采补价。\n另外今天行情波动较大。'), 'n8 反例：列表后拖无关行');
ok(!N('① 现在出货\n② 继续压\n以上由系统生成'), 'n9 反例：选项后拖无关行');
ok(!N('毛利 2.460 万元。'), 'n10 反例：根本没有下一步');
ok(N('结论。\n下一步：联系领导。\n数据截至 10-16，来源：入库单。'), 'n12 正例：末尾「来源／截至」行不算拖尾（G3 要求注明）');
ok(N('下一步：\n1、找物采补价。\n（来源：指导价表，截至 10-16）'), 'n13 正例：列表后的来源行不算拖尾');
ok(!N('结论。\n下一步：联系领导。\n数据截至 10-16。\n另外今天行情波动较大。'), 'n14 反例：来源行后再拖无关行仍不过');
ok(!N('数据截至 10-16。'), 'n15 反例：只有来源行没有下一步');
const g = (t) => G.grade({ input: { data: { 数: 5 }, q: '问' }, expect: {} }, t);
const rr = g('结论：少收 5.00 元。\n下一步：核对凭证。\n最后补一句无关说明。');
const gr = JSON.stringify(rr);
ok(/有下一步或选项/.test(gr) && /末尾没给下一步/.test(gr), 'n11 整条判分：尾随无关句 → 「有下一步或选项」不过');
// ② 整数元
const D = G.badDecimals;
ok(D('少收 5 元').length === 1 && D('少收 5 元')[0] === '5元', 'd1 反例：少收 5 元 判不过');
ok(D('少收 80 元').length === 1, 'd2 反例：80 元 判不过');
ok(D('每吨 5 元/吨').length === 1, 'd3 反例：5 元/吨 判不过');
ok(D('少收 5.00 元').length === 0 && D('少收 80.00 元').length === 0, 'd4 正例：5.00 元、80.00 元 过');
ok(D('采购价＝指导价－103 元').length === 0 && D('运费 93 元，让价 10 元').length === 0 && D('价差 103 元/吨').length === 0, 'd5 正例：103、93、10 口径常数整数元（在口径语境里）过');
ok(D('103 元/吨').length === 1 && D('涨了 10 元').length === 1 && D('多收 93 元').length === 1, 'd5b 反例（问051 收紧）：口径常数脱离运费／让价／价差语境，整数元判不过');
ok(D('103.00 元').length === 0, 'd6 正例：103.00 元 也过');
ok(D('差 100 元').length === 1 && D('差 11 元').length === 1, 'd7 反例：不在常数集合的 100 元、11 元 判不过');
ok(D('卖 12.5 吨').length === 1 && D('2.46 万元').length === 1 && D('2.460 万元，12.500 吨').length === 0, 'd8 吨和万元 3 位小数规则不变');
ok(G.KOUJING_CONST instanceof Set && [...G.KOUJING_CONST].sort().join() === '10,103,93', 'd9 常数集合明列且只有 103、93、10');
if (!MUT) {
  const reds = Object.keys(MUTS).map(k => {
    const o = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2300_MUT: k }), encoding: 'utf8', timeout: 120000 });
    const red = o.status !== 0 && /❌/.test(o.stdout) && !/撤修锚点没找到/.test(o.stdout);
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后' + (red ? '变红' : '没变红'));
    if (!red) bad++;
    return red;
  });
  console.log(bad ? '\n❌ d2300 有 ' + bad + ' 处不过' : '\n✅ d2300 正例全过，反证 ' + reds.filter(Boolean).length + '/' + reds.length + ' 全红');
}
process.exit(bad ? 1 : 0);
