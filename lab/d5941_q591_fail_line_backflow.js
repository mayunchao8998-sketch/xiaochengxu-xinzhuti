// -*- coding: utf-8 -*-
// d5941 · 问591：失败一行（校对两次不过、取数超时／连接失败／工具出错）当场自动进回流卷，同问465 第 6 条「不好」按钮一条路（留痕标 evalCand），带分诊层。
//   如实说查不到、越权拒答算答对，不进；无痕不记。离线入库脚本 lab/ai_bank/backflow.js 认这几类。
// 判什么：
//   1 unans：校对失败判答不上来，按违反种类分层（lencap→数对说错；pnl→系统没这个数）；mark 带 evalCand＋unansLayer
//   2 unans：超时、连接失败、工具出错（calls 里 toolError）进回流；没查到、拒答、点踩以外的正常回答不带 evalCand
//   3 端到端：桩从不写口径 → 出失败一行，这一条留痕 evalCand=true、unansReason=校对失败、unansLayer=数对说错
//   4 端到端：模型调用超时走失败分支，这一条留痕 unanswered、evalCand=true、unansReason=超时
//   5 端到端：守规的正常回答留痕不带 evalCand、不判答不上来
//   6 backflow：上面两条失败留痕都被收进回流卷，why 带「校对失败」和程序分诊层；正常那条不收
// 反证 D5941_MUT：noback 清空进回流原因→1、2、3、4、6 红；norv 判法不认 reviseFail→1、3、6 红；norec1 失败分支不判→4 红。
// 本机桩，不连线上、不调真模型。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D5941_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const U = require(path.join(AI, 'unans.js'));
const B = require('./ai_bank/backflow');
if (MUT === 'noback') Object.keys(U.BACK).forEach(k => delete U.BACK[k]);
if (MUT === 'norv') { const j0 = U.judge; U.judge = r => j0(Object.assign({}, r, { reviseFail: undefined })); }
const ai = load('cloudfunctions/ai/index.js', MUT === 'norec1' ? { replace: [{ from: "if (action === 'assistant' && !isIncog(action, e, me)) { try { const UA = require('./unans.js'); Object.assign(rec1", to: "if (false) { try { const UA = require('./unans.js'); Object.assign(rec1" }] } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const RV = require(path.join(AI, 'revise.js'));
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const PRE = /系统已按当前身份查好/;
const all = p => p.messages.map(m => String(m.content || '')).join('\n');
const lastUser = p => { const us = p.messages.filter(m => m.role === 'user'); return String((us[us.length - 1] || {}).content || ''); };
let MODE = 'obey';
llm._setModel(async p => {
  if (MODE === 'timeout') throw new Error('模型调用超时（总预算用尽）');
  const txt = all(p), uq = lastUser(p), toolsOn = (p.tools || []).length > 0;
  const hasData = PRE.test(uq) || p.messages.some(m => m.role === 'tool');
  let msg;
  if (!hasData && toolsOn) msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getOutbound', arguments: '{}' } }] };
  else {
    const lead = (txt.match(/【口径】回答第一句要写明：([^\n]*)/) || [])[1] || '';
    msg = { role: 'assistant', content: MODE === 'obey' ? (lead ? lead + '\n' : '') + '共发货 102.000 吨。' : '好的。' };
  }
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
const logs = () => (S.ailogs || []).filter(l => l && l.action === 'assistant');
const ask = async (q, mode) => { MODE = mode; seed(S); S.ai_memory = []; S.ailogs = []; as('o-a'); let r; try { r = await ai.main({ action: 'assistant', question: q }); } catch (x) { r = { thrown: x }; } const ls = logs(); return { d: (r && r.data) || r || {}, log: ls[ls.length - 1] || {} }; };
(async () => {
  // 1
  let u = U.judge({ ok: true, reviseFail: ['lencap'] });
  ok(u.reason === '校对失败' && u.layer === U.L.say, '1 超篇幅两次不过 → 校对失败，层＝数取对了说错了（' + u.reason + '／' + u.layer + '）');
  ok(U.judge({ ok: true, reviseFail: ['pnl'] }).layer === U.L.nodata, '1 没取到数还下赚亏 → 层＝系统没这个数');
  const mk = U.mark({}, u);
  ok(mk.evalCand === true && mk.unansLayer === U.L.say && mk.unanswered === true, '1 mark 带 evalCand、unansLayer（同点踩一条路）');
  // 2
  const ev = r => U.mark(r, U.judge(r)).evalCand === true;
  ok(ev({ ok: false, err: '模型调用超时（总预算用尽）' }), '2 超时进回流');
  ok(ev({ ok: true, calls: [{ error: 'ECONNRESET' }] }), '2 连接失败进回流');
  ok(ev({ ok: true, calls: [{ toolError: true, tool: 'getStock', why: '读库出错' }] }), '2 工具出错（toolError）进回流');
  ok(!ev({ ok: true, calls: [{ output: '这个规格没查到' }], toolArgs: [{ tool: 'getStock' }] }) && !ev({ ok: true, refused: true }) && !ev({ ok: true, calls: [{ output: '共 12 吨' }] }), '2 如实说没查到、越权拒答、正常回答都不进');
  ok(!ev({ ok: true, incog: true, reviseFail: ['lencap'] }), '2 无痕不记');
  // 3
  let a = await ask('最近出了多少货', 'never');
  ok(String(a.d.text) === RV.FAIL_LINE, '3 桩从不写口径 → 出失败一行');
  ok(a.log.evalCand === true && a.log.unansReason === '校对失败' && a.log.unansLayer === U.L.say && a.log.unanswered === true, '3 这条留痕进回流卷（evalCand ' + a.log.evalCand + '，' + a.log.unansReason + '，' + a.log.unansLayer + '）');
  const failRow = Object.assign({ q: '最近出了多少货', role: 'admin' }, a.log);
  // 4
  a = await ask('本月销售情况', 'timeout');
  ok(a.log.unanswered === true && a.log.evalCand === true && a.log.unansReason === '超时', '4 超时走失败分支，留痕进回流卷（' + a.log.unansReason + '，evalCand ' + a.log.evalCand + '）');
  const toRow = Object.assign({ q: '本月销售情况', role: 'admin' }, a.log);
  // 5
  a = await ask('最近出了多少货', 'obey');
  ok(String(a.d.text) !== RV.FAIL_LINE && a.log.evalCand !== true && a.log.unanswered !== true, '5 守规的正常回答不进回流（evalCand ' + a.log.evalCand + '）');
  const okRow = Object.assign({ q: '今天库存多少', role: 'admin' }, a.log);
  // 6
  const add = B.pick([failRow, toRow, okRow], []);
  const w1 = (add.find(x => /出了多少货/.test(x.q)) || {}).why || '';
  ok(add.length === 2 && /校对失败/.test(w1) && w1.indexOf('程序分诊：' + U.L.say) >= 0, '6 回流卷收进两条失败、带分诊层，正常那条不收（' + add.length + '；' + w1.slice(0, 40) + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
