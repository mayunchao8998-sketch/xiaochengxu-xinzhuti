# 口径审核员原文 · 7affb5b

审核提交 7affb5b（d424 T5④转人工出口 + E-4补丁），结论：**通过，无违规**，两处存疑。

【已核无问题】
1. 冻结清单：ROLE_TABS（miniprogram/utils/role.js）、agreement/index.js:24、看板首屏、闻喜库 wxtask 均未出现在本次改动文件列表里——没碰。
2. 事前可以拦、事后只能记（DESIGN-SYSTEM §12.y）：`manualResolve`（cloudfunctions/api/index.js，actResolveDiff 分支）结案只写 diff_cases 一条记录，明确注释「不读不改原单、不写台账、不动占用」；d424 演练 T5④-5/5b/5c 反证结案后原单、台账、客户页占用字节对字节不变，T1 闸照旧拦下新出库申请。符合"已发生的事照实记、不拦"。
3. 单据两类改法/作废可恢复：本次改动未涉及封账字段改法或作废恢复逻辑，未触碰该口径。
4. 客户名不一致、预付额度作废：本次未新增批量改名或"作废本笔"功能。
5. 给 AI 加闸：本次未新增 AI 相关限制。
6. permtable.js 镜像：cloudfunctions/api/permtable.js 与 miniprogram/utils/permtable.js 两处 diff（reviewRetake 规则 + liveRetakeNoGap/csRetakePending 两个 when）逐字一致。
7. 幂等/请求键：openManual 已加入 REQ_MUST（走 reqId 强制闸）、REQ_ACT_CN、OLD_NO_ENTRY（旧前端无入口）、GUEST_ALLOW，四处同步，未见遗漏。
8. 转人工不参与冻结、不进 csFenceBump：`openDiff` 里 `frozen: o.freeze || null`，csFenceBumpSafe 只在 `kind === REPAIR_KIND` 时触发，转人工（DIFF_MANUAL_KIND）不会误判为"已核清"证据——与规格-T5④ §2 硬约束一致。
9. 客户可见字段：`diffGuestView` 只出编号/状态/岗位名/时间/结案结果，events 过滤内部字段；d424 演练 T5④-6 用正则断言不含依据文本、凭据号、处理人姓名/openid——与规格 §1"内部说明、处置原因、人员姓名不给"一致。
10. 反证�covered 规格-T5④ §5 七条（别家/低权限拒、同键重试回同件、结案不解禁、处置人不能自己复核、客户白名单、集合缺失/写失败不回成功）全部有对应 lab/d424_t5_manual_exit.js 断言。
11. E-4 §三1（endRetake 加 liveRetakeNoGap when）、§三2（cannotFixSales 进 acts 不进 permtable，避免 tableGate 按 own 拦代办人）、§九（库管待办"闻喜库申请重拍"、reviewCustRetake 加状态闸 CS_RT_STATES）均按规格原文实现，演练 E4-1~E4-3 覆盖。
12. 改动标记：diff 里每处改动都带 `// 2026-09-27 T5④/E-4 §x` 注释，行尾注释后未见混入代码。

【存疑】
1. miniprogram/pages/detail/index.js:1202 —— `if (this._guest || (meU4 && (meU4.role === 'keeper' || meU4.role === 'admin'))) moreL.push({ key: 'manual', t: '转人工' });` 对访客不带任何状态判断（对比同一段里"报差异"用 `this._guest ? j.status === 'completed' : ...` 限定已完成态）。规格-T5④人工异常出口-20260927.md §2"报告"行原文没写状态限制、只说"入口同报差异那一行"，所以现状字面不违反规格；但业务上这会让客户在任何状态（哪怕单子还没出问题）都能开一张"转人工"工单，与"转人工是暂停被拦时的出口"这一设计意图存在张力。建议向规格作者确认：是否要像"报差异"一样限定在有意义的状态（如 exception/paused 或收到 manual:true 之后），还是维持现状（永久可见、靠库管接单时甄别"其他"类工单）。
2. docs/_改动日志.txt、docs/待办-总表-20260923.md 目前都搜不到 T5④/E-4/openManual/转人工 相关条目——本次提交尚未回标进改动日志或待办总表。不确定是"审核过手后统一补登"的正常流程（本仓库近期几条提交如 ceef57f/e8bee57 显示确实是审核轮单独提交文档），还是遗漏，建议确认后续是否有补登计划。

以上两条均为存疑，非违规，供审核判定。
