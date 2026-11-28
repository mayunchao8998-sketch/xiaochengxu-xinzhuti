// -*- coding: utf-8 -*-
// 问380 第 4 项（用户选甲）：业务经理（人级隔离）问句点名别的单位时，不拦、不扩 crossunit；
// 取数工具的返回里带一个范围字段，写明「只算你名下」并标出点名的单位不在范围内，模型照工具结果成文。
// 单位名识别只读调用 crossunit.named；字段只在返回值里，不进工具说明。
'use strict';
const CU = require('./crossunit.js');
const TOOLS = { getOutbound: 1, getSales: 1, getMargin: 1, getMarginCompare: 1, getVehicleTrips: 1 };
function field(me, tool, q) {
  if (!me || me.role !== 'sales' || !TOOLS[tool]) return '';
  const n = CU.named(q, String(me.orgUnit || ''));
  if (n && require('./bookgate.js').homeCan(me, n)) return '';   // 问1025：贸易的业务经理点名本部不算「不在范围」（本部账同样只本人名下）
  return n ? '只算你名下；问句点名的' + n + '不在范围内' : '';
}
module.exports = { field };
