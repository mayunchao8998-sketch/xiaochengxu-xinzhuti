// d2326 · 2026-10-17 Q10 混元评测入口：定时续批 aiExamTick（页面离开后接着考）
// 钉住：①没人在考：空转、不调模型 ②一场 2 分钟没人续：触发器续一批，ailogs 记在发起运维名下（action=examTick，tokens、calls 对得上）
//       ③AI 总开关关着：不续 ④伪造：客户端来源／带 OPENID 自称 Timer／别的函数的触发器名／错写的名字，都不续
//       ⑤发起人已不再是运维：停考不调模型 ⑥登记：REGISTRY 与 config.json 同名、cron 每分钟
// 反证：D2326_MUT=<k>
const C = require('./d2320_common');
const IDX = 'cloudfunctions/ai/index.js';
const MUTS = {
  no_switch: [IDX, "if (tc0.down || tc0.missing || !tc0.enabled) return done({ skipped: true, off: true });", ''],
  no_book: [IDX, "if (tr.me) await finishLog('', tr.me, 'examTick',", "if (false) await finishLog('', tr.me, 'examTick',"],
  book_other: [IDX, "await finishLog('', tr.me, 'examTick'", "await finishLog('', { _openid: 'o-ad2', role: 'admin' }, 'examTick'"],
  no_branch: [IDX, "if (String(e.TriggerName || '') === 'aiExamTick') {", "if (false) {"],
  no_reg: ['shared/timer_source.js', "aiExamTick: ['examTick']", "aiExamTickX: ['examTick']"]
};
const R = C.mk('D2326_MUT', MUTS, __filename, 'd2326');
const ok = R.ok;
const { ai, llm, S, as, seed } = require('./d2050_common');
(async () => {
  let n = 0;
  llm._setModel(async () => { n++; return { text: '好的。', usage: { total_tokens: 777 }, messages: [] }; });
  const mk = (by, role, age, extra) => {
    seed(s => {
      s.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维甲', role: role || 'admin', status: 'active', phoneVerified: true });
      const t = Date.now();
      s.ai_exam_runs = by === null ? [] : [Object.assign({ _id: 'xr1', split: 'dev', total: 30, cap: 900000, status: 'running', done: 0, passed: 0, tokens: 0, items: [], stopReason: '', by: by || 'o-ad', byName: '运维甲', createdAt: t - age - 1000, updatedAt: t - age, lockUntil: 0, day: '2026-09-20' }, extra || {})];
    });
    n = 0; S.ailogs = [];
  };
  const tick = async (ev, src) => { as(''); S.__source = src || 'wx_trigger'; return ai.main(ev || { Type: 'timer', TriggerName: 'aiExamTick' }); };
  // ①
  mk(null);
  let r = await tick();
  ok(r && r.ok && r.data && r.data.exam === 'idle' && n === 0 && S.ailogs.length === 0, '1a 没有考试：空转、不调模型、不留痕');
  mk('o-ad', 'admin', 5000);
  r = await tick();
  ok(r && r.ok && r.data.exam === 'idle' && n === 0 && S.ai_exam_runs[0].done === 0, '1b 刚续过（5 秒前）：不接手');
  // ②
  mk('o-ad', 'admin', 120000);
  r = await tick();
  const lg = S.ailogs.find(l => l.action === 'examTick');
  ok(r && r.ok && r.data.exam === 'stepped' && n === 5 && S.ai_exam_runs[0].done === 5 && S.ai_exam_runs[0].status === 'running', '2a 2 分钟没人续：触发器续一批（5 题，调模型 ' + n + ' 次）');
  ok(lg && lg.openid === 'o-ad' && lg.ok === true && lg.tokens === 5 * 777 && lg.calls.length === 5 && S.ailogs.length === 1, '2b 用量记在发起运维名下：action=examTick、tokens＝五次之和（' + (lg ? lg.tokens : '无') + '）、calls 5 条');
  r = await tick();
  ok(r.data.exam === 'idle' && n === 5, '2c 紧接着再来一次：刚续完，不重复接');
  // ③
  mk('o-ad', 'admin', 120000);
  S.aiconfig[0].enabled = false;
  r = await tick();
  ok(r && r.ok && r.data.skipped === true && n === 0 && S.ai_exam_runs[0].done === 0, '3 AI 总开关关着：不续、不调模型');
  // ④
  const forged = [
    ['客户端来源', { Type: 'timer', TriggerName: 'aiExamTick' }, 'wx_client'],
    ['开发者工具来源', { Type: 'timer', TriggerName: 'aiExamTick' }, 'wx_devtools'],
    ['别的函数的触发器名', { Type: 'timer', TriggerName: 'lockSweep' }, 'wx_trigger'],
    ['写错的名字', { Type: 'timer', TriggerName: 'aiExamTick2' }, 'wx_trigger'],
    ['大小写不对的名字', { Type: 'timer', TriggerName: 'aiexamtick' }, 'wx_trigger']
  ];
  for (const [nm, ev, src] of forged) {
    mk('o-ad', 'admin', 120000);
    r = await tick(ev, src);
    ok(n === 0 && S.ai_exam_runs[0].done === 0, '4 伪造（' + nm + '）：不续、不调模型');
  }
  mk('o-ad', 'admin', 120000);
  as('o-sA'); S.__source = 'wx_trigger';
  r = await ai.main({ Type: 'Timer', TriggerName: 'aiExamTick' });
  ok(r && r.ok === false && n === 0 && S.ai_exam_runs[0].done === 0, '4f 带登录身份自称 Timer：当普通请求处理，被拒，不续');
  // ⑤
  mk('o-ad', 'boss', 120000);
  r = await tick();
  ok(n === 0 && S.ai_exam_runs[0].status === 'stopped' && /不是运维/.test(S.ai_exam_runs[0].stopReason), '5 发起人已不再是运维：停考、不调模型（' + S.ai_exam_runs[0].stopReason + '）');
  // ⑥
  const cfg = JSON.parse(R.read('cloudfunctions/ai/config.json'));
  const t = cfg.triggers.find(x => x.name === 'aiExamTick');
  ok(t && t.type === 'timer' && t.config === '0 * * * * * *', '6a config.json：aiExamTick 每分钟');
  ok(/aiExamTick: \['examTick'\]/.test(R.read('shared/timer_source.js')), '6b REGISTRY 登记 aiExamTick');
  R.finish();
})().catch(e => { console.error(e); process.exit(2); });
