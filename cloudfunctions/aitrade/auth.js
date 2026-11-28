// AI 贸易 · 身份与岗位（手册 02 §1）：只认 SDK 的 OPENID；岗位只认库里的字符串原值；闻喜库一律拒。
'use strict';
const store = require('./store');
const { isFullUnit } = require('./runtime/orgunits.js');
const gate = require('./gate');   // 登录门槛判断唯一一份（recipients.valid 同用）

const ROLES = ['keeper', 'purchase', 'sales', 'boss', 'admin', 'guest'];
const fail = (code, msg) => ({ ok: false, code: code, msg: msg, completion: 'rejected' });

const newGateOn = () => gate.newGateOn(store.biz);

async function findUsers(openid) {
  let rows = await store.biz.list('users', { _openid: openid, status: 'active' }, 2);
  if (!rows.length) rows = await store.biz.list('users', { uid: openid, status: 'active' }, 2);   // 搬家账号：按 uid 认
  return rows;
}

// 返回 { actor } 或 { error }；event 里的任何身份字段都不进来
async function resolveActor(openid) {
  if (typeof openid !== 'string' || !openid) return { error: fail('NO_IDENTITY', '无法确认身份') };
  let rows;
  try { rows = await findUsers(openid); } catch (e) { return { error: { ok: false, code: 'IDENTITY_DOWN', msg: '暂时无法确认身份', completion: 'unknown' } }; }
  if (!rows.length) return { error: fail('NO_IDENTITY', '无法确认身份') };
  if (rows.length > 1) return { error: fail('AMBIGUOUS_IDENTITY', '账号不唯一，请联系管理员') };
  const u = rows[0];
  if (typeof u.role !== 'string' || ROLES.concat(['wenxi', 'settle']).indexOf(u.role) < 0) return { error: fail('ROLE_INVALID', '岗位无效') };
  if (u.role === 'wenxi') return { error: fail('WENXI_DENIED', '该岗位不使用此功能') };
  const blk = gate.loginBlock(u, u.orgProfileGate === true && u.role !== 'admin' ? await newGateOn() : false);   // 开关只在用得到时才读（与原行为一致）
  if (blk) return { error: fail(blk.code, blk.msg) };
  const role = u.role === 'settle' ? 'keeper' : u.role;
  const companyKey = role === 'guest' ? u.companyKey : '';
  return { actor: { userId: u._id, currentOpenid: openid, role: role, orgUnit: typeof u.orgUnit === 'string' ? u.orgUnit : '', companyKey: companyKey, bookAll: u.bookAll === true,
    // 2026-10-03 审核返修③：分公司/科室领导范围是本单位（unit:<单位>），不是全公司 role:boss；profit FULL_SCOPES 只认公司领导与运维
    allowedOwnerIds: [], scopeKey: role === 'guest' ? 'co:' + companyKey : (role === 'boss' && !(isFullUnit(u.orgUnit) && u.orgUnit !== '') ? 'unit:' + String(u.orgUnit) : 'role:' + role), preview: false } };   // 2026-10-03 审核 1640 甲：认 FULL_UNITS（贸易分公司领导＝公司领导）
}
module.exports = { resolveActor: resolveActor, fail: fail, ROLES: ROLES };
