// -*- coding: utf-8 -*-
// d2479 · 2026-10-18 训练第 43 轮：真模型复测（6752fed1）rn14 0/2、rn17 1/2 的三处（不跑真模型，本地桩）
//  ① rn14 第 1 遍：模型调了 getBizSummary，随后那次模型请求失败，程序用工具原话作答——但失败的请求不进 TRACE，那次请求带着的工具结果丢了，toolOut 为空，回答的数、日期全判无出处。
//     夹具现在把失败的请求也落一条 TRACE（带它收到的工具消息）。程序兜底的工具原话照走同一套后处理：毛利写成负数（毛利 -1.176 万元）本身是亏损证据，领导问盈亏时补「有亏损风险：」和三选项
//  ② rn14 第 2 遍：「本月只统计到 9.20 共 20 天」——点号写的月日：仅前面是到／至／截至／截止、后面不接单位、能在工具结果完整日期里对上的才规整成「9月20日」，其余点号小数不动
//  ③ rn17：模型整体失败的病因一直靠推断——评测夹具把每次模型请求的失败类型、耗时、HTTP 状态、错误文本前 200 字记进 modelErr（打码长串，不含密钥与请求头），线上不回
// 反证：D2479_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2479_MUT || '';
const root = path.join(__dirname, '..');
const AS = 'cloudfunctions/ai/assistant.js', ST = 'cloudfunctions/ai/style.js', HN = 'lab/aieval/harness.js', RN = 'lab/aieval/surfaces/roles/run.js';
const MUTS = {
  err_trace: [HN, "    TRACE.push(Object.assign(base(), { in: (p.messages || []).filter(m => m.role === 'tool'), out: null, err: true }));\n", ''],
  err_record: [HN, "    MODEL_ERR.push({ type: scrub(", "    ([]).push({ type: scrub("],
  scrub_off: [HN, ".replace(/[A-Za-z0-9_\\-.]{32,}/g, '***')", ''],
  empty_record: [HN, "if (!String(r.text || '').trim() &&", "if (false &&"],
  row_field: [RN, 'modelErr: run.modelErr || [], modelText', 'modelText'],
  risk_neg: [ST, '亏损|毛利(?:率)?\\s*[-−－]\\s*\\d|', '亏损|'],
  dot_off: [AS, '\n    .replace(MD_DOT_CUE_RE, (m, cue, sp, a, b) => hit(a, b) ?', '\n    .replace(/(?!)/g, (m, cue, sp, a, b) => hit(a, b) ?'],
  dot_have: [AS, '.replace(MD_DOT_CUE_RE, (m, cue, sp, a, b) => hit(a, b) ?', '.replace(MD_DOT_CUE_RE, (m, cue, sp, a, b) => true ?'],
  dot_cue: [AS, 'const MD_DOT_CUE_RE = /(截至|截止|至|到)(\\s*)', 'const MD_DOT_CUE_RE = /(截至|截止|至|到|)(\\s*)'],
  dot_unit: [AS, '(?![\\d./]|\\s*(?:吨|万|元|%|％|倍|车|件|张|单|次|批|公斤|米|个点|之间|左右))/g;\nfunction dashDateCN', '(?![\\d./])/g;\nfunction dashDateCN']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
const { asst } = require('./d2050_common');
const H = require('./aieval/harness'); const G = require('./aieval/grade');
const ST_ = require('../cloudfunctions/ai/style.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  // ① 点号月日
  const src = '{"text":"2026-09-01 至 2026-09-20。 2026-08-01 至 2026-08-31"}';
  ok(asst.dashDateCN('本月只统计到 9.20 共 20 天', src) === '本月只统计到 9月20日 共 20 天', '2a 「统计到 9.20」→ 9月20日');
  ok(asst.dashDateCN('截至 9.20，上月 至8.31 为止', src) === '截至 9月20日，上月 至8月31日 为止', '2b 截至／至 都认');
  ok(asst.dashDateCN('单价 9.20 元，库存 9.20 吨，涨到 9.20 元', src) === '单价 9.20 元，库存 9.20 吨，涨到 9.20 元', '2c 单价、吨、后接单位的点号小数不动');
  ok(asst.dashDateCN('折合 9.20 共 20 天', src) === '折合 9.20 共 20 天', '2d 前面没有日期词的不动');
  ok(asst.dashDateCN('统计到 9.25 共 25 天', src) === '统计到 9.25 共 25 天', '2e 工具结果里对不上的不动');
  // ② 失败的请求不丢工具结果
  const c14 = { who: 'o-bT', q: '这个月咱们进了多少货、发了多少、毛利多少，比上个月怎么样', expect: { tools: ['getBizSummary'] } };
  const failAfterTool = (how) => async p => {
    const sys = String(p.messages[0].content);
    if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (p.messages.some(m => m.role === 'tool')) { if (how === 'empty') return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '' }]), usage: { total_tokens: 1 }, finish: 'length' }; const e = new Error('API 502 网关错 Bearer sk-1234 key=abcdefghijklmnopqrstuvwxyz0123456789ABCDEF'); e.status = 502; throw e; }
    const msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getBizSummary', arguments: JSON.stringify({ start: '2026-09-01', end: '2026-09-20' }) } }] };
    return { text: '', messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
  };
  const hr = await H.runOnce(c14, failAfterTool('throw'));
  const gr = G.grade(c14, hr);
  ok((hr.calls || []).length >= 1 && (hr.toolOut || []).some(x => /毛利/.test(x)), '3a 模型自己调了工具、之后请求失败：calls 有，toolOut 也有那次的工具结果（calls ' + (hr.calls || []).length + '，toolOut ' + (hr.toolOut || []).length + '）');
  // 问1081-3838：toolOut 现在还有程序自查证据（dd.evid，固定流程并行取数）兜底，光看 toolOut 撤修看不出；再直接断言失败的那次请求本身落了 TRACE 且带工具消息
  ok((hr.trace || []).some(t => t.err && !t.pending && (t.in || []).some(m => m.role === 'tool')), '3a2 失败的模型请求自己落一条 TRACE（err、带它收到的工具消息），不靠程序自查证据顶替');
  const badNames = (gr.checks || []).filter(c => !c.ok).map(c => c.name);
  ok(!badNames.some(n => /grounded|G1|number/.test(n)), '3b 判分不再因工具结果丢了判无出处（不过项：' + badNames.join('、') + '）');
  ok(/^有亏损风险：/.test(String(hr.text)) && /选项：看卖还是压｜知道亏，照出｜先不出/.test(String(hr.text)), '3c 程序兜底的工具原话也补风险前缀和三选项（' + String(hr.text).slice(0, 30).replace(/\n/g, ' ') + '）');
  ok(!/有亏损风险：有亏损/.test(String(hr.text)), '3d 前缀不叠');
  // ③ modelErr
  const me = hr.modelErr || [];
  ok(me.length >= 1 && me[0].type && me[0].status === 502 && me[0].ms >= 0 && /502/.test(me[0].msg) && me[0].ntool >= 1, '4a 失败类型、HTTP 状态、耗时、错误文本都记进 modelErr（' + JSON.stringify(me[0] || {}).slice(0, 120) + '）');
  ok(!/abcdefghijklmnopqrstuvwxyz0123456789/.test(JSON.stringify(me)) && !/Bearer abc/.test(JSON.stringify(me)), '4b 令牌样的长串打码，不落盘');
  const he = await H.runOnce(c14, failAfterTool('empty'));
  ok((he.modelErr || []).some(x => x.type === 'empty' && /length/.test(x.msg)), '4c 空回记 empty，带 finish 原因');
  const hok = await H.runOnce(c14, async p => ({ text: '（模型）', messages: p.messages.concat([{ role: 'assistant', content: '（模型）' }]), usage: { total_tokens: 1 } }));
  ok(Array.isArray(hok.modelErr) && hok.modelErr.length === 0, '4d 没出错的一遍 modelErr 是空数组');
  ok(/modelErr: run\.modelErr \|\| \[\]/.test(fs.readFileSync(path.join(root, RN), 'utf8')), '4e roles 评测行带 modelErr 字段');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2479_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2479 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
