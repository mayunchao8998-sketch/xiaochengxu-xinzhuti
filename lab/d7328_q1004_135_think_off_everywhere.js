// -*- coding: utf-8 -*-
// d7328 · 问1004-135：每次发往网关的请求都带「关思考」字段。
//   诊断（diag135 真调）：thinking 关 2.5 秒、不发字段 8.3～8.6 秒（思考 token 577～700）。run276 真调通道漏转发 thinkFields → 每次撞 9 秒。
//   钉住：①线上 llm 走 SDK 的每一次 generateText（选工具轮、成文轮、步数用完收尾、单次 chat）入参都有 thinking:{type:'disabled'}，不靠环境变量；
//        ②演练假模型收到的 thinkFields 同；③真调通道 run276 把 thinkFields 并进请求体；④thinkOn 的那一步不发。
//   反证（内置，Q.proof）：m1 llm.raw 不拼关思考字段 → ①②④红；m2 run276 不转发 → ③红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
delete process.env.AI_THINK_MODE;
const fs = require('fs'), path = require('path');
const Q = require('./q628_fixture'), { ok } = Q;
const L = require('./load');
const SDK = require('./stubs/wx-server-sdk.js');
const F = 'cloudfunctions/ai/llm.js';
const call = n => ({ id: 'c1', type: 'function', function: { name: n, arguments: '{}' } });
async function suite(mods, src) {
  const LL = L.load(F, mods);
  const seen = []; let script = [];
  SDK.ai = () => ({ createModel: () => ({ generateText: async input => {
    seen.push(JSON.parse(JSON.stringify(input)));
    const r = script.shift() || { text: '好' };
    const msg = r.calls ? { role: 'assistant', content: '', tool_calls: r.calls } : { role: 'assistant', content: r.text || '' };
    return { text: r.text || '', messages: input.messages.concat([msg]), usage: { total_tokens: 10 } };
  } }) });
  LL._setModel(null);
  const off = i => seen[i] && seen[i].thinking && seen[i].thinking.type === 'disabled';
  const tool = [{ name: 'getStock', description: 'd', parameters: { type: 'object', properties: {} } }];
  seen.length = 0; script = [{ calls: [call('getStock')] }, { text: '成稿' }];
  await LL.chatTools({ system: 's', user: 'u', tools: tool, maxSteps: 3, runTool: async () => ({}) });
  ok(seen.length >= 2 && seen.every((x, i) => off(i)), '1 选工具轮＋成文轮（' + seen.length + ' 次）都带 thinking disabled');
  seen.length = 0; script = [{ calls: [call('getStock')] }, { text: '收尾' }];
  await LL.chatTools({ system: 's', user: 'u', tools: tool, maxSteps: 1, runTool: async () => ({}) });
  ok(seen.length >= 2 && seen.every((x, i) => off(i)), '2 步数用完的收尾往返也带（' + seen.length + ' 次）');
  seen.length = 0; script = [{ text: '好' }];
  await LL.chatTools({ system: 's', user: 'u', tools: [], maxSteps: 1, runTool: async () => ({}) });
  ok(seen.length === 1 && off(0), '3 无工具成文轮带');
  seen.length = 0; script = [{ text: '好' }];
  await LL.chat({ system: 's', user: 'u' });
  ok(seen.length === 1 && off(0), '4 单次 chat 带');
  seen.length = 0; script = [{ text: '好' }];
  await LL.chatTools({ system: 's', user: 'u', tools: [], maxSteps: 1, thinkOn: true, runTool: async () => ({}) });
  ok(seen.length === 1 && !seen[0].thinking, '5 thinkOn 的那一步不发');
  const got = []; LL._setModel(p => { got.push(p); return { text: '好', messages: p.messages.concat([{ role: 'assistant', content: '好' }]), usage: { total_tokens: 1 } }; });
  await LL.chatTools({ system: 's', user: 'u', tools: [], maxSteps: 1, runTool: async () => ({}) });
  ok(got.length === 1 && got[0].thinkFields && got[0].thinkFields.thinking && got[0].thinkFields.thinking.type === 'disabled', '6 演练假模型收到 thinkFields=disabled');
  LL._setModel(null);
  const hasFwd = /if \(p\.thinkFields\) Object\.assign\(body, p\.thinkFields\)/.test(src);
  ok(hasFwd, '7 run276 真调通道把 thinkFields 并进请求体（源码）');
}
(async () => {
  const src = fs.readFileSync(path.join(__dirname, 'aieval/run276.js'), 'utf8');
  await suite(undefined, src);
  await Q.proof('m1 llm.raw 不拼关思考字段', () => suite({ replace: [{ from: 'Object.assign(input, thinkFields(opts && opts.thinkOn));', to: '' }, { from: 'thinkFields: thinkFields(opts && opts.thinkOn)', to: 'thinkFields: {}' }] }, src));
  await Q.proof('m2 run276 不转发', () => suite(undefined, src.replace('if (p.thinkFields) Object.assign(body, p.thinkFields);', '')));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d7328 有 ' + bad + ' 处不对' : '\n✅ d7328 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
