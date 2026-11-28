// *- coding: utf-8 -*-// d6051 · 问665：总预算到点，在途的那次模型请求收到取消信号（旧版只是放弃等待，请求挂着占通道）；到点抛的仍是「总预算用尽」不是「已取消」；取消的不重试。
//   1 超时后桩收到的 signal 已取消  2 抛的是 LLM_BUDGET  3 retryable(LLM_ABORT)=false、retryable(LLM_BUDGET)=false
// 反证 D6051_MUT=a：去掉到点取消 → 1 红；D6051_MUT=b：取消码当可重试 → 3 红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load } = require('./load');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const fin = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); };
const MUT = process.env.D6051_MUT || '';
const R = MUT === 'a' ? [{ from: "rej(e); if (ac) { try { ac.abort(); } catch (x) { /* 已取消 */ } } }, left);", to: "rej(e); }, left);" }]
  : MUT === 'b' ? [{ from: "e.code === 'LLM_BUDGET' || e.code === 'LLM_ABORT'", to: "e.code === 'LLM_BUDGET'" }] : undefined;
const LL = load('cloudfunctions/ai/llm.js', R ? { replace: R } : undefined);
(async () => {
  let sig = null;
  LL._setModel(p => { sig = p.signal; return new Promise(() => {}); });
  let code = '';
  try { await LL.chat({ system: 's', user: 'u', deadline: Date.now() + 300 }); } catch (e) { code = e && e.code; }
  await new Promise(r => setTimeout(r, 30));
  ok(!!sig && sig.aborted === true, '1 到点后在途请求已取消（signal.aborted=' + (sig && sig.aborted) + '）');
  ok(code === 'LLM_BUDGET', '2 抛的是总预算用尽（' + code + '）');
  ok(LL.retryable({ code: 'LLM_ABORT', message: '429 rate limit' }) === false && LL.retryable({ code: 'LLM_BUDGET' }) === false, '3 取消／预算码都不重试');
  fin();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
