'use strict';
// 问1025／问1026（审核裁 11-13）：「贸易两账」判据。贸易分公司的人运营自营＋本部两本账，
//   在本部账上的权限＝他在自营账上的同岗权限，一本一本分开、不合计；集采一律不给。
// 不并入 bookCanOf／bookgate.bookCan／export BOOKCAN——那几个总闸同时管集采，塞进去集采就开了。
// api、settle、export 三处逐字同一份（preflight 镜像检查）。
const TRADE_UNIT = '贸易分公司';
const HQ_UNIT = '物资贸易总部';   // 本部（物贸总部）
const TRADE_ROLES = ['boss', 'purchase', 'keeper', 'sales'];
function tradeTwo(me) { return !!me && TRADE_ROLES.indexOf(String(me.role || '')) >= 0 && String(me.orgUnit || '') === TRADE_UNIT; }
// 这个人能不能办这本账的货（owner 为空＝自营，物资贸易总部＝本部；集采及其他一律 false）
function bookOk(me, owner) { const o = owner === undefined || owner === null ? '' : String(owner); return tradeTwo(me) && (o === '' || o === HQ_UNIT); }
function hqOk(me, owner) { return tradeTwo(me) && String(owner === undefined || owner === null ? '' : owner) === HQ_UNIT; }
module.exports = { TRADE_UNIT: TRADE_UNIT, HQ_UNIT: HQ_UNIT, TRADE_ROLES: TRADE_ROLES, tradeTwo: tradeTwo, bookOk: bookOk, hqOk: hqOk };
