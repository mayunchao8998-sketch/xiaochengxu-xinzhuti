# 隔离审查员原文 · 7affb5b

审了提交 7affb5b（d424 T5④ 转人工出口 + E-4 补丁）。结论：无越权。

核查范围：
- cloudfunctions/api/index.js：GUEST_ALLOW/WENXI_ALLOW/REQ_MUST/OLD_NO_ENTRY 四处白名单加 openManual；actOpenManual（10898行起）；manualResolve（10917行起）；diffGuestKind/diffGuestView；actQDiffCase/diffLoad；actQTodo 库管待办新增行；actQOrderDoc 新增 cannotFixSales 判断；reviewCustRetake 状态闸。
- cloudfunctions/api/permtable.js、miniprogram/utils/permtable.js（两份镜像一致）。
- 前端 miniprogram/pages/detail/index.js|.wxml、miniprogram/utils/api.js、submitFlow.js。

具体核实点：
1. actOpenManual（cloudfunctions/api/index.js:10898）——role 限 guest/keeper/admin（boss、sales、wenxi 都拒）；guest 分支用 `coDocOk(me, j, 'customerOpenid')`（即 docCoKey(j) === coKeyOf(me)，标准按公司隔离口径），不是按 event 传参，无法伪造 companyKey 绕过。集合固定 CUST_STOCK_JOBS，传出库单 id 或别家 id 一律 NOPE_MSG，不留记录。
2. diffGuestKind 加了 `d.kind === DIFF_MANUAL_KIND` 分支，仍先过 diffLoad 的 companyKey 校验，diffGuestView 只吐 code/spec/kind/status/customerSays/result/events（无 openid、无姓名、无 resultNote、无 proof），别家客户拿不到（diffLoad 里 companyKey 不匹配直接返回 null）。
3. manualResolve/actResolveDiff 顶部仍卡 `role === 'keeper' || role === 'admin'`，客户不能处置（lab 已实测拒绝）。
4. actQOrderDoc 新增 `acts.push('cannotFixSales')` 条件是 `ownsSales(me, o) || coverOwner(me,...)`，且在 canSeeOrder 网关之后才跑，库管/其他业务经理详情不带这一项（lab 实测过）。
5. permtable 新 when（liveRetakeNoGap / csRetakePending）只影响 keeper/admin/boss 三个内部角色，guest 规则未动。
6. 前端 detail 页 `manual` 按钮只在 `this._guest || role in {keeper,admin}` 时出现；api.js 的 manualAsk 只在 `manualBiz==='custstock' && role in {guest,keeper,admin}` 时弹「转人工」；这些只是 UX 便利，真正的权限仍由服务端 actOpenManual 兜底（伪造调用会被服务端拒，已用 lab 验证）。

跑过的验证：
- `node lab/d424_t5_manual_exit.js`：41 条全过，含「别家客户开转人工」「业务经理/闻喜库/公司领导开转人工」「别家客户看这件」「客户不能处置」等隔离用例全部拒绝、不留记录。
- `node lab/d153_permtable.js`：权限表 2590 格与服务端逐格核对一致（含新增 reviewRetake、endRetake liveRetakeNoGap）。
- `node lab/d284_c8_detail_ui.js`、`node lab/d289_f5_f6_detail_ui.js`：客户端「更多」列表新增 manual 项按预期位置出现，全过。

存疑（非越权，仅体验层面）：客户看到「转人工」case 时 spec 字段回显的是被拦动作的内部名（如「补账」「补认批次」「恢复执行」），这些是内部操作术语直接下发给客户，不算权限/数据泄露（无姓名无金额无凭据），但措辞对客户略显生硬，建议产品/设计侧后续过一下文案，不属于本轮安全问题。

未发现越权项。
