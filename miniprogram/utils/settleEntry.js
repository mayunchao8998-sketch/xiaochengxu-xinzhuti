// 问133：结算页「导入建龙发货表」一行去哪。这一行只给物采和运维看（isPurchase），一律直达导入页。
// 不再按 isKeeper 分去入库工具页：09-28 用户定「结算页不再跳入库工具页」（d269 G-1 守）；运维手工入库走「入库」页签。
function inUrl() {
  return '/pages/import/index';
}
module.exports = { inUrl: inUrl };
