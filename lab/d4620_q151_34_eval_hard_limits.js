// d4620 · 2026-10-31 问151-34 评测硬约束：对话最多 40 条消息、并发 5 路、超长截掉最前面、输出默认上限 4096、评测请求固定种子
// 判什么：lab/aieval/limits.js 的四条常量与行为；run.js／model.js（直调）／surfaces/_lib/model.js 的真实接线；exam.js 的 BATCH 并发
//   ①截消息：>40 条截最前面、system 保留、开头不留孤立工具结果、末条保留、计数 ②输出：缺省 4096、超给压回 4096 并计数
//   ③并发：第 6 路在途报错；pool(n>5) 报错；pool(5) 峰值≤5 ④种子：调用方给的种子被盖掉
//   ⑤接线：claude 直调（假 fetch）发出的 max_tokens≤4096、消息≤40；surfaces claude 同；exam.js BATCH≤5 且 runBatch 在途峰值≤5；run.js 实跑 summary 带 hardLimits
// 反证：D4620_MUT=<k> 把对应常量改松或撤接线，必须有断言变红（d4620 自己全部 k 逐个跑）
// 不连线上、不调真模型（fetch 用假的，key 是占位字符串）。
const path = require('path'), cp = require('child_process');
const C = require('./d2320_common');
const LM = 'lab/aieval/limits.js';
const MUTS = {
  loose_msgs: [LM, 'maxMessages: 40,', 'maxMessages: 400,'],
  loose_conc: [LM, 'concurrency: 5,', 'concurrency: 50,'],
  loose_tok: [LM, 'maxOutputTokens: 4096,', 'maxOutputTokens: 40960,'],
  no_seed: [LM, ', seed: LIMITS.seed });', ' });'],
  no_trim: [LM, 'if (rest.length <= lim) return', 'if (true) return'],
  keep_orphan: [LM, 'if (firstUser > 0) keep = keep.slice(firstUser);', ''],
  model_tok: ['lab/aieval/model.js', 'max_tokens: L.outTokens(p.max_tokens)', 'max_tokens: p.max_tokens || 99999'],
  model_msgs: ['lab/aieval/model.js', 'toAnthropic(L.clampMessages(p.messages).messages)', 'toAnthropic(p.messages)'],
  surf_tok: ['lab/aieval/surfaces/_lib/model.js', 'max_tokens: L.outTokens(req.maxTokens),', 'max_tokens: req.maxTokens || 99999,'],
  exam_batch: ['cloudfunctions/ai/exam.js', 'const BATCH = 5;', 'const BATCH = 50;'],
  run_unwired: ['lab/aieval/run.js', 'const inner = L.limited(innerRaw);', 'const inner = innerRaw;']
};
const R = C.mk('D4620_MUT', MUTS, __filename, 'd4620');
const ok = R.ok;
const L = require(path.join(C.root, LM));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mk = n => { const a = [{ role: 'system', content: 'S' }]; for (let i = 0; i < n; i++) a.push(i % 3 === 0 ? { role: 'user', content: 'u' + i } : i % 3 === 1 ? { role: 'assistant', content: '', tool_calls: [{ id: 't' + i, type: 'function', function: { name: 'f', arguments: '{}' } }] } : { role: 'tool', tool_call_id: 't' + (i - 1), content: 'r' + i }); return a; };
const nonSys = a => a.filter(m => m.role !== 'system');

(async () => {
  // ① 截消息
  L.resetStats();
  const small = mk(40), c0 = L.clampMessages(small);
  ok(c0.dropped === 0 && c0.messages.length === 41, '1a 恰好 40 条（另有 system）：不截');
  const big = mk(100), c1 = L.clampMessages(big);
  ok(nonSys(c1.messages).length <= 40 && c1.dropped > 0, '1b 100 条截到 ≤40 条非 system，实际 ' + nonSys(c1.messages).length);
  ok(c1.messages[0].role === 'system' && c1.messages[0].content === 'S', '1c system 消息保留');
  const c2 = L.clampMessages(mk(101));   // 截点正好落在助手调用上
  ok(nonSys(c2.messages)[0].role === 'user' && nonSys(c2.messages).length <= 40, '1d 截点落在助手调用上：继续截到用户消息，不留孤立的工具结果');
  ok(c1.messages[c1.messages.length - 1] === big[big.length - 1], '1e 最后一条保留（截的是最前面）');
  ok(L.clampMessages(mk(100), 10).messages.length <= 11, '1f 显式上限参数也生效');
  // ② 输出上限
  L.resetStats();
  ok(L.outTokens(undefined) === 4096 && L.outTokens(0) === 4096, '2a 没给：默认 4096');
  ok(L.outTokens(600) === 600 && L.outTokens(4096) === 4096, '2b 给小的、恰好 4096：原样');
  ok(L.outTokens(99999) === 4096 && L.STATS.tokClamped === 1, '2c 给大的：压回 4096 并计数 1 次');
  // ④ 种子 + ① 经 limited 包装
  L.resetStats();
  let seen = null;
  const lim = L.limited(async p => { seen = p; return { text: 'x' }; });
  await lim({ messages: mk(100), max_tokens: 99999, seed: 1 });
  ok(seen.messages.length <= 41 && seen.max_tokens === 4096 && seen.seed === 151034, '4a limited 把消息≤40、输出压 4096、种子盖成固定值（调用方给的 1 被盖）');
  ok(L.STATS.truncated === 1 && L.STATS.droppedMsgs > 0 && L.STATS.tokClamped === 1 && L.STATS.seeded === 1 && L.STATS.requests === 1, '4b 截断、压输出、种子、请求数都计数');
  await lim({ messages: mk(3) });
  ok(seen.max_tokens === 4096 && seen.seed === 151034 && L.STATS.truncated === 1, '4c 短对话不截；缺省输出 4096；种子照盖');
  // ③ 并发
  L.resetStats();
  const slow = L.limited(async () => { await sleep(30); return { text: 'ok' }; });
  const five = await Promise.allSettled([1, 2, 3, 4, 5].map(() => slow({ messages: mk(2) })));
  ok(five.every(x => x.status === 'fulfilled') && L.STATS.peak === 5, '3a 同时 5 路：全过，峰值 5');
  L.resetStats();
  const six = await Promise.allSettled([1, 2, 3, 4, 5, 6].map(() => slow({ messages: mk(2) })));
  ok(six.filter(x => x.status === 'rejected' && /超过硬约束/.test(String(x.reason && x.reason.message))).length === 1, '3b 同时 6 路：恰好第 6 路报错');
  ok(L.STATS.inflight === 0, '3c 报错后在途计数归零');
  L.resetStats();
  let rej = ''; try { await L.pool([1, 2, 3], async x => x, 6); } catch (e) { rej = e.message; }
  ok(/超过硬约束 5 路/.test(rej), '3d pool 并发参数 6：报错');
  L.resetStats();
  const outs = await L.pool(Array.from({ length: 20 }, (_, i) => i), async x => { await sleep(5); return x * 2; }, 5);
  ok(L.STATS.peak <= 5 && L.STATS.peak >= 2 && outs.every((v, i) => v === i * 2), '3e pool(5) 20 项：峰值 ' + L.STATS.peak + ' ≤5，结果按输入顺序');
  let r6 = cp.spawnSync(process.execPath, [path.join(C.root, 'lab/aieval/run.js'), '--set', 'heldout', '--id', 'no-such'], { cwd: path.join(C.root, 'lab/aieval'), env: Object.assign({}, process.env, { AIEVAL_CONCURRENCY: '6' }), encoding: 'utf8' });
  if (!R.MUT) ok(r6.status === 2 && /超过硬约束/.test(r6.stderr), '3f run.js 环境变量并发 6：退出 2 报错，实际 ' + r6.status);

  // ⑤ 接线：claude 直调（假 fetch，占位 key）
  process.env.ANTHROPIC_API_KEY = 'placeholder-not-a-key';
  const bodies = [];
  global.fetch = async (url, opt) => { bodies.push(JSON.parse(opt.body)); return { status: 200, ok: true, json: async () => ({ content: [{ type: 'text', text: 'hi' }], usage: { input_tokens: 1, output_tokens: 1 } }) }; };
  const M = require(path.join(C.root, 'lab/aieval/model.js'));
  await M.claude('m')({ messages: mk(100), max_tokens: 99999 });
  const b1 = bodies[0];
  ok(b1.max_tokens <= 4096, '5a claude 直调：发出的 max_tokens ' + b1.max_tokens + ' ≤4096');
  ok(b1.messages.length <= 40, '5b claude 直调：发出的消息 ' + b1.messages.length + ' 条 ≤40');
  await M.claude('m')({ messages: [{ role: 'user', content: 'q' }] });
  ok(bodies[1].max_tokens === 4096, '5c claude 直调没给输出上限：默认 4096，实际 ' + bodies[1].max_tokens);
  const SM = require(path.join(C.root, 'lab/aieval/surfaces/_lib/model.js'));
  L.resetStats();
  const rq = { system: 's', user: 'u', maxTokens: 99999 };
  await SM.claude('m')(rq);
  ok(bodies[2].max_tokens <= 4096 && rq.seed === 151034 && L.STATS.seeded === 1, '5d surfaces claude：输出 ' + bodies[2].max_tokens + ' ≤4096，请求盖固定种子');
  const rq2 = { system: 's', user: 'u' };
  await SM.claude('m')(rq2);
  ok(bodies[3].max_tokens === 4096, '5e surfaces claude 没给上限：默认 4096');
  // exam.js 并发
  require('./load');
  const EX = require(path.join(C.root, 'cloudfunctions/ai/exam.js'));
  ok(EX.BATCH <= L.LIMITS.concurrency, '5f exam.js BATCH ' + EX.BATCH + ' ≤ 并发硬约束 5');
  let inflight = 0, peak = 0;
  const llm = { chat: async () => { inflight++; peak = Math.max(peak, inflight); await sleep(10); inflight--; return { text: '好的', usage: { total_tokens: 10 } }; } };
  await EX.runBatch(llm, { split: 'dev', items: [] });
  ok(peak >= 1 && peak <= 5, '5g exam.runBatch 在途峰值 ' + peak + ' ≤5');
  // run.js 接线
  const src = R.read('lab/aieval/run.js');
  ok(/const inner = L\.limited\(innerRaw\);/.test(src), '5h run.js 里模型函数经 limited 包装');
  if (!R.MUT) {
    const r = cp.spawnSync(process.execPath, [path.join(C.root, 'lab/aieval/run.js'), '--set', 'heldout', '--id', 'h-stock-1'], { cwd: path.join(C.root, 'lab/aieval'), env: process.env, encoding: 'utf8', maxBuffer: 1 << 26 });
    const sumLine = (r.stdout || '').split('\n').find(l => l.indexOf('"hardLimits"') > 0) || '';
    let hl = {}; try { hl = JSON.parse(sumLine).hardLimits; } catch (e) { hl = {}; }
    ok(hl.requests >= 1 && hl.seeded === hl.requests && hl.limits && hl.limits.maxMessages === 40 && hl.limits.concurrency === 5 && hl.limits.maxOutputTokens === 4096 && hl.limits.seed === 151034, '5i run.js 实跑一题：summary.hardLimits 记了请求 ' + hl.requests + '、四条约束');
    ok(/评测硬约束（问151-34）：消息≤40、并发≤5/.test(r.stdout || ''), '5j run.js 末尾打印硬约束行');
  }
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
