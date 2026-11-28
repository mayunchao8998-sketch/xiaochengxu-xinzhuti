# 云函数 action 清单

> 生成：`python3 tools/gen_lists.py`（禁止手改）；HEAD 57a8dddd6（工作区 miniprogram/cloudfunctions 有未提交改动）。按各云函数入口的分发机械列出：表内＝api `case`、settle `event.action/_act ===`、ai `ALLOW` 表、export `type ===`；前置/默认＝api switch 前的 `if (action === …)` 直判、`event.action || …` / `event.type || …` 默认分支、switch default、Timer 定时分支。处理函数取同行 await 的第一个调用。

合计 473 个 = 表内 456 + 前置/默认 17（另列 switch default、Timer 定时分支各自一行，不计数；api 里重名 case：无）。

## ai（89 个：表内 89 + 前置/默认 0）

默认分支：定时分支 → （Timer）（cloudfunctions/ai/index.js:3427）。

| action | 分发 | 段 | 行 | 处理 | 在哪些表里 | 备注 |
|---|---|---|---|---|---|---|
| aiConfig | ALLOW | 表内 | cloudfunctions/ai/index.js:77 | HANDLERS.aiConfig　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| ping | ALLOW | 表内 | cloudfunctions/ai/index.js:78 | HANDLERS.ping　角色 [admin] | ALLOW、HANDLERS |  |
| aiJobGet | ALLOW | 表内 | cloudfunctions/ai/index.js:79 | HANDLERS.aiJobGet　角色 [boss,admin] | ALLOW、HANDLERS |  |
| aiJobRestart | ALLOW | 表内 | cloudfunctions/ai/index.js:80 | HANDLERS.aiJobRestart　角色 [boss,admin] | ALLOW、HANDLERS |  |
| setAiConfig | ALLOW | 表内 | cloudfunctions/ai/index.js:81 | HANDLERS.setAiConfig　角色 [admin] | ALLOW、HANDLERS |  |
| toolCfgOp | ALLOW | 表内 | cloudfunctions/ai/index.js:82 | HANDLERS.toolCfgOp　角色 [admin] | ALLOW |  |
| toolCfgStatus | ALLOW | 表内 | cloudfunctions/ai/index.js:83 | HANDLERS.toolCfgStatus　角色 [boss,admin] | ALLOW |  |
| runDaily | ALLOW | 表内 | cloudfunctions/ai/index.js:84 | HANDLERS.runDaily　角色 [admin] | ALLOW、HANDLERS |  |
| aiStats | ALLOW | 表内 | cloudfunctions/ai/index.js:85 | HANDLERS.aiStats　角色 [boss,admin] | ALLOW、HANDLERS |  |
| aiErrByEid | ALLOW | 表内 | cloudfunctions/ai/index.js:86 | HANDLERS.aiErrByEid　角色 [boss,admin] | ALLOW、HANDLERS |  |
| qcRehearse | ALLOW | 表内 | cloudfunctions/ai/index.js:87 | HANDLERS.qcRehearse　角色 [admin] | ALLOW |  |
| qcTriage | ALLOW | 表内 | cloudfunctions/ai/index.js:88 | HANDLERS.qcTriage　角色 [admin] | ALLOW |  |
| qcTriageRun | ALLOW | 表内 | cloudfunctions/ai/index.js:89 | HANDLERS.qcTriageRun　角色 [admin] | ALLOW |  |
| qcObs | ALLOW | 表内 | cloudfunctions/ai/index.js:90 | HANDLERS.qcObs　角色 [admin] | ALLOW |  |
| qcAdopt | ALLOW | 表内 | cloudfunctions/ai/index.js:91 | HANDLERS.qcAdopt　角色 [admin] | ALLOW |  |
| qcPending | ALLOW | 表内 | cloudfunctions/ai/index.js:92 | HANDLERS.qcPending　角色 [admin] | ALLOW |  |
| qcGap | ALLOW | 表内 | cloudfunctions/ai/index.js:93 | HANDLERS.qcGap　角色 [admin] | ALLOW |  |
| adoptMark | ALLOW | 表内 | cloudfunctions/ai/index.js:94 | HANDLERS.adoptMark　角色 INTERNAL | ALLOW |  |
| aiRunStatus | ALLOW | 表内 | cloudfunctions/ai/index.js:95 | HANDLERS.aiRunStatus　角色 [boss,admin] | ALLOW、HANDLERS |  |
| aiAudit | ALLOW | 表内 | cloudfunctions/ai/index.js:96 | HANDLERS.aiAudit　角色 [boss,admin] | ALLOW、HANDLERS |  |
| plateCheck | ALLOW | 表内 | cloudfunctions/ai/index.js:101 | HANDLERS.plateCheck　角色 [wenxi,keeper,admin] | ALLOW、HANDLERS | 对 wenxi 放行：后台车牌核对，不是 AI 助手入口 |
| qChecks | ALLOW | 表内 | cloudfunctions/ai/index.js:102 | HANDLERS.qChecks　角色 [keeper,admin,boss,sales,wenxi] | ALLOW、HANDLERS | 对 wenxi 放行：后台车牌核对，不是 AI 助手入口 |
| upTicket | ALLOW | 表内 | cloudfunctions/ai/index.js:104 | HANDLERS.upTicket　角色 INTERNAL | ALLOW、HANDLERS |  |
| readFile | ALLOW | 表内 | cloudfunctions/ai/index.js:105 | HANDLERS.readFile　角色 INTERNAL | ALLOW、HANDLERS |  |
| docShadow | ALLOW | 表内 | cloudfunctions/ai/index.js:106 | HANDLERS.docShadow　角色 [purchase,sales,keeper,admin] | ALLOW、HANDLERS |  |
| qDoc | ALLOW | 表内 | cloudfunctions/ai/index.js:107 | HANDLERS.qDoc　角色 [purchase,sales,keeper,admin] | ALLOW、HANDLERS |  |
| docConfirm | ALLOW | 表内 | cloudfunctions/ai/index.js:108 | HANDLERS.docConfirm　角色 [purchase,sales,keeper,admin] | ALLOW、HANDLERS |  |
| sheetKind | ALLOW | 表内 | cloudfunctions/ai/index.js:110 | HANDLERS.sheetKind　角色 [purchase,sales,keeper,admin] | ALLOW、HANDLERS |  |
| specNorm | ALLOW | 表内 | cloudfunctions/ai/index.js:111 | HANDLERS.specNorm　角色 [sales,keeper,purchase,admin] | ALLOW、HANDLERS |  |
| approveRisk | ALLOW | 表内 | cloudfunctions/ai/index.js:113 | HANDLERS.approveRisk　角色 [sales,boss,admin] | ALLOW、HANDLERS |  |
| qRisk | ALLOW | 表内 | cloudfunctions/ai/index.js:114 | HANDLERS.qRisk　角色 [boss,admin] | ALLOW、HANDLERS |  |
| qDaily | ALLOW | 表内 | cloudfunctions/ai/index.js:116 | HANDLERS.qDaily　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| assistant | ALLOW | 表内 | cloudfunctions/ai/index.js:118 | HANDLERS.assistant　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| quickList | ALLOW | 表内 | cloudfunctions/ai/index.js:119 | HANDLERS.quickList　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| qLossRisk | ALLOW | 表内 | cloudfunctions/ai/index.js:120 | HANDLERS.qLossRisk　角色 [boss,admin] | ALLOW、HANDLERS |  |
| qRemind | ALLOW | 表内 | cloudfunctions/ai/index.js:121 | HANDLERS.qRemind　角色 [boss,admin,purchase,sales] | ALLOW、HANDLERS |  |
| qMoneyHint | ALLOW | 表内 | cloudfunctions/ai/index.js:122 | HANDLERS.qMoneyHint　角色 [boss,admin] | ALLOW、HANDLERS |  |
| qOprReportAI | ALLOW | 表内 | cloudfunctions/ai/index.js:123 | HANDLERS.qOprReportAI　角色 [boss,admin] | ALLOW、HANDLERS |  |
| qReportInsight | ALLOW | 表内 | cloudfunctions/ai/index.js:124 | HANDLERS.qReportInsight　角色 [boss,admin] | ALLOW、HANDLERS |  |
| qLedgerDraft | ALLOW | 表内 | cloudfunctions/ai/index.js:125 | HANDLERS.qLedgerDraft　角色 [boss,admin] | ALLOW、HANDLERS |  |
| qRemindTrend | ALLOW | 表内 | cloudfunctions/ai/index.js:126 | HANDLERS.qRemindTrend　角色 [boss,admin] | ALLOW、HANDLERS |  |
| qMine | ALLOW | 表内 | cloudfunctions/ai/index.js:127 | HANDLERS.qMine　角色 [boss,admin,sales,keeper,purchase] | ALLOW、HANDLERS |  |
| qFailList | ALLOW | 表内 | cloudfunctions/ai/index.js:128 | HANDLERS.qFailList　角色 [boss,admin] | ALLOW、HANDLERS |  |
| planBatch | ALLOW | 表内 | cloudfunctions/ai/index.js:129 | HANDLERS.planBatch　角色 [sales,admin] | ALLOW、HANDLERS |  |
| planReadback | ALLOW | 表内 | cloudfunctions/ai/index.js:130 | HANDLERS.planReadback　角色 [guest,sales,admin] | ALLOW、HANDLERS |  |
| marketRefList | ALLOW | 表内 | cloudfunctions/ai/index.js:131 | HANDLERS.marketRefList　角色 [boss,admin,purchase,sales] | ALLOW、HANDLERS |  |
| marketShot | ALLOW | 表内 | cloudfunctions/ai/index.js:132 | HANDLERS.marketShot　角色 [boss,admin,purchase,sales] | ALLOW、HANDLERS |  |
| marketRefAdopt | ALLOW | 表内 | cloudfunctions/ai/index.js:133 | HANDLERS.marketRefAdopt　角色 [boss,admin,purchase,sales] | ALLOW、HANDLERS |  |
| expertList | ALLOW | 表内 | cloudfunctions/ai/index.js:134 | HANDLERS.expertList　角色 [boss,admin,purchase,sales] | ALLOW、HANDLERS |  |
| expertAdminList | ALLOW | 表内 | cloudfunctions/ai/index.js:135 | HANDLERS.expertAdminList　角色 [admin] | ALLOW、HANDLERS |  |
| expertOff | ALLOW | 表内 | cloudfunctions/ai/index.js:136 | HANDLERS.expertOff　角色 [admin] | ALLOW、HANDLERS |  |
| planCredit | ALLOW | 表内 | cloudfunctions/ai/index.js:137 | HANDLERS.planCredit　角色 [boss,admin] | ALLOW、HANDLERS |  |
| sellRecalc | ALLOW | 表内 | cloudfunctions/ai/index.js:138 | HANDLERS.sellRecalc　角色 [boss,admin] | ALLOW、HANDLERS |  |
| qPriority | ALLOW | 表内 | cloudfunctions/ai/index.js:139 | HANDLERS.qPriority　角色 [boss,admin,purchase] | ALLOW、HANDLERS |  |
| exportDo | ALLOW | 表内 | cloudfunctions/ai/index.js:141 | HANDLERS.exportDo　角色 INTERNAL | ALLOW、HANDLERS |  |
| exportTable | ALLOW | 表内 | cloudfunctions/ai/index.js:142 | HANDLERS.exportTable　角色 INTERNAL | ALLOW、HANDLERS |  |
| exportBrief | ALLOW | 表内 | cloudfunctions/ai/index.js:143 | HANDLERS.exportBrief　角色 [boss,admin,sales] | ALLOW、HANDLERS |  |
| exportBiz | ALLOW | 表内 | cloudfunctions/ai/index.js:144 | HANDLERS.exportBiz　角色 [boss,admin,sales] | ALLOW、HANDLERS |  |
| refList | ALLOW | 表内 | cloudfunctions/ai/index.js:145 | HANDLERS.refList　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| exportBudget | ALLOW | 表内 | cloudfunctions/ai/index.js:146 | HANDLERS.exportBudget　角色 INTERNAL | ALLOW、HANDLERS |  |
| histList | ALLOW | 表内 | cloudfunctions/ai/index.js:147 | HANDLERS.histList　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| histGet | ALLOW | 表内 | cloudfunctions/ai/index.js:148 | HANDLERS.histGet　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| histDel | ALLOW | 表内 | cloudfunctions/ai/index.js:149 | HANDLERS.histDel　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| histArch | ALLOW | 表内 | cloudfunctions/ai/index.js:150 | HANDLERS.histArch　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| memAdd | ALLOW | 表内 | cloudfunctions/ai/index.js:151 | HANDLERS.memAdd　角色 INTERNAL | ALLOW、HANDLERS |  |
| memEdit | ALLOW | 表内 | cloudfunctions/ai/index.js:152 | HANDLERS.memEdit　角色 INTERNAL | ALLOW、HANDLERS |  |
| histCust | ALLOW | 表内 | cloudfunctions/ai/index.js:153 | HANDLERS.histCust　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| histMark | ALLOW | 表内 | cloudfunctions/ai/index.js:154 | HANDLERS.histMark　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| aiAct | ALLOW | 表内 | cloudfunctions/ai/index.js:155 | HANDLERS.aiAct　角色 INTERNAL | ALLOW、HANDLERS |  |
| markBad | ALLOW | 表内 | cloudfunctions/ai/index.js:156 | HANDLERS.markBad　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| sumReport | ALLOW | 表内 | cloudfunctions/ai/index.js:158 | HANDLERS.sumReport　角色 [boss,admin,sales] | ALLOW、HANDLERS |  |
| aiProg | ALLOW | 表内 | cloudfunctions/ai/index.js:159 | HANDLERS.aiProg　角色 INTERNAL.concat([guest]) | ALLOW、HANDLERS |  |
| examStatus | ALLOW | 表内 | cloudfunctions/ai/index.js:160 | HANDLERS.examStatus　角色 [admin] | ALLOW、HANDLERS |  |
| examStart | ALLOW | 表内 | cloudfunctions/ai/index.js:161 | HANDLERS.examStart　角色 [admin] | ALLOW、HANDLERS |  |
| examStep | ALLOW | 表内 | cloudfunctions/ai/index.js:162 | HANDLERS.examStep　角色 [admin] | ALLOW、HANDLERS |  |
| examWrong | ALLOW | 表内 | cloudfunctions/ai/index.js:163 | HANDLERS.examWrong　角色 [admin] | ALLOW、HANDLERS |  |
| examItem | ALLOW | 表内 | cloudfunctions/ai/index.js:164 | HANDLERS.examItem　角色 [admin] | ALLOW、HANDLERS |  |
| histOpen | ALLOW | 表内 | cloudfunctions/ai/index.js:166 | HANDLERS.histOpen　角色 INTERNAL | ALLOW、HANDLERS |  |
| histBranch | ALLOW | 表内 | cloudfunctions/ai/index.js:167 | HANDLERS.histBranch　角色 INTERNAL | ALLOW、HANDLERS |  |
| histPick | ALLOW | 表内 | cloudfunctions/ai/index.js:168 | HANDLERS.histPick　角色 INTERNAL | ALLOW、HANDLERS |  |
| histRewind | ALLOW | 表内 | cloudfunctions/ai/index.js:169 | HANDLERS.histRewind　角色 INTERNAL | ALLOW、HANDLERS |  |
| histPack | ALLOW | 表内 | cloudfunctions/ai/index.js:170 | HANDLERS.histPack　角色 INTERNAL | ALLOW、HANDLERS |  |
| histFork | ALLOW | 表内 | cloudfunctions/ai/index.js:171 | HANDLERS.histFork　角色 INTERNAL | ALLOW、HANDLERS |  |
| histExport | ALLOW | 表内 | cloudfunctions/ai/index.js:172 | HANDLERS.histExport　角色 [boss,admin,sales] | ALLOW、HANDLERS |  |
| histShareCands | ALLOW | 表内 | cloudfunctions/ai/index.js:173 | HANDLERS.histShareCands　角色 [boss,sales,admin] | ALLOW、HANDLERS |  |
| histShare | ALLOW | 表内 | cloudfunctions/ai/index.js:174 | HANDLERS.histShare　角色 [boss,sales,admin] | ALLOW、HANDLERS |  |
| histShared | ALLOW | 表内 | cloudfunctions/ai/index.js:175 | HANDLERS.histShared　角色 [boss,sales,admin] | ALLOW、HANDLERS |  |
| histSharedGet | ALLOW | 表内 | cloudfunctions/ai/index.js:176 | HANDLERS.histSharedGet　角色 [boss,sales,admin] | ALLOW、HANDLERS |  |
| histSharedFork | ALLOW | 表内 | cloudfunctions/ai/index.js:177 | HANDLERS.histSharedFork　角色 [boss,sales,admin] | ALLOW、HANDLERS |  |
| （Timer） | 定时分支 | 前置/默认 | cloudfunctions/ai/index.js:3427 | （块内） |  | 无 OPENID 才进 |

## aitrade（24 个：表内 24 + 前置/默认 0）

默认分支：无。

| action | 分发 | 段 | 行 | 处理 | 在哪些表里 | 备注 |
|---|---|---|---|---|---|---|
| tradeConfig | ALLOW | 表内 | cloudfunctions/aitrade/index.js:25 | HANDLERS.tradeConfig　角色 ALL | ALLOW、HANDLERS |  |
| tradeList | ALLOW | 表内 | cloudfunctions/aitrade/index.js:26 | HANDLERS.tradeList　角色 ALL | ALLOW、HANDLERS |  |
| tradeDetail | ALLOW | 表内 | cloudfunctions/aitrade/index.js:27 | HANDLERS.tradeDetail　角色 ALL | ALLOW、HANDLERS |  |
| tradeRequestStatus | ALLOW | 表内 | cloudfunctions/aitrade/index.js:28 | HANDLERS.tradeRequestStatus　角色 ALL | ALLOW、HANDLERS |  |
| tradeResults | ALLOW | 表内 | cloudfunctions/aitrade/index.js:29 | HANDLERS.tradeResults　角色 ALL | ALLOW、HANDLERS |  |
| tradeMarkRead | ALLOW | 表内 | cloudfunctions/aitrade/index.js:30 | HANDLERS.tradeMarkRead　角色 ALL | ALLOW、HANDLERS |  |
| tradeFeedback | ALLOW | 表内 | cloudfunctions/aitrade/index.js:31 | HANDLERS.tradeFeedback　角色 ALL | ALLOW、HANDLERS |  |
| tradeDecide | ALLOW | 表内 | cloudfunctions/aitrade/index.js:32 | HANDLERS.tradeDecide　角色 [boss,admin] | ALLOW、HANDLERS |  |
| tradeAssign | ALLOW | 表内 | cloudfunctions/aitrade/index.js:33 | HANDLERS.tradeAssign　角色 [boss,admin] | ALLOW、HANDLERS |  |
| tradeLinkBusiness | ALLOW | 表内 | cloudfunctions/aitrade/index.js:34 | HANDLERS.tradeLinkBusiness　角色 [sales,guest,admin] | ALLOW、HANDLERS |  |
| tradeSaveDemand | ALLOW | 表内 | cloudfunctions/aitrade/index.js:35 | HANDLERS.tradeSaveDemand　角色 [sales,guest,admin] | ALLOW、HANDLERS |  |
| tradeSaveQuote | ALLOW | 表内 | cloudfunctions/aitrade/index.js:36 | HANDLERS.tradeSaveQuote　角色 [purchase,admin] | ALLOW、HANDLERS |  |
| tradeSavePreference | ALLOW | 表内 | cloudfunctions/aitrade/index.js:37 | HANDLERS.tradeSavePreference　角色 ALL | ALLOW、HANDLERS |  |
| tradeWatchList | ALLOW | 表内 | cloudfunctions/aitrade/index.js:38 | HANDLERS.tradeWatchList　角色 [boss,keeper,purchase,admin] | ALLOW、HANDLERS |  |
| tradeWatchSave | ALLOW | 表内 | cloudfunctions/aitrade/index.js:39 | HANDLERS.tradeWatchSave　角色 [boss,keeper,purchase,admin] | ALLOW、HANDLERS |  |
| tradeWatchRenew | ALLOW | 表内 | cloudfunctions/aitrade/index.js:40 | HANDLERS.tradeWatchRenew　角色 [boss,keeper,purchase,admin] | ALLOW、HANDLERS |  |
| tradeWatchRead | ALLOW | 表内 | cloudfunctions/aitrade/index.js:41 | HANDLERS.tradeWatchRead　角色 [boss,keeper,purchase,admin] | ALLOW、HANDLERS |  |
| tradeSaveConfig | ALLOW | 表内 | cloudfunctions/aitrade/index.js:42 | HANDLERS.tradeSaveConfig　角色 [admin] | ALLOW、HANDLERS |  |
| tradeRunScan | ALLOW | 表内 | cloudfunctions/aitrade/index.js:43 | HANDLERS.tradeRunScan　角色 [admin] | ALLOW、HANDLERS |  |
| tradeOutcomeBook | ALLOW | 表内 | cloudfunctions/aitrade/index.js:44 | HANDLERS.tradeOutcomeBook　角色 [boss,admin] | ALLOW、HANDLERS |  |
| tradeOutcomeDetail | ALLOW | 表内 | cloudfunctions/aitrade/index.js:45 | HANDLERS.tradeOutcomeDetail　角色 [boss,admin] | ALLOW、HANDLERS |  |
| tradeVerifyOpen | ALLOW | 表内 | cloudfunctions/aitrade/index.js:46 | HANDLERS.tradeVerifyOpen　角色 [boss,admin] | ALLOW、HANDLERS |  |
| tradeReqVerifyOpen | ALLOW | 表内 | cloudfunctions/aitrade/index.js:47 | HANDLERS.tradeReqVerifyOpen　角色 ALL | ALLOW、HANDLERS |  |
| tradeAsk | ALLOW | 表内 | cloudfunctions/aitrade/index.js:48 | HANDLERS.tradeAsk　角色 [boss,sales,purchase,keeper,guest,admin] | ALLOW、HANDLERS |  |

## api（310 个：表内 295 + 前置/默认 15）

默认分支：定时分支 → （Timer）（cloudfunctions/api/index.js:21961）；switch default → （default）（cloudfunctions/api/index.js:22486）。

| action | 分发 | 段 | 行 | 处理 | 在哪些表里 | 备注 |
|---|---|---|---|---|---|---|
| （Timer） | 定时分支 | 前置/默认 | cloudfunctions/api/index.js:21961 | （块内） |  | 无 OPENID 才进 |
| getConfig | event.action | 表内 | cloudfunctions/api/index.js:21997 | （块内） | REQ_SKIP |  |
| register | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22011 | actRegister |  | 无身份闸（在 if (!me) 之前） |
| bindPhone | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22012 | actBindPhone |  | 无身份闸（在 if (!me) 之前） |
| bindTicket | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22013 | actBindTicket |  | 无身份闸（在 if (!me) 之前） |
| me | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22023 | （块内） | AUD_SKIP | 无身份闸（在 if (!me) 之前）；未注册返回 publicUser(null) |
| qPublicStock | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22025 | actPublicStock |  | 无身份闸（在 if (!me) 之前） |
| logout | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22036 | （块内） | AUD_SKIP |  |
| login | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22044 | （块内） | AUD_SKIP |  |
| cancelJoin | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22075 | actCancelJoin | GUEST_ALLOW |  |
| qFieldAlerts | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22086 | （块内） |  |  |
| qWeeklyReport | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22091 | （块内） |  |  |
| qReqResult | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22183 | actQReqResult | GUEST_ALLOW、WENXI_ALLOW、AUD_SKIP、REQ_SKIP |  |
| reqVerifyOpen | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22184 | actReqVerifyOpen | GUEST_ALLOW、WENXI_ALLOW、REQ_SKIP |  |
| qReqVerify | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22185 | actQReqVerify | REQ_SKIP | ⚠ actQReqVerify 开头核不到仅 admin |
| reqVerifyDecide | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22186 | actReqVerifyDecide | REQ_SKIP | 仅 admin（actReqVerifyDecide 开头判） |
| qTaskIndex | switch 前直判 | 前置/默认 | cloudfunctions/api/index.js:22187 | actQTaskIndex | GUEST_ALLOW |  |
| qUnitStockBal | case | 表内 | cloudfunctions/api/index.js:22208 | （下一行起） |  |  |
| qUnitStockJobs | case | 表内 | cloudfunctions/api/index.js:22208 | （下一行起） |  |  |
| qUnitStockDoc | case | 表内 | cloudfunctions/api/index.js:22208 | （下一行起） |  |  |
| qUnitStockLedger | case | 表内 | cloudfunctions/api/index.js:22208 | （下一行起） |  |  |
| qUnitStockFixes | case | 表内 | cloudfunctions/api/index.js:22208 | （下一行起） |  |  |
| qUnitStockDiffs | case | 表内 | cloudfunctions/api/index.js:22208 | （下一行起） |  |  |
| submitUnitIn | case | 表内 | cloudfunctions/api/index.js:22209 | （下一行起） |  |  |
| submitUnitOut | case | 表内 | cloudfunctions/api/index.js:22209 | （下一行起） |  |  |
| checkUnitIn | case | 表内 | cloudfunctions/api/index.js:22209 | （下一行起） |  |  |
| returnUnitIn | case | 表内 | cloudfunctions/api/index.js:22209 | （下一行起） |  |  |
| confirmUnitIn | case | 表内 | cloudfunctions/api/index.js:22209 | （下一行起） |  |  |
| cancelUnitIn | case | 表内 | cloudfunctions/api/index.js:22209 | （下一行起） |  |  |
| resubmitUnitIn | case | 表内 | cloudfunctions/api/index.js:22209 | （下一行起） |  |  |
| resubmitUnitOut | case | 表内 | cloudfunctions/api/index.js:22210 | （下一行起） |  |  |
| reviewUnitOut | case | 表内 | cloudfunctions/api/index.js:22210 | （下一行起） |  |  |
| cancelUnitOut | case | 表内 | cloudfunctions/api/index.js:22210 | （下一行起） |  |  |
| exportUnitOut | case | 表内 | cloudfunctions/api/index.js:22210 | （下一行起） |  |  |
| confirmUnitOut | case | 表内 | cloudfunctions/api/index.js:22210 | （下一行起） |  |  |
| proposeUnitOpening | case | 表内 | cloudfunctions/api/index.js:22210 | （下一行起） |  |  |
| proposeUnitFix | case | 表内 | cloudfunctions/api/index.js:22210 | （下一行起） |  |  |
| reviewUnitFix | case | 表内 | cloudfunctions/api/index.js:22211 | （下一行起） |  |  |
| reportUnitDiff | case | 表内 | cloudfunctions/api/index.js:22211 | （下一行起） |  |  |
| resolveUnitDiff | case | 表内 | cloudfunctions/api/index.js:22211 | （下一行起） |  |  |
| reviewUnitDiff | case | 表内 | cloudfunctions/api/index.js:22211 | （下一行起） |  |  |
| proposeUnitClose | case | 表内 | cloudfunctions/api/index.js:22211 | （下一行起） |  |  |
| reviewUnitClose | case | 表内 | cloudfunctions/api/index.js:22211 | （下一行起） |  |  |
| proposeUnitRetake | case | 表内 | cloudfunctions/api/index.js:22211 | （下一行起） |  |  |
| reviewUnitRetake | case | 表内 | cloudfunctions/api/index.js:22211 | （下一行起） |  |  |
| confirmUnitQty | case | 表内 | cloudfunctions/api/index.js:22212 | （下一行起） |  |  |
| qGuestStock | case | 表内 | cloudfunctions/api/index.js:22218 | actGuestStock | GUEST_ALLOW |  |
| qExtConsignors | case | 表内 | cloudfunctions/api/index.js:22219 | extApi |  |  |
| qExtFeeBills | case | 表内 | cloudfunctions/api/index.js:22220 | extApi |  |  |
| qExtFeeBill | case | 表内 | cloudfunctions/api/index.js:22221 | extApi |  |  |
| qExtFeePreview | case | 表内 | cloudfunctions/api/index.js:22222 | extApi |  |  |
| qExtFeeDue | case | 表内 | cloudfunctions/api/index.js:22223 | extApi |  |  |
| qExtBindable | case | 表内 | cloudfunctions/api/index.js:22224 | extApi |  |  |
| qExtBound | case | 表内 | cloudfunctions/api/index.js:22225 | extApi |  |  |
| qExtMine | case | 表内 | cloudfunctions/api/index.js:22226 | extApi | GUEST_ALLOW |  |
| qExtFlows | case | 表内 | cloudfunctions/api/index.js:22227 | extApi | GUEST_ALLOW |  |
| qExtBills | case | 表内 | cloudfunctions/api/index.js:22228 | extApi | GUEST_ALLOW |  |
| qExtBill | case | 表内 | cloudfunctions/api/index.js:22229 | extApi | GUEST_ALLOW |  |
| saveExtConsignor | case | 表内 | cloudfunctions/api/index.js:22230 | extApi |  |  |
| setExtFeeRate | case | 表内 | cloudfunctions/api/index.js:22231 | extApi |  |  |
| qExtPlans | case | 表内 | cloudfunctions/api/index.js:22232 | extApi | GUEST_ALLOW |  |
| extApprovePlan | case | 表内 | cloudfunctions/api/index.js:22233 | actExtDecide | GUEST_ALLOW |  |
| extRejectPlan | case | 表内 | cloudfunctions/api/index.js:22234 | actExtDecide | GUEST_ALLOW |  |
| bindExtUser | case | 表内 | cloudfunctions/api/index.js:22235 | extApi |  |  |
| genExtFeeBill | case | 表内 | cloudfunctions/api/index.js:22236 | extApi |  |  |
| issueExtFeeBill | case | 表内 | cloudfunctions/api/index.js:22237 | extApi |  |  |
| markExtFeePaid | case | 表内 | cloudfunctions/api/index.js:22238 | extApi |  |  |
| voidExtFeeBill | case | 表内 | cloudfunctions/api/index.js:22239 | extApi |  |  |
| qMonthTrial | case | 表内 | cloudfunctions/api/index.js:22240 | actQMonthTrial |  |  |
| qMyCredit | case | 表内 | cloudfunctions/api/index.js:22241 | actQMyCredit | GUEST_ALLOW |  |
| qQuoteStock | case | 表内 | cloudfunctions/api/index.js:22242 | actQQuoteStock |  |  |
| qGuestQuotes | case | 表内 | cloudfunctions/api/index.js:22243 | actGuestQuotes | GUEST_ALLOW |  |
| qMillStock | case | 表内 | cloudfunctions/api/index.js:22244 | actMillStock |  |  |
| saveMillStock | case | 表内 | cloudfunctions/api/index.js:22245 | actSaveMillStock |  |  |
| setFundLimit | case | 表内 | cloudfunctions/api/index.js:22247 | actSetFundLimit |  |  |
| openIntent | case | 表内 | cloudfunctions/api/index.js:22248 | actOpenIntent | GUEST_ALLOW、REQ_SKIP |  |
| qMyIntents | case | 表内 | cloudfunctions/api/index.js:22249 | actQMyIntents | GUEST_ALLOW、REQ_SKIP |  |
| seenIntent | case | 表内 | cloudfunctions/api/index.js:22250 | actSeenIntent | GUEST_ALLOW、REQ_SKIP |  |
| addFundBatch | case | 表内 | cloudfunctions/api/index.js:22251 | withIntent |  |  |
| delFundBatch | case | 表内 | cloudfunctions/api/index.js:22252 | actDelFundBatch |  |  |
| qOrders | case | 表内 | cloudfunctions/api/index.js:22253 | actQOrders |  |  |
| qPrices | case | 表内 | cloudfunctions/api/index.js:22254 | actQPrices |  |  |
| qLeadStrip | case | 表内 | cloudfunctions/api/index.js:22255 | actQLeadStrip |  |  |
| qBoot | case | 表内 | cloudfunctions/api/index.js:22256 | actQBoot |  |  |
| qLossPending | case | 表内 | cloudfunctions/api/index.js:22257 | actQLossPending |  |  |
| confirmLossSettle | case | 表内 | cloudfunctions/api/index.js:22258 | actConfirmLossSettle |  |  |
| qPlanFloor | case | 表内 | cloudfunctions/api/index.js:22259 | actQPlanFloor |  |  |
| qPlanPick | case | 表内 | cloudfunctions/api/index.js:22260 | actQPlanPick |  |  |
| qRemind | case | 表内 | cloudfunctions/api/index.js:22261 | actQRemind |  |  |
| qOosOff | case | 表内 | cloudfunctions/api/index.js:22262 | actQOosOff |  |  |
| qOosSignal | case | 表内 | cloudfunctions/api/index.js:22263 | actQOosSignal |  |  |
| qRemindCfg | case | 表内 | cloudfunctions/api/index.js:22264 | actQRemindCfg |  |  |
| qAiMem | case | 表内 | cloudfunctions/api/index.js:22265 | actQAiMem |  |  |
| delAiMem | case | 表内 | cloudfunctions/api/index.js:22266 | actDelAiMem |  |  |
| custProfile | case | 表内 | cloudfunctions/api/index.js:22267 | actCustProfile |  |  |
| aiMemOp | case | 表内 | cloudfunctions/api/index.js:22268 | actAiMemOp |  |  |
| qAiRemindPref | case | 表内 | cloudfunctions/api/index.js:22269 | actQAiRemindPref |  |  |
| setAiRemindPref | case | 表内 | cloudfunctions/api/index.js:22270 | actSetAiRemindPref |  |  |
| setRemindCfg | case | 表内 | cloudfunctions/api/index.js:22271 | actSetRemindCfg |  |  |
| qPriceCheck | case | 表内 | cloudfunctions/api/index.js:22272 | actQPriceCheck |  |  |
| qArList | case | 表内 | cloudfunctions/api/index.js:22273 | （下一行起） |  |  |
| qArStatement | case | 表内 | cloudfunctions/api/index.js:22274 | （下一行起） |  |  |
| qArAging | case | 表内 | cloudfunctions/api/index.js:22275 | （下一行起） |  |  |
| addArPay | case | 表内 | cloudfunctions/api/index.js:22276 | （下一行起） |  |  |
| addArFollow | case | 表内 | cloudfunctions/api/index.js:22277 | （下一行起） |  |  |
| adjustAr | case | 表内 | cloudfunctions/api/index.js:22278 | （下一行起） |  |  |
| setArTerm | case | 表内 | cloudfunctions/api/index.js:22279 | （下一行起） |  |  |
| qArTerms | case | 表内 | cloudfunctions/api/index.js:22280 | （下一行起） |  |  |
| qArOpenItems | case | 表内 | cloudfunctions/api/index.js:22281 | （下一行起） |  |  |
| confirmArStatement | case | 表内 | cloudfunctions/api/index.js:22282 | （下一行起） |  |  |
| qArReconcile | case | 表内 | cloudfunctions/api/index.js:22283 | （下一行起） |  |  |
| qCustBooks | case | 表内 | cloudfunctions/api/index.js:22284 | （下一行起） |  |  |
| qCustBook | case | 表内 | cloudfunctions/api/index.js:22285 | （下一行起） |  |  |
| qCustBookOf | case | 表内 | cloudfunctions/api/index.js:22286 | （下一行起） |  |  |
| setCustLimit | case | 表内 | cloudfunctions/api/index.js:22287 | （下一行起） |  |  |
| setCustMgr | case | 表内 | cloudfunctions/api/index.js:22288 | （下一行起） |  |  |
| addCustPay | case | 表内 | cloudfunctions/api/index.js:22289 | （下一行起） |  |  |
| qUnitCost | case | 表内 | cloudfunctions/api/index.js:22290 | actQUnitCost |  |  |
| qUnitWeek | case | 表内 | cloudfunctions/api/index.js:22291 | actQUnitWeek |  |  |
| qStock | case | 表内 | cloudfunctions/api/index.js:22292 | actQStock |  |  |
| qLedger | case | 表内 | cloudfunctions/api/index.js:22293 | actQLedger |  |  |
| qFlow | case | 表内 | cloudfunctions/api/index.js:22294 | actQFlow |  |  |
| qOrderGross | case | 表内 | cloudfunctions/api/index.js:22295 | actQOrderGross |  |  |
| qSettled | case | 表内 | cloudfunctions/api/index.js:22296 | actQSettled |  |  |
| qLastIn | case | 表内 | cloudfunctions/api/index.js:22297 | actQLastIn |  |  |
| qOrderDoc | case | 表内 | cloudfunctions/api/index.js:22298 | actQOrderDoc |  |  |
| qTrace | case | 表内 | cloudfunctions/api/index.js:22299 | actQTrace |  |  |
| qBatchPnl | case | 表内 | cloudfunctions/api/index.js:22300 | actQBatchPnl |  |  |
| qTodo | case | 表内 | cloudfunctions/api/index.js:22301 | actQTodo |  |  |
| qMonthStats | case | 表内 | cloudfunctions/api/index.js:22302 | actQMonthStats |  |  |
| qBinder | case | 表内 | cloudfunctions/api/index.js:22303 | actQBinder |  |  |
| markBinder | case | 表内 | cloudfunctions/api/index.js:22304 | actMarkBinder |  |  |
| unmarkBinder | case | 表内 | cloudfunctions/api/index.js:22305 | actUnmarkBinder |  |  |
| qPendingReq | case | 表内 | cloudfunctions/api/index.js:22306 | actQPendingReq |  |  |
| fixOrderRows | case | 表内 | cloudfunctions/api/index.js:22307 | actFixOrderRows | AUD_SKIP |  |
| qPageBoot | case | 表内 | cloudfunctions/api/index.js:22308 | actQPageBoot |  |  |
| qWenxiTasks | case | 表内 | cloudfunctions/api/index.js:22309 | actQWenxiTasks | WENXI_ALLOW |  |
| custStockList | case | 表内 | cloudfunctions/api/index.js:22310 | actCustStockList | GUEST_ALLOW、REQ_SKIP |  |
| submitCustStock | case | 表内 | cloudfunctions/api/index.js:22311 | actSubmitCustStock | GUEST_ALLOW |  |
| reviewCustStock | case | 表内 | cloudfunctions/api/index.js:22312 | actReviewCustStock |  |  |
| exportCustStock | case | 表内 | cloudfunctions/api/index.js:22313 | actExportCustStock |  |  |
| confirmCustStock | case | 表内 | cloudfunctions/api/index.js:22314 | actConfirmCustStock |  |  |
| cancelCustStock | case | 表内 | cloudfunctions/api/index.js:22315 | actCancelCustStock | GUEST_ALLOW |  |
| applyCustChange | case | 表内 | cloudfunctions/api/index.js:22316 | actApplyCustChange | GUEST_ALLOW |  |
| requestCustChange | case | 表内 | cloudfunctions/api/index.js:22317 | actRequestCustChange | GUEST_ALLOW |  |
| requestCustCancel | case | 表内 | cloudfunctions/api/index.js:22318 | actRequestCustCancel | GUEST_ALLOW |  |
| requestCustPause | case | 表内 | cloudfunctions/api/index.js:22319 | actRequestCustPause | GUEST_ALLOW |  |
| reviewCustChange | case | 表内 | cloudfunctions/api/index.js:22320 | actReviewCustChange |  |  |
| custStockLedger | case | 表内 | cloudfunctions/api/index.js:22321 | actCustStockLedger | GUEST_ALLOW |  |
| qWenxiLocate | case | 表内 | cloudfunctions/api/index.js:22322 | actQWenxiLocate | WENXI_ALLOW |  |
| fixBatchUnknown | case | 表内 | cloudfunctions/api/index.js:22323 | actFixBatchUnknown |  |  |
| stopNotice | case | 表内 | cloudfunctions/api/index.js:22324 | actStopNotice |  |  |
| exportNoticeV2 | case | 表内 | cloudfunctions/api/index.js:22325 | actExportNoticeV2 |  |  |
| markCustException | case | 表内 | cloudfunctions/api/index.js:22326 | actMarkCustException |  |  |
| returnForMore | case | 表内 | cloudfunctions/api/index.js:22327 | actReturnForMore |  |  |
| reportDiff | case | 表内 | cloudfunctions/api/index.js:22329 | actReportDiff | GUEST_ALLOW |  |
| openManual | case | 表内 | cloudfunctions/api/index.js:22330 | actOpenManual | GUEST_ALLOW |  |
| qDiffCase | case | 表内 | cloudfunctions/api/index.js:22331 | actQDiffCase | GUEST_ALLOW |  |
| resolveDiff | case | 表内 | cloudfunctions/api/index.js:22332 | actResolveDiff |  |  |
| repairCustLedger | case | 表内 | cloudfunctions/api/index.js:22333 | actRepairCustLedger |  |  |
| setWriteOpen | case | 表内 | cloudfunctions/api/index.js:22334 | actSetWriteOpen |  |  |
| handoverUser | case | 表内 | cloudfunctions/api/index.js:22335 | actHandoverUser |  |  |
| endRetake | case | 表内 | cloudfunctions/api/index.js:22336 | actEndRetake |  |  |
| acceptGap | case | 表内 | cloudfunctions/api/index.js:22337 | actAcceptGap |  |  |
| setAway | case | 表内 | cloudfunctions/api/index.js:22338 | actSetAway |  |  |
| qHandoverInfo | case | 表内 | cloudfunctions/api/index.js:22339 | actQHandoverInfo |  |  |
| endAway | case | 表内 | cloudfunctions/api/index.js:22340 | actEndAway |  |  |
| forceRetire | case | 表内 | cloudfunctions/api/index.js:22341 | actForceRetire |  |  |
| retryReassign | case | 表内 | cloudfunctions/api/index.js:22342 | actRetryReassign |  |  |
| reassignOne | case | 表内 | cloudfunctions/api/index.js:22343 | actReassignOne |  |  |
| cannotFixSales | case | 表内 | cloudfunctions/api/index.js:22344 | actCannotFixSales |  |  |
| pauseOnSite | case | 表内 | cloudfunctions/api/index.js:22345 | actPauseOnSite |  |  |
| resumeOnSite | case | 表内 | cloudfunctions/api/index.js:22346 | actResumeOnSite |  |  |
| pauseRevise | case | 表内 | cloudfunctions/api/index.js:22347 | actPauseRevise |  |  |
| pauseCancel | case | 表内 | cloudfunctions/api/index.js:22348 | actPauseCancel |  |  |
| qApproveSug | case | 表内 | cloudfunctions/api/index.js:22349 | actQApproveSug |  |  |
| qTempGrants | case | 表内 | cloudfunctions/api/index.js:22350 | actQTempGrants |  |  |
| qPlanRepair | case | 表内 | cloudfunctions/api/index.js:22351 | actQPlanRepair |  |  |
| repairPlanState | case | 表内 | cloudfunctions/api/index.js:22352 | actRepairPlanState |  |  |
| migrateOrgRename | case | 表内 | cloudfunctions/api/index.js:22353 | actMigrateOrgRename | AUD_SKIP |  |
| qMergeCustName | case | 表内 | cloudfunctions/api/index.js:22354 | actQMergeCustName |  |  |
| mergeCustName | case | 表内 | cloudfunctions/api/index.js:22355 | actMergeCustName |  |  |
| qTransferOwner | case | 表内 | cloudfunctions/api/index.js:22356 | actQTransferOwner |  |  |
| qGoneSales | case | 表内 | cloudfunctions/api/index.js:22357 | actQGoneSales |  |  |
| transferSalesOwner | case | 表内 | cloudfunctions/api/index.js:22358 | actTransferSalesOwner |  |  |
| qMyRecentOps | case | 表内 | cloudfunctions/api/index.js:22359 | actQMyRecentOps |  |  |
| qPhoneManual | case | 表内 | cloudfunctions/api/index.js:22360 | actQPhoneManual |  |  |
| requirePhoneReverify | case | 表内 | cloudfunctions/api/index.js:22361 | actRequirePhoneReverify |  |  |
| retireUser | case | 表内 | cloudfunctions/api/index.js:22362 | actRetireUser |  |  |
| clearCustException | case | 表内 | cloudfunctions/api/index.js:22363 | actClearCustException |  |  |
| fixCustZone | case | 表内 | cloudfunctions/api/index.js:22364 | actFixCustZone |  |  |
| noteCustMismatch | case | 表内 | cloudfunctions/api/index.js:22365 | actNoteCustMismatch |  |  |
| qWenxiStock | case | 表内 | cloudfunctions/api/index.js:22366 | actQWenxiStock | WENXI_ALLOW |  |
| applyPlanChange | case | 表内 | cloudfunctions/api/index.js:22367 | actApplyPlanChange |  |  |
| applyPlanWithdraw | case | 表内 | cloudfunctions/api/index.js:22368 | actApplyPlanWithdraw | GUEST_ALLOW |  |
| updateMyPlan | case | 表内 | cloudfunctions/api/index.js:22369 | actUpdateMyPlan | GUEST_ALLOW |  |
| qPlanCols | case | 表内 | cloudfunctions/api/index.js:22370 | actQPlanCols |  |  |
| setPlanCols | case | 表内 | cloudfunctions/api/index.js:22371 | actSetPlanCols |  |  |
| qPlanDrafts | case | 表内 | cloudfunctions/api/index.js:22372 | actQPlanDrafts |  |  |
| savePlanDraft | case | 表内 | cloudfunctions/api/index.js:22373 | actSavePlanDraft |  |  |
| delPlanDraft | case | 表内 | cloudfunctions/api/index.js:22374 | actDelPlanDraft |  |  |
| qUsageWeek | case | 表内 | cloudfunctions/api/index.js:22375 | actQUsageWeek |  |  |
| qInvCheck | case | 表内 | cloudfunctions/api/index.js:22376 | actQInvCheck |  |  |
| qPolicyScan | case | 表内 | cloudfunctions/api/index.js:22377 | actQPolicyScan |  |  |
| markPolicy | case | 表内 | cloudfunctions/api/index.js:22378 | actMarkPolicy |  |  |
| qRuleDrafts | case | 表内 | cloudfunctions/api/index.js:22379 | actQRuleDrafts |  |  |
| submitRuleDraft | case | 表内 | cloudfunctions/api/index.js:22380 | actSubmitRuleDraft |  |  |
| reviewRuleDraft | case | 表内 | cloudfunctions/api/index.js:22381 | actReviewRuleDraft |  |  |
| qReconAmounts | case | 表内 | cloudfunctions/api/index.js:22382 | actQReconAmounts |  |  |
| qTriDiff | case | 表内 | cloudfunctions/api/index.js:22383 | actQTriDiff |  |  |
| logTriDiff | case | 表内 | cloudfunctions/api/index.js:22384 | actLogTriDiff |  |  |
| qOpsHealth | case | 表内 | cloudfunctions/api/index.js:22385 | actQOpsHealth |  |  |
| resubmitPlan | case | 表内 | cloudfunctions/api/index.js:22386 | actResubmitPlan | GUEST_ALLOW |  |
| cancelMyPlan | case | 表内 | cloudfunctions/api/index.js:22387 | actCancelMyPlan | GUEST_ALLOW |  |
| confirmPlan | case | 表内 | cloudfunctions/api/index.js:22388 | actConfirmPlan |  |  |
| rejectCustomerPlan | case | 表内 | cloudfunctions/api/index.js:22389 | actRejectCustomerPlan |  |  |
| uploadWenxiBill | case | 表内 | cloudfunctions/api/index.js:22390 | actUploadWenxiBill | WENXI_ALLOW |  |
| pendingUsers | case | 表内 | cloudfunctions/api/index.js:22391 | actPendingUsers | REQ_SKIP |  |
| qReviewedUsers | case | 表内 | cloudfunctions/api/index.js:22392 | actQReviewedUsers |  |  |
| qCompanyStaff | case | 表内 | cloudfunctions/api/index.js:22393 | actQCompanyStaff | GUEST_ALLOW |  |
| reviewCompanyJoin | case | 表内 | cloudfunctions/api/index.js:22394 | actReviewCompanyJoin | GUEST_ALLOW |  |
| removeCompanyStaff | case | 表内 | cloudfunctions/api/index.js:22395 | actRemoveCompanyStaff | GUEST_ALLOW |  |
| reviewUser | case | 表内 | cloudfunctions/api/index.js:22396 | actReviewUser |  |  |
| activeUsers | case | 表内 | cloudfunctions/api/index.js:22397 | actActiveUsers | REQ_SKIP |  |
| qSalesNames | case | 表内 | cloudfunctions/api/index.js:22398 | actQSalesNames | GUEST_ALLOW |  |
| qPlanSuggest | case | 表内 | cloudfunctions/api/index.js:22399 | actQPlanSuggest | GUEST_ALLOW |  |
| qOwnerStock | case | 表内 | cloudfunctions/api/index.js:22400 | actQOwnerStock |  |  |
| setUserRole | case | 表内 | cloudfunctions/api/index.js:22401 | actSetUserRole |  |  |
| removeUser | case | 表内 | cloudfunctions/api/index.js:22402 | actRemoveUser |  |  |
| resetPwd | case | 表内 | cloudfunctions/api/index.js:22403 | actResetPwd |  |  |
| retireUsers | case | 表内 | cloudfunctions/api/index.js:22404 | actRetireUsers |  |  |
| addOrder | case | 表内 | cloudfunctions/api/index.js:22405 | actAddOrder |  |  |
| reviewInboundHold | case | 表内 | cloudfunctions/api/index.js:22406 | actReviewInboundHold |  |  |
| applyRequest | case | 表内 | cloudfunctions/api/index.js:22407 | actApplyRequest |  |  |
| cancelRequest | case | 表内 | cloudfunctions/api/index.js:22408 | actCancelRequest | GUEST_ALLOW |  |
| applyProfile | case | 表内 | cloudfunctions/api/index.js:22409 | actApplyProfile |  |  |
| applyOrgProfile | case | 表内 | cloudfunctions/api/index.js:22410 | actApplyOrgProfile | GUEST_ALLOW |  |
| myProfileReq | case | 表内 | cloudfunctions/api/index.js:22411 | actMyProfileReq | GUEST_ALLOW |  |
| applyRetake | case | 表内 | cloudfunctions/api/index.js:22412 | actApplyRetake | WENXI_ALLOW |  |
| cancelRetake | case | 表内 | cloudfunctions/api/index.js:22413 | actCancelRetake | WENXI_ALLOW |  |
| reviewRetake | case | 表内 | cloudfunctions/api/index.js:22414 | actReviewRetake |  |  |
| qEditedSince | case | 表内 | cloudfunctions/api/index.js:22415 | actQEditedSince |  |  |
| ackActualAlert | case | 表内 | cloudfunctions/api/index.js:22416 | ackActualAlert |  |  |
| resealOrder | case | 表内 | cloudfunctions/api/index.js:22417 | actResealOrder |  |  |
| listRequests | case | 表内 | cloudfunctions/api/index.js:22418 | actListRequests |  |  |
| reviewRequest | case | 表内 | cloudfunctions/api/index.js:22419 | actReviewRequest |  |  |
| verifyOrder | case | 表内 | cloudfunctions/api/index.js:22420 | actVerifyOrder |  |  |
| waiveWb | case | 表内 | cloudfunctions/api/index.js:22422 | actWaiveWb |  |  |
| unwaiveWb | case | 表内 | cloudfunctions/api/index.js:22423 | actUnwaiveWb |  |  |
| sealTodo | case | 表内 | cloudfunctions/api/index.js:22424 | actSealTodo |  |  |
| unsealTodo | case | 表内 | cloudfunctions/api/index.js:22425 | actUnsealTodo |  |  |
| qSealable | case | 表内 | cloudfunctions/api/index.js:22426 | actQSealable |  |  |
| savePrices | case | 表内 | cloudfunctions/api/index.js:22427 | actSavePrices |  |  |
| settleItem | case | 表内 | cloudfunctions/api/index.js:22428 | actSettleItem |  |  |
| deletePrices | case | 表内 | cloudfunctions/api/index.js:22429 | actDeletePrices |  |  |
| unsettleOrder | case | 表内 | cloudfunctions/api/index.js:22430 | actUnsettleOrder |  |  |
| submitPlan | case | 表内 | cloudfunctions/api/index.js:22431 | withIntent | GUEST_ALLOW |  |
| myPlans | case | 表内 | cloudfunctions/api/index.js:22432 | actMyPlans | GUEST_ALLOW |  |
| qPlanCheck | case | 表内 | cloudfunctions/api/index.js:22433 | actQPlanCheck |  |  |
| qPlanDoc | case | 表内 | cloudfunctions/api/index.js:22434 | actQPlanDoc | GUEST_ALLOW |  |
| resolveBiz | case | 表内 | cloudfunctions/api/index.js:22435 | actResolveBiz | GUEST_ALLOW |  |
| qSearch | case | 表内 | cloudfunctions/api/index.js:22436 | actQSearch | GUEST_ALLOW |  |
| qNotices | case | 表内 | cloudfunctions/api/index.js:22437 | actQNotices | GUEST_ALLOW |  |
| qNoticeCount | case | 表内 | cloudfunctions/api/index.js:22438 | actQNoticeCount | GUEST_ALLOW |  |
| markNoticeRead | case | 表内 | cloudfunctions/api/index.js:22439 | actMarkNoticeRead | GUEST_ALLOW |  |
| qSettleDoc | case | 表内 | cloudfunctions/api/index.js:22440 | actQSettleDoc |  |  |
| qCustStockDoc | case | 表内 | cloudfunctions/api/index.js:22441 | actQCustStockDoc | GUEST_ALLOW |  |
| qReconExceptions | case | 表内 | cloudfunctions/api/index.js:22442 | actQReconExceptions |  |  |
| qCustHeld | case | 表内 | cloudfunctions/api/index.js:22443 | actQCustHeld |  |  |
| qVehicle | case | 表内 | cloudfunctions/api/index.js:22444 | actQVehicle | GUEST_ALLOW |  |
| qTruckHint | case | 表内 | cloudfunctions/api/index.js:22445 | actQTruckHint | GUEST_ALLOW |  |
| resolveReconException | case | 表内 | cloudfunctions/api/index.js:22446 | actResolveReconException |  |  |
| setCompany | case | 表内 | cloudfunctions/api/index.js:22447 | actSetCompany |  |  |
| qPlans | case | 表内 | cloudfunctions/api/index.js:22448 | actQPlans |  |  |
| reviewPlan | case | 表内 | cloudfunctions/api/index.js:22449 | actReviewPlan |  |  |
| issuePickup | case | 表内 | cloudfunctions/api/index.js:22450 | actIssuePickup | GUEST_ALLOW |  |
| keeperConfirmBill | case | 表内 | cloudfunctions/api/index.js:22451 | actKeeperConfirmBill |  |  |
| markPlanExported | case | 表内 | cloudfunctions/api/index.js:22452 | actMarkPlanExported |  |  |
| savePlanTrucks | case | 表内 | cloudfunctions/api/index.js:22453 | actSavePlanTrucks |  |  |
| fillLockTrucks | case | 表内 | cloudfunctions/api/index.js:22454 | actFillLockTrucks | GUEST_ALLOW |  |
| fillPlanPrice | case | 表内 | cloudfunctions/api/index.js:22455 | actFillPlanPrice | GUEST_ALLOW |  |
| confirmPlanPrice | case | 表内 | cloudfunctions/api/index.js:22456 | actConfirmPlanPrice |  |  |
| markSaleInvoice | case | 表内 | cloudfunctions/api/index.js:22457 | actMarkSaleInvoice |  |  |
| qSaleUninvoiced | case | 表内 | cloudfunctions/api/index.js:22458 | actQSaleUninvoiced |  |  |
| markSaleInvoiceBatch | case | 表内 | cloudfunctions/api/index.js:22459 | actMarkSaleInvoiceBatch |  |  |
| qInvDraft | case | 表内 | cloudfunctions/api/index.js:22460 | actQInvDraft |  |  |
| submitInvApply | case | 表内 | cloudfunctions/api/index.js:22461 | actSubmitInvApply |  |  |
| qPlanDigest | case | 表内 | cloudfunctions/api/index.js:22462 | actQPlanDigest |  |  |
| qCustFollow | case | 表内 | cloudfunctions/api/index.js:22463 | actQCustFollow |  |  |
| qPlanTalk | case | 表内 | cloudfunctions/api/index.js:22464 | actQPlanTalk |  |  |
| qContractCheck | case | 表内 | cloudfunctions/api/index.js:22465 | actQContractCheck |  |  |
| qSaleInvoiceDone | case | 表内 | cloudfunctions/api/index.js:22466 | actQSaleInvoiceDone |  |  |
| uploadWarehouseBill | case | 表内 | cloudfunctions/api/index.js:22467 | actUploadWarehouseBill |  |  |
| carMedia | case | 表内 | cloudfunctions/api/index.js:22468 | actCarMedia | REQ_SKIP |  |
| issueSaleBill | case | 表内 | cloudfunctions/api/index.js:22469 | actIssueSaleBill |  |  |
| settleSale | case | 表内 | cloudfunctions/api/index.js:22470 | actSettleSale |  |  |
| settleSaleBatch | case | 表内 | cloudfunctions/api/index.js:22471 | actSettleSaleBatch |  |  |
| qSaleUnsettled | case | 表内 | cloudfunctions/api/index.js:22472 | actQSaleUnsettled |  |  |
| unsettleSale | case | 表内 | cloudfunctions/api/index.js:22473 | actUnsettleSale |  |  |
| relinkPlan | case | 表内 | cloudfunctions/api/index.js:22474 | actRelinkPlan | AUD_SKIP |  |
| clearGuestOrgUnit | case | 表内 | cloudfunctions/api/index.js:22475 | actClearGuestOrgUnit |  |  |
| fixJH003 | case | 表内 | cloudfunctions/api/index.js:22476 | actFixJH003 | AUD_SKIP |  |
| auditDupCode | case | 表内 | cloudfunctions/api/index.js:22477 | actAuditDupCode | AUD_SKIP |  |
| withdrawCustApply | case | 表内 | cloudfunctions/api/index.js:22478 | actWithdrawCustApply | GUEST_ALLOW、REQ_SKIP |  |
| resumeCustApply | case | 表内 | cloudfunctions/api/index.js:22479 | actResumeCustApply | GUEST_ALLOW、REQ_SKIP |  |
| reqVerifyWithdraw | case | 表内 | cloudfunctions/api/index.js:22480 | actReqVerifyWithdraw | REQ_SKIP |  |
| auditMissDone | case | 表内 | cloudfunctions/api/index.js:22481 | actAuditMissDone | REQ_SKIP |  |
| sweepNow | case | 表内 | cloudfunctions/api/index.js:22482 | actSweepNow |  |  |
| qAuditMiss | case | 表内 | cloudfunctions/api/index.js:22483 | actQAuditMiss |  |  |
| adminBindUser | case | 表内 | cloudfunctions/api/index.js:22484 | actAdminBindUser |  |  |
| adminUnbindUser | case | 表内 | cloudfunctions/api/index.js:22485 | actAdminUnbindUser |  |  |
| （default） | switch default | 前置/默认 | cloudfunctions/api/index.js:22486 | return fail('未知操作 ' + action); |  | 未知动作一律拒 |

## briefDesk（0 个：表内 0 + 前置/默认 0）

（入口无 action 分发：定时触发或一次性脚本）

## dailyExportMail（0 个：表内 0 + 前置/默认 0）

（入口无 action 分发：定时触发或一次性脚本；有 OPENID 即拒（cloudfunctions/dailyExportMail/index.js:70））

## expertIngest（0 个：表内 0 + 前置/默认 0）

（入口无 action 分发：定时触发或一次性脚本）

## export（21 个：表内 20 + 前置/默认 1）

默认分支：默认（不传 type） → flow（cloudfunctions/export/index.js:2421）。

| action | 分发 | 段 | 行 | 处理 | 在哪些表里 | 备注 |
|---|---|---|---|---|---|---|
| finrecon | type | 表内 | cloudfunctions/export/index.js:2348 | （块内） | DOC_ROLE |  |
| ledger | type | 表内 | cloudfunctions/export/index.js:2404 | （块内） |  | 业务经理、物采放行（不在 DOC_ROLE），来源「用户 08-31」 |
| sfc | type | 表内 | cloudfunctions/export/index.js:2404 | （块内） | DOC_ROLE |  |
| report | type | 表内 | cloudfunctions/export/index.js:2413 | （块内） |  |  |
| batchpnl | type | 表内 | cloudfunctions/export/index.js:2413 | （块内） |  |  |
| oprreport | type | 表内 | cloudfunctions/export/index.js:2413 | （块内） |  |  |
| flow | 默认（不传 type） | 前置/默认 | cloudfunctions/export/index.js:2421 | （默认） |  | flow（默认） |
| settle | type | 表内 | cloudfunctions/export/index.js:2458 | （块内） |  |  |
| custstocknotice | type | 表内 | cloudfunctions/export/index.js:2483 | （块内） |  |  |
| inbill | type | 表内 | cloudfunctions/export/index.js:2523 | （块内） | DOC_ROLE |  |
| arrival | type | 表内 | cloudfunctions/export/index.js:2523 | （块内） | DOC_ROLE |  |
| unitrecon | type | 表内 | cloudfunctions/export/index.js:2534 | （块内） |  |  |
| tracks | type | 表内 | cloudfunctions/export/index.js:2675 | （块内） |  |  |
| binder | type | 表内 | cloudfunctions/export/index.js:2807 | （块内） | DOC_ROLE |  |
| ar | type | 表内 | cloudfunctions/export/index.js:2845 | （块内） |  |  |
| outbill | type | 表内 | cloudfunctions/export/index.js:2901 | （块内） | DOC_ROLE |  |
| salebill | type | 表内 | cloudfunctions/export/index.js:2901 | （块内） | DOC_ROLE |  |
| salebilldata | type | 表内 | cloudfunctions/export/index.js:2901 | （块内） | DOC_ROLE |  |
| jtoutbill | type | 表内 | cloudfunctions/export/index.js:2901 | （块内） | DOC_ROLE |  |
| pickup | type | 表内 | cloudfunctions/export/index.js:3052 | （块内） | DOC_ROLE |  |
| listx | type | 表内 | cloudfunctions/export/index.js:3122 | （块内） |  |  |

## marketBrief（0 个：表内 0 + 前置/默认 0）

（入口无 action 分发：定时触发或一次性脚本）

## migrateCompanyKey0923（0 个：表内 0 + 前置/默认 0）

（入口无 action 分发：定时触发或一次性脚本；有 OPENID 即拒（cloudfunctions/migrateCompanyKey0923/index.js:163））

## migrateLineIds0924（0 个：表内 0 + 前置/默认 0）

（入口无 action 分发：定时触发或一次性脚本；有 OPENID 即拒（cloudfunctions/migrateLineIds0924/index.js:61））

## migrateOrgUnit0923（0 个：表内 0 + 前置/默认 0）

（入口无 action 分发：定时触发或一次性脚本；有 OPENID 即拒（cloudfunctions/migrateOrgUnit0923/index.js:47））

## migrateSalesOwner0923（0 个：表内 0 + 前置/默认 0）

（入口无 action 分发：定时触发或一次性脚本；有 OPENID 即拒（cloudfunctions/migrateSalesOwner0923/index.js:47））

## settle（29 个：表内 28 + 前置/默认 1）

默认分支：默认（不传 action） → parse（cloudfunctions/settle/index.js:3965）。

| action | 分发 | 段 | 行 | 处理 | 在哪些表里 | 备注 |
|---|---|---|---|---|---|---|
| shipImport | event.action | 表内 | cloudfunctions/settle/index.js:3465 | （块内） | ACTION_ROLE |  |
| apply | event.action | 表内 | cloudfunctions/settle/index.js:3550 | （块内） | ACTION_ROLE |  |
| invoiceApply | event.action | 表内 | cloudfunctions/settle/index.js:3611 | （块内） | ACTION_ROLE |  |
| invoiceUnapply | event.action | 表内 | cloudfunctions/settle/index.js:3666 | （块内） | ACTION_ROLE |  |
| parse | 默认（不传 action） | 前置/默认 | cloudfunctions/settle/index.js:3965 | （默认） | ACTION_ROLE | parse（默认） |
| create | event.action | 表内 | cloudfunctions/settle/index.js:3967 | （块内） |  |  |
| outImport | event.action | 表内 | cloudfunctions/settle/index.js:3967 | （块内） |  |  |
| ioBatches | event.action | 表内 | cloudfunctions/settle/index.js:4006 | （块内） | ACTION_ROLE |  |
| ioExport | event.action | 表内 | cloudfunctions/settle/index.js:4006 | （块内） | ACTION_ROLE |  |
| lookupStock | event.action | 表内 | cloudfunctions/settle/index.js:4022 | （块内） | ACTION_ROLE |  |
| ocrPrice | event.action | 表内 | cloudfunctions/settle/index.js:4087 | （块内） | ACTION_ROLE |  |
| ocrMill | event.action | 表内 | cloudfunctions/settle/index.js:4107 | （块内） | ACTION_ROLE |  |
| ocrSaleInvoice | event.action | 表内 | cloudfunctions/settle/index.js:4116 | （块内） | ACTION_ROLE |  |
| saleInvoiceParse | event.action | 表内 | cloudfunctions/settle/index.js:4125 | （块内） | ACTION_ROLE |  |
| ocrOutBill | event.action | 表内 | cloudfunctions/settle/index.js:4137 | （块内） | ACTION_ROLE |  |
| ocrSaleQuote | event.action | 表内 | cloudfunctions/settle/index.js:4154 | （块内） | ACTION_ROLE |  |
| saleQuoteParse | event.action | 表内 | cloudfunctions/settle/index.js:4163 | （块内） | ACTION_ROLE |  |
| sniff | event.action | 表内 | cloudfunctions/settle/index.js:4172 | （块内） | ACTION_ROLE |  |
| priceParse | event.action | 表内 | cloudfunctions/settle/index.js:4184 | （块内） | ACTION_ROLE |  |
| stmtSniff | event.action | 表内 | cloudfunctions/settle/index.js:4204 | （块内） | ACTION_ROLE |  |
| stmtRecon | event.action | 表内 | cloudfunctions/settle/index.js:4213 | stmtRun | ACTION_ROLE |  |
| stmtLog | event.action | 表内 | cloudfunctions/settle/index.js:4213 | stmtRun | ACTION_ROLE |  |
| stmtExport | event.action | 表内 | cloudfunctions/settle/index.js:4213 | stmtRun | ACTION_ROLE |  |
| warehouseRecon | event.action | 表内 | cloudfunctions/settle/index.js:4215 | （块内） | ACTION_ROLE |  |
| planParse | event.action | 表内 | cloudfunctions/settle/index.js:4281 | （块内） | ACTION_ROLE |  |
| shipParse | event.action | 表内 | cloudfunctions/settle/index.js:4294 | （块内） | ACTION_ROLE |  |
| outParse | event.action | 表内 | cloudfunctions/settle/index.js:4342 | （块内） | ACTION_ROLE |  |
| invoiceOverdue | event.action | 表内 | cloudfunctions/settle/index.js:4369 | （块内） | ACTION_ROLE |  |
| invoiceParse | event.action | 表内 | cloudfunctions/settle/index.js:4385 | （块内） | ACTION_ROLE |  |

## 反向校验

从 api.GUEST_ALLOW、api.WENXI_ALLOW、api.AUD_SKIP、api.REQ_SKIP、settle.ACTION_ROLE、export.DOC_ROLE、ai.ALLOW、ai.HANDLERS、aitrade.ALLOW、aitrade.HANDLERS 抽出的动作名全部在上面的清单里。
