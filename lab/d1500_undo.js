// 撤修表：[文件尾, 修后原文, 修前原文]（d1500～d1504 撤修模式用）
module.exports = [
  ['cloudfunctions/api/index.js', "return ownsSales(me, o) || salesSeesInbound(me, o);   // 2026-10-10 G1：入库采购价业务经理可看", "return ownsSales(me, o);"],
  ['cloudfunctions/api/index.js', "return ownsSales(me, o) || salesSeesInbound(me, o); });   // 2026-10-10 G1：入库单（入库采购价）业务经理可看", "return ownsSales(me, o); });"],
  ['cloudfunctions/api/index.js', "const sIn = OU.isFullUnit(me.orgUnit);", "const sIn = false;"],
  ['cloudfunctions/api/index.js', "keep = function (o) { return ownsSales(me, o) || salesSeesInbound(me, o); };", "keep = function (o) { return ownsSales(me, o); };"],
  ['cloudfunctions/export/index.js', "if (salesOwner.inbound && o.mode === 'in') return true;", "if (false) return true;"]
];
