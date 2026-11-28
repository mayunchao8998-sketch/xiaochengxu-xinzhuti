// 2026-10-10 Codex 0003 第二节第 10 项（P118）：「我的最近操作」按岗位能力开放——有本人记录、有能力的岗位出入口，能力为空不出。
// 权限以服务端为准，这里只照抄云函数 api/index.js 里各动作开头的岗位闸（lab/d1320 逐条解析核对，改了任一边会红）：
//   能做出记录的（RECENT_KIND）：确认实发 库管；销售结算、批量销售结算 业务经理；采购结算 物采；批准作废 领导；申请作废 库管／物采／业务经理。运维各项放行。
//   撤销路径：库管撤销确认 库管；撤销销售结算 领导；申请撤销结算、申请恢复作废、撤回申请 库管／物采／业务经理。运维放行。
// 别的岗位（客户等）一项都做不了：不出入口。撤销仍走原来的审批入口，这里不新增任何直接撤销。
const MAKE = { keeperConfirmBill: ['keeper'], settleSale: ['sales'], settleSaleBatch: ['sales'], settleItem: ['purchase'], reviewRequest: ['boss'], applyRequest: ['keeper', 'purchase', 'sales'] };
const APPLY = ['keeper', 'purchase', 'sales'];
const UNDO = { reviewRetake: ['keeper'], unsettleSale: ['boss'], 'applyRequest:unsettle': APPLY, 'applyRequest:unvoid': APPLY, cancelRequest: APPLY };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function entryOk(role) {
  if (role === 'admin') return true;
  return Object.keys(MAKE).some(function (a) { return MAKE[a].indexOf(role) >= 0; });
}
// undo 是服务端每条记录给的撤销路径（qMyRecentOps 回的 undo 字段）；本岗走不了这条原路径就不给按钮
function undoOk(role, undo) {
  if (typeof undo !== 'string' || !own(UNDO, undo)) return false;
  return role === 'admin' || UNDO[undo].indexOf(role) >= 0;
}
const ROLES = ['keeper', 'purchase', 'sales', 'boss', 'admin'].filter(entryOk);
module.exports = { entryOk: entryOk, undoOk: undoOk, ROLES: ROLES };
