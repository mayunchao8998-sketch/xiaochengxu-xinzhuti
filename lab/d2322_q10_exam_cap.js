// d2322 · 2026-10-17 Q10 混元评测入口：考试流程（单次上限、全公司熔断、租约、续批、定时接手）
// 直接用 cloudfunctions/ai/examrun.js＋本仓库存桩，模型用假的（按用例回 lab 的 stub.good 或指定用量），不碰线上。
// 钉住：①超过「题数×单题上限」就停考，记下已考部分，之后再续不再调模型 ②正常考完 status=done、passed 对得上、错题与详情能取
//       ③全公司今日用量到熔断线：停考、零调用 ④两个请求同时续同一场：只有一个真调模型（租约）⑤模型报错的题记「调用失败」照占用量
//       ⑥已超上限的旧场再续：停、零调用 ⑦定时接手：45 秒没人续才接，发起人不再是运维就停，租约内不接 ⑧一次只能开一场
// 反证：D2322_MUT=<k>，撤掉对应一处，必须有断言变红
const path = require('path');
const C = require('./d2320_common');
const EX = 'cloudfunctions/ai/examrun.js';
const MUTS = {
  no_cap: [EX, 'const over = tokens >= run.cap, fin = all.length >= run.total;', 'const over = false, fin = all.length >= run.total;'],
  no_pre_cap: [EX, "if ((run.tokens || 0) >= run.cap) return await finish('stopped', '超过单次考试上限');", ''],
  no_fuse: [EX, 'if (await d.tokensTodayAll() >= d.dayTokenCap)', 'if (false)'],
  no_lease: [EX, "where({ _id: run._id, status: 'running', lockUntil: d.cmd.lt(now) })", "where({ _id: run._id, status: 'running' })"],
  dup_start: [EX, "if (going) return { ok: false, msg: '已有一场在考', runId: going._id };", ''],
  tick_any: [EX, "if (!me || me.role !== 'admin') {", 'if (false) {'],
  tick_fresh: [EX, 'now - (x.updatedAt || 0) >= STALE_MS', 'true'],
  tick_locked: [EX, ' && !(x.lockUntil > now)', '']
};
const R = C.mk('D2322_MUT', MUTS, __filename, 'd2322');
const ok = R.ok;
const { stub, S } = require('./load');
(async () => {
  const E = require(path.join(C.root, 'cloudfunctions/ai/exam.js'));
  const X = require(path.join(C.root, EX));
  const db = stub.database();
  const labCases = {}; E.SPLITS.forEach(s => { labCases[s] = JSON.parse(R.read('lab/aieval/surfaces/profit_price/cases.' + s + '.json')); });
  const answerOf = user => { for (const s of E.SPLITS) for (const c of labCases[s]) if (String(user).indexOf(c.input.q) >= 0) return typeof c.stub.good === 'string' ? c.stub.good : JSON.stringify(c.stub.good); return '好的。'; };
  let calls = 0, clock = 1800000000000, fuse = 0, llmMode = { tokens: 100, good: false, throws: false };
  const llm = { chat: async p => {
    calls++;
    if (llmMode.throws) throw new Error('AIDOWN 模拟连不上');
    return { text: llmMode.good ? answerOf(p.user) : '好的。', usage: { total_tokens: llmMode.tokens }, provider: 'cloudbase', model: 'hy3', ms: 5 };
  } };
  const D = () => ({ coll: n => db.collection(n), cmd: db.command, C: { exam: 'ai_exam_runs' }, tokensTodayAll: async () => fuse, dayTokenCap: 2000000, llm, now: () => clock });
  const reset = (mode) => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.ai_exam_runs = []; calls = 0; fuse = 0; clock += 10 * 60000; llmMode = Object.assign({ tokens: 100, good: false, throws: false }, mode || {}); };
  const me = { _openid: 'o-ad', name: '运维甲', role: 'admin' };
  const stepAll = async (id, max) => { const ctxs = []; let r; for (let i = 0; i < (max || 20); i++) { const ctx = { calls: [] }; r = await X.step(D(), me, id, ctx); ctxs.push(ctx); if (!r.data || r.data.status !== 'running') break; } return { r, ctxs }; };

  // ① 超单次上限
  reset({ tokens: 100000 });
  let s0 = await X.start(D(), me, { split: 'dev' });
  const id1 = s0.data.runId;
  ok(s0.ok && s0.data.cap === 900000 && s0.data.total === 30, '1a 开考：dev 30 题、上限 90 万 token');
  const a = await X.step(D(), me, id1, { calls: [] });
  ok(a.ok && a.data.status === 'running' && a.data.done === 5 && a.data.tokens === 500000, '1b 第一批 5 题 50 万，没到上限继续');
  const cx = { calls: [] };
  const b = await X.step(D(), me, id1, cx);
  ok(b.ok && b.data.status === 'stopped' && b.data.done === 10 && b.data.tokens === 1000000 && /超过单次考试上限/.test(b.data.stopReason) && /10/.test(b.data.stopReason), '1c 第二批后 100 万 ≥ 90 万：停考，记下已考 10 题（' + b.data.stopReason + '）');
  ok(cx.calls.length === 5 && cx.calls.every(c => c.tokens === 100000 && c.model === 'hy3'), '1d 每次模型调用都进 ctx.calls（用量由 index 记在运维名下）');
  const row1 = S.ai_exam_runs.find(r => r._id === id1);
  ok(row1.status === 'stopped' && row1.items.length === 10 && row1.done === 10 && row1.lockUntil === 0, '1e 记录里留着已考的 10 题，租约已松');
  const before = calls;
  const c3 = await X.step(D(), me, id1, { calls: [] });
  ok(c3.ok && calls === before && c3.data.status === 'stopped', '1f 停了的考试再续：不再调模型');
  ok(E.capOf('heldout') === 600000 && E.capOf('heldout2') === 600000 && E.PER_Q_TOKENS === 30000, '1g 上限＝题数×单题 3 万（heldout／heldout2 各 60 万）');

  // ② 正常考完（用 lab 的标准答案，dev 全过）
  reset({ tokens: 100, good: true });
  s0 = await X.start(D(), me, { split: 'dev' });
  const r2 = await stepAll(s0.data.runId);
  ok(r2.r.data.status === 'done' && r2.r.data.done === 30 && r2.r.data.passed === 30 && r2.r.data.tokens === 3000 && r2.r.data.stopReason === '', '2a dev 6 批考完：done 30、过 30、3000 token（' + r2.r.data.status + ' ' + r2.r.data.passed + '）');
  ok(r2.ctxs.length === 6 && calls === 30, '2b 恰好 6 批、30 次调用');
  const w0 = await X.wrong(D(), s0.data.runId);
  ok(w0.ok && w0.data.list.length === 0 && w0.data.split === 'dev', '2c 全过：错题列表为空');
  reset({ tokens: 100 });   // 假模型只回「好的。」→ 全错
  s0 = await X.start(D(), me, { split: 'heldout' });
  const r2b = await stepAll(s0.data.runId);
  ok(r2b.r.data.status === 'done' && r2b.r.data.done === 20 && r2b.r.data.passed === 0, '2d heldout 20 题全答「好的。」→ 全错');
  const w1 = await X.wrong(D(), s0.data.runId);
  ok(w1.ok && w1.data.list.length === 20 && w1.data.list.every(x => x.id && x.q && x.fails.length > 0), '2e 错题 20 条，每条有题、岗位面、没过的原因');
  const it = await X.item(D(), s0.data.runId, w1.data.list[0].id);
  ok(it.ok && it.data.q === w1.data.list[0].q && it.data.text === '好的。' && it.data.fails.length > 0 && it.data.split === 'heldout', '2f 错题详情：问、混元答、没过原因');
  ok((await X.item(D(), s0.data.runId, 'nope')).ok === false && (await X.wrong(D(), 'nope')).ok === false && (await X.wrong(D(), { $ne: 1 })).ok === false, '2g 不存在的题／考试：ok:false（对象注入也拒）');
  clock += 1000;
  const prevRun = await X.start(D(), me, { split: 'heldout' });
  await stepAll(prevRun.data.runId);
  const w2 = await X.wrong(D(), prevRun.data.runId);
  ok(w2.data.prev && w2.data.prev.wrong === 20, '2h 错题页给「上次」的错题数（同题集上一场）');

  // ③ 熔断
  reset({ tokens: 100 });
  s0 = await X.start(D(), me, { split: 'dev' });
  fuse = 2000000;
  const f = await X.step(D(), me, s0.data.runId, { calls: [] });
  ok(f.ok && f.data.status === 'stopped' && /全公司/.test(f.data.stopReason) && calls === 0, '3 全公司今日用量到熔断线：停考、零调用（' + f.data.stopReason + '）');

  // ④ 租约
  reset({ tokens: 100 });
  s0 = await X.start(D(), me, { split: 'dev' });
  const two = await Promise.all([X.step(D(), me, s0.data.runId, { calls: [] }), X.step(D(), me, s0.data.runId, { calls: [] })]);
  ok(calls === 5 && two.filter(r => r.data && r.data.busy).length === 1, '4 两个请求同时续同一场：只有一个真调模型（调用 ' + calls + ' 次），另一个回 busy');

  // ⑤ 模型报错
  reset({ throws: true });
  s0 = await X.start(D(), me, { split: 'dev' });
  const ex = { calls: [] };
  const e5 = await X.step(D(), me, s0.data.runId, ex);
  const row5 = S.ai_exam_runs[0];
  ok(e5.ok && e5.data.done === 5 && e5.data.passed === 0 && row5.items.every(x => x.err === true && x.fails[0].n === '调用失败' && x.tokens > 0), '5a 模型报错：5 题记「调用失败」、照占估算用量');
  ok(ex.calls.length === 5 && ex.calls.every(c => c.error && c.tokens > 0), '5b ctx.calls 里是失败调用（带 error 和估算用量）');

  // ⑥ 旧场已超上限
  reset({ tokens: 100 });
  S.ai_exam_runs.push({ _id: 'xold', split: 'dev', total: 30, cap: 900000, status: 'running', done: 10, passed: 0, tokens: 900000, items: [], stopReason: '', by: 'o-ad', byName: '运维甲', createdAt: clock - 1000, updatedAt: clock - 1000, lockUntil: 0, day: '2026-10-17' });
  const o6 = await X.step(D(), me, 'xold', { calls: [] });
  ok(o6.ok && o6.data.status === 'stopped' && calls === 0, '6 记录里用量已到上限的旧场再续：停、零调用');

  // ⑦ 定时接手
  reset({ tokens: 100 });
  s0 = await X.start(D(), me, { split: 'dev' });
  const adm = async oid => ({ _openid: oid, role: 'admin', name: '运维甲' });
  const t0 = await X.tick(D(), adm, () => ({ calls: [] }));
  ok(t0.idle === true && calls === 0, '7a 刚开的考试（没到 45 秒）：定时器不接');
  clock += 50000;
  const t1 = await X.tick(D(), adm, () => ({ calls: [] }));
  ok(t1.r && t1.r.ok && t1.r.data.done === 5 && calls === 5 && t1.me._openid === 'o-ad' && t1.ctx.calls.length === 5, '7b 超过 45 秒没人续：定时器按发起人续一批（用量进 ctx.calls）');
  const t2 = await X.tick(D(), adm, () => ({ calls: [] }));
  ok(t2.idle === true && calls === 5, '7c 刚续完（updatedAt 新）：不重复接');
  S.ai_exam_runs[0].updatedAt = clock - 60000; S.ai_exam_runs[0].lockUntil = clock + 30000;
  const t3 = await X.tick(D(), adm, () => ({ calls: [] }));
  ok(t3.idle === true && calls === 5, '7d 租约还在（别人正在考这一批）：不接');
  S.ai_exam_runs[0].lockUntil = 0;
  const boss = async oid => ({ _openid: oid, role: 'boss' });
  const t4 = await X.tick(D(), boss, () => ({ calls: [] }));
  ok(t4.stopped === true && calls === 5 && S.ai_exam_runs[0].status === 'stopped' && /不是运维/.test(S.ai_exam_runs[0].stopReason), '7e 发起人已不是运维：停考、不调模型');

  // ⑧ 一次一场、别人的场
  reset({ tokens: 100 });
  s0 = await X.start(D(), me, { split: 'dev' });
  const d2 = await X.start(D(), me, { split: 'heldout' });
  ok(d2.ok === false && S.ai_exam_runs.length === 1, '8a 已有一场在考：不能再开');
  ok((await X.start(D(), me, { split: '__proto__' })).ok === false && (await X.start(D(), me, {})).ok === false, '8b 题集名不认：拒');
  const other = await X.step(D(), { _openid: 'o-ad2', role: 'admin' }, s0.data.runId, { calls: [] });
  ok(other.ok === false && calls === 0, '8c 别的运维不能续这一场');
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
