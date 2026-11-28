'use strict';
// 2026-11-04 问499 审核裁：AI 端额度判据，与 api fundSeeOk 同口径（10-04 用户令「额度只能公司领导，贸易分公司领导看」）。
// 运维；或 boss 且所属单位非空、isFullUnit 为真、不是寄存账单位。不走 unitScope／docScopeOf（那是按单位账本隔开的，不是额度判据）。
// 没填单位的领导不给（OU.isFullUnit('') 是老兼容返回 true，这里不沿用）。
const OU = require('./orgunits.js');
function fundSeeOk(me) {
  if (!me) return false;
  if (me.role === 'admin') return true;
  if (me.role !== 'boss') return false;
  const u = String(me.orgUnit || '');
  return u !== '' && OU.isFullUnit(u) && !OU.isConsignUnit(u);
}
// 2026-11-07 问677-集采⑤（审核裁，依据用户原话「集采全部角色功能和贸易一模一样，只隔数据」，问449 推翻 10-30 去钱）：集采分公司领导算「两类领导」之一，可问额度；
//   但额度数只取集采本账——预付额度是自营的钱，寄存货不占，所以这里**不放进 fundSeeOk**（index.js 日报资金环、api 看板额度块等沿用 fundSeeOk 的地方读的是自营账，放进去会带出自营数），
//   只给 AI 问额度那一个工具用 consignBossOk 单独走集采本账分支。本部（物资贸易总部）及其他寄存账单位、集采的业务／物采／库管一律不开。
function consignBossOk(me) {
  return !!me && me.role === 'boss' && OU.isConsignUnit(String(me.orgUnit || ''));   // 问1297-06 A11：集采、本部领导同开，各答本账（原只集采，本部拒答与三家一套口径不符）
}
// 2026-11-07 问736／问737（用户原话「所有金额对业务经理全部开放，不需要有限制」，主仓 22275408e）：AI 侧业务经理问额度、预付——只开看、不开改；**不按单位分**，每个单位的业务经理都按本单位那本账答：
//   自营账单位（含缺单位的老账号，同其他工具按自营取数）＝自营预付额度；集采分公司、物资贸易总部（寄存账）＝本单位寄存账（有数答实数、没数照实说没有，不拒答）。三本账隔离不破：不同账之间的数不串。
//   不放进 fundSeeOk／consignBossOk：它们是 api 看板、日报资金环等「前端现行规则」的判据，业务经理在那些地方照旧。仅 AI 问额度（getCredit）用下面两个。
//   领导、运维的判据一字不变；物采、库管、客户仍不给。
function creditSeeOk(me) {
  if (!me) return false;
  if (me.role === 'sales') return !OU.isConsignUnit(String(me.orgUnit || ''));   // 自营账业务经理（任何非寄存账单位）
  return fundSeeOk(me);
}
function creditConsignOk(me) {
  if (!me) return false;
  if (me.role === 'sales') return OU.isConsignUnit(String(me.orgUnit || ''));   // 寄存账业务经理：集采、本部各答本单位账
  return consignBossOk(me);
}
module.exports = { fundSeeOk: fundSeeOk, consignBossOk: consignBossOk, creditSeeOk: creditSeeOk, creditConsignOk: creditConsignOk };
