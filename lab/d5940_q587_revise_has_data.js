// -*- coding: utf-8 -*-
// d5940 · 问587：「不能存在回答不上来的问题」——治「这条回答没有通过校对」的根，不是改判法。
//   分诊（问197）：①重写一次时混元拿不到已经取到的数，只能重新调工具，多一轮往返、常超 40 秒预算或又看着全明细写长（「违反原则重写一次」这一步本身的上下文缺口，补充条 2）；
//   ②预取成文那一问没收到【口径】行，问「最近…」或记住常看规格的问句首答必然缺口径（工具侧输出格式，补充条 3）；
//   ③校对按篇幅上限（单数问句 120 字、岗位 260～420 字）检，但事前从没告诉混元上限（同②，工具侧输出格式）。
//   改法：三处（主流程工具结果、预取成文数据块、重写一次）同一份「要求行」（【口径】＋【篇幅】），重写一次随原答递回已取到的数、只成文不再取数。
//   判法（revise.js、lencap.js、policy.js）一字不动；桩模型从不违规就不重写，从不守规仍出失败一行（判法没放宽）。
// 判什么：
//   1 预取问句（admin「11 月出了多少货」）首答收到【篇幅】回答全文不超过 120 字；守规的桩一次就过、不重写（模型 1 次）。
//   2 首答写长的桩：重写那次用户消息带已取到的数（系统已按当前身份查好＋取数结果原文）、不带工具 → 共 2 次模型调用、最终不是失败一行。
//   3 预取问句「最近出了多少货」首答收到【口径】行；照口径写的桩一次就过、首句带「按近 7 天」。
//   4 主流程（admin「帮我看看本月销售情况」；问652-②起整句「本月销售情况」改走预取固定流程，本卷测模型自己调工具的主流程，换了问法，同 d4881⑦ 走两轮）工具结果末尾带【篇幅】回答全文不超过 360 字（运维岗上限）。
//   5 判法不放宽：桩从不写口径 → 仍是失败一行，只重写一次（模型 2 次）。
//   6 文件正文不进重写的用户文本（L268）：重写那次 user 里没有 readFile 数据块。（本卷不带文件，只核数据块里不出现 readFile 标题）
//   7 问590 补：主流程先调了不存在的工具（被拒、无结果）再取到数，重写那次只带取到的数，不出被拒工具的空块（null），取到的数仍在。
// 反证 D5940_MUT：nodata 重写撤回旧样（不带数、开工具）→2 红；nocap 撤【篇幅】行→1、4 红；nolead 撤【口径】行→3 红；noprenote 预取数据块撤要求行→1、3 红；nores 撤「&& o.result」→7 红。
// 本机桩，不连线上、不调真模型。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D5940_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const IDXR = {
  nodata: [["(rvData.length ? require('./preroute.js').note(null, rvData, preView) : '')", "''"], ["{ tools: [], maxSteps: 1 }));   // 问587", "{ tools, runTool, runBatch, normArgs, toolView: tv, maxSteps: 4 }));   // 问587"]],
  nocap: [["(cap ? '\\n【篇幅】", "(false ? '\\n【篇幅】"]],
  nolead: [["(L.length ? '\\n【口径】", "(false ? '\\n【口径】"]],
  noprenote: [["+ needNote(n);   // 问587：同主流程 tv", ";   // 问587：同主流程 tv"]],
  nores: [["o.tool !== 'readFile' && o.result && outs.findIndex(x => x.result && ", "o.tool !== 'readFile' && outs.findIndex(x => "]]
}[MUT];
const ai = load('cloudfunctions/ai/index.js', IDXR ? { replace: IDXR.map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const RV = require(path.join(AI, 'revise.js'));
const PRE = /系统已按当前身份查好/;
const all = p => p.messages.map(m => String(m.content || '')).join('\n');
const lastUser = p => { const us = p.messages.filter(m => m.role === 'user'); return String((us[us.length - 1] || {}).content || ''); };
let SEEN = [], MODE = 'obey', TOOL = 'getOutbound', ARGS = {}, REP = 3;
// 桩：手里没数且开着工具 → 调工具；有数（工具结果或预取数据块）→ 按 MODE 成文。
//   obey＝照要求行写（有【口径】就首句写口径；有【篇幅】就只写一句结论）；long＝首答写长、重写（用户消息带「上一版回答」）且手里有数才写短；never＝从不写口径
llm._setModel(async p => {
  SEEN.push(p);
  const txt = all(p), uq = lastUser(p), toolsOn = (p.tools || []).length > 0;
  const hasData = PRE.test(uq) || p.messages.some(m => m.role === 'tool');
  let msg;
  if (!hasData && toolsOn) msg = { role: 'assistant', content: '', tool_calls: [].concat(TOOL).map((t, i) => ({ id: 'c' + SEEN.length + '_' + i, type: 'function', function: { name: t, arguments: JSON.stringify(ARGS) } })) };
  else {
    const lead = (txt.match(/【口径】回答第一句要写明：([^\n]*)/) || [])[1] || '';
    const short = '9月共发货 102.000 吨。';
    const long = '9月共发货 102.000 吨。' + '甲家客户有限公司 42.000 吨，乙家独有贸易有限公司 30.000 吨，天津独有建材有限公司 30.000 吨。'.repeat(REP);
    const redo = /上一版回答/.test(uq);
    let body;
    if (MODE === 'obey') body = (lead ? lead + '\n' : '') + (/【篇幅】[^\n]*120 字/.test(txt) ? short : long);
    else if (MODE === 'long') body = redo && hasData && PRE.test(uq) ? short : long;
    else body = '好的。';
    msg = { role: 'assistant', content: body };
  }
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async (who, q, mode, tool, args, rep) => { SEEN = []; REP = rep || 3; MODE = mode; TOOL = tool || 'getOutbound'; ARGS = args || {}; seed(S); S.ai_memory = []; as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
(async () => {
  // 1
  let d = await ask('o-a', '11 月出了多少货', 'obey');
  ok(SEEN.length >= 1 && /【篇幅】回答全文不超过 120 字/.test(all(SEEN[0])), '1 预取首答收到【篇幅】回答全文不超过 120 字');
  ok(SEEN.length === 1 && String(d.text) !== RV.FAIL_LINE, '1 守规的桩一次就过、不重写（模型 ' + SEEN.length + ' 次；text ' + String(d.text).slice(0, 24) + '）');
  // 2
  d = await ask('o-a', '11 月出了多少货', 'long');
  const rv = SEEN[SEEN.length - 1] || { messages: [] };
  ok(SEEN.length === 2, '2 首答写长 → 只重写一次、重写不再取数（模型共 ' + SEEN.length + ' 次）');
  ok(/上一版回答/.test(lastUser(rv)) && PRE.test(lastUser(rv)) && /102\.000/.test(lastUser(rv)) && !(rv.tools || []).length, '2 重写那次用户消息带已取到的数、不带工具');
  ok(String(d.text) !== RV.FAIL_LINE && /102\.000 吨/.test(String(d.text)), '2 重写稿通过校对，最终不是失败一行（text ' + String(d.text).slice(0, 24) + '）');
  ok(!/【readFile/.test(lastUser(rv)), '6 重写数据块里没有 readFile（文件正文不进 user 文本）');
  // 3
  d = await ask('o-a', '最近出了多少货', 'obey');
  ok(SEEN.length >= 1 && /【口径】回答第一句要写明：按近 7 天/.test(all(SEEN[0])), '3 预取首答收到【口径】行');
  ok(SEEN.length === 1 && /^按近 7 天/.test(String(d.text)), '3 照口径写的桩一次就过、首句带「按近 7 天」（模型 ' + SEEN.length + ' 次；text ' + String(d.text).slice(0, 24) + '）');
  // 4
  d = await ask('o-a', '帮我看看本月销售情况，按客户列明细', 'obey', 'getSales', {});
  const tm = SEEN.map(p => p.messages.filter(m => m.role === 'tool').map(m => String(m.content || '')).join('\n')).join('\n');
  ok(SEEN.length === 2 && /【篇幅】回答全文不超过 360 字。/.test(tm), '4 主流程工具结果末尾带【篇幅】回答全文不超过 360 字（模型 ' + SEEN.length + ' 次）');
  // 5
  d = await ask('o-a', '最近出了多少货', 'never');
  // 问666 ①（0d21befe9）起：校对没过但工具成品句＋数据行在手 → 出程序骨架答（带数、带起止日期，不带模型残句），不再出失败一行；仍只重写一次、不放宽判法
  ok(String(d.text) !== RV.FAIL_LINE && SEEN.length === 2 && /2026-09-14 至 2026-09-20/.test(String(d.text)) && /102\.000 吨/.test(String(d.text)) && /口径：按近 7 天/.test(String(d.text)), '5 从不写口径 → 程序骨架答（带数带日期，非模型残句、非失败一行）、只重写一次（问666 期望变更；模型 ' + SEEN.length + ' 次）');
  { const lg5 = [].concat(S.ailogs || []).filter(x => x && x.action === 'assistant' && x.reviseSkeleton).pop(); ok(!!lg5 && Array.isArray(lg5.reviseSkeleton) && lg5.reviseSkeleton.length > 0, '5b 骨架答留痕：ailogs 有 reviseSkeleton（审核裁 11-07，不许缺；' + (lg5 ? JSON.stringify(lg5.reviseSkeleton) : '无记录') + '）'); }
  // 7
  d = await ask('o-a', '帮我看看本月销售情况，按客户列明细', 'long', ['getNoSuchTool', 'getSales'], {}, 8);   // 写到超过岗位上限才会重写
  const rv7 = SEEN[SEEN.length - 1] || { messages: [] }, u7 = lastUser(rv7);
  ok(/上一版回答/.test(u7) && PRE.test(u7) && !/【getNoSuchTool】/.test(u7) && !/\nnull(?:\n|$)/.test(u7), '7 重写那次不带被拒工具的空块（模型 ' + SEEN.length + ' 次）');
  ok(/【getSales[ 】]/.test(u7), '7 取到的 getSales 仍随重写递回（问1180：块头带 view 参数，问1305-135 重钉；问法改按客户列明细，总数问法只给一句话无明细）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
