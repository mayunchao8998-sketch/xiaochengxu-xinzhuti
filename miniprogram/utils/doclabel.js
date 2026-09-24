// 单据字段按类型换叫法：**全项目只留这一份**。
// 由来：同一张入库单，登记页叫「供货单位」、详情页叫「供货单位」、点「申请修改」进去却变成「往来单位」——
// 同一个字段三个页面两种叫法，根子是各页各写一份映射、而 request 页干脆写死了出库那套。
// 收敛到这里之后，改一处三页生效（2026-09-18）。
//
// 出库/直发的 party 一律叫「客户名称」：走查 L5（「收货单位 / 项目单位 / 客户 / 项目名称 / 客户名称」
// 五种叫法统一成「客户名称」）和 G16（「直发叫项目单位」要统一）早就判过，这里是把已定的事落地。
// ticketLabel：入库那张纸是**建龙开的发货单**（SFN 开头），出库那张是我方的提货通知单。
// 同一个 ticketNo 字段，两头不是一回事，标签必须分开——登记页写「提货通知单号」、
// 详情页写「提货单号」、改单页写「提货申请单号」，同一张入库单三个页面三种叫法（2026-09-18 规格③B）。
const DOC_LABELS = {
  in:     { text: '入库', party: '供货单位', dateLabel: '到货日期', timeLabel: '卸车时间', ticketLabel: '建龙发货单号' },
  out:    { text: '出库', party: '客户名称', dateLabel: '发货日期', timeLabel: '装车时间', ticketLabel: '提货通知单号' },
  direct: { text: '直发', party: '客户名称', dateLabel: '发货日期', timeLabel: '装车时间', ticketLabel: '提货通知单号' }
};
// 认不出的类型按出库兜底（老单据、脏数据不至于显示成空标签）
function labelsOf(mode) { return DOC_LABELS[mode] || DOC_LABELS.out; }

module.exports = { DOC_LABELS: DOC_LABELS, labelsOf: labelsOf };
