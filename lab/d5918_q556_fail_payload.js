// -*- coding: utf-8 -*-
// d5918 · 问556：校对失败（revise 重写后仍不过）只出失败回包——一行原因，不带数格、出处、追问、按此提、图表、链接、研判尾巴；
//   不再叫用户「换个问法」；回包带 revFail 让前端只出「重试」；留痕有 reviseKinds／reviseFail 和重写稿字数、核数结果。
// 场景同 d4904 的 2b：记住常看规格后问批次明细，模型两次都不写口径 → 校对失败。
//   问666 ①（G08）改：手里有工具成品句＋数据行时，软类违反（缺口径）改出骨架答，不再出失败回包；失败回包只剩硬失败（口径说反 policy、没取数下盈亏结论 pnl）。
//   所以本演练分两段：A 软类（不写口径）→ 骨架答（不是失败一行、不标 revFail、模型残句不进正文）；B 硬类（模型两次都把口径说反）→ 失败回包，原 1、3～8 断言原样保留。
// 反证：D5918_MUT=<k> 撤掉对应修复必须有断言变红（a 撤失败短路出口；b 撤白名单（失败也带数格出处）；c 兜底句改回「请换个问法」；d 撤留痕探针）。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D5918_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rep = (p, pairs) => { const mm = load('cloudfunctions/ai/' + p, { replace: pairs.map(a => ({ from: a[0], to: a[1] })) }); const f = path.join(AI, p); require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; };
if (MUT === 'b') rep('failpay.js', [["const d = {\n    intent", "const d = { cells: [{ k: '吨', v: '1' }], csrc: ['出处'], fups: ['追问'], hsig: 'x',\n    intent"]]);
if (false) rep('revise.js', [["我先不报。'", "我先不报，请换个问法再问一次。'"]]);
const IDXR = {
  a: [["if (ctx.reviseFail) return done(require('./failpay.js')", "if (false) return done(require('./failpay.js')"]],
  d: [["reviseLen: require('./lencap.js').visibleLen(t7), reviseCheck: chk7.length, reviseAdopted: !chk7.length", "x: 0"]]
}[MUT];
const ai = load('cloudfunctions/ai/index.js', IDXR ? { replace: IDXR.map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
let SEEN = [], SAY = '好的。';
llm._setModel(async p => {
  SEEN.push(p);
  const us = p.messages.filter(m => m.role === 'user'), uq = String((us[us.length - 1] || {}).content || '');
  let msg;
  if (/批次/.test(uq) && !p.messages.some(m => m.role === 'tool') && !/系统已按当前身份查好/.test(uq)) msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c' + SEEN.length, type: 'function', function: { name: 'getInboundBatches', arguments: JSON.stringify({ spec: 'Φ18×9000' }) } }] };
  else msg = { role: 'assistant', content: SAY };   // 默认从不写口径 → 两次都违反；B 段换成口径说反的话
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async (who, q) => { SEEN = []; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
const reset = () => { seed(S); S.ai_memory = []; S.users.forEach(u => { if (u._openid === 'o-sA') u.orgUnit = '贸易分公司'; }); };
(async () => {
  const RV = require(path.join(AI, 'revise.js'));
  reset();
  await ask('o-sA', '记住我常问 Φ18×9000');
  const dA = await ask('o-sA', '螺纹钢的批次明细');
  ok(SEEN.length === 3 && String(dA.text) !== RV.FAIL_LINE && !dA.revFail && String(dA.text).length > 20 && String(dA.text).indexOf('好的') < 0 && /Φ18×9000/.test(String(dA.text)), 'A 软类违反（两次都不写口径）：工具表行在手 → 骨架答（程序成品句＋数据行），不是失败一行、不标 revFail、模型残句不进正文，模型只重写一次（调用 ' + SEEN.length + ' 次；text ' + String(dA.text).slice(0, 30) + '）');
  const lgA = [].concat(S.ailogs || []).filter(x => x && x.reviseKinds).pop();
  ok(!!lgA && !lgA.reviseFail && Array.isArray(lgA.reviseKinds) && lgA.reviseKinds.length > 0, 'A 留痕有 reviseKinds（违反种类）、没有 reviseFail（' + (lgA ? JSON.stringify(lgA.reviseKinds) : '无记录') + '）');
  // B 硬类：模型两次都把固定口径说反（policy）→ 仍是失败回包，不放宽
  SAY = '先发货后收款就行。'; S.ailogs = [];
  const d = await ask('o-sA', '螺纹钢的批次明细');
  ok(String(d.text) === RV.FAIL_LINE && SEEN.length === 3, '1 B 硬失败（口径说反）：回兜底句，模型只重写一次（调用 ' + SEEN.length + ' 次；text ' + String(d.text).slice(0, 30) + '）');
  // 2 兜底句去「换个问法」属于 D（待用户看预览后落地），落地时补回此断言与反证 c
  ok(d.revFail === true, '3 回包带 revFail（前端据此只出一行＋重试）');
  const emp = v => v == null || (Array.isArray(v) ? v.length === 0 : v === '' || v === false);
  const LEAK = ['cells', 'table', 'csrc', 'src', 'fups', 'pick', 'chart', 'links', 'judge', 'hsig', 'ver', 'solcard', 'stepcard', 'verline'].filter(k => !emp(d[k]));
  ok(LEAK.length === 0, '4 失败回包不带数格、出处、追问、按此提、图表、链接、研判、hsig（漏出：' + LEAK.join('、') + '）');
  const extra = Object.keys(d).filter(k => ['intent', 'text', 'verified', 'unverified', 'steps', 'quicks', 'qsig', 'mode', 'proc', 'table', 'cells', 'tsig', 'ttl', 'revFail', 'revKinds', 'leftCalls', 'logId'].indexOf(k) < 0);
  ok(extra.length === 0, '5 回包只有白名单字段，新增字段默认不出（多出：' + extra.join('、') + '）');
  ok(d.verified === false, '6 失败回包 verified=false');
  const logs = [].concat(S.ailogs || []);
  const lg = logs.filter(x => x && x.reviseKinds).pop();
  ok(!!lg && Array.isArray(lg.reviseFail) && lg.reviseFail.length > 0, '7 留痕 ailogs 有 reviseKinds／reviseFail（' + (lg ? JSON.stringify(lg.reviseFail) : '无记录') + '）');
  const rc = lg && (lg.calls || []).filter(c => c.revise).pop();
  ok(!!rc && typeof rc.reviseLen === 'number' && typeof rc.reviseCheck === 'number' && typeof rc.reviseAdopted === 'boolean' && Array.isArray(rc.reviseKinds), '8 重写那次调用留了字数、核数结果、是否采用、违反种类');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
