// -*- coding: utf-8 -*-
// diag135 · 问1004-135 只读诊断：Ze02426「提了的计划卡在哪个环节」首答成文轮，真网关单发几种参数，看慢在哪。
//   不改线上逻辑；key 只从环境变量进（CLOUDBASE_ENV_ID／CLOUDBASE_API_KEY），不打印不落盘。窗口 30 秒只在本脚本里。
//   用法：export UNITSTOCK_LEGACY_NEW=1; node lab/aieval/diag135.js [次数，默认 2] [题，默认 提了的计划卡在哪个环节]
//   第一步：用假模型截下线上成文轮真正发出的消息（守则＋预取数据），第二步：同一份消息发真网关，逐变体记录。
'use strict';
const path = require('path');
const LAB = path.join(__dirname, '..');
process.env.NODE_PATH = [path.join(LAB, 'node_modules'), path.join(LAB, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require(path.join(LAB, 'clock_after_launch'));
const { load, S, as } = require(path.join(LAB, 'load'));
const { seed } = require('./seed');
const L = require('./limits');
const N = Math.max(1, Number(process.argv[2]) || 2), Q = process.argv[3] || '提了的计划卡在哪个环节';
const llm = require(path.join(LAB, '..', 'cloudfunctions/ai/llm.js'));
const ai = load('cloudfunctions/ai/index.js');
const VARIANTS = [
  { id: 'A线上现状', body: { thinking: { type: 'disabled' } }, stub: true },
  { id: 'B不发思考字段', body: {}, stub: true },
  { id: 'C两个都关', body: { thinking: { type: 'disabled' }, reasoning_effort: 'none' }, stub: true },
  { id: 'D关思考且不带空壳工具', body: { thinking: { type: 'disabled' } }, stub: false },
  { id: 'E思考开', body: { thinking: { type: 'enabled' } }, stub: true }
];
(async () => {
  let cap = null;
  llm._setModel(async p => { if (!cap) cap = { messages: p.messages, stubTool: p.stubTool, temperature: p.temperature, thinkFields: p.thinkFields, tools: p.tools }; const e = new Error('截取'); e.code = 'LLM_BUDGET'; throw e; });
  as('o-bT'); seed(S);
  await ai.main({ action: 'assistant', question: Q });
  if (!cap) { console.log('没截到成文轮'); process.exit(1); }
  const sz = cap.messages.map(m => m.role + ':' + String(typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).length).join('  ');
  console.log('截到：模型 hy3（网关取 HUNYUAN_MODEL／AI_MODEL，缺省 hy3）；消息 ' + sz + '；线上成文轮带工具 ' + (cap.tools ? cap.tools.length : 0) + ' 个、空壳占位 ' + (cap.stubTool ? '有' : '无') + '；线上思考字段 ' + JSON.stringify(cap.thinkFields) + '；temperature ' + cap.temperature + '；未传 max_tokens、stream');
  const G = require('./surfaces/_lib/model').gatewayInfo();
  const base = L.clampMessages(cap.messages).messages;
  const rows = [];
  for (let k = 0; k < N; k++) for (const v of VARIANTS) {
    for (const stream of [false, true]) {
      if (stream && k > 0) continue;   // 流式首包只量第一轮，省额度
      const body = Object.assign({ model: G.model, messages: base, temperature: cap.temperature }, v.body, stream ? { stream: true, stream_options: { include_usage: true } } : {});
      if (v.stub && cap.stubTool) body.tools = [cap.stubTool];
      const t0 = Date.now(); let first = null, usage = null, text = '', reasoning = 0, fin = '', err = '';
      try {
        const r = await fetch(G.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: G.auth() }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
        if (!r.ok) throw new Error('API ' + r.status);
        if (!stream) {
          const j = await r.json(); const ch = (j.choices || [])[0] || {}, m = ch.message || {};
          text = String(m.content || ''); reasoning = String(m.reasoning_content || m.reasoning || '').length; usage = j.usage; fin = ch.finish_reason || '';
          if (m.tool_calls && m.tool_calls.length) text += '〔调了空壳工具〕';
        } else {
          const dec = new TextDecoder(); let buf = '';
          for await (const chunk of r.body) {
            buf += dec.decode(chunk, { stream: true }); let i;
            while ((i = buf.indexOf('\n')) >= 0) {
              const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
              if (!line.startsWith('data:') || /\[DONE\]/.test(line)) continue;
              let j; try { j = JSON.parse(line.slice(5)); } catch (e) { continue; }
              if (j.usage) usage = j.usage;
              const ch = (j.choices || [])[0]; if (!ch) continue; const d = ch.delta || {};
              if (d.reasoning_content || d.reasoning) { reasoning += String(d.reasoning_content || d.reasoning).length; if (first === null) first = Date.now() - t0; }
              if (d.content) text += d.content;
              if (ch.finish_reason) fin = ch.finish_reason;
              if ((d.content || d.reasoning_content) && first === null) first = Date.now() - t0;
            }
          }
        }
      } catch (e) { err = String((e && e.name === 'TimeoutError') ? '30秒超时' : (e && e.message) || e).slice(0, 80); }
      const u = usage || {}, det = u.completion_tokens_details || {};
      const row = { 变体: v.id, 流式: stream, 总耗时ms: Date.now() - t0, 首包ms: first, 输入token: u.prompt_tokens, 输出token: u.completion_tokens, 思考token: det.reasoning_tokens !== undefined ? det.reasoning_tokens : '无此项', 思考字数: reasoning, 输出字数: text.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim().length, 结束: fin, 错: err };
      rows.push(row); console.log(JSON.stringify(row));
    }
  }
  console.log('---- 汇总（非流式，按变体取总耗时 ms）');
  VARIANTS.forEach(v => { const a = rows.filter(r => r.变体 === v.id && !r.流式).map(r => r.总耗时ms).sort((x, y) => x - y); console.log(v.id + '：' + a.join(' / ')); });
})().catch(e => { console.log('失败 ' + String((e && e.message) || e)); process.exit(1); });
