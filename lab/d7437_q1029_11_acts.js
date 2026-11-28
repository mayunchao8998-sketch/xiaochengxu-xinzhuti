// -*- coding: utf-8 -*-
// d7437 · 问1029-11：入库、上线、回滚的云函数动作，走 index 主入口端到端——
//  ①权限：toolCfgOp 只运维（领导、业务、库管、客户、物采一律拒，且库里零写入）；toolCfgStatus 领导＋运维可读、业务拒
//  ②import：合法文档写进 ai_toolcfg/V_t1，带 sha、changed、by；同版本号再导入拒（文档不可改）；不合规（分诊不对、描述变长）拒且不写库
//  ③publish 发灰度 → promote 转全员 → rollback 退回，指针只改 toolVer 一个字段，aiconfig 里其它项（如 traceOn）一字不动
//  ④没导入的版本不能发布；⑤toolCfgEnv（index 里）与演练库 env 一致，且不含闻喜库岗位；⑥status 带指针、版本摘要、baseCode 指纹且不含文字内容。
//  反证 D7437_MUT：role（toolCfgOp 放开给领导）、pointer（指针整份覆盖）、dup（允许覆盖已有版本）必须变红。
const path = require('path');
const L = require('./d743x_lib');
L.boot();
const MUT = process.env.D7437_MUT || '';
const c = L.counter();
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const REP = { role: ["toolCfgOp:    ['admin'],", "toolCfgOp:    ['admin', 'boss'],"] };
let ai;
const ACT = { pointer: ["await d.aiColl(d.C.cfg).doc('CONFIG').update({ data: { toolVer: p, toolVerBy: me.name, toolVerAt: d.db().serverDate() } });", "await d.aiColl(d.C.cfg).doc('CONFIG').set({ data: { toolVer: p } });"], dup: ["if (await readDoc(ver)) return d.fail(", "if (false) return d.fail("], role: ["if (!me || me.role !== 'admin') return d.fail('仅运维可操作');", ""] };
const rep = [];
if (ACT[MUT]) { const f = L.mutCopy(L.AI, 'toolcfg_act.js', ACT[MUT][0], ACT[MUT][1], 'd7437'); rep.push({ from: "require('./toolcfg_act.js')", to: "require('./" + path.basename(f) + "')" }); }
if (REP[MUT]) rep.push({ from: REP[MUT][0], to: REP[MUT][1] });
ai = load('cloudfunctions/ai/index.js', rep.length ? { replace: rep } : undefined);
const TC = require(path.join(L.AI, 'toolcfg.js'));
const reset = () => { seed(S); S.aiconfig = [{ _id: 'CONFIG', traceOn: true, other: 7 }]; S.ai_toolcfg = []; TC._clear(); };
const call = async (openid, p) => { as(openid); try { return await ai.main(p); } catch (x) { return { ok: false, thrown: String(x && x.message || x) }; } };
const OPEN = { admin: 'o-a', boss: 'o-bT', sales: 'o-sA', keeper: 'o-k', guest: 'o-g', purchase: 'o-p' };
(async () => {
  reset();
  const env = L.env();
  const T = 'getStock';
  const doc = (ver, o) => Object.assign({ ver, triage: '选工具补词', note: '问1029-11：E-1 演练', layers: { kwAdd: { getSpecPriority: ['甲乙丙'] }, tools: { [T]: { desc: env.desc[T].slice(0, env.desc[T].length - 1) } } } }, o || {});
  for (const role of ['boss', 'sales', 'keeper', 'guest', 'purchase']) { const r = await call(OPEN[role], { action: 'toolCfgOp', op: 'import', doc: doc('t1') }); c.ok(!r.ok && (S.ai_toolcfg || []).length === 0, '①' + role + ' 调 toolCfgOp 被拒、库里零写入'); }
  let r = await call(OPEN.admin, { action: 'toolCfgOp', op: 'import', doc: doc('t1') });
  c.ok(r.ok && r.data && r.data.ver === 't1' && /^[0-9a-f]{64}$/.test(r.data.sha) && r.data.changed.length === 2, '②运维导入合法文档成功（改了 ' + (r.data && r.data.changed.join('、')) + '）' + (r.ok ? '' : '：' + JSON.stringify(r)));
  const row = (S.ai_toolcfg || []).find(x => x._id === 'V_t1');
  c.ok(row && row.sha === r.data.sha && row.by === '运维' && row.layers && row.layers.kwAdd, '②库里有 V_t1，带 sha、by（运维）、文字层');
  const sha0 = row && row.sha;
  r = await call(OPEN.admin, { action: 'toolCfgOp', op: 'import', doc: doc('t1', { note: '问1029-11：E-2 想覆盖' }) });
  c.ok(!r.ok && S.ai_toolcfg.length === 1 && S.ai_toolcfg[0].sha === sha0, '②同版本号再导入被拒，原文档一字不动');
  r = await call(OPEN.admin, { action: 'toolCfgOp', op: 'import', doc: doc('t2', { triage: '缺工具' }) });
  c.ok(!r.ok && /校验/.test(r.msg || r.error || JSON.stringify(r)) && S.ai_toolcfg.length === 1, '②分诊不对：拒且不写库');
  r = await call(OPEN.admin, { action: 'toolCfgOp', op: 'import', doc: doc('t2', { layers: { tools: { [T]: { desc: env.desc[T] + '长' } } } }) });
  c.ok(!r.ok && S.ai_toolcfg.length === 1, '②描述变长：拒且不写库');
  r = await call(OPEN.admin, { action: 'toolCfgOp', op: 'publish', args: { ver: 't9', tails: ['3'] } });
  c.ok(!r.ok && S.aiconfig[0].toolVer === undefined, '④没导入的版本不能发布，指针没动');
  r = await call(OPEN.admin, { action: 'toolCfgOp', op: 'publish', args: { ver: 't1', tails: ['3'], whitelist: ['o-x'] } });
  const P1 = S.aiconfig[0];
  c.ok(r.ok && P1.toolVer && P1.toolVer.next === 't1' && P1.toolVer.active === TC.BASE_VER && P1.toolVer.tails.join() === '3', '③发灰度：next＝t1、active 仍是基线、尾号 3');
  c.ok(P1.traceOn === true && P1.other === 7 && P1.toolVerBy === '运维', '③CONFIG 其它项（traceOn、other）一字不动，记了操作人');
  r = await call(OPEN.admin, { action: 'toolCfgOp', op: 'promote' });
  c.ok(r.ok && S.aiconfig[0].toolVer.active === 't1' && !S.aiconfig[0].toolVer.next && S.aiconfig[0].other === 7, '③转全员：active＝t1、灰度清空、其它项不动');
  r = await call(OPEN.admin, { action: 'toolCfgOp', op: 'rollback' });
  c.ok(r.ok && S.aiconfig[0].toolVer.active === TC.BASE_VER && S.aiconfig[0].toolVer.rolled.indexOf('t1') >= 0 && S.aiconfig[0].traceOn === true, '③回滚：退回基线、t1 记入已回滚、其它项不动');
  r = await call(OPEN.admin, { action: 'toolCfgOp', op: 'publish', args: { ver: 't1', tails: ['3'] } });
  c.ok(!r.ok, '③已回滚过的版本不能再发布');
  r = await call(OPEN.sales, { action: 'toolCfgStatus' });
  c.ok(!r.ok, '①业务调 toolCfgStatus 被拒');
  for (const role of ['boss', 'admin']) { r = await call(OPEN[role], { action: 'toolCfgStatus' }); c.ok(r.ok && r.data.pointer && r.data.versions.length === 1 && r.data.versions[0].ver === 't1' && /^[0-9a-f]{12}$/.test(r.data.baseCode), '⑥' + role + ' 读到指针、版本摘要、baseCode 指纹'); }
  c.ok(!/甲乙丙/.test(JSON.stringify(r.data)), '⑥status 不带文字内容（只给摘要）');
  const e2 = ai._t.toolCfgEnv();
  c.ok(JSON.stringify(e2.toolNames) === JSON.stringify(env.toolNames) && JSON.stringify(e2.desc) === JSON.stringify(env.desc) && JSON.stringify(e2.catalog) === JSON.stringify(env.catalog) && JSON.stringify(e2.guard) === JSON.stringify(env.guard), '⑤index 里的 toolCfgEnv 与演练库的 env 一致（名单、说明、目录、守则）');
  c.ok(!/wenxi/i.test(JSON.stringify(Object.keys(e2.guard))) && e2.toolNames.indexOf('getStock') >= 0, '⑤toolCfgEnv 不含闻喜库岗位');
  if (!MUT) L.needRed(c, __filename, 'D7437_MUT', ['role', 'pointer', 'dup']);
  c.end();
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
