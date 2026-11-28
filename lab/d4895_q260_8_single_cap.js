// -*- coding: utf-8 -*-
// d4895 · 问260-8（Claude 品性「简洁」）：问一个数答一行——单数问句回答上限 120 字。问197 纠偏 2：超了不再由程序删句，改为 overCap 报上限 → 递回混元重写一次压短；
//   重写版合格就用重写版，重写后仍超长 → 出 revise.FAIL_LINE 且 verified=false。
// 反证：D4895_MUT=<k>（lencap.js：no_single／loose_q／deny_ok；index.js：no_hook／off／norevise／nofail）撤掉对应修复必须有断言变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D4895_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const LC = path.join(AI, 'lencap.js');
const LC_MUT = {
  no_single: [['const SINGLE_CAP = 120;', 'const SINGLE_CAP = 0;']],
  loose_q: [['t.length > 24 || !SINGLE_Q.test(t) || SINGLE_NOT.test(t)', '!SINGLE_Q.test(t)']],
  deny_ok: [['all.some(o => o.denied)', 'false']]
};
if (LC_MUT[MUT]) { const mm = load('cloudfunctions/ai/lencap.js', { replace: LC_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) }); require.cache[LC] = { id: LC, filename: LC, loaded: true, exports: mm }; }
const IDX_MUT = {
  no_hook: [{ from: "cap: require('./lencap.js').singleCapOf(q0, outs)", to: 'cap: 0' }],
  off: [{ from: 'let rv = RV.violations(text, rvOpt());', to: 'let rv = [];' }],
  norevise: [{ from: 'if (ctx.deadline - Date.now() >= 3000) {\n        try {\n          const res7', to: 'if (false) {\n        try {\n          const res7' }],
  nofail: [{ from: '      rv = RV.violations(text, rvOpt());\n      if (rv.length) {\n        ctx.reviseFail', to: '      rv = [];\n      if (rv.length) {\n        ctx.reviseFail' }]
};
const ai = load('cloudfunctions/ai/index.js', IDX_MUT[MUT] ? { replace: IDX_MUT[MUT] } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const LCM = require(LC);
const RV = require(path.join(AI, 'revise.js'));
const fill = n => Array.from({ length: n }, (_, i) => '补充说明第' + '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未'[i] + '条是一句很普通的话而已。').join('');
const LONG = 'Φ25 现在库存 50.000 吨。' + fill(6) + '部分数量待核。';
const SHORT = '全部规格在库 218.000 吨。部分数量待核。';   // 数用工具结果里的真数，否则核数闸会拒收重写版
(async () => {
  const S1 = LCM.singleCapOf;
  const one = [{ tool: 'getStock', result: {} }];
  ok(S1('Φ25 库存多少吨', one) === 120 && S1('今天出库多少？', one) === 120, '1 单数问句（多少）→ 上限 120');
  ok(S1('Φ25 和 Φ18 库存各多少', one) === 0 && S1('各规格库存多少', one) === 0 && S1('库存明细是多少', one) === 0, '2 要明细／多个对象的问句不收');
  ok(S1('库存多少', one.concat(one)) === 120 && S1('库存多少', one.concat([{ tool: 'getOutbound' }])) === 0 && S1('库存多少', [{ tool: 'getStock', denied: true }]) === 0 && S1('库存多少', []) === 0, '3 同一工具补查仍收；换了工具／被拒／没查 → 不收');
  ok(S1('帮我看看最近这一个月Φ25规格的库存变化情况一共是多少吨', one) === 0, '4 长问句不收');
  const O = (t, o) => LCM.overCap(t, { role: 'sales' }, o);
  ok(LONG.length > 120 && O(LONG, { looked: true, cap: 120 }) === 120 && O(SHORT, { looked: true, cap: 120 }) === 0, '5 单数问句 cap=120：超 120 返回 120，压短版不超（' + LONG.length + ' → ' + SHORT.length + ' 字）');
  const e120 = '库'.repeat(120);
  ok(O(e120, { looked: true, cap: 120 }) === 0 && O(e120 + '字', { looked: true, cap: 120 }) === 120 && O(LONG, { looked: false, cap: 120 }) === 0, '5 边界：恰好 120 字不算超、121 字超；looked 为 false 不检');
  const LONG2 = 'Φ25 现在库存 50.000 吨。' + fill(14);
  ok(O(LONG2, { looked: true }) === 0 && O(LONG2 + LONG2, { looked: true }) === 420, '6 不带 cap 时业务经理上限不变（420）');
  ok(O(LONG2, { looked: true, cap: 9999 }) === 0 && O(LONG2 + LONG2, { looked: true, cap: 9999 }) === 420, '7 cap 只能收紧不能放宽');
  ok(LCM.capText === undefined, '7 capText 已删除，程序不再改模型的句子');
  seed(S);
  let FIRST = LONG, SECOND = SHORT, REVISE = 0, NOTE = '';
  const userOf = p => (p.messages || []).filter(m => m.role === 'user').map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
  llm._setModel(async p => {
    const hasTool = p.messages.some(m => m.role === 'tool');
    const isRev = /上一版回答违反了/.test(userOf(p));
    if (isRev) { REVISE++; NOTE = userOf(p); }
    const msg = !hasTool && !isRev ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getStock', arguments: '{}' } }] } : { role: 'assistant', content: isRev ? SECOND : FIRST };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
  });
  const ask = async (who, q, first, second) => { FIRST = first; SECOND = second; REVISE = 0; NOTE = ''; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
  const nf = t => (String(t || '').match(/补充说明第/g) || []).length;
  const d1 = await ask('o-sA', 'Φ25 库存多少吨', LONG, SHORT), n1 = NOTE, r1 = REVISE;
  ok(r1 === 1 && /120 字/.test(n1) && n1.indexOf('补充说明第甲条') >= 0, '8 线上：业务经理问单数超 120 → 递回混元重写一次，提示带 120 字和上一版回答（重写 ' + r1 + ' 次）');
  ok(nf(d1.text) === 0 && String(d1.text).indexOf('全部规格在库 218.000 吨') >= 0, '8 线上：最终回答是模型压短的那版（补充句 ' + nf(d1.text) + ' 条）；程序在后面追加的风险／建议行不在此限');
  ok(/全部规格在库 218\.000 吨/.test(d1.text) && /待核|没核上/.test(d1.text), '9 线上：重写后数和未核声明还在');
  const d2 = await ask('o-sA', 'Φ25 库存怎么样', LONG, SHORT);
  ok(REVISE === 0 && nf(d2.text) === 6, '8 线上：非单数问句上限仍 420，123 字不触发重写，原样保留（补充句 ' + nf(d2.text) + ' 条，重写 ' + REVISE + ' 次）');
  const d3 = await ask('o-sA', 'Φ25 库存多少吨', LONG, LONG);
  ok(REVISE === 1 && String(d3.text || '').indexOf('全部规格在库 218.000 吨（2 个规格）') === 0 && String(d3.text).indexOf('Φ20×12000') > 0 && nf(d3.text) === 0 && String(d3.text) !== RV.FAIL_LINE && String(d3.text).indexOf('50.000') < 0 && !d3.revFail && d3.verified === false && (d3.unverified || []).indexOf('50.000') >= 0, '8 线上：重写后仍超 120 → 问666 程序骨架答（工具成品句＋数据行，无模型残句，不是失败一行）；模型写的 50.000 没核上，不进正文、仍标未核（重写 ' + REVISE + ' 次，「' + String(d3.text || '').slice(0, 20) + '」）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
