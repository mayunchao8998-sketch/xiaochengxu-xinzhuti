# api action 全量矩阵（lab/d1383_action_matrix.js 生成）

来源：docs/清单/api-action.md 的 api 段（310 个，其中前置直判 15）；全部云函数合计 473 个。stub 库逐岗位调用，不连云。
岗位列：拒＝被权限话术拦；过(参数)＝闸门过了、没给参数；过＝直接成功。表列：清单「在哪些表里」。前端文件：miniprogram 下 js 以引号包住该 action 名的文件（字面量命中，不保证是调用）。

| action | 分发 | 领导 | 运维 | 库管 | 物采 | 业务经理 | 客户 | 闻喜库 | 表 | 前端文件 |
|---|---|---|---|---|---|---|---|---|---|---|
| getConfig | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 | REQ_SKIP | 1：pages/climit/index |
| register | 前置/默认 | 过 | 过 | 过 | 过 | 过 | 过 | 过 |  | 2：pages/list/flowview、pages/register/index |
| bindPhone | 前置/默认 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) |  | 1：pages/register/index |
| bindTicket | 前置/默认 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) |  | 1：pages/register/index |
| me | 前置/默认 | 过 | 过 | 过 | 过 | 过 | 过 | 过 | AUD_SKIP | 7：pages/aiask/index、pages/aiask/x088_g2、pages/aiask/x793_keep… |
| qPublicStock | 前置/默认 | 过 | 过 | 过 | 过 | 过 | 过 | 过 |  | 0 |
| logout | 前置/默认 | 过 | 过 | 过 | 过 | 过 | 过 | 过 | AUD_SKIP | 1：utils/user |
| login | 前置/默认 | 过 | 过 | 过 | 过 | 过 | 过 | 过 | AUD_SKIP | 1：utils/user |
| cancelJoin | 前置/默认 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | GUEST_ALLOW | 1：pages/register/index |
| qFieldAlerts | 前置/默认 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qWeeklyReport | 前置/默认 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/report/index |
| qReqResult | 前置/默认 | 过 | 过 | 过 | 过 | 过 | 过 | 过 | GUEST_ALLOW、WENXI_ALLOW、AUD_SKIP、REQ_SKIP | 1：utils/api |
| reqVerifyOpen | 前置/默认 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW、WENXI_ALLOW、REQ_SKIP | 1：utils/api |
| qReqVerify | 前置/默认 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 | REQ_SKIP | 1：pages/reqverify/index |
| reqVerifyDecide | 前置/默认 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | REQ_SKIP | 1：pages/reqverify/index |
| qTaskIndex | 前置/默认 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 1：pages/taskcenter/index |
| qUnitStockBal | 表内 | 过 | 过 | 过 | 拒 | 过 | 拒 | 拒 |  | 0 |
| qUnitStockJobs | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 0 |
| qUnitStockDoc | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| qUnitStockLedger | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qUnitStockFixes | 表内 | 过 | 过 | 过 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qUnitStockDiffs | 表内 | 过 | 过 | 过 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| submitUnitIn | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| submitUnitOut | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| checkUnitIn | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| returnUnitIn | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| confirmUnitIn | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| cancelUnitIn | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| resubmitUnitIn | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| resubmitUnitOut | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| reviewUnitOut | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| cancelUnitOut | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| exportUnitOut | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| confirmUnitOut | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| proposeUnitOpening | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| proposeUnitFix | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| reviewUnitFix | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| reportUnitDiff | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| resolveUnitDiff | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| reviewUnitDiff | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| proposeUnitClose | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| reviewUnitClose | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| proposeUnitRetake | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| reviewUnitRetake | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| confirmUnitQty | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 0 |
| qGuestStock | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 1：pages/customer/logic |
| qExtConsignors | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 0 |
| qExtFeeBills | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 0 |
| qExtFeeBill | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qExtFeePreview | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qExtFeeDue | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 0 |
| qExtBindable | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qExtBound | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qExtMine | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 0 |
| qExtFlows | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 0 |
| qExtBills | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 0 |
| qExtBill | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 0 |
| saveExtConsignor | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| setExtFeeRate | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qExtPlans | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 0 |
| extApprovePlan | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 0 |
| extRejectPlan | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 0 |
| bindExtUser | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| genExtFeeBill | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| issueExtFeeBill | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| markExtFeePaid | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| voidExtFeeBill | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qMonthTrial | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 3：pages/monthtrial/diff、pages/monthtrial/index、pages/stock/index |
| qMyCredit | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 0 |
| qQuoteStock | 表内 | 拒 | 过 | 拒 | 拒 | 过 | 拒 | 拒 |  | 1：pages/profit/index |
| qGuestQuotes | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 2：pages/customer/logic、pages/market/index |
| qMillStock | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 1：pages/millstock/index |
| saveMillStock | 表内 | 拒 | 过(参数) | 拒 | 过(参数) | 拒 | 拒 | 拒 |  | 1：pages/millstock/index |
| setFundLimit | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/climit/index |
| openIntent | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW、REQ_SKIP | 7：pages/add-tool/logic-plan、pages/aiask/index、pages/climit/index… |
| qMyIntents | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW、REQ_SKIP | 1：utils/intentbar |
| seenIntent | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW、REQ_SKIP | 1：utils/intentbar |
| addFundBatch | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/climit/index |
| delFundBatch | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/climit/index |
| qOrders | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 7：pages/add-tool/logic-settle、pages/dayin/index、pages/inventory/index… |
| qPrices | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 8：pages/add-tool/logic-settle、pages/dayin/index、pages/inventory/index… |
| qLeadStrip | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/inventory/index、pages/prices/index |
| qBoot | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 4：pages/inventory/index、pages/stock/index、pages/welcome/index… |
| qLossPending | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/losspending/index、pages/report/index |
| confirmLossSettle | 表内 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/losspending/index |
| qPlanFloor | 表内 | 过 | 过 | 拒 | 拒 | 过 | 拒 | 拒 |  | 0 |
| qPlanPick | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 2：pages/add-tool/logic-plan、pages/plan/index |
| qRemind | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/aiask/index、pages/report/index |
| qOosOff | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/notices/index |
| qOosSignal | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/notices/index |
| qRemindCfg | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 3：pages/aimem/remind、pages/remindcfg/index、pages/remindcfg/interview |
| qAiMem | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 1：pages/aimem/index |
| delAiMem | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/aimem/index |
| custProfile | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 1：pages/aiask/index |
| aiMemOp | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 2：pages/aimem/gate、pages/aimem/index |
| qAiRemindPref | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 1：pages/aimem/remind |
| setAiRemindPref | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 2：pages/aiask/x088_carry、pages/aimem/remind |
| setRemindCfg | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/aimem/remind、pages/remindcfg/index |
| qPriceCheck | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qArList | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 5：pages/arbook/collect/index、pages/arbook/ledger/index、pages/arbook/pay/index… |
| qArStatement | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/arbook/statement/index |
| qArAging | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/arbook/collect/index |
| addArPay | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/arbook/pay/index |
| addArFollow | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/arbook/collect/index |
| adjustAr | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| setArTerm | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qArTerms | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 3：pages/add-tool/logic-plan、pages/plan/index、pages/planimp/index |
| qArOpenItems | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/arbook/pay/index |
| confirmArStatement | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/arbook/statement/index |
| qArReconcile | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qCustBooks | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/custbook/index |
| qCustBook | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/custbook/one |
| qCustBookOf | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 2：pages/custbook/cbook/index、pages/planimp/index |
| setCustLimit | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/custbook/one |
| setCustMgr | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| addCustPay | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/custbook/one |
| qUnitCost | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 4：pages/climit/index、pages/list/index、pages/list-tool/logic… |
| qUnitWeek | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qStock | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 0 |
| qLedger | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 2：pages/list/index、pages/list-tool/logic |
| qFlow | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 3：pages/list/index、pages/list-tool/logic、pages/mine/index |
| qOrderGross | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 2：pages/list/index、pages/list-tool/logic |
| qSettled | 表内 | 过 | 过 | 拒 | 过 | 拒 | 拒 | 拒 |  | 2：pages/add-tool/logic-settle、pages/settle/index |
| qLastIn | 表内 | 过 | 过 | 拒 | 过 | 拒 | 拒 | 拒 |  | 1：pages/prices/index |
| qOrderDoc | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 2：pages/detail/index、pages/request/index |
| qTrace | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/report/index |
| qBatchPnl | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qTodo | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 12：custom-tab-bar/index、pages/add/index、pages/add-tool/logic-settle… |
| qMonthStats | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 0 |
| qBinder | 表内 | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 1：pages/binder/index |
| markBinder | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 1：pages/binder/index |
| unmarkBinder | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 1：pages/binder/index |
| qPendingReq | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/detail/index |
| fixOrderRows | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 | AUD_SKIP | 0 |
| qPageBoot | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 3：pages/add/index、pages/add-tool/logic、pages/mine/index |
| qWenxiTasks | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 过 | WENXI_ALLOW | 1：pages/wxtask/index |
| custStockList | 表内 | 过 | 过 | 过 | 拒 | 拒 | 过 | 拒 | GUEST_ALLOW、REQ_SKIP | 0 |
| submitCustStock | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 过(参数) | 拒 | GUEST_ALLOW | 0 |
| reviewCustStock | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| exportCustStock | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| confirmCustStock | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| cancelCustStock | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 2：pages/detail/index、utils/permtable |
| applyCustChange | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 2：pages/detail/index、utils/permtable |
| requestCustChange | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 2：pages/detail/index、utils/permtable |
| requestCustCancel | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 2：pages/detail/index、utils/permtable |
| requestCustPause | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 2：pages/detail/index、utils/permtable |
| reviewCustChange | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| custStockLedger | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 过 | 拒 | GUEST_ALLOW | 0 |
| qWenxiLocate | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | WENXI_ALLOW | 1：pages/wxtask/index |
| fixBatchUnknown | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：utils/permtable |
| stopNotice | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| exportNoticeV2 | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| markCustException | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| returnForMore | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| reportDiff | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 2：pages/detail/index、utils/permtable |
| openManual | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 1：utils/api |
| qDiffCase | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 0 |
| resolveDiff | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/detail/index |
| repairCustLedger | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/detail/index |
| setWriteOpen | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| handoverUser | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| endRetake | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| acceptGap | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| setAway | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| qHandoverInfo | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| endAway | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| forceRetire | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| retryReassign | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| reassignOne | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| cannotFixSales | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/mine/index、pages/request/index |
| pauseOnSite | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| resumeOnSite | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| pauseRevise | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| pauseCancel | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| qApproveSug | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/aisug/index |
| qTempGrants | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| qPlanRepair | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/plan |
| repairPlanState | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/plan |
| migrateOrgRename | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 | AUD_SKIP | 0 |
| qMergeCustName | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/merge |
| mergeCustName | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/merge |
| qTransferOwner | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/transfer |
| qGoneSales | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/transfer |
| transferSalesOwner | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/transfer |
| qMyRecentOps | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 1：pages/opsfix/recent |
| qPhoneManual | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/phone |
| requirePhoneReverify | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/phone |
| retireUser | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| clearCustException | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| fixCustZone | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| noteCustMismatch | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| qWenxiStock | 表内 | 拒 | 过 | 过 | 拒 | 拒 | 拒 | 过 | WENXI_ALLOW | 1：pages/wxtask/index |
| applyPlanChange | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 2：pages/add-tool/logic-plan、pages/plan/index |
| applyPlanWithdraw | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 3：pages/detail/index、utils/permtable、utils/planActs |
| updateMyPlan | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 2：pages/add-tool/logic-plan、pages/plan/index |
| qPlanCols | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/plancols |
| setPlanCols | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/plancols |
| qPlanDrafts | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 1：utils/plandraft_cloud |
| savePlanDraft | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：utils/plandraft_cloud |
| delPlanDraft | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：utils/plandraft_cloud |
| qUsageWeek | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/usage |
| qInvCheck | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/invcheck |
| qPolicyScan | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/patrol |
| markPolicy | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/patrol |
| qRuleDrafts | 表内 | 过 | 过 | 拒 | 过 | 拒 | 拒 | 拒 |  | 1：pages/remindcfg/draft |
| submitRuleDraft | 表内 | 过(参数) | 过(参数) | 拒 | 过(参数) | 拒 | 拒 | 拒 |  | 1：pages/remindcfg/interview |
| reviewRuleDraft | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/remindcfg/draft |
| qReconAmounts | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/monthtrial/diff |
| qTriDiff | 表内 | 过 | 过 | 拒 | 过 | 拒 | 拒 | 拒 |  | 2：pages/add-tool/logic-settle、pages/settle/index |
| logTriDiff | 表内 | 过(参数) | 过(参数) | 拒 | 过(参数) | 拒 | 拒 | 拒 |  | 2：pages/add-tool/logic-settle、pages/settle/index |
| qOpsHealth | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/opsfix/health |
| resubmitPlan | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 4：pages/add-tool/logic-plan、pages/detail/index、pages/plan/index… |
| cancelMyPlan | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 3：pages/detail/index、utils/permtable、utils/planActs |
| confirmPlan | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 7：pages/add-tool/logic-plan、pages/detail/index、pages/pickup-tool/logic-salesplan… |
| rejectCustomerPlan | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 5：pages/detail/index、pages/pickup-tool/logic-salesplan、pages/salesplan/index… |
| uploadWenxiBill | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 过(参数) | WENXI_ALLOW | 2：pages/wxtask/index、utils/permtable |
| pendingUsers | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 | REQ_SKIP | 2：pages/approve/index、pages/mine/index |
| qReviewedUsers | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| qCompanyStaff | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过 | 拒 | GUEST_ALLOW | 3：custom-tab-bar/index、pages/list-tool/logic-myplan、pages/myplan/index |
| reviewCompanyJoin | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 过(参数) | 拒 | GUEST_ALLOW | 2：pages/list-tool/logic-myplan、pages/myplan/index |
| removeCompanyStaff | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 过(参数) | 拒 | GUEST_ALLOW | 2：pages/list-tool/logic-myplan、pages/myplan/index |
| reviewUser | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| activeUsers | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 | REQ_SKIP | 2：pages/add-tool/sheets/proxysheet/index、pages/approve/index |
| qSalesNames | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 7：pages/add/index、pages/add-tool/logic-plan、pages/add-tool/logic… |
| qPlanSuggest | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 6：pages/add/index、pages/add-tool/logic-plan、pages/add-tool/logic… |
| qOwnerStock | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 0 |
| setUserRole | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| removeUser | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/approve/index、utils/permtable |
| resetPwd | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| retireUsers | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| addOrder | 表内 | 拒 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 3：pages/add/index、pages/add-tool/logic、pages/add-tool/sheets/manualin-sheet/index |
| reviewInboundHold | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/add-tool/sheets/inbound-hold-sheet/index |
| applyRequest | 表内 | 拒 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 4：pages/detail/index、pages/opsfix/recent、pages/request/index… |
| cancelRequest | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW | 4：pages/detail/index、utils/orgask、utils/permtable… |
| applyProfile | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 |  | 1：pages/register/index |
| applyOrgProfile | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 2：pages/register/index、pages/register/orgsheet/index |
| myProfileReq | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 6：pages/add-tool/logic-plan、pages/customer/logic、pages/mine/index… |
| applyRetake | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 过(参数) | WENXI_ALLOW | 1：pages/wxtask/index |
| cancelRetake | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | WENXI_ALLOW | 1：pages/wxtask/index |
| reviewRetake | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 3：pages/pickup-tool/logic、pages/planexport/index、utils/permtable |
| qEditedSince | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 0 |
| ackActualAlert | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/detail/index |
| resealOrder | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/detail/index、utils/permtable |
| listRequests | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 3：pages/approve/index、pages/mine/index、pages/planapprove/logic |
| reviewRequest | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 6：pages/approve/reqActs、pages/detail/index、pages/detail/reqActs… |
| verifyOrder | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 1：utils/permtable |
| waiveWb | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 4：pages/detail/index、pages/pickup-tool/logic、pages/planexport/index… |
| unwaiveWb | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/detail/index |
| sealTodo | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 3：pages/detail/index、pages/mine/index、utils/permtable |
| unsealTodo | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/detail/index |
| qSealable | 表内 | 过 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/mine/index |
| savePrices | 表内 | 拒 | 过(参数) | 拒 | 过(参数) | 拒 | 拒 | 拒 |  | 2：pages/import/index、pages/prices/index |
| settleItem | 表内 | 拒 | 过(参数) | 拒 | 过(参数) | 拒 | 拒 | 拒 |  | 1：pages/inventory/index |
| deletePrices | 表内 | 拒 | 过(参数) | 拒 | 过(参数) | 拒 | 拒 | 拒 |  | 1：pages/prices/index |
| unsettleOrder | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| submitPlan | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 6：pages/add-tool/logic-plan、pages/aiask/index、pages/outimport/index… |
| myPlans | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 4：pages/add-tool/logic-plan、pages/list-tool/logic-myplan、pages/myplan/index… |
| qPlanCheck | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 2：pages/add-tool/lazy-plan、pages/detail/index |
| qPlanDoc | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 1：pages/detail/index |
| resolveBiz | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 6：pages/approve/index、pages/detail/index、pages/notices/index… |
| qSearch | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 1：pages/search/index |
| qNotices | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 1：pages/notices/index |
| qNoticeCount | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 2：pages/notices/index、utils/notice |
| markNoticeRead | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 2：pages/notices/index、utils/notice |
| qSettleDoc | 表内 | 过(参数) | 过(参数) | 过(参数) | 拒 | 过(参数) | 拒 | 拒 |  | 1：pages/detail/index |
| qCustStockDoc | 表内 | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | GUEST_ALLOW | 1：pages/detail/index |
| qReconExceptions | 表内 | 过 | 过 | 过 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/import/index |
| qCustHeld | 表内 | 过 | 过 | 过 | 过 | 过 | 拒 | 拒 |  | 1：pages/inventory/index |
| qVehicle | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 1：pages/vehicle/index |
| qTruckHint | 表内 | 过 | 过 | 过 | 过 | 过 | 过 | 拒 | GUEST_ALLOW | 2：pages/add-tool/lazy-plan、utils/truckhint |
| resolveReconException | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 1：pages/import/index |
| setCompany | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/customer/logic |
| qPlans | 表内 | 过 | 过 | 过 | 拒 | 过 | 拒 | 拒 |  | 11：pages/add/index、pages/add-tool/logic-plan、pages/add-tool/logic… |
| reviewPlan | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 5：pages/detail/index、pages/planapprove/logic、utils/aipleader… |
| issuePickup | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 3：pages/detail/index、utils/permtable、utils/planActs |
| keeperConfirmBill | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 5：pages/detail/index、pages/opsfix/recent、pages/pickup-tool/logic… |
| markPlanExported | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 3：pages/pickup-tool/logic、pages/planexport/index、utils/permtable |
| savePlanTrucks | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 过(参数) | 拒 | 拒 |  | 2：pages/pickup-tool/logic、pages/planexport/index |
| fillLockTrucks | 表内 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 4：pages/add-tool/logic-plan、pages/pickup-tool/logic、pages/plan/index… |
| fillPlanPrice | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 过(参数) | 拒 | GUEST_ALLOW | 3：pages/detail/index、utils/permtable、utils/planActs |
| confirmPlanPrice | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 4：pages/detail/index、pages/planapprove/logic、utils/permtable… |
| markSaleInvoice | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 2：pages/list/index、pages/list-tool/logic |
| qSaleUninvoiced | 表内 | 过 | 过 | 拒 | 拒 | 过 | 拒 | 拒 |  | 2：pages/add-tool/sheets/saleinvoice-sheet/index、pages/saleinvoice/index |
| markSaleInvoiceBatch | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 2：pages/add-tool/sheets/saleinvoice-sheet/index、pages/saleinvoice/index |
| qInvDraft | 表内 | 拒 | 过 | 拒 | 拒 | 过 | 拒 | 拒 |  | 1：pages/saleinvoice/draft/index |
| submitInvApply | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 1：pages/saleinvoice/draft/index |
| qPlanDigest | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 1：pages/detail/digest/index |
| qCustFollow | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 1：pages/f088g/cust/index |
| qPlanTalk | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 1：pages/f088g/talk/index |
| qContractCheck | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 1：pages/f088g/contract/index |
| qSaleInvoiceDone | 表内 | 过 | 过 | 拒 | 拒 | 过 | 拒 | 拒 |  | 1：pages/saleinvoice/index |
| uploadWarehouseBill | 表内 | 拒 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 |  | 3：pages/detail/index、pages/pickup-tool/logic、pages/planexport/index |
| carMedia | 表内 | 拒 | 过(参数) | 过(参数) | 过(参数) | 过(参数) | 拒 | 拒 | REQ_SKIP | 1：pages/detail/index |
| issueSaleBill | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 4：pages/detail/index、pages/pickup-tool/logic、pages/planexport/index… |
| settleSale | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 1：pages/detail/index |
| settleSaleBatch | 表内 | 拒 | 过(参数) | 拒 | 拒 | 过(参数) | 拒 | 拒 |  | 0 |
| qSaleUnsettled | 表内 | 过 | 过 | 拒 | 拒 | 过 | 拒 | 拒 |  | 2：pages/add-tool/logic-settle、pages/settle/index |
| unsettleSale | 表内 | 过(参数) | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/detail/index |
| relinkPlan | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 | AUD_SKIP | 1：pages/mine/index |
| clearGuestOrgUnit | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| fixJH003 | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 | AUD_SKIP | 1：pages/mine/index |
| auditDupCode | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 | AUD_SKIP | 1：pages/mine/index |
| withdrawCustApply | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW、REQ_SKIP | 1：utils/permtable |
| resumeCustApply | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | GUEST_ALLOW、REQ_SKIP | 1：utils/permtable |
| reqVerifyWithdraw | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | REQ_SKIP | 1：utils/permtable |
| auditMissDone | 表内 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | 拒 | REQ_SKIP | 1：pages/reqverify/index |
| sweepNow | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 0 |
| qAuditMiss | 表内 | 拒 | 过 | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/reqverify/index |
| adminBindUser | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |
| adminUnbindUser | 表内 | 拒 | 过(参数) | 拒 | 拒 | 拒 | 拒 | 拒 |  | 1：pages/approve/index |

前端没有字面量命中的 action（80 个，可能由云端定时、AI 工具、别的云函数调，或已无调用方）：qPublicStock、qFieldAlerts、qUnitStockBal、qUnitStockJobs、qUnitStockDoc、qUnitStockLedger、qUnitStockFixes、qUnitStockDiffs、submitUnitIn、submitUnitOut、checkUnitIn、returnUnitIn、confirmUnitIn、cancelUnitIn、resubmitUnitIn、resubmitUnitOut、reviewUnitOut、cancelUnitOut、exportUnitOut、confirmUnitOut、proposeUnitOpening、proposeUnitFix、reviewUnitFix、reportUnitDiff、resolveUnitDiff、reviewUnitDiff、proposeUnitClose、reviewUnitClose、proposeUnitRetake、reviewUnitRetake、confirmUnitQty、qExtConsignors、qExtFeeBills、qExtFeeBill、qExtFeePreview、qExtFeeDue、qExtBindable、qExtBound、qExtMine、qExtFlows、qExtBills、qExtBill、saveExtConsignor、setExtFeeRate、qExtPlans、extApprovePlan、extRejectPlan、bindExtUser、genExtFeeBill、issueExtFeeBill、markExtFeePaid、voidExtFeeBill、qMyCredit、qPlanFloor、qPriceCheck、adjustAr、setArTerm、qArReconcile、setCustMgr、qUnitWeek、qStock、qBatchPnl、qMonthStats、fixOrderRows、custStockList、submitCustStock、custStockLedger、qDiffCase、setWriteOpen、endAway、retryReassign、migrateOrgRename、retireUser、qOwnerStock、retireUsers、qEditedSince、unsettleOrder、settleSaleBatch、clearGuestOrgUnit、sweepNow

没做的列：幂等、失败语义、审计、写集合（需逐 action 读源码人工判，本矩阵不含）。
