// d2321 · 2026-10-17 Q10 混元评测入口：五个动作只给运维，其他岗位（含公司领导、客户、停用的运维）一律拒；用量记在运维名下；登记处齐全
// 钉住：①boss／sales／keeper／purchase／guest／停用的运维 调 examStatus／examStart／examStep／examWrong／examItem 全部 ok:false，且不写 ai_exam_runs、不调模型
//       ②运维：status／start／step 通；step 一批 5 题，ailogs 记在运维 openid 名下、action=examStep、tokens＝五次调用之和、calls 5 条
//       ③另一个运维不能续别人发起的考试 ④登记：ALLOW 只 admin、NO_QUOTA、HANDLERS、AI_COLLS、写闸表、定时触发器（REGISTRY＋config.json）、部署清单、权限清单
// 反证：D2321_MUT=<k>，撤掉对应一处，必须有断言变红
const path = require('path');
const C = require('./d2320_common');
const MUTS = {
  allow_boss: ['cloudfunctions/ai/index.js', "examStep:     ['admin'],", "examStep:     ['admin', 'boss'],"],
  allow_internal: ['cloudfunctions/ai/index.js', "examStatus:   ['admin'],", 'examStatus:   INTERNAL,'],
  no_noquota: ['cloudfunctions/ai/index.js', "'examStatus', 'examStart', 'examStep', ", "'examStatus', 'examStart', "],
  no_book: ['cloudfunctions/ai/index.js', 'EXAMRUN.step(await examDeps(), me, EXAM_ID(e.runId), ctx)', 'EXAMRUN.step(await examDeps(), me, EXAM_ID(e.runId), { calls: [] })'],
  other_admin: ['cloudfunctions/ai/examrun.js', "if (run.by !== (me._openid || ''))", 'if (false)'],
  no_coll: ['cloudfunctions/ai/index.js', "exam: 'ai_exam_runs'", "exam: 'ai_exam_runs_x'"]
};
const R = C.mk('D2321_MUT', MUTS, __filename, 'd2321');
const ok = R.ok;
const { ai, llm, S, as, seed } = require('./d2050_common');
const ACTS = ['examStatus', 'examStart', 'examStep', 'examWrong', 'examItem'];
(async () => {
  const mkSeed = () => seed(s => {
    s.users.push(
      { _id: 'ad', _openid: 'o-ad', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true },
      { _id: 'ad2', _openid: 'o-ad2', name: '运维乙', role: 'admin', status: 'active', phoneVerified: true },
      { _id: 'adx', _openid: 'o-adx', name: '停用运维', role: 'admin', status: 'disabled', phoneVerified: true },
      { _id: 'pu', _openid: 'o-pu', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
      { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '立昂', companyKey: '立昂' });
    s.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, sales: { calls: 500, tokens: 1500000 }, keeper: { calls: 500, tokens: 1500000 }, purchase: { calls: 500, tokens: 1500000 }, guest: { calls: 50, tokens: 100000 }, admin: { calls: 500, tokens: 1500000 } } }];
    s.switches = [{ _id: 'guestRead', open: true }];
    s.ai_exam_runs = [];
  });
  let modelCalls = 0;
  llm._setModel(async () => { modelCalls++; return { text: '好的。', usage: { total_tokens: 777 }, messages: [] }; });
  // ① 非运维一律拒
  mkSeed();
  const rej = [];
  for (const who of ['o-bT', 'o-sA', 'o-k', 'o-pu', 'o-g', 'o-adx']) {
    for (const a of ACTS) {
      as(who);
      const r = await ai.main({ action: a, split: 'dev', runId: 'x1', id: 'dev-01' });
      if (!(r && r.ok === false)) rej.push(who + ':' + a);
    }
  }
  ok(rej.length === 0, '1a 非运维（领导／业务／库管／物采／客户／停用的运维）× 五个动作：全部 ok:false' + (rej.length ? '（放行了：' + rej.slice(0, 6).join('、') + '）' : ''));
  ok((S.ai_exam_runs || []).length === 0 && modelCalls === 0, '1b 被拒的请求没写 ai_exam_runs、没调模型');
  as(''); const rn = await ai.main({ action: 'examStatus' });
  ok(rn && rn.ok === false, '1c 没有身份的请求也拒');
  // ② 运维
  as('o-ad');
  const st = await ai.main({ action: 'examStatus' });
  ok(st.ok && st.data && st.data.splits && st.data.splits.dev.total === 30 && st.data.splits.heldout.total === 20 && st.data.splits.heldout2.total === 20 && st.data.splits.dev.cap === 900000, '2a 运维 examStatus：三份题集题数 30／20／20、dev 上限 90 万 token');
  const bs = await ai.main({ action: 'examStart', split: 'nope' });
  ok(bs.ok === false, '2b 不认识的题集拒');
  const sr = await ai.main({ action: 'examStart', split: 'dev' });
  const runId = sr.data && sr.data.runId;
  ok(sr.ok && runId && S.ai_exam_runs.length === 1 && S.ai_exam_runs[0].by === 'o-ad' && S.ai_exam_runs[0].status === 'running', '2c 运维开考：写一条 running，发起人是自己（' + runId + '）');
  const sr2 = await ai.main({ action: 'examStart', split: 'heldout' });
  ok(sr2.ok === false && S.ai_exam_runs.length === 1, '2d 已有一场在考时不能再开');
  const stp = await ai.main({ action: 'examStep', runId });
  const lg = S.ailogs.find(l => l.action === 'examStep');
  ok(stp.ok && stp.data.done === 5 && modelCalls === 5, '2e 续一批＝5 题、调模型 5 次（' + modelCalls + '）');
  ok(lg && lg.openid === 'o-ad' && lg.ok === true && lg.tokens === 5 * 777 && Array.isArray(lg.calls) && lg.calls.length === 5, '2f 用量记在运维名下：openid、action=examStep、tokens＝五次之和（' + (lg ? lg.tokens : '无留痕') + '）、calls 5 条');
  ok(S.ailogs.filter(l => l.action === 'examStep' && l.openid !== 'o-ad').length === 0, '2g 没有记到别人名下');
  // ③ 另一个运维
  as('o-ad2');
  const o = await ai.main({ action: 'examStep', runId });
  ok(o.ok === false && S.ai_exam_runs[0].done === 5 && modelCalls === 5, '3 另一个运维不能续别人发起的考试（不调模型、不改记录）');
  // ④ 登记
  const T = ai._t;
  ok(ACTS.every(a => JSON.stringify(T.ALLOW[a]) === '["admin"]'), '4a ALLOW 五个动作都只有 admin');
  ok(ACTS.every(a => T.NO_QUOTA.indexOf(a) >= 0), '4b NO_QUOTA 含五个动作（考试不占运维每日额度，自有上限）');
  ok(T.AI_COLLS.indexOf('ai_exam_runs') >= 0, '4c AI_COLLS 含 ai_exam_runs');
  const src = R.read('cloudfunctions/ai/index.js');
  ok(ACTS.every(a => new RegExp('\\n  ' + a + ': async').test(src)), '4d HANDLERS 五个动作都有实现');
  const wg = R.read('shared/writegate.js');
  ok(/examStatus: 'read'/.test(wg) && /examWrong: 'read'/.test(wg) && /examItem: 'read'/.test(wg) && /examStart: 'safe'/.test(wg) && /examStep: 'safe'/.test(wg), '4e 写闸表登记五个动作（读三个、写两个＝只写考试记录的 safe）');
  ok(/aiExamTick: \['examTick'\]/.test(R.read('shared/timer_source.js')) && /"name": "aiExamTick"/.test(R.read('cloudfunctions/ai/config.json')), '4f 定时触发器 aiExamTick：REGISTRY 与 config.json 都登记');
  ok(/ai_exam_runs/.test(R.read('docs/部署清单-20261016.md')) && /aiExamTick/.test(R.read('docs/部署清单-20261016.md')), '4g 部署清单有集合 ai_exam_runs 和触发器 aiExamTick');
  ok(/ai_exam_runs/.test(R.read('docs/集合权限清单-小程序端直读-20260926.md')), '4h 集合权限清单有 ai_exam_runs');
  ok(/\.\/examrun\.js/.test(src) && /aiExamTick/.test(src), '4i index.js 接了 examrun 和 aiExamTick');
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
