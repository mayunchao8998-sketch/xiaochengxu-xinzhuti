// -*- coding: utf-8 -*-
// d7331 问1004-136／137／138／139 第二轮：选工具词表（我名下销售→getMyProfit 展开；补 N 万够不够、够不勾→getCashEnough 展开）、
// 工具侧首句带数（getSpecPriority 无报价、draftPlan 草稿）、评测证据带上程序直出的工具结果。
// 反证：撤掉各条改动，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  myp: ['cloudfunctions/ai/toolsel.js', "|我名下.{0,6}(销售|销量|卖|业绩)')", "')"],
  cash: ['cloudfunctions/ai/toolsel.js', "|\\\\d+\\\\s*万.{0,4}够|够.{0,3}\\\\d+\\\\s*万')", "')"],
  sp: ['cloudfunctions/ai/assistant.js', "pr.rows.length + ' 个规格每天压货利息合计 ' + dailyAll + ' 元，没有报价", "'没有报价"],
  dr: ['cloudfunctions/ai/assistant.js', "rows.length + ' 行草稿' +", "'' +"],
  cs: ['cloudfunctions/ai/finnum.js', "(ok ? '，够，剩 '", "(ok ? '，剩 '"],
  mg: ['cloudfunctions/ai/assistant.js', "；两个以上规格对比用 getMarginCompare'", "'"],
  pp: ['cloudfunctions/ai/assistant.js', "列各卡在哪一步（单号用 getDocStatus", "列各卡哪步（单号用 getDocStatus"],
  sc: ['cloudfunctions/ai/finnum.js', ".map(x => resolveSpec(x) || normSpec(x))", ".map(x => normSpec(x))"],
  fp: ['cloudfunctions/ai/assistant.js', "description: '漏斗：提计划", "description: '问提了的计划卡在哪个环节：提计划"],
  bf: ['cloudfunctions/ai/revise.js', "const bf = o.program ? '' : LAYOUT.bareFirst(t);", "const bf = '';"],
  rk: ['cloudfunctions/ai/index.js', "rv.every(x => x.kind === 'firstnum') && verified", "false && verified"],
  fn: ['cloudfunctions/ai/toolcaliber.js', "return VERDICT_RE.test(t) ?", "return false ?"],
  fw: ['cloudfunctions/ai/index.js', "needNote(n) + require('./toolcaliber.js').firstNote(r)", "needNote(n)"],
  ev: ['cloudfunctions/ai/index.js', "(o.prog || /fallback|:direct|:fast|:pre$/.test(String(ctx.routed || '')) || (o.result && o.result.text && (String(text).indexOf(o.result.text) >= 0 || (String(o.result.text).length > 20 && String(text).indexOf(String(o.result.text).split(/[。\\n]/)[0].slice(0, 24)) >= 0))))", "o.prog"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), TS = require('../cloudfunctions/ai/toolsel.js');
const tools = Object.keys(A.TOOLS).map(n => Object.assign({ name: n }, A.TOOLS[n]));
const has = (q, n, role) => TS.create(role || 'boss', tools, q, [], {}).vis.has(n);
L.ok(has('本周我名下销售多少吨', 'getMyProfit'), '1 「我名下销售多少吨」首轮展开 getMyProfit');
L.ok(has('补 50 万够不够', 'getCashEnough'), '2 「补 50 万够不够」首轮展开 getCashEnough');
L.ok(has('补 50 万够不勾', 'getCashEnough'), '3 「补 50 万够不勾」（错字）首轮展开 getCashEnough');
L.ok(!has('库存够不够卖', 'getCashEnough'), '4 「库存够不够卖」不抢 getCashEnough');
const s = L.src('cloudfunctions/ai/assistant.js'), ix = L.src('cloudfunctions/ai/index.js');
L.ok(s.indexOf("pr.rows.length + ' 个规格每天压货利息合计 ' + dailyAll + ' 元，没有报价") >= 0, '5 getSpecPriority 无报价首句以规格数、利息合计数开头，仍写明没有报价、不给卖出结论');
L.ok(/rows\.length \+ ' 行草稿'/.test(s), '6 draftPlan 草稿首句带行数和吨数');
L.ok(ix.indexOf("(o.prog || /fallback|:direct|:fast|:pre$/.test(String(ctx.routed || '')) || (o.result && o.result.text && (String(text).indexOf(o.result.text) >= 0 || (String(o.result.text).length > 20 && String(text).indexOf(String(o.result.text).split(/[。\\n]/)[0].slice(0, 24)) >= 0))))") >= 0, '7 评测证据带上程序兜底成文（fallback／direct／fast／pre）所依据的工具结果，以及程序在答案里加句后原文已不逐字含工具文字、但首句仍在的工具结果（Zb7f3eb）');
L.ok(/'，够，剩 ' \+ wan\(left - need\) \+ ' 万元。' : '，不够，差 '/.test(L.src('cloudfunctions/ai/finnum.js')) || /\? '，够，剩 '/.test(L.src('cloudfunctions/ai/finnum.js')), '8 getCashEnough 成品首句「要 N 万元，可用 M 万元，够，剩…」：结论词放在带数的首句里，不再以「够，」开头（真模型把它拆成独立的「够。」，首句没数；Ze4fd10）');
L.ok(/让价无单独数；两个以上规格对比用 getMarginCompare/.test(s), '9 getMargin 描述写明边界：两个以上规格对比用 getMarginCompare');
L.ok(/在途计划按客户、业务员列各卡在哪一步（单号用 getDocStatus，等着批用 getApprovals，漏斗用 getFunnel）/.test(s), '10 getPlanProgress 描述认「卡在哪一步」、漏斗才去 getFunnel');
L.ok(['boss', 'keeper'].every(r => { const t = tools.length && TS.create(r, tools, 'Φ18×9000和Φ20×12000的毛利比一下', [], {}); return t.vis.has('getMarginCompare') && t.vis.has('getMargin'); }), '11 两规格毛利对比问句：getMarginCompare 与 getMargin 同轮展开');
L.ok(TS.create('boss', tools, '在途计划卡在哪一步', [], {}).vis.has('getPlanProgress'), '12 「卡在哪一步」展开 getPlanProgress');
const fx = L.src('cloudfunctions/ai/finnum.js');
L.ok(/\.map\(x => resolveSpec\(x\) \|\| normSpec\(x\)\)/.test(fx), '13 getMarginCompare 的 specs 缩写（18*9）走共用的 resolveSpec 归成全名，不逐字比对（Z7e5627）');
{ const sp = require('../cloudfunctions/ai/specs.js'); L.ok(['18*9,20*12'].every(x => x.split(',').map(y => sp.resolveSpec(y)).join() === 'Φ18×9000,Φ20×12000'), '13b 共用解析把 18*9、20*12 归成 Φ18×9000、Φ20×12000'); }
L.ok(/specs: \{ type: 'string', description: '全名如Φ18×9000，逗号分隔' \}/.test(s), '14 getMarginCompare 的 specs 参数描述写明格式');
L.ok(/getFunnel: \{ intent: 'funnel', description: '漏斗：提计划/.test(s) && !/getFunnel: \{[^\n]*计划卡在哪个环节/.test(s), '15 getFunnel 描述（问1091-17 精简后现行「漏斗：提计划…」）不再自称「计划卡在哪个环节」（与 getPlanProgress 抢「卡在哪一步」，Zd0e3a1）');
{
  const RV = require('../cloudfunctions/ai/revise.js');
  const kinds = (t, o) => RV.violations(t, Object.assign({ outs: [], looked: true }, o || {})).map(x => x.kind);
  L.ok(kinds('够。可用 376.770 万元，要 100 万元。').indexOf('firstnum') >= 0, '16 首句只有一个判断词、数在后面：算违反，交回重写（Ze4fd10；凡首句无数的判断词都算，不只「够」）');
  L.ok(kinds('可以。库存 100 吨。').indexOf('firstnum') >= 0 && kinds('不够。差 5 万元。').indexOf('firstnum') >= 0, '16b 「可以」「不够」同样算');
  L.ok(kinds('够，要 100 万元，可用 376 万元。').indexOf('firstnum') < 0 && kinds('库存 100 吨。').indexOf('firstnum') < 0 && kinds('看不了。库存 100 吨。').indexOf('firstnum') < 0, '16c 首句已带数、或只是拒答（走拒答那条）不算');
  L.ok(kinds('够。要 100 万元。', { program: true }).indexOf('firstnum') < 0, '16d 程序拼的骨架答不查');
  L.ok(RV.keepable([{ kind: 'firstnum' }]) && /rv\.every\(x => x\.kind === 'firstnum'\) && verified/.test(ix), '17 重写一次后仍只剩首句无数：沿用原答，不作废整条、不加耗时');
  // 第六轮：Ze4fd10 真调 modelText 本地复现——校对检得出 firstnum（没漏进重写层），是线上快档总预算 12 秒、已用 4.5 秒、剩余 < 9 秒重写窗口被跳过；治在第一次成文
  const TC = require('../cloudfunctions/ai/toolcaliber.js');
  const REAL = '够。要 50 万元，可用 376.77 万元，付完剩 326.77 万元。\n\n额度 500 万元，已用 123.23 万元，可用＝500－123.23＝376.77 万元。取数截至 2026-09-20 10:00。';
  L.ok(kinds(REAL).indexOf('firstnum') >= 0, '18 真调 modelText 校对检得出首句无数（原因不在没进校对，在预算跳过重写）');
  const cashTxt = '要 50.000 万元，可用 376.770 万元，够，剩 326.770 万元。可用＝额度 500.000 － 已用 123.230（万元）。';
  L.ok(/【首句】/.test(TC.firstNote({ text: cashTxt })) && /【首句】/.test(TC.firstNote({ text: '要 5 万元，可用 1 万元，不够，差 4 万元。' })) && TC.firstNote({ text: '库存 100 吨，够卖。' }) === '' && TC.firstNote({ text: '没有报价，每天压货利息 3 元。' }) === '' && TC.firstNote(null) === '', '19 工具结果首句自带结论词才带首句格式行；其余工具结果不带（不分工具名）');
  L.ok(/needNote\(n\) \+ require\('\.\/toolcaliber\.js'\)\.firstNote\(r\)/.test(ix), '20 工具结果出口 tv 带上首句格式行（第一次成文就写对，不靠重写）');
}
L.done(__filename, { fn: 1, fw: 1, bf: 1, rk: 1, sc: 1, fp: 1, myp: 1, cash: 1, sp: 1, dr: 1, ev: 1, cs: 1, mg: 1, pp: 1 });
