审查对象：commit e0d9bda（d422 T5①②⑤，客户存货出库/重拍服务端关闸）。只读复核，跑了提交自带的 `lab/d422_t5_custout_retake_gate.js`（35 条全过）和我自建的临时越权探针（未落盘、未改任何项目文件）。

结论：未发现越权/数据泄露。所有新增闸点都插在“角色白名单 / 归属校验”之后，manual 回包里的 id 只是回显调用者自己已证明有权访问的东西，不构成新的探针。

【已核拦住】（逐条复现）
1. 客户（guest，非本单位）直接调内部动作：`resolveDiff`/`confirmCustStock`/`fixBatchUnknown`/`repairCustLedger`/`csPauseDecide`/`returnForMore`/`applyRetake`——统统在进入这些函数之前就被 `GUEST_ALLOW` 白名单挡掉，回包统一是 `{ok:false,msg:"客户账号无权进行此操作"}`，跟 custOut/retake 开关状态、跟 id 是否存在都无关。复现：`as('o-h')` 后调用上述 action，输出如上。
2. 客户（guest）拿别家公司（甲）的出库单 id 调自己有权限跑的动作 `applyCustChange` / `requestCustCancel` / `reportDiff`：均在 `custChangeReq`（cloudfunctions/api/index.js:10058-10066，`coDocOk(me, j, 'customerOpenid')`）、`actReportDiff`（10852-10858，同款 `coDocOk`）里被挡下，统一回 `无权限或不存在`，**不会**因为该单是 out 方向且 custOut 关着而先冒出「客户存货出库暂停办理」这类会泄露方向/状态的话——这一步判定在新增闸门（`custOutOffMsg`，index.js:9236）之前。对照组：本公司客户（guestA）调用同一 id 能穿过归属校验，拿到正常的业务态提示（“当前状态不能改单”），证明差异只来自权限层，不是 id 存在性探针。
3. `resolveDiff`/`reviewDiff` 的新闸 `csDiffOutMsg`（index.js:9247-9254）只在 `diffLoad(me, e.id)` 校验通过（guest 按 companyKey/customerOpenid 归属过滤、内部角色按 `diffMayInternal`——分公司领导 `boss && unitScope(me)` 被排除在外，见 index.js:10820）之后才读 `customer_stock_jobs`，符合“权限核过之后再读”的要求。
4. keeper/admin 专属动作（`actFixBatchUnknown` 11105、`actConfirmCustStock` 11307、`actRepairCustLedger` 11169、`csPauseLoad`→`csPauseDecide` 10244、`actReturnForMore` 10382、`actApplyRetake` 11736、`actReviewRetake` 11786）里，本提交新加的 `custOutGateMsg`/`retakeOff`/`csManualFail` 调用全部排在原有角色判定（`me.role==='keeper'||'admin'`/`'wenxi'`）与已加载文档存在性判定**之后**，没有把“无权/不存在”改判成“暂停+id”。用 keeper 身份对甲公司单子做同样调用可以拿到 `manual:true,id,act`，但那是 keeper 本就有权直接读写任何 `customer_stock_jobs` 文档的既有架构（客户存货没有按单位/分公司拆分 keeper 权限，是提交前就有的设计，不是本提交引入的）。
5. `writeOpenDoc`/`gateOpen`（index.js:1577-1589）只读全局 `switches.writeOpen` 文档，不带任何单号/客户参数，不构成信息泄露面；`actSetWriteOpen` 仍是 admin-only 且校验 key 白名单（1600 附近）。
6. export 云函数 `custstocknotice` 分支新增的 `gateOpen('custOut')` 判断（export/index.js:1745）位于 `DOC_ROLE.custstocknotice=['keeper','admin']` 角色校验之后（export/index.js:1846），guest 走不到这条分支。

【存疑】
- keeper（库管）角色对客户存货相关动作（含本次新加的 custOut/retake 闸）完全没有按“单位/分公司”拆分权限——这是历史遗留架构问题（客户存货台账目前是公司级/单一库管口径），不是本次 T5 提交引入的新洞，但如果 1.7 “按单位隔开”的口径后续要求库管也分单位，这批闸点（连同它前面所有 keeper 专属动作）都要一起补 unitScope 校验，建议记入待办而非本次返工。
- 未逐一验证 AI 侧（cloudfunctions/ai）和小程序前端 `permtable.js` 是否也照这两把新开关做了对应的按钮态处理，因为本提交没有改动这两处；如果前端页面仍显示可点但服务端已按此提交拒绝，属于体验缺陷而非越权（服务端已兜底），未纳入本次越权判定范围。

涉及文件：
- cloudfunctions/api/index.js（1577-1589 gateOpen/writeOpenDoc；9227-9254 custOut* 系列；10058-10066 custChangeReq 归属校验；10243-10286 csPauseLoad/csPauseDecide；10381-10396 actReturnForMore；10820-10858 diffMayInternal/actReportDiff；10852-10870 actResolveDiff/actReviewDiff 附近；11104-11123 actFixBatchUnknown；11168-11182 actRepairCustLedger；11306-11343 actConfirmCustStock；11735-11745 actApplyRetake；11786-11793 actReviewRetake）
- cloudfunctions/export/index.js（1745 custNoticeHoldMsg 新增闸；1846 DOC_ROLE 角色白名单）
- lab/d422_t5_custout_retake_gate.js（提交自带演练，35 条全过）

只读复核，未修改任何项目文件、未碰线上数据、临时探针脚本已删除。
