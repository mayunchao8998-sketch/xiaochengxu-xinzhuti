// d3099 · 2026-10-19 问088 L131：全局熔断线内分三个池（线上问答／评测／夜批）
//   评测和夜批各自最多用熔断线的 15%，且不得吃掉线上保底（70%）；线上问答仍按全局熔断线停，不比原来松
const K = require('./d3090_common');
const { ok } = K;
const { llm, S, as, seed } = require('./d2050_common');
async function suite(rep) {
  const BUD = K.load('cloudfunctions/ai/budget.js', rep && rep.filter(x => x.f === 'b').length ? { replace: rep.filter(x => x.f === 'b') } : undefined);
  const rr = rep && rep.filter(x => x.f !== 'b');
  const ai = K.load('cloudfunctions/ai/index.js', rr && rr.length ? { replace: rr } : undefined);
  const CAP = 100000;
  ok('1', BUD.poolOf('examStep') === 'eval' && BUD.poolOf('daily') === 'night' && BUD.poolOf('assistant') === 'online' && BUD.poolOf('runDaily') === 'night', 'L131-1 按 action 归池：exam* 评测、daily 夜批、其余线上');
  ok('2', BUD.usedBy([{ action: 'examStep', tokens: 5 }, { action: 'daily', tokens: 7 }, { action: 'assistant', tokens: 11 }, { action: 'examStep', tokens: 1 }]).eval === 6, 'L131-2 各池用量分开数');
  ok('3', BUD.allow('eval', { online: 0, eval: 14000, night: 0 }, CAP).ok && !BUD.allow('eval', { online: 0, eval: 15000, night: 0 }, CAP).ok && !BUD.allow('night', { online: 0, eval: 0, night: 15000 }, CAP).ok, 'L131-3 评测、夜批各自到 15% 就停');
  ok('4', BUD.allow('night', { online: 0, eval: 15000, night: 14000 }, CAP).ok && !BUD.allow('night', { online: 0, eval: 0, night: 15000 }, CAP).ok, 'L131-4 评测占满自己的 15% 不影响夜批，夜批各池互不占');
  ok('5', BUD.allow('night', { online: 70000, eval: 5000, night: 5000 }, CAP).ok && !BUD.allow('night', { online: 70000, eval: 5000, night: 25000 }, CAP).ok && !BUD.allow('eval', { online: 90000, eval: 5000, night: 5000 }, CAP).ok, 'L131-5 全局到熔断线所有池都停，夜批不超自己的 15%');
  ok('6', BUD.allow('online', { online: 60000, eval: 15000, night: 15000 }, CAP).ok === true && !BUD.allow('online', { online: 70000, eval: 15000, night: 15000 }, CAP).ok, 'L131-6 线上问答只按全局熔断线停');
  // 评测：池满了停考，不调模型
  let calls = 0; llm._setModel(async () => { calls++; return { text: '好的。', usage: { total_tokens: 100 }, messages: [] }; });
  const mk = (extra) => seed(s => {
    s.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true });
    s.aiconfig[0].dayTokenCap = CAP; s.ai_exam_runs = []; if (extra) extra(s);
  });
  mk(); as('o-ad');
  const sr = await ai.main({ action: 'examStart', split: 'dev' });
  const runId = sr.data && sr.data.runId;
  const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  S.ailogs.push({ _id: 'x1', action: 'examStep', day, tokens: 20000 });
  const st = await ai.main({ action: 'examStep', runId });
  ok('7', calls === 0 && st.ok && /评测池/.test(JSON.stringify(st.data)), 'L131-7 评测池已用 2 万（超 15%）：停考不调模型（模型 ' + calls + ' 次，' + JSON.stringify(st.data).slice(0, 80) + '）');
  // 夜批：池满则 ask 不调模型；池空则调（对照）
  const day2 = day;
  const callsBefore = calls;
  S.ailogs = S.ailogs.filter(x => x._id !== 'x1');
  S.ailogs.push({ _id: 'n1', action: 'daily', day: day2, tokens: 20000 });
  let r = await ai.main({ action: 'runDaily' });
  ok('8', calls === callsBefore, 'L131-8 夜批池已用 2 万（超 15%）：每日批量不调模型（新增模型调用 ' + (calls - callsBefore) + ' 次）');
  S.ailogs = S.ailogs.filter(x => x._id !== 'n1'); S.aidaily = [];
  r = await ai.main({ action: 'runDaily' });
  ok('9', calls > callsBefore, 'L131-9 对照：夜批池空时每日批量照常调模型（新增 ' + (calls - callsBefore) + ' 次）');
}
(async () => {
  console.log('\n【d3099】L131 三池预算');
  await suite();
  console.log('\n── 撤修反证 ──');
  await K.rev('池不限', suite, [{ f: 'b', from: 'if (u[pool] >= cap * SHARE[pool])', to: 'if (false)' }]);
  await K.rev('总量不封顶', suite, [{ f: 'b', from: 'total >= cap) return', to: 'false) return' }]);
  await K.rev('夜批不接池', suite, [{ from: "if (ctx.pool === 'night') {", to: 'if (false) {' }]);
  await K.rev('评测不接池', suite, [{ from: 'poolUsed: poolUsedToday, dayTokenCap', to: 'dayTokenCap' }]);
  K.done('d3099');
})();
