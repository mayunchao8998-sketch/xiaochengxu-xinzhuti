## 两审后修订（10-04 审核）
- 旁支名单补「申请修改」（applyRequest）；没有主规则时，回落到本岗动作也先剔除旁支。d719 加出库单待传单用例。
- qTaskIndex 回包：失败组的集合名、认不出的来源名、各来源耗时只给运维；其他岗只留 state=unknown 和 noSourceCount 件数（d708、d719 断言）。
- 原始状态码（reqResults、cust_stock_applies、diff_cases、inbound_holds、reqVerify）统一转成中文状态再下发（RAW_TASK_LABEL）。
- 差异件待办那行误挂的 A2-4 注释挪回 dc0 行。
- 变异：去掉 applyRequest、放开非运维诊断字段、去掉中文映射，三处各自打红 d719 / d708。
- 未改、留用户定：客户行里别岗的 nextAction 动作名照下发（d719 原断言客户看「待批」要见 reviewPlan）；业务经理待认领池不按单位隔开，与 qPlan 详情第 7175 行现口径一致；qTodo 里 actualAlertsOpen、unsealedOpen 读失败整份失败（与差异件行级「—」不同口径）；认不出状态的单只计件数不进组。
