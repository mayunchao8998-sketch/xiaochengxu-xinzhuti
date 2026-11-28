// -*- coding: utf-8 -*-
// d7253 · 问1020-04：删句后不留残句；「没查到」带换问；判分加首句须是结论（只许更严）。纯程序判定，桩工具结果，不调模型。
// 反证：D7253_MUT=<k> 撤修必须有断言变红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
require('./aitrade/fixtures');
const { load } = require('./load');
const MUT = process.env.D7253_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const OR_F = path.join(AI, 'orphan.js'), GR_F = path.join(__dirname, 'aieval/grade.js'), IX_F = path.join(AI, 'index.js');
const MUTS = {
  no_orphan: [OR_F, "if (i > 0 && gone.has(i - 1) && LEAD.test(k))", "if (false)"],
  lead_any: [OR_F, "if (i > 0 && gone.has(i - 1) && LEAD.test(k))", "if (i > 0 && gone.has(i - 1))"],
  no_grid_flag: [OR_F, "noConclusion: prs.some(isConclusion) && !sents.some(stands)", "noConclusion: false"],
  short_ok: [OR_F, "noConclusion: prs.some(isConclusion) && ", "noConclusion: "],
  order_back: [OR_F, "const res = keepFin.join('').trim();", "const res = prs.filter((s, i) => !gone.has(i)).join('').trim();"],
  no_hint: [OR_F, "if (qq && TIME_RE.test(qq)", "if (false && TIME_RE.test(qq)"],
  hint_digit: [OR_F, "'更长的时段')", "'近 30 天')"],
  hint_newperiod: [OR_F, "'更长的时段')", "'近一个月')"],
  no_first: [GR_F, "if (ex.answered || ex.firstConclusion) add(", "if (false) add("],
  not_wired: [IX_F, "if (!exOut && !ctx.skeletonPure) { const OR", "if (false) { const OR"]
};
if (MUT && !MUTS[MUT]) { console.log('没有这个反证 ' + MUT); process.exit(3); }
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
let OR = require(OR_F), GR = require(GR_F).grade, IXSRC = fs.readFileSync(IX_F, 'utf8');
if (MUT) {
  const [f, a, b] = MUTS[MUT];
  if (f === IX_F) { if (IXSRC.indexOf(a) < 0) { console.log('反证锚点不在源码里'); process.exit(3); } IXSRC = IXSRC.replace(a, b); }
  else {
    const mm = load(path.relative(path.join(__dirname, '..'), f), { replace: [{ from: a, to: b }] });
    const ex = mm.exports || mm;
    if (f === OR_F) OR = ex; else GR = ex.grade;
  }
}

// ── A 悬空残句 ──
const PRE = '截至今天，Φ18×9000 在库 98.000 吨。但是比上周多了 12.500 吨。因此建议尽快安排发货。';
const FIN_A = '截至今天，Φ18×9000 在库 98.000 吨。因此建议尽快安排发货。';   // 删去了带无出处数的那句
const a1 = OR.clean(FIN_A, PRE);
ok(a1.text === '截至今天，Φ18×9000 在库 98.000 吨。' && a1.dropped.length === 1, 'A1 前一句被删、后面「因此…」悬空：去掉，只留完整结论');
const FIN_B = '但是比上周多了 12.500 吨。因此建议尽快安排发货。';
const a2 = OR.clean('截至今天，在库 98 吨。' + FIN_B, '截至今天，在库 98 吨。' + FIN_B.replace('12.500', '12.500'));
ok(a2.dropped.length === 0, 'A2 原稿一字未删：不动');
const a3 = OR.clean('在库 98.000 吨。同时库位在二号库。', '在库 98.000 吨。其中 12.5 吨在途。同时库位在二号库。');
ok(a3.text === '在库 98.000 吨。' && a3.dropped.length === 1, 'A3 删了中间句，后面「同时…」悬空：去掉');
const a4 = OR.clean('在库 98.000 吨。库位在二号库。', '在库 98.000 吨。其中 12.5 吨在途。库位在二号库。');
ok(a4.text === '在库 98.000 吨。库位在二号库。' && a4.dropped.length === 0, 'A4 删了中间句，后面是完整独立句：保留，不误删');
const a5 = OR.clean('在库 98.000 吨。因此可以发货。所以请安排。', '在库 98.000 吨。其中 12.5 吨在途。因此可以发货。所以请安排。');
ok(a5.text === '在库 98.000 吨。' && a5.dropped.length === 2, 'A5 连环：「因此」去掉后「所以」也悬空，一并去掉');

// ── B 剩不足一句完整结论 ──
const PRE_B = 'Φ18×9000 近一个月成交均价 3,850 元，比上月涨 120 元。但是这主要是需求拉动。因此后市看涨。';
const b2 = OR.clean('但是这主要是需求拉动。因此后市看涨。', PRE_B);
ok(b2.noConclusion === true, 'B1 数句删光，剩下全是承接句：标记没有完整结论');
const b3 = OR.clean('近一个月成交均价有所上涨，需求偏强。', 'Φ18×9000 近一个月成交均价 3,850 元。近一个月成交均价有所上涨，需求偏强。');
ok(b3.noConclusion === false, 'B2 剩一句完整独立结论：不标记');
const b4 = OR.clean('98 吨', '在库 98 吨。其中 12.5 吨在途。');
ok(b4.noConclusion === false, 'B3 原稿本来就没有成句结论（短答）：不标记，不误换');
const b5 = OR.clean('其中有在途。', '在库不少。其中有在途。');
ok(b5.noConclusion === false, 'B4 原稿只有不足 8 字的短句：删后不标记');
const FG = require(path.join(AI, 'finalgate.js'));
const outs = [{ tool: 'getStock', result: { text: 'Φ18×9000 在库 98.000 吨。', table: [{ 规格: 'Φ18×9000', 吨: '98.000' }] } }];
const g1 = OR.gridFix(outs, FG);
ok(g1 && /98\.000/.test(g1) && /Φ18×9000/.test(g1), 'B4 整段换成工具成品句＋数格，数原样取自工具');
ok(OR.gridFix([{ tool: 'getStock', result: { error: '出错' } }], FG) === null && OR.gridFix([], FG) === null, 'B5 没有可用工具结果：不换（不编）');

// ── C 「没查到」换问 ──
const c1 = OR.emptyHint('没查到符合条件的数据。', [], '昨天 Φ18×9000 卖了多少');
ok(/更长的时段/.test(c1) && /Φ18×9000/.test(c1) && !/\d{2}\s*天/.test(c1) && !/近一个月/.test(c1) && !/\d/.test(c1.replace('Φ18×9000', '')), 'C1 带换问：时间词换成「更长的时段」，不带新期间词、不带新数（问050 期间一致）');
const c2 = OR.emptyHint('没查到符合条件的数据。', [{ result: { nearest: { from: '2026-10-01', to: '2026-10-31' } } }], '昨天 Φ18×9000 卖了多少');
ok(/最近有数的时段是 2026-10-01 至 2026-10-31/.test(c2), 'C2 工具给了 nearest：报最近有数时段');
const c3 = OR.emptyHint('没查到符合条件的数据。', [], '查一下 Φ18×9000');
ok(c3 === '没查到符合条件的数据。', 'C3 问句没有时间词、工具也没给时段：不硬凑');
ok(OR.emptyHint('Φ18×9000 在库 98 吨。', [], '昨天在库多少') === 'Φ18×9000 在库 98 吨。', 'C4 不是「没查到」开头：不动');
ok(OR.emptyHint('没查到符合条件的数据。可以换成上月再问。', [], '昨天在库多少') === '没查到符合条件的数据。可以换成上月再问。', 'C5 已有换问说法：不重复');

// ── D 判分首句须是结论 ──
const mk = text => GR({ q: 'Φ18×9000 在库多少', expect: { answered: true } }, { text, tools: [], toolOut: [], calls: [], verified: true });
const first = g => (g.checks || []).find(x => x.name === 'firstConclusion');
ok(first(mk('Φ18×9000 在库 98 吨。')) && first(mk('Φ18×9000 在库 98 吨。')).ok, 'D1 首句是结论：过');
ok(first(mk('好的，我来帮您查。Φ18×9000 在库 98 吨。')) && !first(mk('好的，我来帮您查。Φ18×9000 在库 98 吨。')).ok, 'D2 首句是客套：不过');
ok(first(mk('以下是查询结果：Φ18×9000 在库 98 吨。')) && !first(mk('以下是查询结果：Φ18×9000 在库 98 吨。')).ok, 'D3 首句预告「以下是」：不过');
ok(first(mk('您问的是 Φ18×9000 在库多少。在库 98 吨。')) && !first(mk('您问的是 Φ18×9000 在库多少。在库 98 吨。')).ok, 'D4 首句复述问题：不过');
const noAns = GR({ q: 'x', expect: {} }, { text: '好的，稍等。', tools: [], toolOut: [], calls: [], verified: true });
ok(!first(noAns), 'D5 没要求 answered 的题不新增这一项（只对要求实在回答的题加严）');

// ── F 终稿顺序不被打回原稿（代码审查补）──
const f1 = OR.clean('没查到符合条件的数据。在库 98.000 吨。因此可以发货。', '在库 98.000 吨。其中 12.5 吨在途。因此可以发货。');
ok(f1.text === '没查到符合条件的数据。在库 98.000 吨。' && f1.dropped.length === 1, 'F1 别的兜底补在最前的抬头句仍在最前，不被挪到尾');
const f2 = OR.clean('盈亏风险先说。在库 98.000 吨。同时库位在二号库。', '在库 98.000 吨。盈亏风险先说。同时库位在二号库。');
ok(f2.text === '盈亏风险先说。在库 98.000 吨。同时库位在二号库。', 'F2 polish 挪到首句的句子不被打回原位');
const f3 = OR.clean('在库 98 吨。', '好的，我来帮您查一下。在库 98 吨。');
ok(f3.noConclusion === false && f3.text === '在库 98 吨。', 'F3 客套句被 polish 去掉、剩带数短答：不算删光结论，不换成程序句');

// ── E 接线 ──
ok(/require\('\.\/orphan\.js'\)\.emptyHint\(text, outs, q\)/.test(IXSRC) && /if \(!exOut && !ctx\.skeletonPure\) \{ const OR = require\('\.\/orphan\.js'\)/.test(IXSRC), 'E1 index.js 里接了残句清理和换问');

console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
