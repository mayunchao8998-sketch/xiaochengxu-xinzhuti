// AI 贸易 · 登录门槛判断（唯一一份）：auth.resolveActor 与 recipients.valid（派发 / 外发 / 转交 / 安排核实的对象有效性）共用，
// 登录都进不来的人不派、不发——两边不会各抄一份而分叉。纯函数，不读库；newGate 开关由调用方读后传入。
'use strict';
const { INTERNAL_COMPANY, INTERNAL_ROLES, ORG_UNITS } = require('./runtime/orgunits.js');

// 读 newGate 开关（读失败按关，与原 auth 一致）。biz 由调用方传入（store.biz），本文件不 require store 以免循环。
async function newGateOn(biz) {
  try { const r = await biz.findOne('switches', { _id: 'newGate' }); return !!r && r.open === true; }
  catch (e) { return false; }
}
// 返回 null＝能登录；否则 { code, msg }。gateOn：newGate 是否开（资料门槛只在它开时生效）。顺序、码、文案与原 auth.resolveActor 从「登出」起逐条一致；岗位无效 / 该岗位不使用此功能两条仍留在 auth.resolveActor 原处（valid 的 roleOf===role 已挡掉非业务岗）。
function loginBlock(u, gateOn) {
  if (u.loggedOut === true) return { code: 'LOGGED_OUT', msg: '请重新登录' };
  if (u.role !== 'admin' && u.phoneVerified !== true) return { code: 'PHONE_UNVERIFIED', msg: '手机号未核验' };
  const role = u.role === 'settle' ? 'keeper' : u.role;
  if (u.orgProfileGate === true && role !== 'admin' && gateOn) {
    const incomplete = role === 'guest' ? !String(u.company || '').trim()
      : (INTERNAL_ROLES.indexOf(role) >= 0 && (String(u.company || '') !== INTERNAL_COMPANY || ORG_UNITS.indexOf(String(u.orgUnit || '')) < 0));
    if (incomplete) return { code: 'PROFILE_INCOMPLETE', msg: '资料未补全' };
  }
  if (role === 'guest') {
    const k = u.companyKey;
    if (typeof k !== 'string' || !k.trim() || k.charAt(0) === '#' || !String(u.company || '').trim()) return { code: 'GUEST_COMPANY_INVALID', msg: '客户公司信息无效' };
  }
  return null;
}
module.exports = { loginBlock: loginBlock, newGateOn: newGateOn };
