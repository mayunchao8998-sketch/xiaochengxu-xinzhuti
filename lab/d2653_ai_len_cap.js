// d2653 · 清单 19：按岗位的答案长度上限（只在查过数的回答上）。问197 纠偏 2：超长不再由程序删句（capText 已删），改为 overCap 只报上限字数 → 把「违反的原则＋上一版回答」递回混元重写一次压短；
//   重写版合格就用重写版，重写后仍超长 → 出 revise.FAIL_LINE 且 verified=false。
// 公司领导 260、业务经理 420、库管物采运维 360、客户 240；写材料（没查数）不受限；闻喜库等没定上限的岗位不检。
// 反证：D2653_MUT=<k> 重跑，撤掉对应修复必须有断言变红（lencap.js：no_cap／ge／ignore_looked／no_min；index.js：off／norevise／nofail）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D2653_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const LC = path.join(AI, 'lencap.js');
const LC_MUT = {
  no_cap: [['return (!cap || t.length <= cap || !(o && o.looked)) ? 0 : cap;', 'return 0;']],
  ge: [['t.length <= cap', 't.length < cap']],
  ignore_looked: [['|| !(o && o.looked)) ? 0 : cap', ') ? 0 : cap']],
  no_min: [['Math.min(base, (o && o.cap) || base)', 'base']]
};
if (LC_MUT[MUT]) { const mm = load('cloudfunctions/ai/lencap.js', { replace: LC_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) }); require.cache[LC] = { id: LC, filename: LC, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; }
const IDX_MUT = {
  off: [{ from: 'let rv = RV.violations(text, rvOpt());', to: 'let rv = [];' }],
  norevise: [{ from: 'if (ctx.deadline - Date.now() >= 3000) {\n        try {\n          const res7', to: 'if (false) {\n        try {\n          const res7' }],
  nofail: [{ from: '      rv = RV.violations(text, rvOpt());\n      if (rv.length) {\n        ctx.reviseFail', to: '      rv = [];\n      if (rv.length) {\n        ctx.reviseFail' }]
};
const ai = load('cloudfunctions/ai/index.js', IDX_MUT[MUT] ? { replace: IDX_MUT[MUT] } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const LCM = require(LC);
const RV = require(path.join(AI, 'revise.js'));
const fill = n => Array.from({ length: n }, (_, i) => '补充说明第' + '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未'[i] + '条是一句很普通的话而已。').join('');
const LONG = '库存有货。' + fill(18) + '部分数量待核。';              // 约 318 字：领导（260）超，业务经理（420）不超
const LONG_S = '库存有货。' + fill(18) + fill(18) + '部分数量待核。';   // 约 620 字：各岗位都超
const SHORT = '库存有货，Φ25 在库。部分数量待核。', KEY = '库存有货，Φ25 在库';   // 程序后段会把「待核」换成固定的未核声明，认模型压短的主句
const me = r => ({ role: r });
(async () => {
  // 单元：overCap 只检不改，超了返回上限字数，没超／不检返回 0
  const O = (r, t, o) => LCM.overCap(t, me(r), o);
  ok(O('boss', LONG, { looked: true }) === 260 && O('sales', LONG_S, { looked: true }) === 420 && O('keeper', LONG_S, { looked: true }) === 360 && O('guest', LONG_S, { looked: true }) === 240, '1 超长：领导 260、业务经理 420、库管 360、客户 240，返回上限字数（' + LONG.length + '／' + LONG_S.length + ' 字）');
  ok(O('boss', '库存有货。' + fill(3), { looked: true }) === 0 && O('sales', LONG, { looked: true }) === 0, '1 没超上限的不检');
  const exact = '库' + '字'.repeat(259);
  ok(exact.length === 260 && O('boss', exact, { looked: true }) === 0 && O('boss', exact + '字', { looked: true }) === 260, '1 边界：恰好等于上限不算超，多一字才超');
  ok(O('boss', LONG, { looked: false }) === 0 && O('boss', LONG) === 0, '1 没查过数（写材料类）不受限');
  ok(O('wenxi', LONG_S, { looked: true }) === 0 && O('nobody', LONG_S, { looked: true }) === 0, '1 没定上限的岗位不检（闻喜库不碰）');
  ok(O('sales', LONG_S, { looked: true, cap: 120 }) === 120 && O('sales', LONG_S, { looked: true, cap: 9999 }) === 420, '1 单数问句 cap 只能收紧不能放宽');
  ok(LCM.capText === undefined, '1 capText 已删除，程序不再改模型的句子');
  ok(LCM.CAP.boss <= 400 && LCM.CAP.sales <= 600 && LCM.CAP.keeper <= 600 && LCM.CAP.purchase <= 600 && LCM.CAP.admin <= 600 && LCM.CAP.guest <= 400, '4 各岗位上限都不松于守则建议（查数 150 上下、写材料 400–600）');
  // 整链
  seed(S);
  let mode = 'look', FIRST = LONG, SECOND = SHORT, REVISE = 0, NOTE = '';
  const userOf = p => (p.messages || []).filter(m => m.role === 'user').map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
  llm._setModel(async p => {
    const hasTool = p.messages.some(m => m.role === 'tool');
    const isRev = /上一版回答违反了/.test(userOf(p));
    if (isRev) { REVISE++; NOTE = userOf(p); }
    const msg = mode === 'look' && !hasTool && !isRev ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getStock', arguments: '{}' } }] } : { role: 'assistant', content: isRev ? SECOND : FIRST };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
  });
  const ask = async (who, q, first, second) => { FIRST = first; SECOND = second; REVISE = 0; NOTE = ''; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
  const Q = 'Φ25 的库存怎么样';
  // 领导：超长 → 递回重写一次（提示带上限 260 和上一版回答），模型压短的那版成为最终回答
  const dB = await ask('o-bT', Q, LONG, SHORT);
  ok(REVISE === 1 && /260 字/.test(NOTE) && NOTE.indexOf('补充说明第甲条') >= 0, '5 线上：公司领导超长 → 递回混元重写一次，提示里带上限 260 字和上一版回答（重写 ' + REVISE + ' 次）');
  ok(String(dB.text || '').indexOf(KEY) >= 0 && String(dB.text).indexOf('补充说明第') < 0 && String(dB.text).length <= 272, '5 线上：最终回答是模型压短的那版（' + String(dB.text || '').length + ' 字），不是程序删句');
  // 并入前 HEAD 侧原意（续合并3）：缺货「风险／建议」两行是程序追加的、不受长度上限；上限只卡模型写的正文
  {
    // judgeTail 回包存在性由 judgeTail 专项演练核（本件新夹具模型正文含「有货」，不触发缺货追加行）
    const bodyOf = (d) => String(d.text || '').split(String(d.judgeTail || '\u0000')).join('');
    ok(bodyOf({ text: '查到了。' + '编'.repeat(400) + '\n风险：编造 999 吨' }).length > 272, '5 反证 伪造「风险：」不算程序追加行：正文仍超帽（红）');
    ok(bodyOf({ text: '正文\n风险：甲\n建议：乙', judgeTail: '\n风险：丙\n建议：乙' }) === '正文\n风险：甲\n建议：乙', '5 反证 追加行与回包原文不一致：不扣除'); }
  // 两次都超长 → 问666：工具表行在手，出程序骨架答（工具成品句＋数据行），不带模型残句、不是失败一行
  const dF = await ask('o-bT', Q, LONG, LONG);
  ok(REVISE === 1 && String(dF.text || '').indexOf('全部规格在库 218.000 吨（2 个规格）') === 0 && String(dF.text).indexOf('Φ20×12000') > 0 && String(dF.text).indexOf('补充说明第') < 0 && String(dF.text) !== RV.FAIL_LINE && !dF.revFail && dF.verified === true, '5 线上：重写后仍超长 → 最终回答是程序骨架答（工具成品句＋数据行，无模型残句，不是失败一行）且不标 revFail（重写 ' + REVISE + ' 次，「' + String(dF.text || '').slice(0, 20) + '」）');
  // 业务经理：318 字没超 420 → 不重写，原样；620 字超 → 重写，提示带 420
  const dS = await ask('o-sA', Q, LONG, SHORT);
  ok(REVISE === 0 && String(dS.text || '').indexOf('补充说明第甲条') >= 0 && String(dS.text).indexOf(KEY) < 0, '5 线上：业务经理上限更宽，318 字不触发重写，原样保留（重写 ' + REVISE + ' 次）');
  const dS2 = await ask('o-sA', Q, LONG_S, SHORT);
  ok(REVISE === 1 && /420 字/.test(NOTE) && String(dS2.text || '').indexOf(KEY) >= 0, '5 线上：业务经理超 420 → 重写，提示带 420 字（重写 ' + REVISE + ' 次）');
  mode = 'write';
  const dW = await ask('o-bT', '帮我写一段给客户的欢迎词', LONG, SHORT);
  ok(REVISE === 0 && String(dW.text || '').length >= LONG.length - 2, '6 线上：写材料（没查数）不受限，不触发重写（' + String(dW.text || '').length + ' 字）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
