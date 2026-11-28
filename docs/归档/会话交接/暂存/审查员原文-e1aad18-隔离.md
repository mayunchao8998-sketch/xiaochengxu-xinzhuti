# 审查员原文 · e1aad18（T7）· 隔离审查员（2026-09-27，原文照录）

审的是本机仓库 /Users/machao/Desktop/小程序-新主体 的提交 e1aad18（T7 61/62：无权/失效详情安全退出 + 导航演练），范围收窄到这个 diff 和它点名处。结论：**可打勾，没查到越权**。

## 逐条核验

**1. 无权落点会不会带出别人单据信息**
- `miniprogram/pages/detail/index.js` 的 `denied` / `deniedParent` 分支（`_gate` 里 `else this.setData({ ready:true, denied:true, deniedParent:(r&&r.parent)||'' })`，`_loadFail` 里同样只 `setData({ ready:true, denied:true, deniedParent:this._parent||'', error:'' })`）——两处都不下发任何业务字段（单号、客户名、金额）。真调服务端验证：客户甲用 `resolveBiz`/`qCustStockDoc` 查客户乙的 `cs-B1`，回的是 `{"ok":false,"msg":"无权限或不存在"}` / `{ok:false,reason:'无权限或不存在',currentId:''}`，不带单据内容。
- `goParent()`（detail/index.js:227）走 `backToParent(bizType,{parent:deniedParent})`（`miniprogram/utils/go.js:66-108`），`parent` 只来自服务端 `BIZ_PARENT` 表（固定枚举，不是用户可控字符串），不构成开放重定向，也不触达任何数据接口。
- 客户（guest）回退：`backToParent` 里客户走 `host = role==='guest' ? S.slotOf('/pages/customer/index',role) : '/pages/mine/index'`，只会落到本岗现货槽，不会落到员工页；`R.tabsOf(role)`/`slotOf` 都按本岗色算，没有跨岗位分支。d425 61-D4c/61-D3c 演练（真服务端）验证过：客户/库管/领导各自落各自的所属列表，且无权详情不留在栈里。

**2. 冷启动意图与身份**
- `_gate()` 新增分支：`call('me')` 若回不到 `d.user`（账号彻底没了）才 `intent.clearAll()` + `reLaunch('/pages/welcome/index')`；账号只是被停用（`status:'disabled'`）但 `me` 仍回得来用户对象时，走的是正常 `ask()→denied` 路径（真调验证：`me` 回 `{user:{status:'disabled',...}}`，随后 `resolveBiz` 正确回 `ok:false`），这是两种不同状态（"身份没了"vs"被停用"）的合理分流，不是漏洞。
- `intent.clearAll()` 在角色切换（`utils/role.js:136`）、登出（`utils/user.js:77`）、`loggedOut` 落地页（`welcome/index.js:83`）、运维切视图/进退预览（`mine/index.js:405,640`）均有调用，这次新增的 `me` 回不来时清空是在原有覆盖面上再补一个口子，只收紧不放宽。没发现"别的账号接着用上一人意图打开单据"的路径——`intent.make()` 只在本机生成、`take()` 取后即删，且拿到 bizId 后仍必须过 `_gate()`→`resolveBiz` 的真实权限校验才会 `load()`，光凭本地 intent 不能绕过服务端权限。

**3. 服务端 BIZ_PARENT 改动**
- `cloudfunctions/api/index.js:9462` 只改了 `cs.boss` 这一个映射（`custstock`→`planapprove`），且这个值只用在 `actResolveBiz`（`index.js:9465-9482`）的返回字段 `parent`（给前端当跳转目标用的文案/路径），真正的读权限仍由 `actQCustStockDoc` 内部的 `unitScope/inUnit/isActive` 等判断把关（`index.js:9390-9403`），`actResolveBiz` 的 `ok` 完全取决于 probe 调用那几个真实读接口的结果，`parent` 不参与鉴权判断。真调验证：本单位待批 cs 单，领导 `resolveBiz` 回 `ok:true`（本来就该看到，只是以前父页配错了会把他导进他进不去的客户存货页）；跨单位（闻喜库领导）查同一张单仍是 `ok:false`。确认这一行只是修正导航落点，没有放宽任何读权限。

**4. d426 覆盖面**
- `auditMissDone` 非运维被拒：脚本 62-2h 已测（领导调用被拒）；我又补测了客户、闻喜库两个身份——客户被 `GUEST_ALLOW` 挡在动作白名单外（"客户账号无权进行此操作"）、闻喜库被 `WENXI_ALLOW` 挡住，运维之外任何 `as` 切换也在函数内部被拒（`me.role!=='admin'` 或 `e.as!==undefined&&e.as!=='admin'`）。
- `qTodo` 按人分：脚本只覆盖了 admin/boss/keeper/sales/purchase/guest 的"每个 go 值×各岗"落点断言，没单独测"同岗位不同人之间待办不串"。我补测了业务经理甲/乙两个账号，非经办人（业务经理乙）的 `qTodo` 里没有 O1 的 `salesfix` 卡，经办人（业务经理甲）才有；客户、闻喜库直接调 `qTodo` 被动作白名单整体挡住（不进 `actQTodo` 内部逻辑）。均正常拦截，没发现漏测导致的越权，只是建议以后 d426/类似演练里把"同岗不同人 qTodo 隔离"也收进断言（不是这次 diff 引入的缺口，是覆盖面建议，不算越权问题）。

## 演练结果（真本 + 真服务端）
- `node lab/d425_t7_safe_exit.js` → 48 条全过
- `node lab/d426_t7_same_object.js` → 36 条全过
- 补跑的三份临时脚本（写在 scratchpad，未落项目文件）：跨客户查 cs 单、跨单位领导查 cs 单、停用账号调 me/resolveBiz/qCustStockDoc、客户/闻喜库/领导调 auditMissDone、业务经理甲乙 qTodo 隔离——全部按预期拒绝或隔离，无一条越权。

## 已核拦住（拒绝话术摘录）
- 客户查别家 cs 单：`{"ok":false,"msg":"无权限或不存在"}`
- 跨单位领导 resolveBiz：`{"ok":false,"reason":"无权限或不存在"}`
- 客户调 auditMissDone：`"客户账号无权进行此操作"`
- 闻喜库调 auditMissDone：`"闻喜库账号仅可查看提货任务并上传凭证"`
- 领导（非运维）调 auditMissDone：`"无权限或不存在"`（`me.role!=='admin'` 拒）
- 停用账号调 qCustStockDoc：`"账号未启用"`

无【存疑】项——没有找到复现不了但怀疑有问题的点。

涉及文件：`miniprogram/utils/go.js`、`miniprogram/pages/detail/index.js`、`miniprogram/pages/request/index.js`、`miniprogram/utils/api.js`、`miniprogram/utils/intent.js`、`miniprogram/utils/slot.js`、`cloudfunctions/api/index.js`（`actResolveBiz` 9465-9482、`actQCustStockDoc` 9388-9440、`BIZ_PARENT` 9462、`actAuditMissDone` 2199-2226、`actQTodo` 13054+、`exports.main` 15420+ 的 `GUEST_ALLOW`/`WENXI_ALLOW`/`isActive` 门禁）、`lab/d425_t7_safe_exit.js`、`lab/d426_t7_same_object.js`。

