// 2026-11-03 问499 修补三：单据读取的「全公司」判定唯一处，与 api bookCanOf 同源（api／ai／export 各一份，字节相同；不放 orgunits.js 是因为那份进小程序主包，体积顶格）。
//   运维、公司领导单位的领导、用户档 bookAll 名单认定的人才是全公司（返回 null）；贸易分公司领导（无 bookAll）返回 '贸易分公司'；没填单位的领导返回哨兵（任何单据都不归它）。
const OU = require('./orgunits.js');
const EMPTY_SCOPE = '\u0000无单位';
function bookCanUser(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && (String(me.orgUnit || '') === OU.TOP_UNIT || me.bookAll === true))); }
function docScopeOf(me) {
  if (!me || me.role !== 'boss') return null;
  if (bookCanUser(me)) return null;
  const u = String(me.orgUnit || '');
  if (u && OU.isCancelledUnit(u)) return EMPTY_SCOPE;   // 问1081-45-22：问1085 撤销单位（ORG_CANCELLED）的领导按「没填单位」算，一律不出数——不能只靠登录时 autoToWumao 转 guest 兜着
  return u || EMPTY_SCOPE;
}
module.exports = { EMPTY_SCOPE: EMPTY_SCOPE, bookCanUser: bookCanUser, docScopeOf: docScopeOf };
