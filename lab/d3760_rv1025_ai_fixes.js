// -*- coding: utf-8 -*-
// d3760 · 10-25 本机代码审查（问088补 问 AI 页）第 1～4 条的云端行为：点踩补充、错误编号重号、按单位领导被拒、20 秒重试不重复扣次数
// 正例走假库真跑 cloudfunctions/ai；反证两路：行为里自带的反面例（别人的／超时的／复用的／无痕的），加源码钉点撤修后必须变红
const fs = require('fs'), path = require('path');
const { ai, S, as, seed, fake } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
const FE = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
const pins = s => ({
  addOnly: /bad\.adds': db\(\)\.command\.push\(\{ v: add, at: Date\.now\(\) \}\)/.test(s) && /n < 6/.test(s) && /add\.length >= 1 && add\.length <= 60/.test(s),
  eidWin: /where\(\{ eid, at: db\(\)\.command\.gte\(since\) \}\)\.orderBy\('at', 'desc'\)\.limit\(5\)/.test(s),
  unit: /async function actAiErrByEid\(me, e\) \{\n  if \(me\.role === 'boss' && data\.unitScope\(me\)\) return fail\(/.test(s),
  retry: /refunded: _\.neq\(true\), at: _\.gte\(new Date\(Date\.now\(\) - 120 \* 1000\)\)/.test(s) && /used\.total <= 1/.test(s) && /openid: me\._openid, action: 'assistant'/.test(s),
  retryFail: /action: 'assistant', ok: _\.neq\(true\), refunded: _\.neq\(true\)/.test(s),
  who: /who: l\.openid \? ownerSeg\(\{ _openid: l\.openid \}\)\.slice\(0, 4\) : ''/.test(s) && /top\.same = items\.every\(x => x\.who === items\[0\]\.who\)/.test(s),
  retryRefund: /refund \|\| quickFree \|\| retryFree \? \{ refunded: true \}/.test(s) && /if \(ctx\.retryFree === true\) usedN = Math\.max\(0, usedN - 1\)/.test(s)
});
const undo = {
  addOnly: s => s.replace("db().command.push({ v: add, at: Date.now() })", "{ v: add }"),
  eidWin: s => s.replace("orderBy('at', 'desc').limit(5).get()", "orderBy('at', 'desc').limit(1).get()"),
  unit: s => s.replace("if (me.role === 'boss' && data.unitScope(me)) return fail('AI 错误编号", "if (false) return fail('AI 错误编号"),
  retry: s => s.replace("used.total <= 1", "used.total <= 99"),
  retryFail: s => s.replace("action: 'assistant', ok: _.neq(true), refunded", "action: 'assistant', refunded"),
  who: s => s.replace("who: l.openid ? ownerSeg({ _openid: l.openid }).slice(0, 4) : '', ", ''),
  retryRefund: s => s.replace("refund || quickFree || retryFree ? { refunded: true }", "refund || quickFree ? { refunded: true }")
};
(async () => {
  seed(s => {
    s.users.push({ _id: 'adm', _openid: 'o-adm', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true });
    s.users.push({ _id: 'bU', _openid: 'o-bU', name: '分公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '仓储物流分公司' });
    s.aiconfig = [{ _id: 'CONFIG', enabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, sales: { calls: 500, tokens: 1500000 }, admin: { calls: 500, tokens: 1500000 } } }];
  });
  fake(new Array(40).fill(0).map(() => ({ say: '好的。' })), {});
  // 桩的 add 经 JSON 拷贝会把 serverDate 变成字符串（真库是 Date），每次提问后把 at 还原成 Date，才能验按时间的查询
  const fixAt = () => S.ailogs.forEach(l => { if (typeof l.at === 'string') l.at = new Date(l.at); });
  const ask = async (who, extra) => { as(who); const r = await ai.main(Object.assign({ action: 'assistant', question: '随便问一句' }, extra || {})); fixAt(); return r; };
  const L = id => S.ailogs.find(l => l._id === id);

  // ① 点踩补充只追加
  const r1 = await ask('o-bT', { eid: 'E-A111' }), id1 = r1.data && r1.data.logId;
  as('o-bT'); await ai.main({ action: 'markBad', logId: id1, why: ['数不对'], fix: '12.5' });
  const b0 = JSON.stringify({ why: L(id1).bad.why, fix: L(id1).bad.fix, at: L(id1).bad.at });
  as('o-bT'); await ai.main({ action: 'markBad', logId: id1, add: '  补一句：应该是 12.5 吨  ' });
  ok(L(id1).bad.fix === 12.5 && JSON.stringify({ why: L(id1).bad.why, fix: L(id1).bad.fix, at: L(id1).bad.at }) === b0, '1 补充后 bad.why／fix／at 原样（正确值 fix 仍在）');
  ok(Array.isArray(L(id1).bad.adds) && L(id1).bad.adds.length === 1 && L(id1).bad.adds[0].v === '补一句：应该是 12.5 吨' && typeof L(id1).bad.adds[0].at === 'number', '1 补充追加到 bad.adds（去空白、带时间）');
  as('o-bT'); await ai.main({ action: 'markBad', logId: id1, add: '' }); await ai.main({ action: 'markBad', logId: id1, add: 'x'.repeat(61) });
  ok(L(id1).bad.adds.length === 1, '1 反证：空补充、超 60 字的补充不收');
  for (let i = 0; i < 8; i++) { as('o-bT'); await ai.main({ action: 'markBad', logId: id1, add: '再补' + i }); }
  ok(L(id1).bad.adds.length === 6, '1 补充封顶 6 条');
  const r1b = await ask('o-sA'), idS = r1b.data && r1b.data.logId;
  as('o-sA'); await ai.main({ action: 'markBad', logId: idS, why: ['太慢'] });
  as('o-bT'); const mo = await ai.main({ action: 'markBad', logId: idS, add: '别人的留痕' });
  ok(mo.ok && !(L(idS).bad.adds || []).length, '1 反证：别人的留痕补不进去，回包仍是 ok');
  const r1c = await ask('o-bT', { incognito: true }); const idI = r1c.data && r1c.data.logId;
  as('o-bT'); await ai.main({ action: 'markBad', logId: idI || 'none', add: '无痕' });
  ok(!(S.ailogs.filter(l => l.incog === true).some(l => l.bad)), '1 反证：无痕留痕不记补充');

  // ② 重号：近 7 天同编号最多 5 条，倒序
  await ask('o-bT', { eid: 'E-B222' }); await ask('o-sA', { eid: 'E-B222' });
  S.ailogs.push({ _id: 'old', action: 'assistant', eid: 'E-B222', openid: 'o-k', role: 'keeper', day: '2026-09-01', at: new Date(Date.now() - 10 * 86400000), ok: true });
  { const sl = S.ailogs.find(l => l.eid === 'E-B222' && l.openid === 'o-sA'); sl.at = new Date(+sl.at + 5000); }   // 假时钟下两条同一毫秒，拨开才能验倒序
  as('o-adm'); const e2 = await ai.main({ action: 'aiErrByEid', eid: 'e-b222' });
  ok(e2.ok && e2.data.found && Array.isArray(e2.data.items) && e2.data.items.length === 2 && e2.data.items[0].role === '业务经理' && e2.data.items[1].role === '分公司和科室领导', '2 重号：近 7 天两条都返回，倒序，每条带岗位中文名（超过 7 天的那条不返回）');
  ok(e2.data.items[0].who && e2.data.items[1].who && e2.data.items[0].who !== e2.data.items[1].who && e2.data.same === false, '7 两人同号：每条带来源 who（4 位），不同；same===false');
  ok(!/o-bT|o-sA|公司领导|业务甲|业务乙/.test(JSON.stringify(e2)) && !/"o-/.test(JSON.stringify(e2)), '7 整包不含 openid 与姓名');
  ok(e2.data.items.every(i => i.who.length === 4), '7 who 只 4 位哈希段');
  ok(e2.data.items.every(i => i.day && i.action === 'assistant' && Array.isArray(i.steps) && 'status' in i), '2 每条带 day／action／状态／步骤');
  for (let i = 0; i < 6; i++) await ask('o-bT', { eid: 'E-C333' });
  as('o-adm'); const e3 = await ai.main({ action: 'aiErrByEid', eid: 'E-C333' });
  ok(e3.data.items.length === 5, '2 反证：同编号再多也只返回 5 条');
  ok(e3.data.same === true && e3.data.items.every(x => x.who && x.who === e3.data.items[0].who), '7 同一人多条：same===true');
  as('o-adm'); const e4 = await ai.main({ action: 'aiErrByEid', eid: 'E-A111' });
  ok(e4.ok && e4.data.found && !e4.data.items && e4.data.action === 'assistant', '2 只有一条时照原样（无 items，顶层字段不变）');
  as('o-adm'); const e5 = await ai.main({ action: 'aiErrByEid', eid: 'E-ZZZ9' });
  ok(e5.ok && e5.data.found === false, '2 查无此号仍回 found:false');

  // ③ 按单位看的领导被拒
  as('o-bU'); const u1 = await ai.main({ action: 'aiErrByEid', eid: 'E-A111' });
  ok(u1.ok === false && !(u1.data && u1.data.found), '3 反证：按单位看的领导（仓储物流分公司）被拒');
  as('o-bT'); const u2 = await ai.main({ action: 'aiErrByEid', eid: 'E-A111' });
  ok(u2.ok && u2.data.found, '3 公司领导照常能查');

  // ④ 20 秒重试不重复扣次数
  const n0 = () => S.ailogs.filter(l => l.openid === 'o-sA' && l.refunded !== true && l.action === 'assistant').length;
  // 旧请求要真失败（模型抛错）才免；旧请求答成功了，重试照常计次（10-25 隔离审查必修 2）
  // 问885 起模型报错普通失败会走词表兜底、程序作答（ok:true），真失败只剩「总预算被压到 8 秒以下又超时」（noRescue）：用 LLM_BUDGET＋压短预算造真失败，用完立刻还原
  const budgetErr = () => { const e = new Error('模型调用超时（总预算用尽）'); e.code = 'LLM_BUDGET'; return e; };
  const { llm } = require('./d2050_common');
  fake(new Array(12).fill(0).map(() => ({ throw: budgetErr() })), {});
  llm._setBudgetMs(5000);
  const f0 = await ask('o-sA', { eid: 'E-D444' });
  llm._setBudgetMs(0);
  fake(new Array(80).fill(0).map(() => ({ say: '好的。' })), {});
  const fl = S.ailogs.find(l => l.eid === 'E-D444' && l.openid === 'o-sA');
  ok(fl && fl.ok === false && fl.pending === false, '4 前提：真失败的旧请求留痕 ok:false、已结算，且带 eid（' + (f0.ok ? '回答了' : '失败') + '）');
  ok(fl && fl.refunded === true, '4 前提：没走到模型的失败已自己退预留（refunded），不计次');
  fl.refunded = false;   // 模拟「走到模型后超时」：模型已花、次数照占（未退），这才是 20 秒重试要免的那种
  const base = n0();
  const rt = await ask('o-sA', { eid: 'E-D445', retryOf: 'E-D444' });
  const lt = L(rt.data.logId);
  ok(lt.refunded === true && lt.retryOf === 'E-D444' && n0() === base, '4 重试：旧请求在 120 秒内、本人、没拿到回答、没用过 → 这次退还，不占次数');
  const okOld = await ask('o-sA', { eid: 'E-D440' });
  ok(okOld.ok && L(okOld.data.logId).ok === true, '4 前提：D440 答成功');
  const rtOk = await ask('o-sA', { eid: 'E-D441', retryOf: 'E-D440' });
  ok(rtOk.ok && L(rtOk.data.logId).refunded !== true, '4 反证（隔离审查必修 2）：旧请求已答成功，带 retryOf 的新请求照常计次');
  const rt2 = await ask('o-sA', { eid: 'E-D446', retryOf: 'E-D444' });
  ok(L(rt2.data.logId).refunded !== true, '4 反证：同一个 retryOf 第二次复用，照常计次');
  S.ailogs.push({ _id: 'slow', action: 'assistant', eid: 'E-D447', openid: 'o-sA', role: 'sales', day: '2026-09-20', at: new Date(Date.now() - 3 * 60 * 1000), ok: false });
  const rt3 = await ask('o-sA', { eid: 'E-D448', retryOf: 'E-D447' });
  ok(L(rt3.data.logId).refunded !== true, '4 反证：超过 120 秒的 retryOf，照常计次');
  { const o49 = await ask('o-bT', { eid: 'E-D449' }); L(o49.data.logId).ok = false; }   // 别人的旧请求也先改成失败，只验归属维度
  const rt4 = await ask('o-sA', { eid: 'E-D450', retryOf: 'E-D449' });
  ok(L(rt4.data.logId).refunded !== true, '4 反证：别人的 retryOf，照常计次');
  const rt5 = await ask('o-sA', { eid: 'E-D451', retryOf: 'bad-format' });
  ok(L(rt5.data.logId).refunded !== true, '4 反证：retryOf 格式不对，照常计次');
  const rt6 = await ask('o-sA', { eid: 'E-D452', retryOf: 'E-D452' });
  ok(L(rt6.data.logId).refunded !== true, '4 反证：retryOf 指向自己，照常计次');
  ok(/retryOf: ro/.test(FE.replace(/\s+/g, ' ')) || /req\.retryOf = ro/.test(FE), '4 前端：20 秒重试带上旧编号 retryOf（只这一处）');

  // 12 轮复现：业务经理每日上限 4，「一问＋一个带 retryOf 的问」×12 轮，答成功的次数不得超过上限（修前 8 次）
  seed(s => { s.users.push({ _id: 'sB', _openid: 'o-sB', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' }); });
  S.aiconfig[0].roleLimits.sales = { calls: 4, tokens: 3000000 };
  let answered = 0;
  for (let i = 0; i < 12; i++) {
    const a = await ask('o-sB', { eid: 'E-F' + String(100 + i) }); if (a.ok) answered++;
    const b = await ask('o-sB', { eid: 'E-G' + String(100 + i), retryOf: 'E-F' + String(100 + i) }); if (b.ok) answered++;
  }
  ok(answered > 0 && answered <= 4, '4 12 轮「一问＋一个带 retryOf 的问」：每日上限 4，实际答成功 ' + answered + ' 次（≤ 4）');
  { const real = S.ailogs.filter(l => l.openid === 'o-sB' && l.action === 'assistant' && l.ok === true && l.refunded !== true).length; ok(real <= 4, '4 12 轮后留痕里计次的成功回答 ' + real + ' 条（≤ 4）'); }

  // 源码钉点 + 撤修反证
  const p0 = pins(SRC); Object.keys(p0).forEach(k => ok(p0[k], '钉点 ' + k));
  Object.keys(undo).forEach(k => { const m = undo[k](SRC); ok(m !== SRC && !pins(m)[k], '撤修反证 ' + k + ' → 变红'); });
  console.log(bad ? 'd3760 失败 ' + bad : 'd3760 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
