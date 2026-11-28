审的提交：e0d9bda「d422 T5①②⑤ 客户存货出库、重拍服务端关闸」。只读核对，未改任何文件。

## 已核无问题

1. **服务端阻断入口**（落实单 T5①，Codex §二.1）——逐条核过覆盖面：
   - `custOutOffMsg`（api/index.js:9232）：先看 57b 入口暂停（`entry.pause.custStockOut`），再看 `writeOpen.custOut`，读错/文档不存在/非布尔 true 一律按关，回空串才放行——`gateOpen`（api:1585）`writeOpenDoc`（api:1577）实现符合“读失败按关”。
   - 入口覆盖：单车提交 `actSubmitCustStockInner`（api:9874）、多车 `custSubmitMulti`（api:9702/9758）、改单 `custChangeReq`（api:10085）、批改单 `actReviewCustChange`（api:10174）、库管受理转闻喜库 `actExportCustStock`（api:9972，经 `custKeeperHoldMsg`→`custOutOffMsg`）、V2 通知单 `actExportNoticeV2`（api:10331）、export 云函数生成/重生成提货通知单 `custNoticeHoldMsg`（export/index.js:1741-1745，同一 `exports.main` 内，闸检查在 line 1981，早于 line 2226/2241 的实际写库，无绕行）。
   - 后续放行覆盖：放货确认 `actConfirmCustStock`（api:11343）、补账 `actRepairCustLedger`（api:11190）、补认批次 `actFixBatchUnknown`（api:11111）、差异结案三类（处置 `actResolveDiff` api:10968、复核 `actReviewDiff` api:11036、`csDiffOutMsg` 内部经 `bizType==='custstock' && direction==='out'` 判断）、恢复执行 `actResumeOnSite`→`csPauseDecide`（api:10279）。均只看 `custOut`，拒绝时统一走 `csManualFail` 回 `manual:true + id + act`，符合“供转人工”的设计。
   - 已入账重复确认：`actConfirmCustStock`（api:11343）判断 `pj.status==='completed' && pj.ledgered===true` 时跳过闸，事务体内（api:11360）确认走 `{ already:true }` 分支、无任何写操作——"回 already 不挡"属实、无副作用。
   - 已受理未转在办的车（"卡在已受理"场景）：`custSubmitMulti`（api:9755-9758）里 `stuck && direction==='out' && custOutPaused()` 时 `throw reqEndErr(...)`，结果未明，同编号重试可续办——与任务描述一致。
   - 车牌不符：`actConfirmCustStock` 车牌核对逻辑（api:11311-11333）在 custOut 闸检查之前，不受闸影响，照记事实、开差异——符合"车号不符照记"。
   - 零副作用核实：所有拒绝点均在任何 `db.collection(...).update/add` 之前 return，没有先写后拒的情况（逐一读过代码位置确认）。
   - 自动任务/定时触发检查：`settle/index.js:3159` 读 `customer_stock_jobs` 仅用于对账（`warehouseRecon`，只读比对，不写 job/ledger）；`dailyExportMail/index.js:179` 只是把已生成的 custstock 流水文件加入邮件列表，不触发出库动作；未发现绕过闸门的自动写入路径。

2. **重拍关闭**（T5②）：`retakeOff`（api:9253）挂在 `actApplyRetake`（api:11737，申请重拍，普通出库单与 `cs_` 前缀客户存货共用同一入口检查，覆盖 E-4 普通出库单）、`actReviewRetake`（api:11788，`e.agree!==false` 时才拦，即"同意重拍"与不带车号的"撤销确认"整单解锁都拦，`agree===false`/不同意照旧放行）、`actReturnForMore`（api:10386，`docKind==='order' || to==='wenxi'` 时拦，退给客户 `to==='customer'` 不受影响）。均在函数最前部检查、任何数据库写操作之前 return，符合"已传照片不动、零副作用"。`actCancelRetake`（撤回申请，api:11774）未挂闸，与描述"撤回照旧"一致。首次上传/事实回传函数本次未改动，未被误关。

3. **事实只记不自动解锁**（T5⑤）：全仓库扫描 `custOut`/`retake` 字段写入点，唯一写入者是 `actSetWriteOpen`（api:1593），要求 `me.role==='admin'`、原因≥2 字、按读到的 rev 条件写、失败留痕不改开关——纯人工操作，未发现任何"核实通过/差异关闭/对账完成"后自动置位的代码路径。

4. **冻结项**：`git show e0d9bda --stat` 显示本提交只动了 `cloudfunctions/api/index.js`、`cloudfunctions/export/index.js` 及 5 个 `lab/` 文件，`miniprogram/utils/role.js`（ROLE_TABS）、`agreement/index.js:24`、看板/闻喜库页面一律未碰。

5. **拒绝文案**：`CS_OUT_OFF_MSG`＝“客户存货出库暂停办理，请联系库管”、`RETAKE_OFF_MSG`＝“重拍暂停办理，请联系库管”——陈述事实+去处，无教人怎么操作的说明性灰字。

6. **老演练回标**：`d352`/`d353`/`d354`/`d404`、`lab/load.js`、`lab/h83_common.js` 的改动核对后是**加严不放水**——d352 原来断言"只字段写歪时照开"，现按 T5 拆成两支：只有"前三项字段写歪"（custOut 仍开）才照旧放行，其余（集合缺失/读错等）新增断言拒绝；d354 新增 SW-11a 断言"只开 multiCar、custOut 未开仍拒"，是新增的更严格用例，非放松原断言；load.js/h83_common.js 只是给不测试 T5 闸的旧演练把新增两把开关默认置为“开”，避免误伤，不影响这些旧演练本身测的其他三把开关的断言强度。d422 单独跑 35 条全部通过；d352/d353/d354/d404 复核也全部通过（分别 28/8/23/23 条）。

7. **注释规范**：所有改动行均带 `// 2026-09-27 T5①` / `T5②` 标记（对应落实单编号），行尾注释后未见续接代码。

## 存疑（非违规，供确认）

- **文档回标**：本次没有在 `docs/改动文件清单-20260918.md` 里补一节。该清单是 09-18 定的“项目没有 git”时代的凭据口径；现项目已实际使用 git 且以 commit message 详细记录改动，落实单本身也在跟踪 T5 状态。是否仍要求同步补一节改动清单，建议请示口径拍板，这不属于本次审的“违规”范畴，只是流程提醒。
- 提交里出现“d422 35 条；反证 12 处全红”的说法，我没找到独立的“12 处反证”脚本或记录文件，只验证了正向 35 条演练全过；这句话本身不构成违规，但若后续要拿它当交付凭据，建议补一份可复核的反证记录。

## 结论

针对本次任务范围（T5①②⑤：客户存货出库闸、重拍关闭、事实不解锁），代码实现与 Codex 第十轮 §二.1 原文、落实单 T5①②⑤ 逐条对照**均过**，冻结项未碰，未发现绕行路径，未发现"看着像 bug 实为口径"或"给 AI/闸门加代价"类问题（本改动不涉及 AI）。T5③（历史半成品只读扫描）、T5④（普通业务人工异常出口）确认不在本提交范围内，未做评价。
