// -*- coding: utf-8 -*-
// d6117 · 问717 治慢：对冲从「12 秒补一份」改为「8 秒补第一份、再卡 8 秒补第二份」（真调 D8a37f1／P258a33 两路都挂到预算点）。
//   通用修，不看题。反证 D6117_MUT=once 撤成只补一份 → ①红；D6117_MUT=slow 撤回 12 秒／不传 HEDGE_MAX → ⑤红。末行「共 N 项，通过 M，失败 K」
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load } = require('./load');
const MUT = process.env.D6117_MUT || '';
const R = MUT === 'once' ? [{ from: 'maxH = maxHedges || 1', to: 'maxH = 1' }] : MUT === 'slow' ? [{ from: 'HEDGE_MS = 8000', to: 'HEDGE_MS = 12000' }, { from: 'opts.deadline, undefined, HEDGE_MAX)', to: 'opts.deadline)' }] : undefined;
const LL = load('cloudfunctions/ai/llm.js', R ? { replace: R } : undefined);
const rf = fs.readFileSync;
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
// 每发一份就记一次；delays[k] 是第 k 份多久回（Infinity＝挂住直到被取消）；fail[k] 为真则回的是报错
function mk(log, delays, fail) {
  return sig => { const k = log.length; log.push({ k, aborted: false }); const me = log[k];
    return new Promise((res, rej) => { const d = delays[Math.min(k, delays.length - 1)];
      if (sig && sig.addEventListener) sig.addEventListener('abort', () => { me.aborted = true; });
      if (d !== Infinity) setTimeout(() => (fail && fail[k]) ? rej(new Error('E' + k)) : res('v' + k), d); }); };
}
(async () => {
  let log = [];
  let v = await Promise.race([LL.hedgeRun(mk(log, [Infinity, Infinity, 30]), Date.now() + 60000, 100, 2), new Promise(r => setTimeout(() => r('超时没回'), 1500))]);
  ok(v === 'v2' && log.length === 3, '①首发、补发一都挂住：第 2 次补发的先回就用它（共发 ' + log.length + ' 份，用 ' + v + '）');
  await new Promise(r => setTimeout(r, 50)); ok(log[0].aborted && log[1].aborted, '②落败的两份都被取消');
  log = []; LL.hedgeRun(mk(log, [Infinity, Infinity, 30]), Date.now() + 60000, 100); await new Promise(r => setTimeout(r, 400));
  ok(log.length === 2, '③不传 maxHedges＝旧行为只补一份（共 ' + log.length + '）');
  log = []; LL.hedgeRun(mk(log, [Infinity]), Date.now() + 9150, 100, 2); await new Promise(r => setTimeout(r, 350));
  ok(log.length === 2, '④第二次补发时剩余预算不足 9 秒：不补（共 ' + log.length + '）'); 
  let src = rf.call(fs, __dirname + '/../cloudfunctions/ai/llm.js', 'utf8').replace(/\/\/[^\n]*/g, ''); (R || []).forEach(x => { src = src.split(x.from).join(x.to); });
  ok(/HEDGE_MS = 8000/.test(src) && /rawHedged[^\n]*HEDGE_MAX\)/.test(src) && /HEDGE_MAX = 2/.test(src), '⑤线上：8 秒起补、最多补 2 份（HEDGE_MS／HEDGE_MAX 接进 rawHedged）');
  log = []; let err = null; try { await LL.hedgeRun(mk(log, [50, 50, 50], { 0: 1, 1: 1, 2: 1 }), Date.now() + 60000, 20, 2); } catch (e) { err = e; }
  ok(err && /E0/.test(err.message), '⑥发出去的全败才抛，抛的是首发的错（共发 ' + log.length + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
