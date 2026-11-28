// AI 贸易 T07 · tradeDetail（手册 02 §4；用例 DT01～DT04 自编号，A08～A10 按手册 04 原文另写在后面）：本人才给、按岗投影、令牌、来源白名单、旧版本不给决定令牌
'use strict';
const path = require('path');
const F = require('./fixtures');
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cand = over => Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }] }, over || {});
async function seed(over) {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  await M('store.js').upsertCase(cand(over), { cfg: F.S.ai_trade_config[0], users: F.S.users });
  return F.S.ai_trade_tasks;
}
const actorOf = async uid => { const r = await M('auth.js').resolveActor('oT-' + uid); if (!r.actor) throw new Error('actor ' + uid); return r.actor; };
const tokFor = (a, action, t, c) => M('token.js').issue(a, { action: action, targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: c.rev, version: c.currentVersion, generation: t.generation || 0 });
const decEv = (t, c, k, reqId, over) => Object.assign({ action: 'tradeDecide', taskId: t._id, decision: 'reject', version: c.currentVersion, reason: '返修二', reqId: reqId, bizKey: k.bizKey, expectedRev: t.rev, expectedCaseRev: c.rev, actionToken: k.actionToken }, over || {});
const det = async (who, taskId) => { F.as('oT-' + who); return F.call({ action: 'tradeDetail', taskId: taskId }); };

T('DT01', '详情：本人才给；别人的、不存在的同样回找不到；客户和闻喜库拿不到', async ck => {
  const ks = await seed(), dk = ks.find(t => t.taskKind === 'decide' && t.userId), vk = ks.find(t => t.taskKind === 'verify');
  const mine = dk ? dk.userId.replace('U-', '') : null;
  ck(dk && vk, '种子有决定与核实任务（' + ks.map(t => t.taskKind + ':' + t.userId).join() + '）');
  const r = await det(mine, dk._id);
  ck(r.ok && r.data.todo && r.data.allowedActions.some(a => a.action === 'tradeDecide' && a.actionToken && a.bizKey), '本人：先给「需要你做什么」，带决定令牌');
  const other = await det('S1', dk._id), none = await det(mine, 'nope');
  ck(other.ok === false && other.code === 'TASK_NOT_FOUND' && none.code === 'TASK_NOT_FOUND', '他人/不存在：同一个回答');
  ck((await det('G1a', dk._id)).ok === false && (await det('W1', dk._id)).ok === false, '客户、闻喜库拿不到');
  const bad = await det(mine, 123);
  ck(bad.ok === false && bad.code === 'BAD_REQUEST', '参数不对 → 参数不完整');
});

T('DT02', '详情：销售看不到成本毛利和精确库龄；admin 看不到业务事实；令牌是核实类', async ck => {
  const ks = await seed(), vk = ks.find(t => t.taskKind === 'verify');
  const r = await det('S1', vk._id);
  const s = JSON.stringify(r.data || {});
  ck(r.ok && s.indexOf('毛利') < 0 && s.indexOf('最老层库龄') < 0 && s.indexOf('扣已知费用后收益') < 0, '销售视图无成本/毛利/精确库龄');
  ck(r.data.allowedActions.some(a => a.action === 'tradeFeedback') && !r.data.allowedActions.some(a => a.action === 'tradeDecide'), '销售只有反馈令牌，没有决定令牌');
  ck(r.data.explain.source === 'template', '默认规则模式 → 模板解释');
  const leak = ['oldestDays', 'costFen', 'contributionFen', 'currentFenPerTon', 'grossFen', 'saleFen'];
  ck(leak.every(k => s.indexOf(k) < 0), '销售返回里没有成本/毛利/库龄的字段名：' + leak.filter(k => s.indexOf(k) >= 0).join());
});

T('DT03', '详情：任务指向旧版本 → 需重算、不发决定令牌；案例已决定 → 不发令牌；缺签名密钥 → 明说', async ck => {
  const ks = await seed(), dk = ks.find(t => t.taskKind === 'decide' && t.userId), who = dk.userId.replace('U-', '');
  F.S.ai_trade_tasks.find(t => t._id === dk._id).version = 0;
  let r = await det(who, dk._id);
  ck(r.ok && r.data.stale === true && r.data.needRecalc === true && !r.data.allowedActions.some(a => a.action === 'tradeDecide'), '旧版本：stale＋无决定令牌');
  F.S.ai_trade_tasks.find(t => t._id === dk._id).version = 1; F.S.ai_trade_cases[0].state = 'approved';
  r = await det(who, dk._id);
  ck(r.ok && r.data.allowedActions.length === 0, '案例已有决定 → 无令牌');
  F.S.ai_trade_cases[0].state = 'open'; delete process.env.AI_TRADE_SIGN_KEY;
  r = await det(who, dk._id);
  ck(r.ok && r.data.signError === 'SIGN_KEY_MISSING' && r.data.allowedActions.length === 0, '缺签名密钥：不给令牌并说明');
  process.env.AI_TRADE_SIGN_KEY = KEY;
});

T('DT04', '来源单据只走白名单：未登记 kind、带路径/URL 的 id 一律丢弃', async ck => {
  const ks = await seed(), dk = ks.find(t => t.taskKind === 'decide' && t.userId), who = dk.userId.replace('U-', '');
  F.S.ai_trade_tasks.find(t => t._id === dk._id).linkedBusinessRefs = [{ kind: 'plan', id: 'PL-1' }, { kind: 'url', id: 'PL-2' }, { kind: 'plan', id: 'https://evil.example/x' }, { kind: 'order', id: '../../a' }, { kind: 'order', id: 'O_9' }];
  const r = await det(who, dk._id);
  ck(r.ok && r.data.sources.length === 2 && r.data.sources.every(x => x.route.indexOf('/pages/') === 0 && x.route.indexOf('http') < 0), '只留 2 条合规来源：' + JSON.stringify(r.data.sources.map(x => x.route)));
});


const LEAK = ['oldestDays', 'costFen', 'contributionFen', 'currentFenPerTon', 'grossFen', 'saleFen', 'ageLabel'];
const noLeak = (r, ck, why) => { const j = JSON.stringify(r.data || {}); ck(LEAK.every(k => j.indexOf(k) < 0), why + '：返回里没有这些字段名（' + LEAK.filter(k => j.indexOf(k) >= 0).join() + '）'); };

T('DT05', 'admin 读不到别人的业务任务、只读自己的技术任务；单位领导 B1 / 客户：看不到业务事实，返回里也没有成本毛利库龄的字段名', async ck => {
  const ks = await seed({ needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'diagnose', role: 'admin' }] });
  const dk = ks.find(t => t.taskKind === 'decide' && t.userId);
  // 问163-2（10-29 用户令「运维全部功能可用」）：运维可读并代点公司领导的决策任务和业务/采购/库管各岗任务（按任务原岗位出）；非运维他人读别人的任务仍是同一句；客户任务运维不代
  const sv = ks.find(t => t.taskKind === 'verify' && t.userId === 'U-S1');
  { const rs = await det('A1', sv._id); ck(!!sv && rs.ok === true && rs.data.role === 'sales', 'admin 读得到业务经理的核实任务（按原岗位 sales 出）'); }
  ck((await det('S2', sv._id)).code === 'TASK_NOT_FOUND' && (await det('B2', sv._id)).code === 'TASK_NOT_FOUND', '非运维他人（另一位业务经理、公司领导）读别人的核实任务：仍是 TASK_NOT_FOUND');
  { const ra = await det('A1', dk._id); ck(ra.ok === true && ra.data.role === 'boss', 'admin 读得到公司领导的决策任务（按原岗位 boss 出）'); }
  { const rb2 = await det('B2', dk._id); ck(rb2.code === 'TASK_NOT_FOUND', '另一位公司领导读别人的决策任务：仍是 TASK_NOT_FOUND'); }
  const dg = ks.find(t => t.taskKind === 'diagnose');
  ck(!!(dg && dg.userId), '种子里有运维技术任务（admin 那段不许静默跳过）');
  { const r = await det('A1', dg._id); ck(r.ok === true && r.data.explain, '运维只读到自己的技术任务'); noLeak(r, ck, 'admin 技术任务'); }
  const ub = await seed({ scopeKey: 'unit:集采分公司', needs: [{ taskKind: 'verify', role: 'boss', userId: 'U-B3' }] });
  const bk = ub.find(t => t.userId === 'U-B3'), rb = await det('B3', bk._id);
  ck(rb.ok === true, '反证：单位领导 B1（B3 电商）读得到本单位任务'); noLeak(rb, ck, '单位领导');
  const ug = await seed({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000, publicAvailableMilli: 3000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  const rg = await det('G1a', ug.find(t => t.userId === 'U-G1a')._id);
  ck(rg.ok === true, '反证：客户读得到本公司任务'); noLeak(rg, ck, '客户');
});

T('DT06', '换公司 / 换单位 / 同岗换部门 / 案例范围不对：旧任务读不到、拍板与已读都被拒；各留反证', async ck => {
  // 客户换公司
  let ks = await seed({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000, companyDemandMilli: 2000, publicAvailableMilli: 3000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  let g = ks.find(t => t.userId === 'U-G1a');
  let r = await det('G1a', g._id);
  ck(r.ok === true, '反证：没换公司时读得到（' + r.code + '）');
  F.S.users.find(x => x._id === 'U-G1a').companyKey = 'co-g2';
  r = await det('G1a', g._id);
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND' && !(r.data && r.data.allowedActions), '客户换公司：旧任务读不到、没有令牌');
  // 领导换单位：旧令牌 → 令牌先拒；换成新身份的真令牌 → 范围比对拒（scopeOk 守这一道）
  ks = await seed(); const dk = ks.find(t => t.taskKind === 'decide' && t.userId), who = dk.userId.replace('U-', '');
  r = await det(who, dk._id);
  const tok = r.ok && r.data.allowedActions.find(a => a.action === 'tradeDecide');
  ck(!!tok, '反证：没换单位时有决定令牌');
  const cs = F.S.ai_trade_cases[0];
  F.S.users.find(x => x._id === dk.userId).orgUnit = '集采分公司';
  r = await det(who, dk._id);
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND', '领导换单位：旧任务读不到');
  F.as('oT-' + who);
  let d = await F.call({ action: 'tradeDecide', taskId: dk._id, decision: 'reject', version: 1, expectedRev: dk.rev, expectedCaseRev: cs.rev, reason: '换单位后', actionToken: tok.actionToken, bizKey: tok.bizKey, reqId: 'dt06-old-token-1' });
  ck(d.ok === false && d.code === 'TOKEN_INVALID', '换单位后拿旧令牌拍板：令牌失效（' + d.code + '）');
  const na = await actorOf(who), nt = tokFor(na, 'tradeDecide', dk, cs);
  d = await F.call(decEv(dk, cs, nt, 'dt06-new-token-1'));
  ck(d.ok === false && d.code === 'TASK_NOT_FOUND', '换单位后拿新身份的真令牌拍板：范围不对 → TASK_NOT_FOUND（' + d.code + '）');
  ck(cs.state === 'open', '案例仍待决定');
  // 同岗换部门（销售）
  ks = await seed(); const vk = ks.find(t => t.taskKind === 'verify');
  ck((await det('S1', vk._id)).ok === true, '反证：没换部门时读得到');
  const rd = await det('S1', vk._id), mtok = rd.data.allowedActions.find(a => a.action === 'tradeMarkRead');
  ck(!!mtok, '取到真的已读令牌');
  F.S.users.find(x => x._id === 'U-S1').orgUnit = '集采分公司';
  r = await det('S1', vk._id);
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND', '销售换部门：旧任务读不到');
  F.as('oT-S1'); const ls = await F.call({ action: 'tradeList', tab: 'inbox' });
  ck(ls.ok === true && ls.data.items.length === 0, '换部门后消息列表里也没有旧任务（' + (ls.data && ls.data.items.length) + '）');
  const sa = await actorOf('S1'), st = tokFor(sa, 'tradeMarkRead', F.S.ai_trade_tasks.find(t => t._id === vk._id), F.S.ai_trade_cases[0]);
  F.as('oT-S1');
  const mr = await F.call({ action: 'tradeMarkRead', taskId: vk._id, actionToken: st.actionToken, bizKey: st.bizKey, reqId: 'dt06-read-new-1' });
  ck(mr.ok === false && mr.code === 'TASK_NOT_FOUND' && F.S.ai_trade_tasks.find(t => t._id === vk._id).state === 'open', '换部门后标已读（真令牌）：TASK_NOT_FOUND，任务仍是 open（' + mr.code + '）');
  // 案例范围反证：任务收件人范围对、案例范围不对
  ks = await seed({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000, companyDemandMilli: 2000, publicAvailableMilli: 3000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  g = ks.find(t => t.userId === 'U-G1a');
  ck((await det('G1a', g._id)).ok === true, '反证：案例范围对时客户读得到');
  F.S.ai_trade_cases[0].scopeKey = 'co:co-g2';
  r = await det('G1a', g._id);
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND', '客户：收件人范围对、案例范围不对 → 读不到（' + r.code + '）');
  ks = await seed({ scopeKey: 'unit:集采分公司', needs: [{ taskKind: 'verify', role: 'boss', userId: 'U-B3' }] });
  const bk = ks.find(t => t.userId === 'U-B3');
  ck((await det('B3', bk._id)).ok === true, '反证：案例范围对时单位领导读得到');
  F.S.ai_trade_cases[0].scopeKey = 'unit:贸易分公司';
  r = await det('B3', bk._id);
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND', '单位领导：收件人范围对、案例范围不对 → 读不到（' + r.code + '）');
});

T('DT07', '四种情形分开：空态／读取失败／旧数据过期／结果未明各是各的码', async ck => {
  const ks = await seed(), dk = ks.find(t => t.taskKind === 'decide' && t.userId), who = dk.userId.replace('U-', '');
  const none = await det(who, 'nope');
  ck(none.code === 'TASK_NOT_FOUND' && none.completion === 'rejected', '空态：TASK_NOT_FOUND');
  const keep = F.S.ai_trade_versions.slice(); F.S.ai_trade_versions.length = 0;
  const miss = await det(who, dk._id);
  ck(miss.code === 'READ_FAILED' && miss.completion === 'rejected', '案例/版本缺失：READ_FAILED，不是「没有这条任务」（' + miss.code + '）');
  keep.forEach(x => F.S.ai_trade_versions.push(x));
  F.S.ai_trade_tasks.find(t => t._id === dk._id).version = 0;
  const st = await det(who, dk._id);
  ck(st.ok === true && st.data.stale === true, '旧数据过期：ok＋stale（前端判 STALE 不给决定）');
  ck([none, miss, st].every(x => x.completion !== 'unknown'), '读详情从不返回 unknown——unknown 只留给业务写入结果不确定');
});

T('A08', '正式交接（真实 tradeAssign）后 S1 旧任务停止提醒且不再收新事实，S2 按当前规则接任务（04 原文）', async ck => {
  const ks = await seed({ needs: [{ taskKind: 'verify', role: 'sales', userId: 'U-S1' }] });
  const vk = ks.find(t => t.userId === 'U-S1');
  const before = await det('S1', vk._id);
  ck(before.ok === true && before.data.allowedActions.some(a => a.action === 'tradeFeedback'), '反证：交接前 S1 有反馈令牌');
  const cs = F.S.ai_trade_cases[0], ba = await actorOf('B0'), tk = tokFor(ba, 'tradeAssign', vk, cs);
  F.as('oT-B0');
  const as = await F.call({ action: 'tradeAssign', taskId: vk._id, targetUserId: 'U-S2', reason: '交接', expectedRev: vk.rev, actionToken: tk.actionToken, bizKey: tk.bizKey, reqId: 'a08-assign-0001' });
  ck(as.ok === true && as.data.taskId, '公司决策人真实转交（' + as.code + '）');
  const nid = as.data && as.data.taskId;
  const old = await det('S1', vk._id);
  ck(old.ok === true && old.data.finished === true && old.data.allowedActions.length === 0, 'S1 旧任务：已结束、无任何令牌');
  const nw = await det('S2', nid);
  ck(nw.ok === true && nw.data.allowedActions.some(a => a.action === 'tradeFeedback'), 'S2 按当前身份接任务');
  // 新事实：案例出新版本，S1 旧任务不再被刷新、不重开；S2 的任务跟到新版本
  await M('store.js').upsertCase(cand({ material: { i: 2 }, facts: { trigger: { availableMilli: 30000, oldestDays: 46, ageLabel: '账面成本层库龄', currentFenPerTon: 381000 }, missing: ['quote'] }, needs: [{ taskKind: 'verify', role: 'sales', userId: 'U-S1' }] }), { cfg: F.S.ai_trade_config[0], users: F.S.users });
  const o2 = F.S.ai_trade_tasks.find(t => t._id === vk._id), n2 = F.S.ai_trade_tasks.find(t => t._id === nid);
  ck(o2.state === 'transferred' && o2.version === 1, '新事实不再给 S1：旧任务仍是 transferred、版本不动（' + o2.state + '/' + o2.version + '）');
  ck(n2.version === 2 && n2.state === 'open', 'S2 的任务跟到新版本');
  F.as('oT-S1'); const l1 = await F.call({ action: 'tradeList', tab: 'inbox' });
  ck(l1.ok === true && l1.data.items.every(i => i.taskId !== vk._id || i.state === 'transferred' || i.finished), 'S1 消息列表里没有新的待办');
});

T('A08b', 'tradeAssign 目标范围对不上案例范围：拒、不生成搁浅任务；目标查不到也拒', async ck => {
  const ks = await seed({ scopeKey: 'unit:集采分公司', needs: [{ taskKind: 'verify', role: 'boss', userId: 'U-B3' }] });
  const bk = ks.find(t => t.userId === 'U-B3'), cs = F.S.ai_trade_cases[0], n0 = F.S.ai_trade_tasks.length;
  const ba = await actorOf('A1');   // 口径变化（审核 57d2492 回复 第8项）：分派人自己要看得到案例；公司领导看不到单位范围案例，这条单位案例只有运维能转
  const go = async (target, rid) => { const tk = tokFor(ba, 'tradeAssign', bk, cs); F.as('oT-A1'); return F.call({ action: 'tradeAssign', taskId: bk._id, targetUserId: target, reason: '范围反证', expectedRev: bk.rev, actionToken: tk.actionToken, bizKey: tk.bizKey, reqId: rid }); };
  let r = await go('U-B4', 'a08b-scope-0001');
  ck(r.ok === false && r.code === 'ASSIGN_SCOPE_MISMATCH' && F.S.ai_trade_tasks.length === n0, '分给另一个单位的领导：ASSIGN_SCOPE_MISMATCH，没有新任务（' + r.code + '）');
  r = await go('U-NOBODY', 'a08b-nobody-0001');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID' && F.S.ai_trade_tasks.length === n0, '目标查不到：ASSIGN_TARGET_INVALID，不写 recipientScope:null（' + r.code + '）');
  F.S.users.push(Object.assign({}, F.S.users.find(x => x._id === 'U-B3'), { _id: 'U-B3b', _openid: 'oT-B3b' }));
  r = await go('U-B3b', 'a08b-same-0001');
  ck(r.ok === true && F.S.ai_trade_tasks.find(t => t._id === r.data.taskId).recipientScope === 'unit:集采分公司', '反证：同单位领导可以接（' + r.code + '），新任务收件人范围按接手人当前身份');
});

// 返修四（审核 57d2492 回复 第二节＋隔离审查员 1/2/4）：分派人范围、决策拍板的案例范围、转交目标须在责任名单
T('A08d', 'tradeAssign：别家公司决策人拿客户案例任务不能转（TASK_NOT_FOUND，rev 不动）；本公司照常；目标须在责任名单；拍板的案例范围单独守住', async ck => {
  const mkAsg = async (t, who, target, rid) => { const a = await actorOf(who), cs = F.S.ai_trade_cases[0], tk = tokFor(a, 'tradeAssign', t, cs); F.as('oT-' + who);
    return F.call({ action: 'tradeAssign', taskId: t._id, targetUserId: target, reason: '返修四', expectedRev: t.rev, actionToken: tk.actionToken, bizKey: tk.bizKey, reqId: rid }); };
  // 1 客户案例（co:co-g1）：公司领导 B0（role:boss）本不该看到，更不该转走
  let ks = await seed({ scopeKey: 'co:co-g1', needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  const gk = ks.find(t => t.userId === 'U-G1a'), rev0 = gk.rev, crev0 = F.S.ai_trade_cases[0].rev, n0 = F.S.ai_trade_tasks.length;
  let r = await mkAsg(gk, 'B0', 'U-G1b', 'a08d-cross-0001');
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND' && gk.rev === rev0 && F.S.ai_trade_cases[0].rev === crev0 && F.S.ai_trade_tasks.length === n0 && gk.state === 'open', '决策人拿客户案例的任务做分派：TASK_NOT_FOUND，任务与案例 rev 不动、没有新任务（' + r.code + '）');
  // 2 正向：公司案例里公司决策人照常能转（目标在责任名单里）
  ks = await seed({ needs: [{ taskKind: 'decide', role: 'boss' }] });
  F.S.ai_trade_config[0].responsibility.companyDeciders = ['U-B0', 'U-B1'];
  let dk = ks.find(t => t.userId === 'U-B0');
  r = await mkAsg(dk, 'B0', 'U-B1', 'a08d-ok-00001');
  ck(r.ok === true && F.S.ai_trade_tasks.find(t => t._id === r.data.taskId).userId === 'U-B1', '正向：本公司决策人照常转给名单内的人（' + r.code + '）');
  // 3 责任名单：三种任务各一条反证（目标有效但不在名单里）
  ks = await seed({ needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'quote', role: 'purchase', userId: 'U-P1' }, { taskKind: 'verify', role: 'keeper', userId: 'U-K1' }] });
  F.S.users.push(Object.assign({}, F.S.users.find(x => x._id === 'U-P1'), { _id: 'U-P9', _openid: 'oT-P9' }), Object.assign({}, F.S.users.find(x => x._id === 'U-K1'), { _id: 'U-K9', _openid: 'oT-K9' }));
  dk = ks.find(t => t.taskKind === 'decide' && t.userId === 'U-B0');
  r = await mkAsg(dk, 'B0', 'U-B2', 'a08d-pool-dec-1');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '决定任务转给不在 companyDeciders 的公司领导：ASSIGN_TARGET_INVALID（' + r.code + '）');
  r = await mkAsg(ks.find(t => t.taskKind === 'quote'), 'B0', 'U-P9', 'a08d-pool-quo-1');
  ck(r.ok === true, '询价任务转给不在任何名单里、但是有效的采购岗：可以（2026-10-12 口径：按岗位，不看 purchaseOwners；' + r.code + '）');
  r = await mkAsg(ks.find(t => t.taskKind === 'quote' && t.state === 'open'), 'B0', 'U-S1', 'a08d-pool-quo-2');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '询价任务转给不是采购岗的人：ASSIGN_TARGET_INVALID（' + r.code + '）');
  r = await mkAsg(ks.find(t => t.taskKind === 'verify'), 'B0', 'U-K9', 'a08d-pool-ver-1');
  ck(r.ok === true, '保管核实任务转给不在任何名单里、但是有效的库管岗：可以（2026-10-12 口径：按岗位，不看 keeperOwners；' + r.code + '）');
  r = await mkAsg(ks.find(t => t.taskKind === 'verify' && t.state === 'open'), 'B0', 'U-P1', 'a08d-pool-ver-2');
  ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID', '保管核实任务转给不是库管岗的人：ASSIGN_TARGET_INVALID（' + r.code + '）');
  // 返修五 1：待分派（userId=null）的决定任务也不免名单；名单恢复后分给有效但不在名单的 B2（公司领导）、B4（单位领导）都拒
  for (const [tg, nm] of [['U-B2', 'B2'], ['U-B4', 'B4']]) {
    ks = await seed({ needs: [{ taskKind: 'decide', role: 'boss' }] });
    F.S.ai_trade_config[0].responsibility.companyDeciders = [];
    const nk = ks.find(t => t.taskKind === 'decide');
    nk.userId = null;
    F.S.ai_trade_config[0].responsibility.companyDeciders = ['U-B0'];
    const nrev = nk.rev, nn = F.S.ai_trade_tasks.length;
    r = await mkAsg(nk, 'B0', tg, 'a08d-null-' + nm + '-1');
    ck(r.ok === false && r.code === 'ASSIGN_TARGET_INVALID' && nk.rev === nrev && F.S.ai_trade_tasks.length === nn, '待分派决定任务分给不在名单的 ' + nm + '：ASSIGN_TARGET_INVALID，任务不动（' + r.code + '）');
  }
  // 反证：名单为空时（R11）仍可挑人
  ks = await seed({ needs: [{ taskKind: 'quote', role: 'purchase', userId: 'U-P1' }] });
  F.S.users.push(Object.assign({}, F.S.users.find(x => x._id === 'U-P1'), { _id: 'U-P8', _openid: 'oT-P8' }));
  F.S.ai_trade_config[0].responsibility.purchaseOwners = [];
  r = await mkAsg(ks.find(t => t.taskKind === 'quote'), 'B0', 'U-P8', 'a08d-empty-pool-1');
  ck(r.ok === true, '反证：不看名单，挑有效采购可以（' + r.code+ '）');
  // 返修五 2(b)：别家公司决策人带无效目标 → 先判分派人范围，TASK_NOT_FOUND，不泄露目标有效与否
  ks = await seed({ scopeKey: 'co:co-g1', needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  r = await mkAsg(ks.find(t => t.userId === 'U-G1a'), 'B0', 'U-不存在', 'a08d-cross-bad-1');
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND', '别家公司决策人 + 无效目标：TASK_NOT_FOUND，不是 ASSIGN_TARGET_INVALID（' + r.code + '）');
  // 返修五 2(a)：只打到 body 的守卫——verify 读到正常案例范围，事务里再读时案例范围变成 co:co-g1
  ks = await seed({ needs: [{ taskKind: 'decide', role: 'boss' }] });
  F.S.ai_trade_config[0].responsibility.companyDeciders = ['U-B0', 'U-B1'];
  const bk = ks.find(t => t.userId === 'U-B0'), bn = F.S.ai_trade_tasks.length, brev = bk.rev;
  const st = M('store.js'), realGet = st.getDoc; let taskReads = 0;
  st.getDoc = async (c, id) => { const d = await realGet(c, id); if (d && d._id === bk._id) taskReads++; if (d && d._id === bk.caseId && taskReads >= 2) return Object.assign({}, d, { scopeKey: 'co:co-g1' }); return d; };
  try { r = await mkAsg(bk, 'B0', 'U-B1', 'a08d-body-only-1'); } finally { st.getDoc = realGet; }
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND' && bk.rev === brev && F.S.ai_trade_tasks.length === bn, '只打到 body：事务内案例范围变了 → TASK_NOT_FOUND，不生成新任务（' + r.code + '，读任务 ' + taskReads + ' 次）');
  // 4 拍板的案例范围（feedback.js decide）：任务是本人的、人岗范围都对得上（过得了第一道），案例范围不对 → 回找不到
  ks = await seed({ needs: [{ taskKind: 'decide', role: 'boss' }] });
  dk = ks.find(t => t.userId === 'U-B0'); F.S.ai_trade_cases[0].scopeKey = 'co:co-g1';
  const ba = await actorOf('B0'), cs = F.S.ai_trade_cases[0], tk = tokFor(ba, 'tradeDecide', dk, cs);
  F.as('oT-B0'); r = await F.call(decEv(dk, cs, tk, 'a08d-dec-scope-1'));
  ck(r.ok === false && r.code === 'TASK_NOT_FOUND' && cs.state === 'open', '拍板：任务是本人的但案例范围不对 → TASK_NOT_FOUND，案例不动（' + r.code + '）');
});

T('A08c', 'upsertCase 重开旧任务：收件人换了范围就关掉不重开；没换则按当前身份刷新范围', async ck => {
  const ks = await seed({ needs: [{ taskKind: 'verify', role: 'sales', userId: 'U-S1' }] });
  const vk = ks.find(t => t.userId === 'U-S1'), dep = () => ({ cfg: F.S.ai_trade_config[0], users: F.S.users });
  const next = i => cand({ material: { i: i }, needs: [{ taskKind: 'verify', role: 'sales', userId: 'U-S1' }] });
  await M('store.js').upsertCase(next(2), dep());
  let t1 = F.S.ai_trade_tasks.find(t => t._id === vk._id);
  ck(t1.state === 'open' && t1.version === 2 && t1.recipientScope === 'role:sales', '反证：范围没变 → 照常重开到新版本');
  F.S.users.find(x => x._id === 'U-S1').orgUnit = '集采分公司';
  await M('store.js').upsertCase(next(3), dep());
  t1 = F.S.ai_trade_tasks.find(t => t._id === vk._id);
  ck(t1.state === 'invalid' && t1.version === 2, '收件人换了单位 → 旧任务关掉、不重开到新版本（' + t1.state + '/' + t1.version + '）');
  // 返修四：刷新分支的可观察效果——没有单位的身份（客户），落库时缺 recipientOrgUnit 字段，没换范围的重开必须补回成 ''；删掉 store.js 的刷新分支这条要红
  const gs = await seed({ scopeKey: 'co:co-g1', needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  const gk = gs.find(t => t.userId === 'U-G1a');
  delete gk.recipientOrgUnit;
  await M('store.js').upsertCase(cand({ material: { i: 2 }, scopeKey: 'co:co-g1', needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] }), dep());
  const g1 = F.S.ai_trade_tasks.find(t => t._id === gk._id);
  ck(g1.state === 'open' && g1.version === 2 && Object.prototype.hasOwnProperty.call(g1, 'recipientOrgUnit') && g1.recipientOrgUnit === '', '缺字段的旧任务没换范围：重开后单位字段补回空串（' + g1.state + '/' + JSON.stringify(g1.recipientOrgUnit) + '）');
});

T('A09', 'admin 预览不伪装为真实业务经理提交（04 原文）', async ck => {
  const ks = await seed(), dk = ks.find(t => t.taskKind === 'decide' && t.userId), cs = F.S.ai_trade_cases[0];
  const aa = await actorOf('A1'), tk = tokFor(aa, 'tradeDecide', dk, cs);
  F.as('oT-A1');
  // 问163-2：原锁「admin 不能替公司领导拍板」改成「非 admin 仍拒＋admin 放行并记操作人」
  const ob = await actorOf('B2'), tb = tokFor(ob, 'tradeDecide', dk, cs);
  F.as('oT-B2');
  const rb = await F.call(decEv(dk, cs, tb, 'a09-other-boss-1'));
  ck(rb.ok === false && rb.msg === '没有找到这条任务', '另一位公司领导拿自己的令牌点别人的任务：仍拒（同一句）：' + rb.code);
  ck(cs.state === 'open', '被拒后案例没有被改');
  F.as('oT-A1');
  const r = await F.call(decEv(dk, cs, tk, 'a09-admin-decide-1'));
  const fbk = (F.S.ai_trade_feedback || []).find(x => x.taskId === dk._id && x.action === 'tradeDecide');
  ck(r.ok === true && F.S.ai_trade_cases[0].state === 'rejected', 'admin 代点放行（问163-2）：' + (r.code || ''));
  ck(fbk && fbk.actorUserId === 'U-A1' && fbk.actorRole === 'admin' && fbk.onBehalfOfUserId === dk.userId && F.S.ai_trade_tasks.find(t => t._id === dk._id).userId === dk.userId, '决定记运维为操作人、任务原 userId 不改');
  const cfg = await F.call({ action: 'tradeConfig' });
  ck(cfg.ok === true, '反证：admin 自己的动作（tradeConfig）照常可用（' + cfg.code + '）');
});

T('A10', '详情的令牌绑定身份：换人、换公司、换岗位、换单位、换任务、换版本，各一条各自的码（04 原文）', async ck => {
  // 每一项都重新播种、重新取令牌（bizKey 是幂等键，复用会撞 REQUEST_PAYLOAD_CONFLICT）
  const run = async (mut, over, uid) => {
    const ks = await seed(), dk = ks.find(t => t.taskKind === 'decide' && t.userId), who = dk.userId.replace('U-', ''), cs = F.S.ai_trade_cases[0];
    const tok = (await det(who, dk._id)).data.allowedActions.find(a => a.action === 'tradeDecide');
    const other = ks.find(t => t._id !== dk._id);
    if (mut) mut(F.S.users.find(x => x._id === dk.userId));
    F.as('oT-' + (uid || who));
    const r = await F.call(decEv(dk, cs, tok, 'a10-' + Math.random().toString(36).slice(2, 12), Object.assign({}, over && over(other))));
    return { r: r, cs: cs };
  };
  const self = await run();
  ck(self.r.ok === true && self.cs.state === 'rejected', '反证：本人用自己的令牌能拍板（' + self.r.code + '）');
  const cases = [
    ['换人（B2 借 B1 的令牌）', null, null, 'B2', 'TOKEN_INVALID'],
    ['换单位', u => { u.orgUnit = '集采分公司'; }, null, null, 'TOKEN_INVALID'],
    ['换岗位', u => { u.role = 'sales'; }, null, null, 'UNKNOWN_ACTION'],
    ['换任务（令牌对任务 A，请求写任务 B）', null, o => ({ taskId: o._id }), null, 'TOKEN_INVALID'],
    ['换版本', null, () => ({ version: 2 }), null, 'STALE_ANALYSIS']
  ];
  for (const c of cases) {
    const x = await run(c[1], c[2], c[3]);
    ck(x.r.ok === false && x.r.code === c[4] && x.cs.state === 'open', c[0] + '：' + c[4] + '（' + x.r.code + '），案例没动');
  }
  // 换公司：客户令牌绑公司（客户不能拍板，用标已读令牌验证）
  const ks = await seed({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000, companyDemandMilli: 2000, publicAvailableMilli: 3000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  const g = ks.find(t => t.userId === 'U-G1a'), gt = (await det('G1a', g._id)).data.allowedActions.find(a => a.action === 'tradeMarkRead');
  F.S.users.find(x => x._id === 'U-G1a').companyKey = 'co-g2'; F.as('oT-G1a');
  const rg = await F.call({ action: 'tradeMarkRead', taskId: g._id, actionToken: gt.actionToken, bizKey: gt.bizKey, reqId: 'a10-company-0001' });
  ck(rg.ok === false && rg.code === 'TOKEN_INVALID', '换公司（客户令牌）：' + rg.code);
});

T('A10b', '会话/缓存签名：换号、换岗位、换单位后（换公司见 A05），同一任务的详情与旧内容都不再出口（04 原文）', async ck => {
  const ks = await seed(), dk = ks.find(t => t.taskKind === 'decide' && t.userId), who = dk.userId.replace('U-', '');
  const base = await det(who, dk._id);
  ck(base.ok && base.data.title, '反证：本人能看（' + base.code + '）');
  const title = base.data.title, expl = JSON.stringify(base.data.explain);
  const u = () => F.S.users.find(x => x._id === dk.userId);
  const chk = async (label, mut, asWho) => {
    const keep = JSON.stringify(u()); mut();
    const r = await det(asWho || who, dk._id); const txt = JSON.stringify(r);
    ck(r.ok === false && r.code === 'TASK_NOT_FOUND' && txt.indexOf(title) < 0 && txt.indexOf(expl) < 0, label + '：' + r.code + '，旧标题/说明不出口');
    const i = F.S.users.findIndex(x => x._id === dk.userId); F.S.users[i] = JSON.parse(keep);
  };
  await chk('换单位', () => { u().orgUnit = '集采分公司'; });
  await chk('换岗位', () => { u().role = 'sales'; });
  await chk('换号（别人拿任务号）', () => {}, who === 'B2' ? 'B1' : 'B2');
  const again = await det(who, dk._id);
  ck(again.ok === true, '复原后本人又能看（排除误杀）');
});

T('DT08', '核对项按岗过滤：客户为空；销售/库管只留规则自己的字面量；领导保留；内部底价字样出不去', async ck => {
  const SECRET = '内部底价 3600 元';
  const ks = await seed({ facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'], requiredChecks: ['核实物理数量', SECRET] } });
  const vk = ks.find(t => t.taskKind === 'verify'), dk = ks.find(t => t.taskKind === 'decide' && t.userId);
  const rs = await det('S1', vk._id);
  ck(rs.ok && rs.data.checks.length === 1 && rs.data.checks[0] === '核实物理数量' && JSON.stringify(rs.data).indexOf('内部底价') < 0, '销售：只剩白名单核对项，底价字样不出口（' + JSON.stringify(rs.data && rs.data.checks) + '）');
  const rb = await det(dk.userId.replace('U-', ''), dk._id);
  ck(rb.ok && rb.data.checks.indexOf(SECRET) < 0 && rb.data.checks.indexOf('核实物理数量') >= 0, '返修五（口径变更：原为领导保留全部）：领导也只下发词表内核对项，自由文字丢弃');
  const gk = await seed({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000, companyDemandMilli: 2000, publicAvailableMilli: 3000 }, requiredChecks: [SECRET] }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  const rg = await det('G1a', gk.find(t => t.userId === 'U-G1a')._id);
  ck(rg.ok && rg.data.checks.length === 0 && JSON.stringify(rg.data).indexOf('内部底价') < 0, '客户：核对项为空，整个返回里没有底价字样');
});

T('DT-QH', '设置页（T07）：tradeConfig 给全员只读的免打扰时段，不给的话页面只能写死', async ck => {
  const ks = await seed(), dk = ks.find(t => t.taskKind === 'decide' && t.userId);
  F.as('oT-' + dk.userId.replace('U-', ''));
  const r = await F.call({ action: 'tradeConfig' });
  ck(r.ok && r.data.quietHours === '22:00～08:00', '非运维岗位也拿到免打扰时段（' + (r.data && r.data.quietHours) + '）');
});

T('DT-ROW', '列表行投影（T07）：与详情同一份岗位裁剪；读不到行只丢 row，不丢条目', async ck => {
  const ks = await seed(), dk = ks.find(t => t.taskKind === 'decide' && t.userId), vk = ks.find(t => t.taskKind === 'verify');
  F.as('oT-' + dk.userId.replace('U-', ''));
  let r = await F.call({ action: 'tradeList', tab: 'inbox' });
  const bi = r.ok && r.data.items.find(x => x.taskId === dk._id);
  ck(bi && bi.row && bi.row.title === '需要决定：老库存找销路' && bi.row.main && bi.row.main.display === '20 吨', '领导：行标题＝前缀＋类型，主数取可售量（' + JSON.stringify(bi && bi.row) + '）');
  ck(bi.row.grid.length <= 2 && bi.row.grid.every(g => g.label && g.display), '数格至多两个，且带标签');
  F.as('oT-S1'); r = await F.call({ action: 'tradeList', tab: 'inbox' });
  const si = r.ok && r.data.items.find(x => x.taskId === vk._id), sj = JSON.stringify(si && si.row);
  ck(si && si.row && sj.indexOf('毛利') < 0 && sj.indexOf('成本') < 0 && sj.indexOf('库龄') < 0 && sj.indexOf('当前价') < 0, '销售：行里没有毛利/成本/库龄/当前价（' + sj + '）');
  const orig = F.S.__throwOn; F.S.__throwOn = { ai_trade_versions: 'boom' };
  F.as('oT-' + dk.userId.replace('U-', '')); r = await F.call({ action: 'tradeList', tab: 'inbox' });
  F.S.__throwOn = orig;
  ck(r.ok === true && r.data.items.length > 0 && r.data.items.every(x => x.row === null), '行投影读失败：条目照出、row 为 null、列表不报错（' + (r.ok ? r.data.items.length : r.code) + '）');
});

T('DT-ROLE', '详情（其余五岗页）：带岗位；需求表单要的规格键只给业务经理／客户自己的核实任务，不给领导、库管', async ck => {
  const ks = await seed({ needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'verify', role: 'keeper', userId: 'U-K1' }] });
  const dk = ks.find(t => t.taskKind === 'decide' && t.userId), sk = ks.find(t => t.userId === 'U-S1'), kk = ks.find(t => t.userId === 'U-K1');
  const rs = await det('S1', sk._id), rk = await det('K1', kk._id), rb = await det(dk.userId.replace('U-', ''), dk._id);
  ck(rs.ok && rs.data.role === 'sales' && rs.data.form && rs.data.form.specKey === 'HRB400E|16|12', '业务经理：role＋规格键（' + JSON.stringify(rs.data && rs.data.form) + '）');
  ck(rk.ok && rk.data.role === 'keeper' && rk.data.form === null, '库管：有岗位、没有规格键');
  ck(rb.ok && rb.data.role === 'boss' && rb.data.form === null, '领导：没有规格键');
  ck(rs.data.allowedActions.some(a => a.action === 'tradeFeedback'), '核实任务带反馈令牌');
});

T('DT-RV', '详情的岗位块（22 号预览：客户块／方案约束／核实项／订单块／诊断块）：只给本岗位本人，取不到写「—」，别人名下的客户和订单不进来', async ck => {
  const mkPlan = over => Object.assign({ _id: 'PL1', salesOpenid: 'oT-S1', companyKey: 'co-g1', company: '合成客户一', neededBy: '2026-10-20', status: 'pending', date: '2026-10-03', rows: [{ spec: 'HRB400E Φ25 12', weight: '40' }] }, over || {});
  const ord = (id, who, ck2, date, w) => ({ _id: id, mode: 'out', salesOpenid: who, companyKey: ck2, date: date, items: [{ spec: 'HRB400E Φ25 12', weight: w }] });
  // 业务经理
  await seed({ primaryBusinessRef: 'PL1', type: 'PLAN_CHANGE', needs: [{ taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'verify', role: 'sales', userId: 'U-S2' }] });
  F.S.plans = [mkPlan()];
  F.S.orders = [ord('O1', 'oT-S1', 'co-g1', '2026-09-10', '10'), ord('O2', 'oT-S1', 'co-g1', '2026-09-12', '10'), ord('O3', 'oT-S2', 'co-g1', '2026-09-30', '99'), ord('O4', 'oT-S1', 'co-x', '2026-09-29', '77')];
  const s1 = F.S.ai_trade_tasks.find(t => t.userId === 'U-S1'), s2 = F.S.ai_trade_tasks.find(t => t.userId === 'U-S2');
  const r1 = await det('S1', s1._id), rv = r1.data.roleView, cell = (arr, k) => (arr.find(x => x.k === k) || {}).display;
  ck(r1.ok && rv && cell(rv.cust, 'own') === '你' && cell(rv.cust, 'last') === '09-12' && cell(rv.cust, 'deal') === '20 吨', '业务经理：客户块 归属你、最近成交 09-12、成交 20 吨（只算本人名下这一个客户：' + JSON.stringify(rv && rv.cust) + '）');
  ck(cell(rv.rows, 'customer') === '合成客户一' && cell(rv.rows, 'qty') === '40 吨' && cell(rv.rows, 'day') === '10-20' && cell(rv.rows, 'price') === '—' && rv.pre.qty === '40' && rv.pre.day === '2026-10-20', '五行：客户、吨数、需要日期取计划，意向价无来源写「—」');
  ck(rv.rows[0].pick === 'cust' && rv.custOpts.length === 1 && rv.custOpts[0].key === 'co-g1' && rv.pre.cust === 'co-g1', '10-09 22号定稿：客户行可选，候选只来自本人名下计划：' + JSON.stringify(rv.custOpts));
  const keep = F.S.orders;
  F.S.orders = []; for (let i = 0; i < 101; i++) F.S.orders.push(ord('OX' + i, 'oT-S1', 'co-g1', '2026-09-15', '1'));
  const rvBig = (await det('S1', s1._id)).data.roleView;
  ck(cell(rvBig.cust, 'last') === '—' && cell(rvBig.cust, 'deal') === '—', '超过 100 单：最近成交日、成交吨数写「—」，不显示偏小的数');
  F.S.orders = []; for (let i = 0; i < 100; i++) F.S.orders.push(ord('OY' + i, 'oT-S1', 'co-g1', '2026-09-15', '1'));
  const rv100 = (await det('S1', s1._id)).data.roleView;
  ck(cell(rv100.cust, 'deal') === '100 吨', '刚好 100 单：照常求和 100 吨');
  F.S.orders = keep;
  const r2 = await det('S2', s2._id), rv2 = r2.data.roleView;
  ck((rv2.custOpts || []).length === 0 && rv2.rows[0].pick === undefined, '反证：S2 名下没计划 → 客户行没候选、不可改');
  ck(cell(rv2.rows, 'customer') === '—' && cell(rv2.cust, 'last') === '—' && cell(rv2.cust, 'deal') === '—' && rv2.pre.qty === '', '反证：别的业务经理拿同一张计划，看不到别人名下的客户、成交、数量');
  // 客户
  await seed({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', primaryBusinessRef: 'PL3', facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  F.S.plans = [mkPlan({ _id: 'PL3', status: 'returned' })];
  const g = F.S.ai_trade_tasks.find(t => t.userId === 'U-G1a'), rg = (await det('G1a', g._id)).data.roleView;
  ck(cell(rg.order, 'st') === '已退回' && cell(rg.order, 'pos') === '你' && cell(rg.order, 'next') === '补充后重新提交' && rg.progress.length === 2 && rg.progress[0].t === '已提交', '客户：订单状态、当前岗位、下一步、进度');
  F.S.plans = [mkPlan({ _id: 'PL3', status: 'pending' })];
  const rg3 = (await det('G1a', g._id)).data.roleView;
  ck(cell(rg3.order, 'pos') === '业务经理' && cell(rg3.order, 'next') === '等待业务经理审核', '客户：待审核→当前岗位业务经理、下一步等审核');
  F.S.plans = [mkPlan({ _id: 'PL3', status: 'approved' })];
  const rg4 = (await det('G1a', g._id)).data.roleView;
  ck(cell(rg4.order, 'pos') === '库管' && cell(rg4.order, 'next') === '提货日 10-20', '客户：已通过→当前岗位库管、下一步提货日 10-20');
  F.S.plans = [mkPlan({ _id: 'PL3', status: 'locked' })];
  const rg5 = (await det('G1a', g._id)).data.roleView;
  ck(cell(rg5.order, 'pos') === '—' && cell(rg5.order, 'next') === '—', '客户：已锁定映射不了→「—」');
  F.S.plans = [mkPlan({ _id: 'PL3', status: 'returned', companyKey: 'co-g2' })];
  const rg2 = (await det('G1a', g._id)).data.roleView;
  ck(cell(rg2.order, 'st') === '—' && rg2.progress.length === 0, '反证：计划是别家公司的，订单块一格不给');
  // 物采
  await seed({ type: 'REPLENISH_GAP', needs: [{ taskKind: 'quote', role: 'purchase', userId: 'U-P1' }], scenarios: [{ id: 'confirmed', quantityMilli: 40000, costFen: 1, maxBuyPriceFenPerTon: 305000 }] });
  const pk = F.S.ai_trade_tasks.find(t => t.userId === 'U-P1'), rp = (await det('P1', pk._id)).data.roleView;
  ck(rp && cell(rp.limits, 'q') === '40 吨' && cell(rp.limits, 'p') === '3050.00 元/吨', '物采：数量上限、单价上限取方案约束：' + JSON.stringify(rp && rp.limits));
  // 库管
  await seed({ type: 'STOCK_CHECK', primaryBusinessRef: 'O1', facts: { trigger: { physicalMilli: 80000, layerMilli: 79000, diffMilli: 1000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'keeper', userId: 'U-K1' }] });
  F.S.orders = [{ _id: 'O1', mode: 'out', no: 'JH-0925', orgUnit: '仓储物流分公司', items: [] }];
  const kk = F.S.ai_trade_tasks.find(t => t.userId === 'U-K1'); kk.linkedBusinessRefs = [{ kind: 'order', id: 'O1' }];
  const rk = (await det('K1', kk._id)).data.roleView;
  ck(rk && cell(rk.rows, 'sys') === '79 吨' && cell(rk.rows, 'ref') === 'JH-0925' && cell(rk.rows, 'wh') === '—' && /^\/pages\/detail\/index\?id=/.test(rk.rows[3].route), '库管：系统数量、原单号和原单路由；库房无来源写「—」：' + JSON.stringify(rk && rk.rows));
  F.S.orders = [{ _id: 'O1', mode: 'out', no: 'JH-0925', orgUnit: '仓储物流分公司', warehouse: '东库', items: [] }];
  ck(cell((await det('K1', kk._id)).data.roleView.rows, 'wh') === '东库', '10-09 22号定稿：库管库房取原单真实库房');
  F.S.orders = [{ _id: 'O1', mode: 'out', no: 'JH-0925', orgUnit: '集采分公司', warehouse: '东库', items: [] }];
  ck(cell((await det('K1', kk._id)).data.roleView.rows, 'wh') === '—', '反证：原单属别的单位，库房也不给');
  F.S.orders = [{ _id: 'O1', mode: 'out', no: 'JH-0925', orgUnit: '集采分公司', items: [] }];
  const rk2 = (await det('K1', kk._id)).data.roleView;
  ck(cell(rk2.rows, 'ref') === '—', '反证：原单属别的单位，库管看不到单号');
  F.S.orders = [{ _id: 'O1', mode: 'out', no: 'JH-0925', items: [] }];
  ck(cell((await det('K1', kk._id)).data.roleView.rows, 'ref') === '—', '反证：原单没有单位字段，也不给单号');
  // 运维
  await seed({ type: 'SYSTEM_FAILURE', scopeKey: 'role:admin', primaryBusinessRef: 'orders', facts: { trigger: { source: 'orders', code: 'SOURCE_FAILED' } }, scenarios: [], needs: [{ taskKind: 'diagnose', role: 'admin', userId: 'U-A1' }] });
  F.S.ai_trade_runs = [{ _id: 'RUN_scan', state: 'idle', lastCompletedAt: '2026-10-04T01:00:00Z' }, { _id: 'RUN_send', state: 'idle', lastCompletedAt: null }];
  const ak = F.S.ai_trade_tasks.find(t => t.userId === 'U-A1'), ra = await det('A1', ak._id), dg = ra.data.roleView && ra.data.roleView.diag;
  ck(dg && cell(dg, 'run') === 'RUN_scan' && cell(dg, 'cat') === 'SOURCE_FAILED' && cell(dg, 'src') === 'orders' && cell(dg, 'send') === '未发送', '运维：诊断块 runid、类别、源、发送');
  ck(ra.data.allowedActions.some(a => a.action === 'tradeRunScan'), '运维诊断任务带有界重试令牌（复用手动扫描通道）');
  // 反证：领导没有岗位块；业务经理的块里没有别岗位的键
  const bs = await seed();
  const rb = await det(bs.find(t => t.taskKind === 'decide' && t.userId).userId.replace('U-', ''), bs.find(t => t.taskKind === 'decide' && t.userId)._id);
  ck(rb.ok && rb.data.roleView === null && !rb.data.allowedActions.some(a => a.action === 'tradeRunScan'), '反证：领导没有岗位块、没有重试令牌');
  ck(!rv.diag && !rv.limits && !rv.order, '反证：业务经理的块里没有运维／物采／客户的键');
});

T('DT-RVU', '10-09 22号定稿「分公司／科室领导」帧：单位领导 decide 有本单位汇总块与按库龄三行，没有成本毛利字段；公司领导 decide 仍无岗位块；viewRole 随身份', async ck => {
  const ub = await seed({ scopeKey: 'unit:集采分公司', needs: [{ taskKind: 'decide', role: 'boss', userId: 'U-B3' }] });
  const t = ub.find(x => x.taskKind === 'decide'); t.userId = 'U-B3'; t.recipientScope = 'unit:集采分公司'; t.recipientOrgUnit = '集采分公司';   // 拍板任务入池无收件人，直接落到单位领导 B3（与 tradeAssign 落地后一致）
  const r = await det('B3', t._id), rv = r.data && r.data.roleView;
  ck(r.ok && r.data.viewRole === 'unit' && rv && rv.sum.map(x => x.label).join('/') === '本单位在库/库龄/近 14 天出库' && rv.bands.length === 3 && rv.prog[0].t === '等你决定', '单位领导：汇总三格、按库龄三行、进度：' + JSON.stringify(r.data && r.data.viewRole) + String(JSON.stringify(r)).slice(0, 200));
  ck(!/cost|gross|contribution|Fen/i.test(JSON.stringify(rv)), '单位领导块里没有成本毛利金额键');
  const bs = await seed(); const bt = bs.find(x => x.taskKind === 'decide' && x.userId);
  const rb = await det(bt.userId.replace('U-', ''), bt._id);
  ck(rb.ok && rb.data.roleView === null && rb.data.viewRole === 'boss', '反证：公司领导 decide 无岗位块、viewRole=boss');
});

T('DT-UNIT', '单位领导的详情不带来源路由（本单位范围外的单据不给路）；公司领导照常给，反证', async ck => {
  const ub = await seed({ scopeKey: 'unit:集采分公司', needs: [{ taskKind: 'verify', role: 'boss', userId: 'U-B3' }] });
  const bk = ub.find(t => t.userId === 'U-B3');
  F.S.ai_trade_tasks.find(t => t._id === bk._id).linkedBusinessRefs = [{ kind: 'plan', id: 'PL-1' }, { kind: 'order', id: 'O_9' }];
  const r = await det('B3', bk._id);
  ck(r.ok === true && Array.isArray(r.data.sources) && r.data.sources.length === 0, '单位领导：sources 为空（' + JSON.stringify(r.data && r.data.sources) + '）');
  const cs = await seed();
  const dk = cs.find(t => t.taskKind === 'decide' && t.userId);
  F.S.ai_trade_tasks.find(t => t._id === dk._id).linkedBusinessRefs = [{ kind: 'plan', id: 'PL-1' }];
  const r2 = await det(dk.userId.replace('U-', ''), dk._id);
  ck(r2.ok === true && r2.data.sources.length === 1, '反证：公司领导仍给 1 条来源');
});

T('DT-ROW2', '列表行（审核 10-04 退回）：前缀按岗位、规格名按岗位裁剪、期限只收日期、范围对不上的条目不出', async ck => {
  const facts = { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', physicalMilli: 1000, layerMilli: 900 }, missing: [], specName: 'HRB400E Φ25', deadline: '2026-10-08' };
  const ks = await seed({ facts: facts, needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'verify', role: 'keeper', userId: 'U-K1' }] });
  const dk = ks.find(t => t.taskKind === 'decide' && t.userId), sk = ks.find(t => t.userId === 'U-S1'), kk = ks.find(t => t.userId === 'U-K1');
  const rowOf = async (who, id) => { F.as('oT-' + who); const r = await F.call({ action: 'tradeList', tab: 'inbox' }); return r.ok && (r.data.items.find(x => x.taskId === id) || {}).row; };
  const rb = await rowOf(dk.userId.replace('U-', ''), dk._id), rs = await rowOf('S1', sk._id), rk = await rowOf('K1', kk._id);
  ck(rb && rb.title === '需要决定：HRB400E Φ25 老库存找销路' && rb.deadline === '2026-10-08', '领导：标题带规格名、期限是日期（' + JSON.stringify(rb) + '）');
  ck(rs && rs.title === '请核实：HRB400E Φ25 老库存找销路', '业务经理：请核实：');
  ck(rk && rk.title.indexOf('请核数量：') === 0, '库管：请核数量：（' + (rk && rk.title) + '）');
  const dt = await det('K1', kk._id);
  ck(dt.ok && dt.data.headline.indexOf('请核数量：') === 0 && dt.data.deadline === '2026-10-08', '详情头块与列表同一张前缀表');
  const g = await seed({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000, companyDemandMilli: 2000, publicAvailableMilli: 3000 }, specName: 'HRB400E Φ25', deadline: '10月8日' }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  const gr = await rowOf('G1a', g.find(t => t.userId === 'U-G1a')._id);
  ck(gr && gr.title.indexOf('请补充：') === 0 && gr.title.indexOf('HRB400E') < 0 && gr.deadline === null, '客户：请补充：，没有规格名（反证：拿掉岗位裁剪必红），非日期期限丢弃（' + JSON.stringify(gr) + '）');
  const gb = await seed({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1 }, specName: 'x{y}' }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
  const gx = await rowOf('G1a', gb.find(t => t.userId === 'U-G1a')._id);
  ck(gx && gx.title.indexOf('{') < 0, '规格名含花括号：丢弃');
  const ub = await seed({ facts: facts, scopeKey: 'unit:集采分公司', needs: [{ taskKind: 'verify', role: 'boss', userId: 'U-B3' }] });
  const ur = await rowOf('B3', ub[0]._id);
  ck(ur && ur.title.indexOf('HRB400E') < 0, '单位领导：不给规格名（' + (ur && ur.title) + '）');
  F.S.ai_trade_cases[0].scopeKey = 'unit:贸易分公司';
  F.as('oT-B3'); const lr = await F.call({ action: 'tradeList', tab: 'inbox' });
  ck(lr.ok && lr.data.items.length === 0, '案例范围换到别的单位：条目不出（' + (lr.ok ? lr.data.items.length : lr.code) + '）');
});

module.exports = { cases: cases };
