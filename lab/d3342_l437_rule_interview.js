// d3342 · 问088 L437 访谈式建规则：固定问句生成草稿，运维审后才生效，不调模型
// 反证：草稿提交就生效、非运维能审、通过不过校验、问句里混进模型调用、门槛页没入口，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  auto: ['cloudfunctions/api/index.js', "await db.collection(RDRAFT).add({ data: { key: row.key,", "await actSetRemindCfg(me, { patch: patch });\n  await db.collection(RDRAFT).add({ data: { key: row.key,"],
  admin: ['cloudfunctions/api/index.js', "if (!isActive(me) || me.role !== 'admin') return fail(NOPE_MSG);   // 只运维审", "if (!isActive(me)) return fail(NOPE_MSG);   // 只运维审"],
  valid: ['cloudfunctions/api/index.js', "const chk = RMD.patchCfg(cur, patch);\n  if (!chk.ok) return fail(chk.msg);", "const chk = { ok: true };"],
  once: ['cloudfunctions/api/index.js', "where({ _id: id, status: 'pending' }).update({ data: { status: pass", "where({ _id: id }).update({ data: { status: pass"],
  entry: ['miniprogram/pages/remindcfg/index.wxml', 'bindtap="goInterview"', 'bindtap=""'],
  rule: ['miniprogram/pages/remindcfg/rules.js', "if (!rowOf(rows, v)) return { ok: false, msg: '没有这条规则' };", ""]
});
const R = require('../miniprogram/pages/remindcfg/rules.js');
const rows = [{ key: 'lowProfit', keys: ['lowProfit'], name: '利润过低', sub: '每吨毛利低于', unit: '元', vals: [{ k: 'lowProfit', v: 30 }] },
  { key: 'holdA', keys: ['holdA', 'holdB'], name: '压库吃利润', sub: '库龄超过', unit: '天', vals: [{ k: 'holdA', v: 30 }, { k: 'holdB', v: 60 }] }];
let a = {};
const q1 = R.question('rule', rows, a);
L.ok(q1.opts.map(o => o.t).join() === '利润过低,压库吃利润', '1 第一问列出门槛页现有规则，不自造规则');
let s = R.apply('rule', 'lowProfit', a, rows); L.ok(s.ok && s.next === 'value', '2 选规则后问门槛'); a = s.ans;
L.ok(R.question('value', rows, a).opts.map(o => o.v).join() === '30,22.5,37.5,__own', '3 门槛选项＝现值、下调、上调，外加自己填');
s = R.apply('value', '40 元', a, rows); L.ok(s.ok && s.ans.value === 40 && s.next === 'caliber', '4 自己填「40 元」取数字 40'); a = s.ans;
L.ok(!R.apply('value', '', a, rows).ok && !R.apply('value', '很多', a, rows).ok && !R.apply('rule', 'nope', {}, rows).ok, '5 空值、非数字、不存在的规则都拒');
L.ok(R.question('caliber', rows, a).text === '这条口径是指导价减 103 之后的毛利吗？', '6 口径问句用定稿口径（103＝93 运费＋10 让价后的毛利）');
s = R.apply('caliber', 'yes', a, rows); a = s.ans; s = R.apply('who', 'boss', a, rows); a = s.ans;
L.ok(s.next === 'done' && !R.apply('who', 'x', a, rows).ok, '7 问完四问进草稿；谁看只认领导或物采');
const d = R.draftOf(a, rows);
L.ok(d.key === 'lowProfit' && d.vals.lowProfit === 40 && d.value === '40' && d.caliber === '指导价减 103 之后的毛利' && d.audienceText === '领导', '8 草稿：规则、门槛、口径、提醒给');
L.ok(R.draftOf(R.apply('caliber', 'no', Object.assign({}, a), rows).ans, rows).caliber === '口径待运维核对' && !R.apply('value', '5', { key: 'holdA' }, rows).ok, '9 口径「不是」交运维核对；两档规则不在访谈里改');
const ix = L.src('cloudfunctions/api/index.js');
const seg = ix.slice(ix.indexOf("const RDRAFT = 'rule_drafts'"), ix.indexOf('async function actQPlanRepair'));
L.ok(!/actSetRemindCfg/.test(seg.slice(seg.indexOf('async function actSubmitRuleDraft'), seg.indexOf('async function actReviewRuleDraft'))) && /status: 'pending'/.test(seg), '10 提交只落 pending 草稿，不碰提醒门槛（草稿不自动生效）');
L.ok(/me\.role !== 'admin'\) return fail\(NOPE_MSG\);   \/\/ 只运维审/.test(seg) && /const r = await actSetRemindCfg\(me, \{ patch: d\.patch \}\)/.test(seg) && /where\(\{ _id: id, status: 'pending' \}\)\.update/.test(seg), '11 只运维审；通过走 setRemindCfg 同一条校验；只有待审状态能转');
L.ok(/RMD\.patchCfg\(cur, patch\)/.test(seg) && /已有草稿在等运维审/.test(seg), '12 提交时同样过门槛校验；同一规则只留一份待审草稿');
L.ok(!/callAI|hunyuan|agentSystem|chatCompletions/i.test(seg + L.src('miniprogram/pages/remindcfg/rules.js') + L.src('miniprogram/pages/remindcfg/interview.js')), '13 不调模型、不动 agentSystem');
L.ok(/case 'qRuleDrafts':/.test(ix) && /case 'submitRuleDraft':/.test(ix) && /case 'reviewRuleDraft':/.test(ix) && /submitRuleDraft: 'safe'/.test(L.src('shared/writegate.js')) && /"interview", "draft"/.test(L.src('miniprogram/app.json')), '14 动作和页面已登记');
const wx = L.src('miniprogram/pages/remindcfg/index.wxml'), iv = L.src('miniprogram/pages/remindcfg/interview.wxml'), dr = L.src('miniprogram/pages/remindcfg/draft.wxml');
L.ok(/bindtap="goInterview"/.test(wx) && /让 AI 访谈建规则/.test(wx) && /回访谈/.test(iv) && /交运维审/.test(iv) && /通过并生效/.test(dr) && />退回</.test(dr) && /审后生效/.test(dr), '15 入口、回访谈／交运维审、退回／通过并生效、审后生效');
const css = L.src('miniprogram/pages/remindcfg/interview.wxss');
L.ok(!/·/.test(iv + dr) && /\.lite \.iv-b\.ce/.test(css) && /\.lite \.iv-m/.test(css) && !/rgba\(92,170,172,\.(?:[5-9])/.test(css), '16 不用「·」；.lite 降级帧；青瓷透明度不超 .45');
const sp = (css.match(/(?:margin|padding|min-height|gap|width|height|left|right)\s*:[^;}]*/g) || []).join(' ').match(/(\d+)rpx/g) || [];
L.ok(sp.length >= 10 && sp.every(x => parseInt(x, 10) % 8 === 0) && /min-height:88rpx/.test(css), '17 间距 8 的倍数、热区 ≥88rpx：' + sp.filter(x => parseInt(x, 10) % 8).join());
L.done(__filename, { auto: 1, admin: 1, valid: 1, once: 1, entry: 1, rule: 1 });
