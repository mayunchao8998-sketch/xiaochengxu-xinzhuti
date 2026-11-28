# 审查员原文 · e1aad18（T7）· 口径审查员（2026-09-27，原文照录）

审的提交：e1aad18（T7：61/62 安全退出 + 导航演练按最终栈断言）。范围：miniprogram/utils/go.js、pages/detail/index.js、pages/request/index.js、utils/api.js、cloudfunctions/api/index.js（BIZ_PARENT 一格）、lab/navsim.js、lab/d425_t7_safe_exit.js、lab/d426_t7_same_object.js。

结论：通过。

逐条核查：

1. 冻结清单
- ROLE_TABS（miniprogram/utils/role.js）：diff stat 未出现该文件，git show 确认未改；读全文核对 ROLE_TABS 结构与 09-23 定稿一致，未被本提交碰。
- agreement/index.js:24：未在改动文件列表中，未碰。
- 看板首屏 / 客户现货首屏：未在改动文件列表中，未碰。
- wxtask 页面：未在改动文件列表中；go.js 里 `role === 'wenxi'` 分支只是调用既有 `goTab('/pages/wxtask/index')`，没有改 wxtask 页面本身。
- slot.js 槽位表：未在改动文件列表中，只是被 backToParent/goTab 调用（`S.slotOf`），未新增/改逻辑。
- 闻喜库不接 AI：本提交未涉及 AI 相关文件，不适用。
【已核无问题】

2. 说明性提示语
- detail/index.js:onLoad 原来「单据请在『我的计划』里点『查看完整单据』看」「缺少单据标识，请从流水或看板点单据进来」这类教你怎么操作的灰字被删，改成 `expired:true` 走统一的「这次定位已失效」+「重试」+「去所属列表」块（wxml 559-567 行核对），是结果话不是说明话，符合 09-23 用户定「教人怎么填/解释规则的灰字全删」。
- go.js 里 hard 弹框文案（「没能打开…」「请退出小程序重新进入，再点一次…」）是 2026-09-20 就有的既有模板，本次只是复用，未新增说明性内容。
- request/index.js `DB.canLeave` 复用的是既有 draftbar「保存草稿/继续编辑/放弃」三选一组件，非新写文案。
【已核无问题】

3. 事后只能记 / 单据两类改法
- 本提交不涉及任何写业务数据的字段或流程改动，全部是取单失败/无权/返回时的导航兜底与网络失败分类（api.js 给读接口打 `kind='net'`），没有给"已发生的事"新增拦截，也没有改动请求/单据的可改字段范围。
- request/index.js 的 `goBack`/`cannotFix` 只是把"回不去时落哪一页"补上兜底，原有的业务提交路径（`submitFlow('cannotFixSales', ...)`）未改。
【已核无问题】

4. 修改申请页兜底父页落「流水」（/pages/list/index）
- 与规格《规格-61-安全退出链-20260926.md》§五-6、§七-10 一致（业务经理冷启动补资料/补不了交回，回不去落流水）。
- 核对 role.js：`/pages/list/index`（T.flow）在 sales/keeper/boss/purchase/admin 五个会经过 request 页的角色页签里都存在（guest/wenxi 不会走到 request 页），所以硬编码 `parent:'/pages/list/index'` 对所有可达角色都落在其真实页签内，不会落到非本岗页面；即便某角色恰好不在其页签里，backToParent 的第 6 步兜底也只会退到"本岗第一页签"而不是错误页面，不构成误导。判断为合理，非违规。
【已核无问题，原先存疑点已排除】

5. 演练是否真断言、真会变红
- 读 lab/navsim.js：按微信真实 API 语义实现（navigateTo 遇 tabBar 页/栈满 10 层会 fail、switchTab 只认 tabBar 页、navigateBack 栈深 1 会 fail 等），非"记录调用过什么"的假桩。
- d425 用 `sim.breakNext`/`sim.breakAll` 真的注入失败（61-7～61-7d 几条演练可见 `navigateBack✗`→改走下一步、`switchTab✗✗`→触发 hard 弹框「没能打开所属列表」），证明失败路径真的被触发和断言，不是只断言调用发生。
- d426 用真服务端（`call(who, {action})` 桥接 h83 的 api.main）跑通"待办→点开→是不是同一单号→办事→服务端状态变化→返回同实例"的全链（如 62-3h/3i/3j 核对库管待办指向同一张 O1、详情真取到 O1、返回是同一实例）。
- 现场重跑：`node lab/d425_t7_safe_exit.js` 全部通过（48 条，exit 0），`node lab/d426_t7_same_object.js` 全部通过（36 条，exit 0）。符合 Codex 第十轮 §三"同一对象能走通"要求，且明确写了"不许只断言调过 navigateTo"的自我约束并落实。
【已核无问题】

6. 改动标记
- go.js、detail/index.js、request/index.js、api.js、api/index.js 的每处改动均带 `// 2026-09-27 T7（61/62 §X-Y）` 或对应编号注释，注释后没有跟代码，格式符合要求。
【已核无问题】

未发现违规项，无遗留存疑项。

补充说明（非违规，供参考）：本提交范围严格对应落实单 T7 一项，未跨做 T5/T6/T8 等其他项，符合「同一文件先后改、不并发」的顺序要求。

