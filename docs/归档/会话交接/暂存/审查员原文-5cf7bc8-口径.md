# 口径审核员原文 · 5cf7bc8（照贴，未改）

结论：存疑（有两处需要审核/业务拍板确认，其余已核无问题；未发现明确违规）

【存疑】
1. tools/t5_outscan.js:64（p1 1a 处置文案）——`'运维整张撤回；客户要出库等开闸后重提'`
   - 这正是任务要点2点名的例句。虽然"运维整张撤回"是既有能力（cloudfunctions/api/index.js:2153 注释"56d ⑦：停在 voiding 的也给运维「整张撤回」"），但扫描工具把它写成"处置"（即指示现在就做的动作），而不是单纯陈述现状供人判断。半成品申请（writing/voiding）是否要在关闸期间被主动撤销，这是业务口径要不要现在执行的问题，建议改成陈述句（"这张申请写了一半，运维可整张撤回"）交审核/库管定夺，不要在脚本产出物里预先写成指令。

2. tools/t5_outscan.js:83（p4a 处置文案）——`'库管核对；差异关掉前这单不出库'`
   - 同样是任务要点2点名的例句。翻遍 cloudfunctions/api/index.js 的 diff_cases 相关逻辑（结案 11022/11064/11236 等），目前代码里**没有**"未核差异挡出库"这条闸——这是扫描脚本自拟的新业务规则，不是对现状的陈述，而是替业务定了一条尚不存在的拦截口径。按开工必读口径1"事前可以拦、事后只能记"，出库尚未发生、拦是允许的，但"拦不拦"应由业务/审核判定后落实为代码闸，不该由只读扫描脚本的输出文案单方面下结论。建议把处置文字改为客观描述（"库管核对差异"），去掉"差异关掉前这单不出库"这句指令性结论，或明确标注"是否挡出库待审核定"。

3. tools/t5_outscan.js:23（curOf 对通知单状态的判定）——`c && c.status === 'active' ? c : null`
   - cloudfunctions/api/custstock.js 的通知单状态机是 draft → active → voiding → void（voiding 表示"已发出的通知单正在走现场停用确认，尚未真正失效"，见 index.js:10196、10223、10288）。curOf 把 voiding 状态一律当"无当前通知单"处理：
     - 若某单停在 keeper_export 且当前通知单是 voiding（还没走到"现场已停用"确认），会被 1c 分支误判为"已受理没导通知单"（tools/t5_outscan.js:57），处置文案写"库管不导通知单，开闸后照常"——但实际这张单已经发出过一份通知单，正等现场核实作废，文案会误导库管以为压根没发过通知单，漏了 Codex §二.1 要求的"已经发出去的文件…必须通知库管、闻喜库核单停放或换单"。
     - 若单在 wenxi_pending/keeper_confirm（3a/3b）且当前通知单是 voiding，虽仍会进第 3 类（分类不看 curOf），但 verText(n) 会显示"无"（tools/t5_outscan.js:26,68-70），丢失了这张在途通知单的版次和文件尾号，库管/闻喜库核单时缺关键定位信息。
   - 建议：curOf 判定放宽到 `status === 'active' || status === 'voiding'`（都算"文件已发出、尚未确认失效"），或至少在 verText/分类里对 voiding 单独标注，不要和"没有通知单"混同。这处偏差可能导致该通知的单被漏通知或通知信息不全，建议提交人补一版或经审核决定是否接受现状。

【已核无问题】
- 四类扫描覆盖：历史半成品（cust_stock_applies writing/voiding + jobs applying + keeper_export 无有效通知单）、已导出通知单（keeper_export 有当前通知单）、在途车辆（wenxi_pending/keeper_confirm，exception 看 prevState）、未核差异（diff_cases bizType=custstock，status open/review）——四类均覆盖，每行都带处置列（d423-8 有断言）。
- 状态归类与 cloudfunctions/api/custstock.js 状态机（FLOW 表，index.js 19-57）逐一比对一致：applying/keeper_export/wenxi_pending/keeper_confirm 的转移关系、exception 用 prevState 归桶（effStatus/stLabel）与 custstock.js:85-103 的 BUCKET 归类逻辑口径一致；入库单（direction!=='out'）被正确排除（1、2、3 类只看 outs；4 类区分 4a 出库/4b 入库但两者都列出，未遗漏）。
- 字段命名核对：wenxiBills（index.js:159 等）、pauseAgreed（index.js:8787起）、csNoticesOf/csCurNotice（custstock.js:376-380，含老式单字段 exported/noticeFileID 兼容）均与真实 schema 一致，d423 桩库对老样式通知单（ex3）也有覆盖。
- "扫描失败不当零"：missingCol(-502005) 与真实读错误分开处理（tools/t5_outscan.js:14,17-19），读失败记入各类"没读出来"、汇总标"作废重跑"、退出码 2，两份通知清单标"清单不全"（tools/t5_outscan.js:112-116,118-124）；集合不存在按 0 件计且单独记一行，不算失败——与 Codex 原文"扫描失败不能视为没有历史问题"一致。d423-13/14/15 有对应反证（读整表错、读子表错、单挂错、集合不存在四种场景全覆盖）。
- 已发出文件的通知义务：第 2 类（已导出通知单）、第 3 类（在途车辆）都同时写入"通知库管"和"通知闻喜库"两份清单（tools/t5_outscan.js:74-81），出库方向未核差异只通知库管、入库差异不通知（tools/t5_outscan.js:88-92，d423-10 有断言）——落实了 Codex "必须通知库管、闻喜库核单停放或换单"的要求。
- 只读性：源码无 add/update/set/remove/delete 调用，不引 wx-server-sdk 云函数入口（d423-17 用正则断言源码）；readAll 走 skip/limit 100 分页只读（tools/cust_ledger_check.js:19-27），d423-16 验证超 100 条翻页读全；d423-1 用"跑完桩库一条没变"的 JSON 快照对比验证真只读。
- 不泄露隐私：不出现 customerName/driverPhone/driverName/customerOpenid 字段读取（tools/t5_outscan.js 全文 grep 只在注释里提到这些词），文件链接只取 tail12，d423-11 用正则断言七个输出文件里没有电话号、姓名、openid、完整 cloud:// 链接。
- 冻结项核查：本次提交 diff 只涉及 tools/t5_outscan.js（新增）、lab/d423_t5_outscan.js（新增）、docs/会话交接/代码.md 和 docs/改动文件清单-20260918.md 的追加段，未触碰 miniprogram/utils/role.js（ROLE_TABS）、看板 stock 页结构、pages/wxtask、agreement/index.js:24 等冻结项。
- 改动标记与清单同步：tools/t5_outscan.js:1 与 lab/d423_t5_outscan.js:1 均有"2026-09-27 T5③（Codex 第十轮 §二.1）"改动注释；docs/改动文件清单-20260918.md 已追加对应一节（四类范围、通知库管/闻喜库、读失败处理、d423 20 条），docs/会话交接/代码.md 交接记录已同步更新"T5③ 已提交"及下一步安排。

建议：若审核认可两处文案属于代码自拟、需要业务/审核过一遍再定，请提交人（或下一次改动）把 1a/4a 处置文案改为陈述句、并修一下 curOf 对 voiding 状态通知单的识别，再重新提交打勾；本次不建议直接打勾通过。
