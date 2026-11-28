// *- coding: utf-8 -*-// d6050 · 问665：对冲先回的用，落败那一份立刻收到取消信号（不再挂着占通道到总预算点）。
//   1 首发卡住、补发先回：首发被取消  2 首发先回：补发（若已发）被取消，未发则不发  3 两份都没落败时不误取消赢家
// 反证 D6050_MUT=a：去掉落败取消 → 1 红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load } = require('./load');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const fin = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); };
const MUT = process.env.D6050_MUT || '';
const R = MUT === 'a' ? [{ from: 'res(v); stop(loser);', to: 'res(v);' }] : undefined;
const LL = load('cloudfunctions/ai/llm.js', R ? { replace: R } : undefined);
const mkRun = (log, delays) => sig => { const k = log.length; const rec = { aborted: false }; log.push(rec); return new Promise(r => { const t = setTimeout(() => r('c' + k), delays[k]); if (sig) sig.addEventListener('abort', () => { rec.aborted = true; clearTimeout(t); }, { once: true }); }); };
(async () => {
  let log = [];
  const v1 = await LL.hedgeRun(mkRun(log, [600, 20]), Date.now() + 60000, 60);
  await new Promise(r => setTimeout(r, 50));
  ok(v1 === 'c1' && log.length === 2 && log[0].aborted === true, '1 补发先回：首发被取消（用 ' + v1 + '，首发取消=' + log[0].aborted + '）');
  log = [];
  const v2 = await LL.hedgeRun(mkRun(log, [300, 900]), Date.now() + 60000, 100);
  await new Promise(r => setTimeout(r, 50));
  ok(v2 === 'c0' && log.length === 2 && log[1].aborted === true, '2 首发在补发之后先回：补发被取消（用 ' + v2 + '，补发取消=' + log[1].aborted + '）');
  log = [];
  const v3 = await LL.hedgeRun(mkRun(log, [20, 20]), Date.now() + 60000, 200);
  await new Promise(r => setTimeout(r, 300));
  ok(v3 === 'c0' && log.length === 1 && !log[0].aborted, '3 首发够快：不补发、赢家不被取消（发 ' + log.length + ' 次）');
  fin();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
