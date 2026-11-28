// d3100 · 2026-10-19 问088 L118 L119 L161：夜批错峰分波、编号、24 小时未完降级程序拼稿
const K = require('./d3090_common');
const { ok } = K;
const { llm, S, as, seed } = require('./d2050_common');
async function suite(rep) {
  const NB = K.load('cloudfunctions/ai/nightbatch.js', rep && rep.filter(x => x.f === 'n').length ? { replace: rep.filter(x => x.f === 'n') } : undefined);
  const rr = rep && rep.filter(x => x.f !== 'n');
  const ai = K.load('cloudfunctions/ai/index.js', rr && rr.length ? { replace: rr } : undefined);
  ok('1', NB.jobNo('2026-10-19', 'daily') === 'NB-20261019-daily', 'L161-1 夜批编号 NB-日期-种类');
  const H = 3600 * 1000, now = 1e12;
  ok('2', NB.isStale({ status: 'partial', startedAt: now - 25 * H }, now) && !NB.isStale({ status: 'partial', startedAt: now - 23 * H }, now) && !NB.isStale({ status: 'done', startedAt: now - 99 * H }, now) && !NB.isStale({ status: 'partial' }, now), 'L161-2 超 24 小时没做完才算过期；做完的、没起跑时间的不算');
  const st = NB.stitch({ facts: { 待办: { 待审批: 2, 待开票: 0 }, 异常操作: 1, 在库吨数: 12.3456 } });
  ok('3', st.digest === '待审批 2 张；异常操作 1 条；在库 12.346 吨' && NB.stitch({ facts: { 在库吨数: 12.3456 } }).digest === '在库 12.346 吨', 'L161-3 程序拼稿：最多 3 条、带单位、吨 3 位（' + st.digest + '）');
  let act = 0, peak = 0;
  const th = Array.from({ length: 11 }, (_, i) => async () => { act++; peak = Math.max(peak, act); await new Promise(r => setTimeout(r, 5)); act--; return i; });
  const res = await NB.runWaves(th, 4, 0);
  ok('4', peak === 4 && res.join() === '0,1,2,3,4,5,6,7,8,9,10', 'L118-4 十一段分波发，同时最多 4 段，结果顺序不变（峰值 ' + peak + '）');
  // 端到端
  let act2 = 0, peak2 = 0, n = 0;
  llm._setModel(async () => { n++; act2++; peak2 = Math.max(peak2, act2); await new Promise(r => setTimeout(r, 20)); act2--; return { text: '好的。', usage: { total_tokens: 10 }, messages: [] }; });
  const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const prev = new Date(Date.now() + 8 * 3600000 - 86400000).toISOString().slice(0, 10);
  const prev2 = new Date(Date.now() + 8 * 3600000 - 2 * 86400000).toISOString().slice(0, 10);
  seed(s => {
    s.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true });
    s.aidaily = [
      { _id: prev, day: prev, status: 'partial', startedAt: Date.now() - 25 * H, facts: { 待办: { 待审批: 3 }, 在库吨数: 1 } },
      { _id: prev2, day: prev2, status: 'partial', startedAt: Date.now() - 23 * H, facts: { 待办: { 待审批: 9 } } }
    ];
  });
  as('o-ad');
  const r = await ai.main({ action: 'runDaily' });
  const pd = S.aidaily.find(x => x._id === prev), p2 = S.aidaily.find(x => x._id === prev2), td = S.aidaily.find(x => x._id === day);
  ok('5', pd && pd.status === 'done' && pd.degraded === true && pd.digest === '待审批 3 张；在库 1.000 吨', 'L161-5 昨天起跑超 24 小时未完：程序拼稿补成 done 并标 degraded（' + (pd && pd.digest) + '）');
  ok('6', p2 && p2.status === 'partial' && !p2.degraded, 'L161-6 对照：未满 24 小时的不动');
  ok('7', td && td.jobNo === 'NB-' + day.replace(/-/g, '') + '-daily' && td.startedAt > 0, 'L161-7 今天的夜批带编号和起跑时间（' + (td && td.jobNo) + '）');
  ok('8', n >= 8 && peak2 <= 4, 'L118-8 每日批量真跑：模型同时最多 4 路（共 ' + n + ' 次，峰值 ' + peak2 + '）');
}
(async () => {
  console.log('\n【d3100】L118 L119 L161 夜批错峰、编号、降级');
  await suite();
  console.log('\n── 撤修反证 ──');
  await K.rev('不分波', suite, [{ from: 'await NB.runWaves([', to: 'await Promise.all([', f: 'i' }, { from: '    () => ', to: '    ', f: 'i' }]);
  await K.rev('不降级', suite, [{ from: 'if (!NB.isStale(rec, Date.now())) return;', to: 'return;' }]);
  await K.rev('降级不看时长', suite, [{ f: 'n', from: 'nowMs - t > STALE_MS', to: 'true' }]);
  await K.rev('不记编号', suite, [{ from: "jobNo: NB.jobNo(day, 'daily'), ", to: '' }]);
  await K.rev('拼稿吨数位数', suite, [{ f: 'n', from: 'toFixed(3)', to: 'toFixed(1)' }]);
  K.done('d3100');
})();
