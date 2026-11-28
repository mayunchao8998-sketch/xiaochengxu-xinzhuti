'use strict';
// 2026-11-07 问735（问723 预览）：空白首屏顶部入口格。公司领导与运维三格（待批／库存／额度），其余岗位沿用「今天先办」本岗入口；
// 业务经理三格（我的计划／待开票／额度，问736 后业务经理能看额度，11-07 审核退回补）；三格图标各不相同。纯函数，点击走页面已有的 entGo。
const AT = require('./aitoday.js');
const QUOTA = { key: 'quota', label: '额度', ic: 'gauge', url: '/pages/climit/index' };
function entsOf(role, csu) {
  if (role === 'boss' || role === 'admin') return AT.entriesOf('boss', false).concat([Object.assign({}, QUOTA)]);
  if (role === 'sales') return AT.entriesOf('sales', !!csu).map(x => (x.key === 'bill' ? Object.assign(x, { ic: 'list' }) : x)).concat([Object.assign({}, QUOTA)]);   // 待开票改用 list 图标，不与我的计划同图标（只改本模块输出，今天先办页签不受影响）
  if (['purchase', 'keeper'].indexOf(role) < 0) return [];
  return AT.entriesOf(role, !!csu).slice(0, 3);
}
module.exports = { entsOf };
