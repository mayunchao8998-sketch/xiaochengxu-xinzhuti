// 山晋智能体建议：各岗位页签（名称＝手册 03 §11 原文）与后端 tradeList 的对应（02 §4：tab ∈ inbox/mine/following/closed/watch，type? 过滤）。
// 02 只定了 tab 的含义（mine＝本人待办、following＝等他人、watch＝观察、closed＝已结束、inbox＝站内消息）；
// 物采「条件变化」=watch、客户「订单提醒」=inbox、「我的需求」=following（客户交的需求在等别人处理，审核 10-04 定）。
const TABS = {
  boss: [{ label: '待我决定', tab: 'mine' }, { label: '正在跟进', tab: 'following' }, { label: '观察机会', tab: 'watch' }, { label: '已关闭', tab: 'closed' }],
  sales: [{ label: '待我核实', tab: 'mine' }, { label: '跟进中', tab: 'following' }, { label: '已反馈', tab: 'closed' }],
  purchase: [{ label: '待询价', tab: 'mine' }, { label: '条件变化', tab: 'watch' }, { label: '跟进中', tab: 'following' }],
  keeper: [{ label: '核对数量', tab: 'mine', type: 'STOCK_CHECK' }, { label: '核对资料', tab: 'mine', type: 'MATERIALS_CHECK' }, { label: '处理中', tab: 'following' }],
  guest: [{ label: '需我补信息', tab: 'mine' }, { label: '订单提醒', tab: 'inbox' }, { label: '我的需求', tab: 'following' }],
  admin: [{ label: '待处理', tab: 'mine' }, { label: '跟进中', tab: 'following' }, { label: '已结束', tab: 'closed' }]
};
const EMPTY_TAB = { 待我决定: '暂无待我决定的建议' };
function tabsOf(role) { return TABS[role] || []; }
function emptyText(label) { return EMPTY_TAB[label] || '暂无' + label; }
module.exports = { tabsOf: tabsOf, emptyText: emptyText, TABS: TABS };
