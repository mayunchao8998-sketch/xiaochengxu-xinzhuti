// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问348：AI 读寄存货、帮提计划只认「这个人名单内的货主单位」（同 api stockOwnerList：本单位＋被授权的读／提单位）。
//  admin 与两类领导（公司领导、贸易分公司领导）全看；其余人（含名单内的杨晓锋）只看名单内的单位。程序判，不靠模型。
const WH = require('./whfilter.js');
const OU = require('./orgunits.js');
function seesAll(me) { return require('./bookgate.js').bookCan(me); }   // 问527：没填单位的领导不算公司领导档
function granted(me) {
  // 问499 复查9：经理授予的「读库存」权限（unitStockReadUnits）只管库存页，不带进 AI 的寄存账、应收、他家库存（同问502 应收侧：隔离优先）；提计划授权照旧
  const src = [].concat(me && me.orgUnit, (me && me.unitStockSubmitUnits) || []);
  return src.map(x => String(x || '')).filter((x, i, a) => WH.isConsign(x) && a.indexOf(x) === i);
}
// u：要看的货主单位（集采分公司／物资贸易总部）；自营不在此列
function allowed(me, u) { return require('./bookgate.js').bookOk(me, u) && (seesAll(me) || require('./bookgate.js').homeCan(me, u) || granted(me).indexOf(String(u || '')) >= 0); }   // 问1232-07：先过按人账表，授权单位不再越过它   // 问1025：贸易两账的人看本部（本部账里业务经理仍只本人名下，由取数层裁）；集采不在此放
// 2026-11-12 问1011（审核裁：AI 权限＝小程序页面权限）：贸易分公司的业务经理，页面上有本部寄存货提货权（unitStockSubmitUnits 含物资贸易总部）→ 可问本人名下的本部单据与可售库存吨数；集采一律不给
function hqBiz(me) { return !!me && me.role === 'sales' && require('./bookgate.js').tradeTwo(me) && String(me.orgUnit || '') !== '' && OU.isFullUnit(me.orgUnit) && !seesAll(me) && granted(me).indexOf('物资贸易总部') >= 0; }
module.exports = { seesAll, granted, allowed, hqBiz };
