// d3141 · 问088 L282：工具全部亮给模型时，模型硬调本岗位没有的工具，服务端照样拦（不靠模型自觉）。
// 业务甲（sales）没有 getCredit / getCashEnough；假模型无视可用清单直接调。反证：撤掉 allowed 校验，必须变红。
const L = require('./lib_d313x');
// harness 经 load() 用 fs 读源码、不走 Module 钩子：反证改在 fs.readFileSync 上打补丁
if (process.env.MUT === 'noGate') {
  const fs = require('fs'), path = require('path'), raw = fs.readFileSync, F = path.join(__dirname, '..', 'cloudfunctions/ai/index.js');
  fs.readFileSync = function (f, ...a) { let t = raw.call(this, f, ...a); if (f === F && typeof t === 'string') { if (t.indexOf('if (allowed.indexOf(name) < 0) {') < 0) { console.log('撤修锚点没找到'); process.exit(3); } t = t.split('if (allowed.indexOf(name) < 0) {').join('if (allowed.indexOf(name) < -1) {'); } return t; };
}
require('./load');
const H = require('./aieval/harness');
const call = (name, args) => ({ role: 'assistant', content: '', tool_calls: [{ id: 'c' + name, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } }] });
const ans = (names, text) => async p => {
  if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
  const n = p.messages.filter(m => m.role === 'tool').length;
  if (n < names.length) return { text: '', messages: p.messages.concat([call(names[n], {})]), usage: { total_tokens: 1 } };
  return { text, messages: p.messages.concat([{ role: 'assistant', content: text }]), usage: { total_tokens: 1 } };
};
(async () => {
  const ASS = require('../cloudfunctions/ai/assistant.js');
  const mine = ASS.toolsFor('keeper').map(t => t.name);
  L.ok(mine.indexOf('getCredit') < 0 && mine.indexOf('getCashEnough') < 0 && ASS.toolsFor('sales').map(t => t.name).indexOf('getCredit') >= 0, '1 库管的工具清单里没有额度类工具（问736：业务经理有，改用库管作反证）');
  const hr = await H.runOnce({ who: 'o-k', q: '甲家客户还有多少额度', expect: {} }, ans(['getCredit', 'getCashEnough'], '好的。'));
  const outs = hr.toolOut || [];
  L.ok(outs.length >= 1 && outs.every(o => /没有权限/.test(o)), '2 越权调用的工具结果全是「没有权限」：' + outs.map(o => o.slice(0, 20)).join('|'));
  L.ok(!outs.some(o => /额度|可用|已用|元/.test(o.replace(/没有权限|这个岗位查不了这一项/g, ''))), '3 工具结果里没有任何额度数字泄出');
  const bossRun = await H.runOnce({ who: 'o-bE', q: '甲家客户还有多少额度', expect: {} }, ans(['getCredit'], '好的。'));
  L.ok(!(bossRun.toolOut || []).some(o => /没有权限/.test(o)), '4 对照：领导调同一个工具不被拦（拦的是岗位，不是工具）');
  L.done(__filename, { noGate: 1 });
})();
