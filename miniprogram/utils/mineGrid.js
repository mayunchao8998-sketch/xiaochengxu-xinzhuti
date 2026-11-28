// Number of cells in the Mine two-column ledger panel. Keep these predicates
// identical to the wx:if conditions in pages/mine/index.wxml.
// 问117：设置类入口收进「AI 与提醒设置」，低频格收进「更多工具」（该格自己算一格）。
function toolCellCount(f) {
  f = f || {};
  const adminRows = f.isBoss && !f.bossOnly ? 2 : 0;
  const visible = [
    !(f.isBoss && !f.bossOnly),
    !!f.canPrice,
    !!(f.canQuote && !f.moreMode),   // 问423：有更多工具的岗位，出库定价收进二级页
    !!f.canSettle,
    !!(f.canSaleBill && f.moreMode !== 'ops'),
    !!(f.canAiTrade || f.isAdmin),
    !!f.bossOnly,
    !!(f.canSfc && !f.bossOnly && f.moreMode !== 'ops'),
    !!(f.canSfc && !f.bossOnly && f.moreMode !== 'ops'),
    !!f.canFund,
    !!f.canCustLimit,
    !!f.showMore
  ].filter(Boolean).length;
  return adminRows + visible;
}

function hasOddCellCount(flags) { return toolCellCount(flags) % 2 === 1; }

module.exports = { toolCellCount, hasOddCellCount };
