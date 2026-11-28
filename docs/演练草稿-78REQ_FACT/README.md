# 演练草稿 · 规格 78（REQ_FACT 豁免证据表）

- `d338_req_fact_evidence.js`：规格 `docs/规格-78-REQ_FACT豁免证据表-20260926.md` §五 的 ~~47 条~~ 54 条断言（B4-5 只在 confirmCustStock 移出期间跑，另加 1 条）。
- **审核 09-26 定（5dw）已落进演练**：B4 改成「改好前移出、改好后留下」（B4-4 桩事务不排队并发只 1 行、B4-6 台账行固定 _id、B4-7 单上状态 CAS 源码判据、B4-8 留下判据）；B1-6 断言「库管改过的不被盖回」保持；C 段加原提交人不能自己核（C14）、公司领导 / 运维能核（C15、C16）、分公司领导回「无权限或不存在」（C17），C5～C8 改由另一位库管核；旧前端入库回话改成「已收下，核过后入库；请更新小程序」（C1、C4）。
- 放进 `lab/` 跑：`node d338_req_fact_evidence.js`。不进 runall 前先由代码会话落地。
- ~~09-26 设计在副本（lab 拷贝 + cloudfunctions、miniprogram 软链）跑：**34 过 13 红**。~~
- 09-26 按 5dw 改后在同一副本跑：**54 条，34 过 20 红**。
  - 红：A1（addOrder 还在 REQ_FACT）、B1-6（迟到重放盖回库管实发）、B4-4 / B4-6 / B4-7 / B4-8（confirmCustStock 没改好、还在 REQ_FACT）、C1～C9、C14～C17（旧前端入库留待核、reviewInboundHold 没实现）、C11（查重失败关闭没实现）。
  - B4-5 在 confirmCustStock 移出期间才跑，现在打「跳过」不计数。
  - B4-7 是源码判据（`actConfirmCustStock` 里有带 `status: 'keeper_confirm'` 和 `rev` 的 where 条件更新）；代码换了等价写法、正则认不出时，改正则要同审核说，不许删断言。
- 反证：在副本里去掉 keeperConfirmBill、verifyOrder 的状态条件，客户存货上传的 status 条件，openDiff 的唯一主键 → B3-2、B3-3、B6-2、B6-3、B1c-3、B5-2、B5-3 转红。
- 「事务不串行」：演练里临时把桩的 `runTransaction` 换成不排队的 `_runTx`，跑完换回，只影响当条。用来看证据靠的是动作本身，还是桩的排队。
- 用到的桩钩子：`S.switches`（显式给开关）、`S.__throwNth`（C11 让查重那一读失败）。没有改桩。
- B4-6 的 lineKey 取自 `cloudfunctions/api/custstock.js` 的 `repairLines`（57 同一套），演练 `require` 了它。
- 新加账号 `bb`：分公司领导（`boss`，所属单位「运城分公司」），C17 用。
- 编号：d336 是 57d，d337 给 74（审核 5dv）；本件 d338。
