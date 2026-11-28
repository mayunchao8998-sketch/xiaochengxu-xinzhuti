// d3090 · 2026-10-19 问088 L117 429 有限重试加退避／L120 短答输出上限（参数名未核不发真模型）／L129 首包耗时 ttft／L108 步数到限明说没查全
//   L117：429 重试后成功；总预算不够不重试；额度耗尽不重试；非 429 不重试；重试次数有上限（3 次）
//   L120：maxTokens 传到模型层（假模型收得到）；真通道未配核实字段名时不发
//   L129：chatTools 结果带 ttft；L108：步数用完收尾的话要求明说没查全
// 撤修反证：去掉重试、去掉额度耗尽排除、去掉预算判断、去掉 ttft、去掉没查全提示，套件必须变红
const K = require('./d3090_common');
const { ok } = K;
async function suite(rep) {
  const llm = K.load('cloudfunctions/ai/llm.js', rep ? { replace: rep } : undefined);
  const waits = []; llm._setSleep(async ms => { waits.push(ms); });
  let n = 0;
  llm._setModel(async p => { n++; if (n <= 2) { const e = new Error('请求失败 429 Too Many Requests'); throw e; } return { text: '好', usage: { total_tokens: 3 } }; });
  const r = await llm.chat({ system: 's', user: 'u' });
  ok('1', r.text === '好' && n === 3 && waits.length === 2 && waits[1] >= 2000, '117-1 两次 429 后第三次成功（调了 ' + n + ' 次，等了 ' + waits.join('/') + 'ms）');
  n = 0; waits.length = 0;
  llm._setModel(async () => { n++; throw new Error('429 rate limit'); });
  let err = null; try { await llm.chat({ system: 's', user: 'u' }); } catch (e) { err = e; }
  ok('2', err && n === 4 && waits.length === 3, '117-2 一直 429：最多重试 3 次共调 ' + n + ' 次后抛原错');
  n = 0; waits.length = 0;
  llm._setModel(async () => { n++; throw new Error('429 quota exceeded 余额不足'); });
  err = null; try { await llm.chat({ system: 's', user: 'u' }); } catch (e) { err = e; }
  ok('3', err && n === 1 && waits.length === 0, '117-3 额度耗尽类 429 不重试（调了 ' + n + ' 次）');
  n = 0; waits.length = 0;
  llm._setModel(async () => { n++; throw new Error('网络断了'); });
  err = null; try { await llm.chat({ system: 's', user: 'u' }); } catch (e) { err = e; }
  ok('4', err && n === 1, '117-4 非 429 不重试（调了 ' + n + ' 次）');
  n = 0; waits.length = 0;
  llm._setModel(async () => { n++; throw new Error('429'); });
  err = null; try { await llm.chat({ system: 's', user: 'u', deadline: Date.now() + 1200 }); } catch (e) { err = e; }
  ok('5', err && n === 1 && waits.length === 0, '117-5 剩余预算不够等退避就不重试（调了 ' + n + ' 次）');
  // L120
  let seen = null;
  llm._setModel(async p => { seen = p; return { text: '好', usage: { total_tokens: 1 } }; });
  await llm.chat({ system: 's', user: 'u', maxTokens: 120 });
  ok('6', seen && seen.maxTokens === 120, '120-1 短答上限传到模型层：' + (seen && seen.maxTokens));
  await llm.chat({ system: 's', user: 'u' });
  ok('7', seen && !seen.maxTokens, '120-2 不传就不带上限');
  // L129 / L108
  let calls = 0;
  llm._setModel(async p => {
    calls++;
    const last = p.messages[p.messages.length - 1];
    if (/没有查全/.test(String(last.content || ''))) { seen = String(last.content); return { text: '只查了一部分', usage: { total_tokens: 2 } }; }
    return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c' + calls, type: 'function', function: { name: 't', arguments: JSON.stringify({ k: calls }) } }] }]), usage: { total_tokens: 2 } };
  });
  const r2 = await llm.chatTools({ system: 's', user: 'u', tools: [{ name: 't', description: 'd', parameters: { type: 'object', properties: {} } }], runTool: async () => ({ ok: true }), maxSteps: 2 });
  ok('8', typeof r2.ttft === 'number' && r2.ttft >= 0, '129 chatTools 带 ttft：' + r2.ttft);
  ok('9', r2.text === '只查了一部分' && /没有查全/.test(seen || ''), '108 步数用完收尾要求明说没查全');
}
(async () => {
  console.log('\n【d3090】L117 重试退避／L120 短答上限／L129 ttft／L108 到限说明');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('不重试', suite, [{ from: "if (i >= RETRY_WAITS.length || !retryable(e)) throw e;", to: 'throw e;' }]);
  await K.rev('额度耗尽也重试', suite, [{ from: "RATE_RE.test(t) && !QUOTA_RE.test(t)", to: 'RATE_RE.test(t)' }]);
  await K.rev('不看剩余预算', suite, [{ from: "if (deadline - Date.now() <= wait + 1500) throw e;", to: '' }]);
  await K.rev('不传短答上限', suite, [{ from: "deadline: p.deadline, maxTokens: p.maxTokens", to: 'deadline: p.deadline' }]);
  await K.rev('无 ttft', suite, [{ from: "ms: Date.now() - t0, ttft, steps_used: steps.length };\n  }", to: "ms: Date.now() - t0 };\n  }" }]);
  await K.rev('收尾不说没查全', suite, [{ from: "回答里要明说这次没有查全，只给已查到的，还缺的部分请用户再问一次；话里不要出现「步数」「工具」「到限」这类内部词。", to: '。' }]);
  K.done('d3090');
})();
