// AI 贸易 · 负责人匹配（01 T03、04 R11）：决定类按配置名单 companyDeciders；询价给当前所有有效采购岗、库存核实给当前所有有效库管岗（2026-10-12 用户令：按岗位不按名字，在岗的人会变）；诊断给运维。一个都没有就生成一条「待分派」（userId=null），不派给别的岗、不猜人。
'use strict';
const POOL = { decide: 'companyDeciders' };
// 按岗位派的任务类型 → 需要的岗位（询价→采购岗、库存核实→库管岗）；岗位名单不再读配置
const ROLE_POOL = { quote: 'purchase', verify: 'keeper' };
const roleOf = u => (u.role === 'settle' ? 'keeper' : u.role);
const { isFullUnit, isConsignUnit } = require('./runtime/orgunits.js');
const gate = require('./gate');   // 登录门槛判断唯一一份（auth.resolveActor 同用）
// 2026-10-03 审核返修④：分公司/科室领导（boss 且单位不是公司领导）不是公司决策人——决定类任务不派给他、不转给他
// 问452 第7条：两单位（集采、本部）里除运维、库管（库房共用，问452-6「库管用的一个」）外的人，不收自营账的派单和提醒
const selfBookOff = u => !!u && roleOf(u) !== 'admin' && roleOf(u) !== 'keeper' && isConsignUnit(u.orgUnit);
const unitBoss = u => !!u && roleOf(u) === 'boss' && !(isFullUnit(u.orgUnit) && String(u.orgUnit || '') !== '');   // 2026-11-12 问1004 缺陷2／3：空单位老领导不算公司领导、不跨账（照 api 空单位领导口径，与 auth.scopeKey／order_scan／profit 同一判法）   // 2026-10-03 审核 1640 甲：认 FULL_UNITS（贸易分公司领导＝公司领导）
// 收件人当时所在的范围（与 auth 里 actor.scopeKey 同一算法）；任务落库时记下，读/写时与当前身份比对——换公司、换单位后旧任务不再可读
const scopeOf = u => (roleOf(u) === 'guest' ? 'co:' + String(u.companyKey || '') : (unitBoss(u) ? 'unit:' + String(u.orgUnit) : 'role:' + roleOf(u)));
const orgOf = u => (typeof u.orgUnit === 'string' ? u.orgUnit : '');
// 2026-10-12 Fable 复核：对象有效＝在岗＋岗位对＋登录门槛过得去（手机号核验、资料完整等，同 gate.loginBlock，与 auth 登录同口径）——登录都进不来的人不派、不发。
// gateOn＝newGate 开关当前是否开（资料门槛只在开时生效）；调用方应传真实值，没传按开（宁可少派，不向进不来的人派）。
// 问1332：演示号（demo:true）一律不派、不发
function valid(u, role, kind, gateOn) { return !!u && u.demo !== true && u.status === 'active' && u.loggedOut !== true && roleOf(u) === role && !(kind === 'decide' && unitBoss(u)) && !gate.loginBlock(u, gateOn !== false); }
// needs：[{ taskKind, role, userId? }]（userId 给定＝业务归属人，如本人客户的业务经理）→ [{ taskKind, role, userId|null }]
function resolve(needs, cfg, users, gateOn) {
  const resp = (cfg && cfg.responsibility) || {};
  const out = [];
  (needs || []).forEach(nd => {
    let ids = [];
    if (typeof nd.userId === 'string' && nd.userId) ids = [nd.userId];
    else if (nd.taskKind === 'diagnose') ids = (users || []).filter(u => u && u.role === 'admin' && typeof u._id === 'string').map(u => u._id);   // T04：技术故障给当前有效运维，不群发别的岗
    else if (ROLE_POOL[nd.taskKind] && nd.role === ROLE_POOL[nd.taskKind]) ids = (users || []).filter(u => valid(u, nd.role, nd.taskKind, gateOn) && typeof u._id === 'string' && !selfBookOff(u)).map(u => u._id);   // 按岗位：当前所有有效的人
    else if (POOL[nd.taskKind] && Array.isArray(resp[POOL[nd.taskKind]])) ids = resp[POOL[nd.taskKind]];
    const ok = [];
    ids.forEach(id => { if (typeof id === 'string' && ok.indexOf(id) < 0 && valid((users || []).find(u => u && u._id === id), nd.role, nd.taskKind, gateOn)) ok.push(id); });
    if (!ok.length) out.push({ taskKind: nd.taskKind, role: nd.role, userId: null });
    else ok.forEach(id => out.push({ taskKind: nd.taskKind, role: nd.role, userId: id }));
  });
  return out;
}
// 转交目标的名单：只有决定任务有名单（公司决策人）。询价/库存核实按岗位——目标只要是该岗位的有效人员（valid 已核岗位）即可，不看名单；业务归属人的核实任务同样只看 valid。
const poolOf = task => (task.taskKind === 'decide' ? POOL.decide : null);
module.exports = { poolOf: poolOf, scopeOf: scopeOf, orgOf: orgOf, resolve: resolve, valid: valid, roleOf: roleOf, unitBoss: unitBoss, selfBookOff: selfBookOff };
