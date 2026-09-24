# 第 3、4 批演练草稿（设计 09-24；审核派，给代码直接抄进 `lab/`）

照 `演练断言-第3-4批` 和它末尾的两张进度表写成可跑的演练；写法同 `lab/` 现有演练（`load.js`）。

| 文件 | 管什么 | 现在代码跑（设计在临时目录实跑，没往 lab 写） |
|---|---|---|
| `d251_f10_handover.js` | F10：离职交接（在途转给接手人、`fromIds` 记原人两个身份、原人 retired、改单申请不撤、审计）、原人入口回归、换岗有在途要先交接、休假代办（价格类不下发、本人不能自设）、强制停用（临时接管给本单位领导、`salesOpenid` 不变、分公司领导不能强停）、转派失败进队列 | 0 ✅ / 15 ❌ |
| `d252_c8_diffcase_f7.js` | C8 退回补充（说明必填）/ 标异常（`prevState`、异常期间不能入账、客户不见内部原因）；C8 必填和 D10 选填分开；F8/F9 `diffCase`（稳定 ID、处置后待复核、处置人不能自己复核）；D3 客户存货重传；F7 版本（历史都在只 1 版有效、确认记 `confirmedOnVer`、结束重拍进 `gapPending`、领导接受缺证才关） | 3 ✅ / 13 ❌ |

**已由代码覆盖、这里不重复**：§3.0 在途不许删 / 退役 → `lab/d235_remove_inflight.js`。

**d252 现在过的 3 条是真过**（§114 已落）：闻喜库不写说明照样交、上传追加不覆盖只 1 版当前有效、库管确认记 `confirmedOnVer`。

**防假绿**：动作还不存在时回「未知操作」，所有「拒」类断言都加了 `real(r)`（动作得真存在、真拒），「转走以后」的断言都要求交接先成功。

**抄的时候按代码实际情况改**：动作名（`handoverUser`、`setAway`、`forceRetire`、`returnForMore`、`markCustException`、`clearCustException`、`reportDiff`、`resolveDiff`、`reviewDiff`、`endRetake`、`acceptGap`）、字段名（`handover.fromIds`、`away`、`tempGrant`、`pendingReassign`、`diff_cases`、`gapPending`、`evidenceGap`）。

**09-24 对照代码当前在途闸再跑一遍（审核派）**：`d251` 仍 0 ✅ / 15 ❌——F10 交接本体（交接、休假、强停、临时接管、转派队列）都还没做，这是预期；删人 / 主账号移除员工 / 批量退役的在途闸由 `lab/d235` 覆盖、全过，不在 d251 里。

**实跑查出的真缺口**：`setUserRole` 把**名下有在途单的业务经理改成库管**，现在**直接成功**（回 ok）——在途闸只加在了 `removeUser`、`removeCompanyStaff`、`retireUsers` 三处（`openWorkCount` 只在这三处调），**改岗没加**。改完以后他名下的在途计划 `salesOpenid` 还指着一个库管，没有业务经理能办，和删人留下的问题一样。`setUserRole` 现在只拦「内部岗 ↔ 客户」且名下有单的（`userRecordCount`）。建议：改岗（换角色、换单位）也先查 `openWorkCount`，有在途回同一句「名下还有进行中的单子，先交接再操作」（d251 第 9 条就是这条）。
