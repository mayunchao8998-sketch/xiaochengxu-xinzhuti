// d3880 · 10-29 用户令「领导打开这个页面以后，应该是上对应的人去处理」：库管核实／采购询价，领导与运维可派给该岗位在岗的人；已结束的给处理人和结果
// 口径：
//   甲 派人：公司决策领导（companyDeciders 里的非单位领导）与运维，打开别人的「库管库存核实」「采购询价」任务，详情给 tradeAssign 令牌＋候选（同岗位在岗、不含原人、读得到案例）；
//      领导只读看、不代办（没有反馈令牌），运维照旧可代办；派出后原任务 transferred、新任务给对方，对方列表可见，详情带「已派给谁、什么时候」。
//   乙 闸：单位领导、不在名单的领导、业务经理、采购、库管、客户都看不到他人的任务也派不了；业务经理的核实、客户任务不派；任务本人不出派人入口。
//   丙 处理结果：任务已结束时详情带 handled（处理人、结果、差异吨数、说明、时间），不再只有灰按钮。
// 每项带反证：把实现拷到临时目录、撤掉改动那一句，子进程只跑该项，必须变红。
// 用法：node lab/d3880_aitrade_dispatch.js              （全跑＋反证）
//       node lab/d3880_aitrade_dispatch.js --only D1     （子进程用）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });
const DSP = 'cloudfunctions/aitrade/dispatch.js', DET = 'cloudfunctions/aitrade/detail.js';
const GONE = '没有找到这条任务';
const cand = over => Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }] }, over || {});
const cfg = () => F.S.ai_trade_config.find(c => c._id === 'CONFIG');
const NEEDS = [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'quote', role: 'purchase', userId: 'U-P1' }, { taskKind: 'verify', role: 'keeper', userId: 'U-K1' }];
async function seed(resp) {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.tradeOn({ responsibility: Object.assign({ companyDeciders: ['U-B0'] }, resp || {}) });
  await M('store.js').upsertCase(cand({ needs: NEEDS }), { cfg: cfg(), users: F.S.users });
}
const tasks = () => (F.S.ai_trade_tasks || []).filter(t => !t.docKind);
const pick = (kind, uid) => tasks().find(t => t.taskKind === kind && t.userId === uid && !t.verifyKind);
const live = id => F.S.ai_trade_tasks.find(t => t._id === id);
const send = (uid, e) => { F.as('oT-' + uid); return F.call(e); };
const tokOf = (d, a) => d && (d.allowedActions || []).find(x => x.action === a);
let rseq = 0;
async function act(uid, taskId, action, over) {
  const d = await send(uid, { action: 'tradeDetail', taskId: taskId });
  if (!d.ok) return { ok: false, code: d.code, msg: d.msg, noDetail: true };
  const k = tokOf(d.data, action);
  if (!k) return { ok: false, code: 'NO_TOKEN', msg: '详情没给这个令牌' };
  return send(uid, Object.assign({ action: action, taskId: taskId, version: d.data.version, expectedRev: d.data.rev, expectedCaseRev: d.data.caseRev, reqId: 'd3880-r' + (++rseq) + '-0001', actionToken: k.actionToken, bizKey: k.bizKey }, over || {}));
}

T('D1', '运维打开库管核实：给派人令牌＋候选（同岗位在岗、不含原人）；派出后原任务已派出、新任务对方可见，详情带已派给谁和时间', async ck => {
  await seed(); const t0 = pick('verify', 'U-K1');
  const d = await send('A1', { action: 'tradeDetail', taskId: t0._id });
  ck(d.ok && d.data.role === 'keeper' && d.data.dispatch && d.data.dispatch.fromName === '合成K1' && tokOf(d.data, 'tradeAssign'), '运维打开库管的核实任务：有派人令牌、现负责人 K1：' + (d.code || ''));
  const ids = d.ok && d.data.dispatch ? d.data.dispatch.targets.map(x => x.id).sort() : [];
  ck(ids.join() === 'U-K2mig,U-K3set', '候选＝同岗位在岗的其他库管（不含原人 K1，含老结算岗）：' + ids.join());
  ck(d.ok && !!tokOf(d.data, 'tradeFeedback'), '运维仍可代办（反馈令牌照旧）');
  const r = await act('A1', t0._id, 'tradeAssign', { targetUserId: 'U-K3set', reason: '派人处理' });
  ck(r.ok && r.data && r.data.taskId, '运维派给 K3set 成功：' + (r.code || '') + (r.msg || ''));
  const nt = r.ok && live(r.data.taskId);
  ck(live(t0._id).state === 'transferred' && nt && nt.userId === 'U-K3set' && nt.taskKind === 'verify' && nt.state === 'open', '原任务已派出；新任务给 K3set、在办');
  const lst = await send('K3set', { action: 'tradeList', tab: 'mine' });
  ck(lst.ok && (lst.data.items || []).some(x => x.taskId === nt._id), '对方的待办列表里看得到');
  const dk = await send('K3set', { action: 'tradeDetail', taskId: nt._id });
  ck(dk.ok && dk.data.role === 'keeper' && !!tokOf(dk.data, 'tradeFeedback') && !dk.data.dispatch, '对方打开：库管岗反馈令牌在、没有派人入口');
  const da = await send('A1', { action: 'tradeDetail', taskId: nt._id });
  ck(da.ok && da.data.handled && da.data.handled.kind === 'dispatched' && da.data.handled.toName === '合成K3set' && da.data.handled.byName === '合成A1' && /^\d\d-\d\d \d\d:\d\d$/.test(da.data.handled.at), '领导／运维再打开新任务：已派给谁、谁派的、什么时候：' + JSON.stringify(da.data && da.data.handled));
  const fb = F.S.ai_trade_feedback.find(x => x.action === 'tradeAssign' && x.taskId === t0._id);
  ck(fb && fb.actorUserId === 'U-A1', '派单留痕：操作人＝运维');
  const old = await send('A1', { action: 'tradeDetail', taskId: t0._id });
  ck(old.ok && old.data.finished === true && old.data.handled && old.data.handled.kind === 'transferred' && old.data.handled.toName === '合成K3set' && !tokOf(old.data, 'tradeAssign') && !tokOf(old.data, 'tradeFeedback'), '旧任务详情：已派出给 K3set、不再有任何令牌');
}, [DSP, "actor.role === 'admin' || (actor.role === 'boss'", "(actor.role === 'boss'"]);

T('D2', '公司决策领导：能只读看库管核实与采购询价并派人，不能代办；派出成功记领导为操作人', async ck => {
  await seed(); const t0 = pick('verify', 'U-K1'), tq = pick('quote', 'U-P1');
  const d = await send('B0', { action: 'tradeDetail', taskId: t0._id });
  ck(d.ok && d.data.role === 'keeper' && d.data.dispatch && tokOf(d.data, 'tradeAssign') && !tokOf(d.data, 'tradeFeedback') && !tokOf(d.data, 'tradeMarkRead'), '领导打开库管核实：有派人令牌，没有反馈／已读令牌：' + (d.code || ''));
  const dq = await send('B0', { action: 'tradeDetail', taskId: tq._id });
  ck(dq.ok && dq.data.role === 'purchase' && dq.data.dispatch && dq.data.dispatch.role === '采购', '领导打开采购询价：同样可派给采购：' + (dq.code || ''));
  const fbk = await act('B0', t0._id, 'tradeFeedback', { outcome: 'stock_verified', details: {}, reason: '' });
  ck(!fbk.ok && fbk.code === 'NO_TOKEN', '领导不能代办（拿不到反馈令牌）');
  const r = await act('B0', t0._id, 'tradeAssign', { targetUserId: 'U-K2mig', reason: '派人处理' });
  ck(r.ok, '领导派给 K2mig 成功：' + (r.code || '') + (r.msg || ''));
  const fb = F.S.ai_trade_feedback.find(x => x.action === 'tradeAssign' && x.taskId === t0._id);
  ck(fb && fb.actorUserId === 'U-B0' && live(t0._id).state === 'transferred' && tasks().some(x => x.userId === 'U-K2mig' && x.state === 'open' && x.taskKind === 'verify'), '操作人＝领导、对方收到新任务');
}, [DSP, "actor.role === 'boss' && isLeader(actor, cfg) && dispatchable(task)", "false"]);

T('D3', '越权：不在名单的领导、分公司领导、业务经理、采购、库管、客户看不到别人的任务也派不了；业务经理的核实不出派人入口', async ck => {
  await seed(); const t0 = pick('verify', 'U-K1');
  for (const uid of ['B1', 'B3', 'B4', 'S1', 'S2', 'P1', 'G1a']) {
    const d = await send(uid, { action: 'tradeDetail', taskId: t0._id });
    ck(!d.ok && d.msg === GONE, uid + ' 打开库管的核实任务：同一句');
  }
  const own = await send('K1', { action: 'tradeDetail', taskId: t0._id });
  ck(own.ok && !own.data.dispatch && !tokOf(own.data, 'tradeAssign') && !!tokOf(own.data, 'tradeFeedback'), '库管本人：没有派人入口，反馈令牌照旧');
  const ra = await send('K1', { action: 'tradeAssign', taskId: t0._id, targetUserId: 'U-K3set', expectedRev: t0.rev, reqId: 'd3880-x-0001', actionToken: 'x', bizKey: 'x' });
  ck(!ra.ok && ra.code === 'UNKNOWN_ACTION', '库管直接调派人动作：未知操作');
  const rb = await send('B1', { action: 'tradeAssign', taskId: t0._id, targetUserId: 'U-K3set', expectedRev: t0.rev, reqId: 'd3880-x-0002', actionToken: 'x', bizKey: 'x' });
  ck(!rb.ok, '不在名单的领导直接调派人动作：拒绝（' + (rb.code || '') + '）');
  const ts = pick('verify', 'U-S1');
  const ds = await send('A1', { action: 'tradeDetail', taskId: ts._id });
  const dsb = await send('B0', { action: 'tradeDetail', taskId: ts._id });
  ck(ds.ok && !ds.data.dispatch && !tokOf(ds.data, 'tradeAssign'), '运维打开业务经理的核实：不出派人入口（归他本人的客户）');
  ck(!dsb.ok && dsb.msg === GONE, '领导打开业务经理的核实：看不到（只放行库管核实与采购询价）');
  ck(live(t0._id).state === 'open' && !(F.S.ai_trade_feedback || []).some(x => x.action === 'tradeAssign'), '以上都没写入');
}, [DET, "const peek = dispatch.peekOk(actor, task, deps && deps.cfg);", "const peek = actor.role === 'boss';"]);

T('D4', '任务已结束：详情给处理人、结果、差异吨数、说明、时间，不发任何令牌；运维代办的另记代为处理', async ck => {
  await seed(); const t0 = pick('verify', 'U-K1');
  const f = await act('K1', t0._id, 'tradeFeedback', { outcome: 'discrepancy', details: { diffMilli: -2597 }, reason: '' });
  ck(f.ok, '库管本人填差异 -2.597 吨：' + (f.code || '') + (f.msg || ''));
  const d = await send('B0', { action: 'tradeDetail', taskId: t0._id });
  const h = d.ok && d.data.handled;
  ck(d.ok && d.data.finished === true && h && h.kind === 'done' && h.who === '合成K1' && h.whoRole === '库管' && h.outcome === '有差异' && h.diffMilli === -2597 && /^\d\d-\d\d \d\d:\d\d$/.test(h.at), '领导打开：处理人 K1、结果有差异、差异 -2597（毫吨）、时间：' + JSON.stringify(h));
  ck(d.ok && !d.data.dispatch && !(d.data.allowedActions || []).some(a => a.action !== 'tradeMarkRead'), '已结束：没有派人和反馈令牌');
  await seed(); const t1 = pick('verify', 'U-K1');
  const g = await act('A1', t1._id, 'tradeFeedback', { outcome: 'stock_verified', details: {}, reason: '' });
  const d2 = await send('A1', { action: 'tradeDetail', taskId: t1._id });
  ck(g.ok && d2.ok && d2.data.handled && d2.data.handled.who === '合成A1' && d2.data.handled.onBehalf === '合成K1' && d2.data.handled.outcome === '已核对', '运维代办：处理人＝运维、代为处理＝K1、结果已核对：' + JSON.stringify(d2.data && d2.data.handled));
}, [DSP, "const fb = await store.getDoc(store.trade('ai_trade_feedback'), ids.sha('feedback', task._id, task.rev - 1))", "const fb = await store.getDoc(store.trade('ai_trade_feedback'), ids.sha('feedback', task._id, task.rev))"]);

async function runCases(only) {
  let n = 0, bad = 0;
  for (const c of cases) {
    if (only && only !== c.id) continue;
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
    catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  }
  return { n: n, bad: bad };
}
function mutantRun(c) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd3880-'));
  try {
    for (const rel of ['cloudfunctions/aitrade', 'lab/aitrade', 'lab/stubs']) fs.cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true });
    fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
    const f = path.join(tmp, c.mut[0]); let src = fs.readFileSync(f, 'utf8');
    for (let i = 1; i < c.mut.length; i += 2) { if (src.split(c.mut[i]).length !== 2) return { applied: false }; src = src.replace(c.mut[i], c.mut[i + 1]); }
    fs.writeFileSync(f, src);
    const o = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename)), '--only', c.id], { encoding: 'utf8', timeout: 120000 });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    return { applied: true, red: !m || Number(m[2]) > 0, line: m ? m[0] : '子进程没跑完' };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d3880】AI 贸易 · 领导／运维派人处理（10-29 用户令）');
  const r = await runCases(only);
  let n = r.n, bad = r.bad;
  F.realClock();
  if (!only) {
    console.log('\n【反证】撤掉改动那一句，子进程只跑该项，须变红');
    for (const c of cases) {
      if (!c.mut || !c.mut[1]) continue;
      const m = mutantRun(c); n++;
      const ok = m.applied && m.red;
      if (!ok) bad++;
      console.log('  ' + (ok ? '✅' : '❌') + ' 反证 ' + c.id + '：' + c.mut[0] + ' 改坏 → ' + (m.applied ? (m.red ? '变红（' + m.line + '）' : '仍绿（' + m.line + '）') : '改坏点没找到'));
    }
  }
  console.log('\nd3880：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  process.exit(bad ? 1 : 0);
})();
