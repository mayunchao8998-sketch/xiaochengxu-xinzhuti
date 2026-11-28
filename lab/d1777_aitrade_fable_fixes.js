// d1777 · 2026-10-12 Fable 复核后的四处修补（审核裁定，不扩范围）：
//   甲 安排核实的候选库管：先筛（在岗、登录门槛、读得到案例）后截 20，不再先截再筛（前 20 个里的无效人会挤掉后面的有效人）。
//   乙 转交：目标在同案例已持有同 taskKind 的在办任务 → 拒绝 TARGET_ALREADY_HAS_TASK（否则转过去出现两张）。
//   丙 recipients.valid（派发 / 外发 / 转交 / 安排核实）与登录门槛同口径：共用 cloudfunctions/aitrade/gate.js 的 loginBlock（手机号核验、资料完整、客户公司有效等）。
//     以「valid 与 auth.resolveActor 对同一批账号结论一致」的矩阵钉死，防两边分叉。
//   丁 recipients.rolePoolOf 死代码已删（无任何引用）。
// 每处带撤修反证：把改的那句换回去，对应断言必须红（子进程只跑该项）。
// 用法：node lab/d1777_aitrade_fable_fixes.js              （全跑＋反证）
//       node lab/d1777_aitrade_fable_fixes.js --only A01   （子进程用）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });
const REC = 'cloudfunctions/aitrade/recipients.js', FB = 'cloudfunctions/aitrade/feedback.js', VJ = 'cloudfunctions/aitrade/verify.js';

const cand = over => Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'quote', role: 'purchase' }, { taskKind: 'verify', role: 'keeper' }] }, over || {});
const cfg = () => F.S.ai_trade_config.find(c => c._id === 'CONFIG');
const userOf = id => F.S.users.find(u => u._id === id);
const addUser = (id, role, over) => {
  const base = F.S.users.find(u => u._id === (role === 'purchase' ? 'U-P1' : 'U-K1'));
  const u = Object.assign({}, base, { _id: id, _openid: 'oT-' + id.slice(2), role: role }, over || {});
  F.S.users.push(u); return u;
};
const setup = async () => { F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ responsibility: { companyDeciders: ['U-B0'] } }); };
const up = () => M('store.js').upsertCase(cand(), { cfg: cfg(), users: F.S.users });
const actorOf = async uid => (await M('auth.js').resolveActor('oT-' + uid)).actor;
const detailTargets = async () => {
  F.as('oT-B0'); const t = F.S.ai_trade_tasks.find(x => !x.docKind && x.taskKind === 'decide' && x.userId === 'U-B0');
  const d = await F.call({ action: 'tradeDetail', taskId: t._id });
  return d.ok && d.data.verify ? d.data.verify.targets.map(x => x.id) : null;
};
const asg = async (kind, userId, target, rid) => {
  const t = F.S.ai_trade_tasks.find(x => !x.docKind && x.taskKind === kind && x.userId === userId), cs = F.S.ai_trade_cases[0], a = await actorOf('B0');
  const tk = M('token.js').issue(a, { action: 'tradeAssign', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs.rev, version: cs.currentVersion, generation: t.generation || 0 });
  F.as('oT-B0');
  return F.call({ action: 'tradeAssign', taskId: t._id, targetUserId: target, reason: '复核', expectedRev: t.rev, actionToken: tk.actionToken, bizKey: tk.bizKey, reqId: rid });
};

// ---- 甲 先筛后截 ----
T('A01', '候选库管：排在前面的 22 个无效人（手机号未核验）不挤掉后面的有效库管', async ck => {
  await setup(); await up();
  for (let i = 0; i < 22; i++) addUser('U-A' + String(i).padStart(2, '0'), 'keeper', { phoneVerified: false });   // id 排序在 U-K* 之前
  const tg = await detailTargets();
  ck(tg && tg.join() === ['U-K1', 'U-K2mig', 'U-K3set'].join(), '有效的三位库管仍在候选里，无效的 22 个一个不在（' + (tg && tg.join()) + '）');
});
T('A02', '候选库管：有效的多于 20 个仍封顶 20，且全是有效人；无效的混在前面不占名额', async ck => {
  await setup(); await up();
  for (let i = 0; i < 5; i++) addUser('U-A' + i, 'keeper', { loggedOut: true });
  for (let i = 0; i < 25; i++) addUser('U-KX' + String(i).padStart(2, '0'), 'keeper');
  const tg = await detailTargets();
  ck(tg && tg.length === 20, '封顶 20（' + (tg && tg.length) + '）');
  ck(tg && tg.every(id => !/^U-A\d$/.test(id)), '前面 5 个已登出的一个不在其中');
}, [VJ, 'canRead(u, cs)).slice(0, 20);', 'canRead(u, cs));']);
T('A03', '候选库管：先截后筛的旧写法会让前 20 个无效人把有效人全挤掉（撤修反证专用）', async ck => {
  await setup(); await up();
  for (let i = 0; i < 22; i++) addUser('U-A' + String(i).padStart(2, '0'), 'keeper', { phoneVerified: false });
  const tg = await detailTargets();
  ck(tg && tg.indexOf('U-K1') >= 0, '有效的 K1 在候选里（' + (tg && tg.join()) + '）');
}, [VJ, "  return cand.filter(u => u && recipients.valid(u, 'keeper', 'verify', gateOn) && canRead(u, cs)).slice(0, 20);",
  "  return cand.slice(0, 20).filter(u => u && recipients.valid(u, 'keeper', 'verify', gateOn) && canRead(u, cs));"]);

// ---- 乙 转交防重 ----
T('B01', '转交：目标在同案例已有同类在办任务 → 拒，错误码 TARGET_ALREADY_HAS_TASK，原任务不动、不多出任务', async ck => {
  await setup(); addUser('U-P2', 'purchase'); await up();
  const before = F.S.ai_trade_tasks.filter(t => !t.docKind).length, src = F.S.ai_trade_tasks.find(t => t.taskKind === 'quote' && t.userId === 'U-P1');
  const r = await asg('quote', 'U-P1', 'U-P2', 'b01-dup-0000001');
  ck(r.ok === false && r.code === 'TARGET_ALREADY_HAS_TASK', '询价转给已有询价任务的 P2：拒（' + r.code + '）');
  ck(F.S.ai_trade_tasks.filter(t => !t.docKind).length === before && F.S.ai_trade_tasks.find(t => t._id === src._id).state === src.state, '任务数不变、原任务状态不变');
}, [FB, 'if (o && !o.docKind && o.userId === ev.targetUserId', 'if (false && o && !o.docKind && o.userId === ev.targetUserId']);
T('B02', '转交：目标没有同类在办任务 → 照常转（新增的采购岗）；目标那张同类任务已结束 → 也照常转', async ck => {
  await setup(); addUser('U-P2', 'purchase'); await up();
  addUser('U-P3', 'purchase');
  let r = await asg('quote', 'U-P1', 'U-P3', 'b02-ok-00000001');
  ck(r.ok === true, '转给没有任务的 P3：可以（' + r.code + '）');
  // P2 那张询价结束后，P3 手上的那张转给 P2 可以
  F.S.ai_trade_tasks.find(t => t.taskKind === 'quote' && t.userId === 'U-P2').state = 'done';
  r = await asg('quote', 'U-P3', 'U-P2', 'b02-ok-00000002');
  ck(r.ok === true || r.code !== 'TARGET_ALREADY_HAS_TASK', 'P2 那张已结束：不因防重被拒（' + r.code + '）');
});
T('B03', '转交：防重只看同 taskKind——目标手上有别类任务不影响', async ck => {
  await setup(); addUser('U-P2', 'purchase'); await up();
  // 决定类：B0 转给 B2（B2 没有同案例决定任务，companyDeciders 里要有）
  F.S.ai_trade_config.find(c => c._id === 'CONFIG').responsibility.companyDeciders = ['U-B0', 'U-B2'];
  F.S.ai_trade_tasks.push({ _id: 'T-other-kind', caseId: F.S.ai_trade_cases[0]._id, taskKind: 'verify', userId: 'U-B2', state: 'open' });
  F.S.ai_trade_cases[0].taskIds = (F.S.ai_trade_cases[0].taskIds || []).concat(['T-other-kind']);
  const r = await asg('decide', 'U-B0', 'U-B2', 'b03-kind-0000001');
  ck(r.code !== 'TARGET_ALREADY_HAS_TASK', '目标手上只有核实类任务，转决定类不触发防重（' + r.code + '）');
});

// ---- 丙 同登录门槛口径 ----
const VARIANTS = [
  ['正常', {}, true], ['手机号未核验', { phoneVerified: false }, false], ['手机号字段缺失', { phoneVerified: undefined }, false],
  ['登出', { loggedOut: true }, false], ['资料不全且资料门槛开关＝开', { orgProfileGate: true, orgUnit: '不存在的单位' }, 'gate'],
  ['资料不全但账号没标资料门槛', { orgUnit: '不存在的单位' }, true], ['公司不对且资料门槛', { orgProfileGate: true, company: '别家' }, 'gate']
];
async function parity(ck, gateOn) {
  const recips = M('recipients.js'), auth = M('auth.js');
  F.S.switches = (F.S.switches || []).filter(s => s._id !== 'newGate').concat([{ _id: 'newGate', open: gateOn }]);
  for (const role of ['purchase', 'keeper', 'sales', 'boss']) {
    for (const [label, over, expectRaw] of VARIANTS) {
      const id = 'U-V' + role + VARIANTS.findIndex(v => v[0] === label) + (gateOn ? 'on' : 'off'), u = addUser(id, role, Object.assign(role === 'boss' ? { orgUnit: '公司领导' } : {}, over));
      Object.keys(u).forEach(k => { if (u[k] === undefined) delete u[k]; });
      const kind = role === 'purchase' ? 'quote' : 'verify';   // boss 用非 decide 的 kind：decide 另有「单位领导不算决策人」一条，不属于登录门槛，这里不混
      const loginOk = !!(await auth.resolveActor('oT-' + id.slice(2))).actor;
      const validOk = recips.valid(u, role, kind, gateOn);
      const want = expectRaw === 'gate' ? !gateOn : expectRaw;
      ck(loginOk === validOk && loginOk === want && (role !== 'boss' || true), '[' + (gateOn ? '开关开' : '开关关') + '][' + role + '] ' + label + '：能否登录＝' + loginOk + '，valid＝' + validOk + '（应 ' + want + '，且两者一致）');
    }
  }
}
T('C01', 'valid 与 auth.resolveActor 对同一批账号结论一致（手机号核验、登出、资料不全；newGate 开 / 关各一遍）', async ck => {
  await setup(); await parity(ck, true);
  await setup(); await parity(ck, false);
}, [REC, " && !gate.loginBlock(u, gateOn !== false); }", "; }"]);
T('C02', '管理员免手机号核验（同登录）；客户公司信息无效的客户不派（同登录）', async ck => {
  await setup();
  const recips = M('recipients.js'), auth = M('auth.js');
  const adm = addUser('U-Ad2', 'admin', { phoneVerified: false });
  ck(!!(await auth.resolveActor('oT-Ad2')).actor && recips.valid(adm, 'admin', 'diagnose', true), '运维没核验手机号：能登录，valid 也过');
  const g = addUser('U-GBad', 'guest', { company: '合成客户一', companyKey: '#bad', companyRole: 'owner' });
  ck(!(await auth.resolveActor('oT-GBad')).actor && !recips.valid(g, 'guest', 'decide', true), '客户公司 key 无效：登录进不来，valid 也不过');
}, [REC, " && !gate.loginBlock(u, gateOn !== false); }", "; }"]);
T('C03', '派发：upsertCase 不给没核验手机号的采购岗 / 库管岗派任务；全都不合格＝待分派', async ck => {
  await setup(); addUser('U-P2', 'purchase'); userOf('U-P1').phoneVerified = false;
  F.S.users.forEach(u => { if (u.role === 'keeper' || u.role === 'settle') u.phoneVerified = false; });
  await up();
  const ids = k => F.S.ai_trade_tasks.filter(t => !t.docKind && t.taskKind === k).map(t => t.userId || 'null').sort().join();
  ck(ids('quote') === 'U-P2', '询价只给核验过的 P2（' + ids('quote') + '）');
  ck(ids('verify') === 'null', '库管全未核验：库存核实＝待分派一条（' + ids('verify') + '）');
}, [REC, " && !gate.loginBlock(u, gateOn !== false); }", "; }"]);
T('C04', '资料门槛随 newGate 开关：开时资料不全的不派；关时照派（派发时现读开关）', async ck => {
  await setup(); addUser('U-P2', 'purchase', { orgProfileGate: true, orgUnit: '不存在的单位' });
  F.S.switches = [{ _id: 'newGate', open: true }]; await up();
  const ids = () => F.S.ai_trade_tasks.filter(t => !t.docKind && t.taskKind === 'quote').map(t => t.userId).sort().join();
  ck(ids() === 'U-P1', '开关开：只派 P1（' + ids() + '）');
  await setup(); addUser('U-P2', 'purchase', { orgProfileGate: true, orgUnit: '不存在的单位' });
  F.S.switches = [{ _id: 'newGate', open: false }]; await up();
  ck(ids() === 'U-P1,U-P2', '开关关：P2 也能登录，照派（' + ids() + '）');
}, [REC, " && !gate.loginBlock(u, gateOn !== false); }", "; }"]);
T('C05', '转交 / 安排核实 / 外发三处都按同口径：没核验手机号的目标不能转、不进候选、外发取消', async ck => {
  await setup(); addUser('U-P2', 'purchase', { phoneVerified: false }); await up();
  const r = await asg('quote', 'U-P1', 'U-P2', 'c05-unverified-1');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '转交给未核验手机号的人：拒（' + r.code + '）');
  addUser('U-K9', 'keeper', { phoneVerified: false });
  const tg = await detailTargets();
  ck(tg && tg.indexOf('U-K9') < 0 && tg.indexOf('U-K1') >= 0, '未核验的库管不在候选里（' + (tg && tg.join()) + '）');
  const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/aitrade/notify.js'), 'utf8');
  ck(/recipients\.valid\(u, k\.role, k\.taskKind, await gate\.newGateOn\(store\.biz\)\)/.test(src), '外发发送前重核仍走 recipients.valid，且带上 newGate 开关');
}, [FB, '!recipients.valid(u, task.role, task.taskKind, await gate.newGateOn(store.biz)) || !sameCo', '!sameCo']);

// ---- 丁 死代码 ----
T('D01', 'recipients.rolePoolOf 已删：不再导出，全仓（除 docs）无引用', async ck => {
  ck(M('recipients.js').rolePoolOf === undefined, 'recipients 不导出 rolePoolOf');
  const hit = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (['node_modules', '.git', 'docs', 'render_out', 'vendor', '_tmp'].indexOf(e.name) >= 0) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|json|wxml|py)$/.test(e.name) && p !== __filename && fs.readFileSync(p, 'utf8').indexOf('rolePoolOf') >= 0) hit.push(path.relative(ROOT, p));
    }
  })(ROOT);
  ck(hit.length === 0, '代码里无 rolePoolOf 引用（' + hit.join() + '）');
});

// ---- runner ----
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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1777-'));
  try {
    for (const rel of ['cloudfunctions/aitrade', 'lab/aitrade', 'lab/stubs', 'miniprogram/utils', 'miniprogram/pages/aitrade']) fs.cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'miniprogram/app.json'), path.join(tmp, 'miniprogram/app.json'));
    fs.mkdirSync(path.join(tmp, 'lab'), { recursive: true });
    for (const f of fs.readdirSync(HERE)) if (/^(load|clock_after_launch)\.js$/.test(f)) fs.copyFileSync(path.join(HERE, f), path.join(tmp, 'lab', f));
    try { fs.symlinkSync(path.join(HERE, 'node_modules'), path.join(tmp, 'lab', 'node_modules')); } catch (e) { /* 没有就算 */ }
    try { fs.symlinkSync(path.join(HERE, 'vendor'), path.join(tmp, 'lab', 'vendor')); } catch (e) { /* 没有就算 */ }
    fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
    const f = path.join(tmp, c.mut[0]); let src = fs.readFileSync(f, 'utf8');
    for (let i = 1; i < c.mut.length; i += 2) { if (src.split(c.mut[i]).length !== 2) return { applied: false }; src = src.replace(c.mut[i], () => c.mut[i + 1]); }
    fs.writeFileSync(f, src);
    const o = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename)), '--only', c.id], { encoding: 'utf8', timeout: 120000 });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    return { applied: true, red: !m || Number(m[2]) > 0, line: m ? m[0] : '子进程没跑完' };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d1777】Fable 复核四处修补（候选先筛后截、转交防重、派发对象同登录门槛、删死代码）');
  const r = await runCases(only);
  let n = r.n, bad = r.bad;
  F.realClock && F.realClock();
  if (only) console.log('\nd1777：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  if (!only) {
    console.log('\n【反证】每项改回旧写法一处，子进程只跑该项，须变红');
    for (const c of cases) {
      if (!c.mut) continue;
      const m = mutantRun(c); n++;
      const ok = m.applied && m.red;
      if (!ok) bad++;
      console.log('  ' + (ok ? '✅' : '❌') + ' 反证 ' + c.id + '：' + c.mut[0] + ' 改回 → ' + (m.applied ? (m.red ? '变红（' + m.line + '）' : '仍绿（' + m.line + '）') : '改坏点没找到'));
    }
    console.log('\nd1777：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  }
  process.exit(bad ? 1 : 0);
})();
