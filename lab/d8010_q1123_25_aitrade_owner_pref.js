// d8010 · 问1123-25：aitrade 两处「只看过代码」补真调＋反证
// ① tradeFeedback：库管甲的令牌（合法 outcome、合法 verifyKind）打库管乙的任务，必须被拒，任务原样。
// ② tradeSavePreference：带本人合法令牌再塞别人的 userId／prefId，只落本人偏好，别人文档不变。
// 签名钥用假值环境变量（lab-only），不读真钥。每处一条反证：改坏实现，子进程只跑该项，必须变红。
// 用法：node lab/d8010_q1123_25_aitrade_owner_pref.js [--only X01]
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });

const cand = over => Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }] }, over || {});
const cfg = () => F.S.ai_trade_config.find(c => c._id === 'CONFIG');
async function seed(resp) {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  F.S.users.push({ _id: 'U-K4', _openid: 'oT-K4', name: '合成K4', role: 'keeper', status: 'active', phoneVerified: true, company: '山西建投物资贸易有限公司', orgUnit: '物资贸易总部' });
  F.tradeOn({ responsibility: Object.assign({ companyDeciders: ['U-B0', 'U-B1'], keeperOwners: ['U-K1', 'U-K4'] }, resp || {}) });
  F.singleKeeper();   // 2026-10-12 按岗位派后夹具里另两位库管岗（K2mig、K3set）也是候选；本文件测的是安排核实的防重／重算，保持候选只有 K1、K4
  await M('store.js').upsertCase(cand(), { cfg: cfg(), users: F.S.users });
}
const cs0 = () => F.S.ai_trade_cases[0];
const tasks = () => (F.S.ai_trade_tasks || []).filter(t => !t.docKind);
const subs = () => tasks().filter(t => t.taskKind === 'verify');
const slots = () => (F.S.ai_trade_tasks || []).filter(t => t.docKind === 'verifySlot');
const dTask = uid => tasks().find(t => t.taskKind === 'decide' && t.userId === 'U-' + uid);
const byId = id => (F.S.ai_trade_tasks || []).find(t => t._id === id);
const send = (uid, e) => { F.as('oT-' + uid); return F.call(e); };
const detail = async (uid, taskId) => { const r = await send(uid, { action: 'tradeDetail', taskId: taskId }); return r && r.ok ? r.data : null; };
const tokOf = (d, a) => d && (d.allowedActions || []).find(x => x.action === a);
async function prep(uid) {
  const t = dTask(uid), d = await detail(uid, t._id), k = tokOf(d, 'tradeVerifyOpen');
  return { t: t, d: d, k: k };
}
const vev = (p, reqId, over) => {
  const tg = (p.d.verify.targets || [])[0] || { id: 'U-K1', tk: 'x' };
  return Object.assign({ action: 'tradeVerifyOpen', taskId: p.t._id, version: p.d.version, expectedRev: p.d.rev, targetUserId: tg.id, targetKey: tg.tk,
    note: '请核对 16 规格库存和库龄', reqId: reqId, actionToken: p.k && p.k.actionToken, bizKey: p.k && p.k.bizKey }, over || {});
};
const actorOf = async uid => (await M('auth.js').resolveActor('oT-' + uid)).actor;
const issue = async (uid, action, t) => M('token.js').issue(await actorOf(uid), { action: action, targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs0().rev, version: cs0().currentVersion, generation: t.generation || 0 });
async function keeperFb(uid, sub, outcome, reqId, over) {
  const d = await detail(uid, sub._id), k = tokOf(d, 'tradeFeedback');
  if (!k) return { ok: false, code: 'NO_TOKEN', detail: d };
  return send(uid, Object.assign({ action: 'tradeFeedback', taskId: sub._id, version: d.version, expectedRev: d.rev, expectedCaseRev: d.caseRev, outcome: outcome, details: {}, reason: '实地点过',
    reqId: reqId, actionToken: k.actionToken, bizKey: k.bizKey }, over || {}));
}
const VJS = 'cloudfunctions/aitrade/verify.js', STJS = 'cloudfunctions/aitrade/store.js', FBJS = 'cloudfunctions/aitrade/feedback.js', WJS = 'cloudfunctions/aitrade/writes.js';


T('X01', '库管甲拿自己的合法令牌对库管乙的任务提交反馈：被拒、任务原样；乙本人照常能交', async ck => {
  await seed(); const p = await prep('B0');
  const r0 = await send('B0', vev(p, 'x01-open-0001'));
  const sub = byId(r0.data.taskId);
  ck(r0.ok && sub.userId === 'U-K1' && sub.verifyKind === 'stock_fact', '先建好一张给 K1 的核实子任务');
  const u1 = F.S.users.find(u => u._id === 'U-K1'), u4 = F.S.users.find(u => u._id === 'U-K4');
  u4.orgUnit = u1.orgUnit; u4.company = u1.company;   // 乙与甲同公司同单位：不靠「范围不同」挡，只剩本人校验
  ck((await actorOf('K4')).scopeKey === (await actorOf('K1')).scopeKey && (await actorOf('K4')).orgUnit === (await actorOf('K1')).orgUnit, '乙与甲同范围（排除范围这层的遮挡）');
  const snap = JSON.stringify(sub), csSnap = JSON.stringify(cs0());
  const k = await issue('K4', 'tradeFeedback', sub);   // K4 本人的合法令牌，目标写成 K1 的任务
  const ev = { action: 'tradeFeedback', taskId: sub._id, version: cs0().currentVersion, expectedRev: sub.rev, expectedCaseRev: cs0().rev, outcome: 'stock_verified', details: {}, reason: '实地点过',
    reqId: 'x01-fb-0001', actionToken: k.actionToken, bizKey: k.bizKey };
  const r = await send('K4', ev);
  ck(!r.ok && r.code === 'TASK_NOT_FOUND', 'K4 对 K1 的任务提交被拒（TASK_NOT_FOUND）：' + JSON.stringify(r).slice(0, 120));
  ck(JSON.stringify(byId(sub._id)) === snap && JSON.stringify(cs0()) === csSnap, '任务和案例原样（没被结案、没写结果）');
  const r2 = await keeperFb('K1', sub, 'stock_verified', 'x01-fb-0002');
  ck(r2.ok, 'K1 本人用自己的令牌照常能交（正向对照）：' + JSON.stringify(r2).slice(0, 100));
}, [WJS, "if (!store.ownerOk(actor, task)) throw new Rej('TASK_NOT_FOUND'", "if (false) throw new Rej('TASK_NOT_FOUND'",
  "!== vk) throw new Rej('REV_CONFLICT'", "!== vk && false) throw new Rej('REV_CONFLICT'"]);   // 两层都拆：ownerOk 之外，verifyKind 对不上（乙读不到甲的任务→vk=null）也会拦，是第二道

const prefDocs = uid => (F.S.ai_trade_config || []).filter(d => d.userId === 'U-' + uid);
T('X02', '偏好：带本人令牌再塞别人的 userId／prefId，只落本人名下，别人文档不变', async ck => {
  await seed();
  const tk = async uid => { F.as('oT-' + uid); const c = await F.call({ action: 'tradeConfig' }); return c && c.data && c.data.preferenceToken; };
  const t1 = await tk('K1'), t4 = await tk('K4');
  ck(!!t1 && !!t4, '两位库管都拿到本人的偏好令牌');
  const w1 = await send('K1', { action: 'tradeSavePreference', externalOptIn: false, mutedTypes: ['OLD_STOCK_SALE'], expectedRev: 0, reqId: 'x02-p1-0001', actionToken: t1.actionToken, bizKey: t1.bizKey });
  ck(w1.ok && prefDocs('K1').length === 1, 'K1 先存一份自己的偏好：' + JSON.stringify(w1).slice(0, 100));
  const k1doc = JSON.stringify(prefDocs('K1')), n0 = (F.S.ai_trade_config || []).length;
  const w4 = await send('K4', { action: 'tradeSavePreference', externalOptIn: true, mutedTypes: [], expectedRev: 0, reqId: 'x02-p4-0001', actionToken: t4.actionToken, bizKey: t4.bizKey,
    userId: 'U-K1', targetUserId: 'U-K1', prefId: (prefDocs('K1')[0] || {})._id, targetId: (prefDocs('K1')[0] || {})._id });
  ck(w4.ok, 'K4 带着别人的 userId 提交，按自己的令牌照常成功：' + JSON.stringify(w4).slice(0, 100));
  ck(JSON.stringify(prefDocs('K1')) === k1doc, 'K1 的偏好文档一字不变');
  const d4 = prefDocs('K4');
  ck(d4.length === 1 && d4[0].userId === 'U-K4' && d4[0].externalOptIn === true && (F.S.ai_trade_config || []).length === n0 + 1, 'K4 的偏好落在自己名下（userId=U-K4，新增一份）');
  ck(!(F.S.ai_trade_config || []).some(d => d.userId === 'U-K1' && d.externalOptIn === true), '没有任何 K1 名下文档被写成 K4 的值');
}, ['cloudfunctions/aitrade/notify.js', "const pid = prefId(actor.userId);", "const pid = prefId(ev.userId || actor.userId);", "c.targetId !== pid", "false"]);

// ───────── 跑 ─────────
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
// 反证：临时目录放一份实现＋夹具，按 mut 改坏一处，子进程只跑该项
function mutantRun(c) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd8010-'));
  try {
    for (const rel of ['cloudfunctions/aitrade', 'lab/aitrade', 'lab/stubs']) fs.cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true });
    fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
    fs.copyFileSync(path.join(HERE, '_tmpclean.js'), path.join(tmp, 'lab', '_tmpclean.js'));
    const f = path.join(tmp, c.mut[0]); let src = fs.readFileSync(f, 'utf8');
    for (let i = 1; i < c.mut.length; i += 2) { if (src.split(c.mut[i]).length !== 2) return { applied: false }; src = src.replace(c.mut[i], c.mut[i + 1]); }
    fs.writeFileSync(f, src);
    const o = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename)), '--only', c.id], { encoding: 'utf8', timeout: 60000 });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    return { applied: true, red: !m || Number(m[2]) > 0, line: m ? m[0] : '子进程没跑完' };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d8010】问1123-25 · aitrade 越权真调');
  const r = await runCases(only);
  let n = r.n, bad = r.bad;
  F.realClock();
  if (!only) {
    console.log('\n【反证】每项改坏实现一处，子进程只跑该项，须变红');
    for (const c of cases) {
      if (!c.mut) continue;
      const m = mutantRun(c); n++;
      const ok = m.applied && m.red;
      if (!ok) bad++;
      console.log('  ' + (ok ? '✅' : '❌') + ' 反证 ' + c.id + '：' + c.mut[0] + ' 改坏 → ' + (m.applied ? (m.red ? '变红（' + m.line + '）' : '仍绿（' + m.line + '）') : '改坏点没找到'));
    }
  }
  console.log('\nd8010：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  process.exit(bad ? 1 : 0);
})();
