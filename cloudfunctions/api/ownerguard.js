// 问896：有 salesManager 却没有 salesOpenid 的单据／计划不许落库（线上 37 张老出库单就是这样成了无主单）。
// 只判落库那一刻的数据；客户提的计划留空等认领池，不在此拦（调用处传 pool:true 放行）。
'use strict';
const MSG = '业务经理已填但没绑到在职账号，不能保存，请重新选业务经理';
function gap(d, opt) {
  if (!d || (opt && opt.pool)) return false;
  return !!String(d.salesManager || '').trim() && !String(d.salesOpenid || '').trim();
}
module.exports = { gap, MSG };
