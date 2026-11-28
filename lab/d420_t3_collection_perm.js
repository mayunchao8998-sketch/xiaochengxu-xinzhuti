// d420 · 2026-09-27 代码：T3①（Codex 第十轮 §二.5）权限实防——按实际集合清单逐个核
// ① 小程序端零直连：没有 wx.cloud.database / .collection( / cloud['database'] 这类写法（控制台规则「所有用户不可读写」之后前端直读会全挂，这里先在源码拦住）
// ② 在用云函数碰到的集合 = 下面钉死的清单（新加一个集合、改一个名，这里就红，得先补上线操作单的建集合和权限）
// ③ 变量名调 collection 的地方个数钉死（新加动态调用要先人工核它能碰哪些集合）
// ④ 未登录、越权角色的拒绝反证见 d418（全动作扫）、d419（客户白名单）；需要直读的例外：无（前端一处都没有）
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1');
const walk = (d, out) => { for (const f of fs.readdirSync(d)) { if (f === 'node_modules' || f === 'miniprogram_npm') continue; const q = path.join(d, f); if (fs.statSync(q).isDirectory()) walk(q, out); else if (f.endsWith('.js')) out.push(q); } return out; };
// 2026-10-03 aitrade（AI 贸易 T01）加进在用云函数：它自己的鉴权由 lab/aitrade/auth.test.js 管，不碰业务集合（集合清单里它没出现）
// 2026-11-15 问1081 d420 查红：expertIngest（问981／1019 Muse 推专家观点）、marketBrief（问1064～1068 行情分析）早已在用并已部署，LIVE 补两家，它们碰的集合进下面 PIN
const LIVE = ['ai', 'aitrade', 'api', 'dailyExportMail', 'expertIngest', 'export', 'marketBrief', 'settle'];
// 钉死清单：集合 → 哪些云函数碰（与上线操作单 A16 逐项对）
const PIN = {
  internal_calls: 'ai,api,export',   // 2026-11-11 问876：云函数互调的一次性本人身份条（shared/itk.js；export／ai 发、api／export／ai 收并当场删）；权限「所有用户不可读写」，只经云函数；须新建，已登记部署补登文档
  ai_toolcfg: 'ai',   // 2026-11-15 问1081 补登：问1029-11 工具说明／选工具词表／守则版本（ai_toolcfg/V_<ver> 不可变版本文档，指针 aiconfig/CONFIG.toolVer）；只经 ai 读写
  expert_views: 'ai,expertIngest',   // 2026-11-15 问1081 补登：问981 专家观点（外部参考），expertIngest 写、ai 只读与下架；不碰指导价、不动钱和库存（marketBrief 经 readAll 只读，见下 DYN）
  ai_prog: 'ai',   // 2026-11-17 问1158 补登：问1093-05 问AI 等待时的工具进度（ai/liveprog.js 写 lp_<rid>、aiProg 只读本人那一条）；首次写入自动建，线上 11-17 核过尚未建，权限「所有用户不可读写」，已登记 docs/部署-新建集合补登-20261024.md 追加段
  market_news: 'expertIngest,marketBrief',   // 2026-11-17 问1158 补登：问1131／1133 Muse 推送山西钢厂热点与政策新闻，expertIngest 写（kind:news）、marketBrief 只读（brief.js 读最近 48 小时）；首次写入自动建，线上 11-17 核过尚未建，权限「所有用户不可读写」，已登记同上
  expert_rejected: 'expertIngest', expert_ingest_cnt: 'expertIngest', market_data: 'expertIngest',   // 2026-11-15 问1081 补登：问981／1066 Muse 推送的被退回记录、限流计数、行情数据点；只经 expertIngest（HTTP 入口凭 X-Ingest-Key），所有用户不可读写，已登记部署清单（问1019 核实账）
  market_briefs: 'ai',   // 2026-11-22 问1184-03 补登：问1196-02 ai/briefoutlook.js 只读当天行情分析稿（doc(today).get，读失败回 null）；写入在 marketBrief 云函数（传参入口，已计在 DYN 里），所有用户不可读写
  ai_chip: 'ai',   // 2026-11-12 问629⑤ 追问胶囊点击留痕：ai 写（chiptick.js 的 COLLS 并入 AI_COLLS）、aiStats 只对运维读；只存 day／k／at 三个字段，不存问句和人；须新建，所有用户不可读写
  ai_traces: 'ai',   // 2026-11-07 问650 全过程留痕：ai 写（trace.js 的 COLLS 并入 AI_COLLS）；开关 traceOn 默认关，无任何读口，离线导出
  // 上线当天方案 20261004 第4步已登记；站内通知与客户预付台账、寄存数量导出已合入。
  cust_credit_ledger: 'ai,aitrade,api',   // 2026-10-16 G22～G29：aitrade/remind.js 只读（BIZ_READ 白名单）取预付额度
  notices: 'api', unit_stock_bal: 'dailyExportMail', unit_stock_jobs: 'dailyExportMail',
  auditMiss: 'api,settle', batchPnlVouchers: 'api,export', binder_marks: 'ai,api,export', bizIntents: 'api', counters: 'api,dailyExportMail,settle',
  cust_stock_applies: 'api', customer_stock_jobs: 'ai,api,dailyExportMail,export,settle', customer_stock_ledger: 'api,dailyExportMail,export',
  diff_cases: 'api,dailyExportMail,export', exports: 'api,dailyExportMail,export', inbound_holds: 'api', millstock: 'ai,api,dailyExportMail',
  oplogs: 'ai,api,settle', orders: 'ai,api,dailyExportMail,export,settle', pendingReassign: 'api', plans: 'ai,api,dailyExportMail,export',   // 2026-11-15 问1081：export 只读（index.js 按 pid doc().get 取计划，问1004-15 起）
 
  prices: 'ai,api,dailyExportMail,export,settle', recon_exceptions: 'ai,api,settle',   // 2026-11-15 问1081：ai 只读（reconex.js 问953-B7 库房对账异常，data.js 白名单只读）
  reqResults: 'api,settle', reqVerify: 'aitrade,api', requests: 'api',
  market_quotes: 'ai',   // 2026-10-19 问088 L273/L403～L405：外网参考行情缓存，ai 读写（定时 marketFetch 写、getMarketRef 读）；只作参考，不进任何业务口径；须新建，所有用户不可读写
  uc_week_snap: 'ai',   // 2026-10-03 V1-3 甲①：上一整周封存快照；上线操作单 A16 已补（30 个）。api 用 UCW.COLL 变量名碰它，计入下面 DYN 的 api/index.js +2（ucWeekGet 读、ucWeekSeal 写，人工核过只碰这一个集合）
  field_registry_alarms: 'api',   // 2026-10-04 V1-3 U24：字段登记持久报警（只存规则元数据，不存业务值）；仅云函数读写，读出口 qFieldAlerts 只给运维；上线操作单 A16 已补（31 个）
  weekly_report_snap: 'ai,api',   // 2026-10-04 周报 FIFO 服务端：封存周报快照（定时封存写、qWeeklyReport 读）；上线操作单 A16 已补（32 个）
  ai_trade_requests: 'api',   // 2026-10-09 §三 安排核实 B：api 运维核实 AI 提交时按件读、条件改 AI 请求日志（aitrade 自家集合，aitrade 经 store 白名单碰，不另建）；reqVerify 加 aitrade：AI 结果未明只经 store 窄口 add rv_ai_ 件
  switches: 'ai,aitrade,api,export,settle',   // 2026-10-11 审核（终审修复后判据对齐）：共同停写闸接进 aitrade 入口，它只读 switches 的 entry 一条
  users: 'ai,api,dailyExportMail,export,marketBrief,settle',   // 2026-11-15 问1081：marketBrief 只读按 openid 认人（findUsers）
  ai_trade_config: 'ai',   // 2026-10-12 领导 AI 额度：读智能体配置 CONFIG 的 responsibility.companyDeciders 当「指定人员」名单（只读，集合 aitrade 已建，不另建）
  ai_trade_runs: 'ai', ai_trade_outbox: 'ai,api', ai_trade_tasks: 'ai,api',   // 2026-10-18 问085 核：ai 的 mine.js 只读本人名下待办条数（count，P82-2「我的数」5d7b4367，10-17 起）；2026-10-16 合并：api 只读 outbox（G10～G14 按本人 userId＋sentDay 数今天已推几条，与站外共数，e6129bc3）
  // 2026-10-17 审核 +6：ai_sessions（N15 问 AI 历史会话，ai 读写）、ops_job_runs（N01 运维健康）、inv_selfcheck（N02 库存自检）、usage_week／usage_active（N03 使用记录周表）——五个新集合已登记部署清单「先建集合」；ai_trade_tasks 是 aitrade 现有集合，api 的 usage.js 只读 decide 任务计数
  ai_sessions: 'ai', ops_job_runs: 'api', inv_selfcheck: 'api', usage_week: 'api', usage_active: 'api',
  ext_consignors: 'api,settle', ext_fee_bills: 'api',   // 2026-10-17 外部单位寄存（c70f026f）：名册与仓储费账单，api 读写；settle 的 shipImport 只读名册（按全称认外部货主）；须新建，已登记 docs/部署清单-20261016.md、控制台待办.md 第二节乙
  ai_exam_runs: 'ai',   // 2026-10-17 Q10 混元评测入口：模型考试记录，ai 读写、只运维发起；须新建，已登记部署清单与集合权限清单
  ai_memory: 'ai,api',   // 2026-10-18 问085 AI 页第二批：「AI 记住的」，ai 只写用户明说要记的话并读本人最近 5 条（memory.js），api 读删本人（只认本人 userId，隔离见 d2646／d2647）；须新建，已登记部署清单
  ai_remind_pref: 'api',   // 2026-10-18 问085-z 乙：自定时提醒偏好，_id＝用户 id；api 读写本人；aitrade 推送前经 store.biz（BIZ_READ 白名单）只读本人一条（notify.processOne，d2648 钉死），静态扫描看不见这条路；须新建，已登记部署清单
  ai_cust_profile: 'ai',   // 2026-10-23 问088 L425 客户档案：api 的 actCustProfile 经 CP.COLL（api/custprof.js 常量）读写，计入下面 DYN 的 api/index.js +6（list／get／clear／save 的 where／doc／remove／count／set 六处，人工核过只碰这一个集合）；ai/custprof.js 只读本人 userId；角色只给业务经理、公司领导、运维，查看别人档案仅运维和不限单位的公司领导，改只本人；须新建，所有用户不可读写
  inv_apply: 'api',   // 2026-10-19 问088 L407 开票申请：api 的 qInvDraft／submitInvApply 读写，仅业务经理提交（运维看全部，业务经理限本人名下 salesOpenid），不动单据、不标已开票、不涉及应收；须新建，所有用户不可读写
  rule_drafts: 'api',   // 2026-10-23 问088 L437 访谈式规则草稿：api 读写；提交限公司领导、物采、运维（不限单位），审核只运维，通过才经 setRemindCfg 同一条校验写 aiconfig；读出口公司领导和运维看全部、物采只看本人；须新建，所有用户不可读写
  cust_pay_keys: 'api',   // 2026-11-07 问658-3 记打款凭证号占位（固定 _id 先占位再写，同号第二笔失败即拦），只经 api 的 custbook.js 读写；须新建，所有用户不可读写
  settle_batches: 'settle',   // 2026-11-06 问600 人工结算批（出入库单），只经 settle 的 index.js／iobill.js 读写（IOB_COL），按单位、种类过滤；须新建，所有用户不可读写
  cust_books: 'api', cust_pays: 'api',   // 2026-11-06 问597 集采、本部按客户分预付／赊销两本账：cust_books（单位＋客户一份赊销额度及改动历史）、cust_pays（打款批次只追加），只经 api 的 custbook.js 读写，设额度、记打款只给两类领导和运维、只认本单位客户档
  plan_drafts: 'api',   // 2026-11-04 问560＋问561 提计划草稿（云端、跟账号走、每人每本账最多 5 份）：只经 api 的 qPlanDrafts／savePlanDraft／delPlanDraft 读写，按 uid＋book 隔离
  ar_entries: 'api,export', ar_follow: 'export', ar_terms: 'api',   // 2026-11-06 问597：custbook.js 经 readAll(E) 直读 ar_entries，api 计入；2026-11-03 问451 应收台账（只追加流水、催收跟进、账期），集采／本部专用：api 读写，export 只读出台账／对账单／账龄
  ai_metric_gaps: 'ai', ai_metric_drafts: 'ai',   // 2026-10-24 审核问092-14：问089-5-07 缺口记录、指标草稿（656bc5b5），metricgap.js 用 COLLS 数组常量、经 aiColl 传参写库，原扫描看不见；下面补扫 COLLS 数组字面量；须新建，所有用户不可读写
  aijobs: 'ai',   // 2026-10-16 J09（a390c3fd）长任务断点表，ai 读写；api qTaskIndex 的任务中心条目由它投影，不直接碰集合
     // 2026-10-10 E18（de57abae）：ai 的 aiRunStatus 只读 aitrade 自家集合（RUN_scan 一件、outbox 最新 accepted/refused 各一条），集合 aitrade 已建，不另建
  ailogs: 'ai', aichecks: 'ai', aipredicts: 'ai', aidocs: 'ai', aidaily: 'ai', aiconfig: 'ai,api',   // 2026-10-16 提醒门槛 aiconfig/CONFIG.remind：api 的 setRemindCfg 写（只并 remind 子字段）、qRemindCfg 读，ai 侧只读
};
// 变量名调 collection 的地方（人工核过能碰什么）：文件 → 个数
const DYN = {
  'ai/data.js': 1,               // all(coll)：调用处全是字面量或 C.xxx，下面一并收
  'ai/index.js': 1,              // col(name)：name 只取 C 表
  'api/custbook.js': 5,          // 2026-11-06 问597：readAll(col) 分页读、addOnce(col) 追加写、hit(col) 判客户档 limit(1) 读；col 只取本文件常量 BK／PY／E（cust_books／cust_pays／ar_entries）和字面量 ar_terms／plans／orders，人工核过
  // 2026-11-07 问698-9 4→5：inArchive 新增 same(col,…) 按 ck 统一比较，调用只传字面量 'plans'／'orders' 两处（人工核过），只读 limit 1000
  // 2026-11-07 问703 3→4：问686 加自动建集合后 addOnce 里多一处 EC.withCol 包住的 collection(col).add，与原 else 分支同一 col；逐处核过 4 处调用的 col 只取 BK／PY／PK／E 与 plans／orders／ar_terms，调用处的 where 全带 ownerUnit／stockOwner 或按含单位摘要的 _id，没有放宽隔离
  'api/arbook.js': 2,            // 2026-11-03 问451 应收台账：读写 ar_entries／ar_follow／ar_terms 三个集合，名字只从本文件常量 E／F／T 传入（分页读 1 处、追加写 1 处；账期 doc 读写走 T），人工核过；静态只见 export 字面量，故上表 ar_entries／ar_follow 钉 export
  'api/index.js': 30,            // 2026-11-03 23→30 之外 +1：actWxUpload 全部上传后的 db.collection(ORDERS).doc(id).get()（问451 应收入账取单，ORDERS 恒为 orders，人工核过）；// 2026-10-23 23→29：+6 actCustProfile 里的 db.collection(CP.COLL)（问088 L425，CP.COLL 恒为 'ai_cust_profile'，见 api/custprof.js，人工核过）；// 2026-10-18 22→23：+1 readAllCollRef(coll)（问084 方案A 6230eca4，分段并行全量读；coll 只收 readAll 调用处传入的集合名常量或集合引用，只读）；2026-10-17 审核 19→22：+3 Z03（476e8662）单位改名 orgRenameRun 的 pages(coll) 读与 c.coll 两处写，coll 只取 ORG_RENAME_COLS 固定枚举（orders/plans/requests/users/unit_stock_*/ai_trade_tasks/outbox/results），人工核过
  'api/usage.js': 1,             // 2026-10-17 审核：N03 weekTable 的 db.collection(usersColl)，调用处只传 USERS 常量，只读 count            // 2026-10-10 审核 18→19：+1 lostWhy 的 db.collection(coll)（c5f83185 F1，coll 只传 ORDERS／PLANS 常量，只读 doc 判原因）
                                //            // 通知 noticeDoc/noticeGate 2（noticeColl固定枚举）；任务投影 UNIT_RUNTIME.COL 1；resolveBiz user/reqverify 1。其余12保持。
                                 // 2026-10-10 B路 16→18（逐个核过）：+1 reqVerifyTarget 的 db.collection(ucol)（fdccec8b U-5，ucol 只能取 REQ_UNIT_T 三个固定值 unit_stock_jobs/fixes/diffs，读 where _id）；+1 UNIT_RUNTIME.COL.diffs 单条读（526fa434，固定常量）
  'api/unitstock_runtime.js': 1, // 2026-10-04 寄存货：事务内 counters 与 U.COL.jobs（单位寄存任务集合，固定常量）；人工核过
  'ai/failist.js': 1,            // 2026-10-31 问165 失败明细：one(dbc, coll, id) 只 doc().get，调用处三处全是字面量 ai_trade_tasks／ai_trade_cases／users，只取 caseId、type、name；分公司科室领导在 index.js qFailList 拒；人工核过
  'ai/weekly_sources.js': 1,     // 2026-10-24 问094-6-24：api/weekly_sources.js 的只读副本（names 固定 orders/prices/plans/users/millstock，只 count/get），供实时周报快照；人工核过
  'api/weeklyseal.js': 2,       // 2026-10-24 问094-6-26：封存写库从 weeklyreport.js 挪来，add／doc().get 两处，集合名固定是 weekly_report_snap（COLL），人工核过
  'api/weekly_sources.js': 1,    // 2026-10-04 周报来源读：names 固定 orders/prices/plans/users/millstock，只读
                                 // 2026-09-28 0929 定版候选 3：+1 overdueSweep 局部 odClaim(coll)（dc28962 存疑 2 先占标记）——调用处 6 处：COLL[kind]×2（COLL 只有 orders / plans / customer_stock_jobs / requests，kind 只来自本函数 items 的四个字面量）、CUST_STOCK_JOBS×2、ORDERS×2；
                                 // 原来的 collection(COLL[kind]) 带方括号，本演练的正则不算，所以个数从 6 变 7，碰的集合没多
  'aitrade/store.js': 4,         // 2026-10-10 B路 3→4：+1 事务内 bizDoc 的 t.collection(n)（793e7fa5，n 先过 BIZ_READ 白名单才读，否则抛 STORE_READ_DENIED，只读）； 2026-10-03 AI 贸易 T01：集合名进函数前过白名单（TRADE_COLLS 自家 ai_trade_* / BIZ_READ 业务只读名单），不在名单即抛 STORE_DENIED；人工核过
  'expertIngest/core.js': 1,     // 2026-11-15 问1081 补登：去重循环 for (coll of [VIEWS, REJECTED]) 的 doc().get，只读，集合名只取这两个常量（人工核过）
  'marketBrief/index.js': 4,     // 2026-11-15 问1081 补登：readAll／getDoc／setDoc／latest 四个传参入口；调用处（brief.js）只传 expert_views／prices／orders／plans／market_data（只读）和 market_briefs（getDoc／setDoc／latest，行情分析日文档，写只在此），人工核过
  'api/reqcore.js': 6,           // 事务包装 n×2、补记 col×4：集合名都来自上层静态调用
  'settle/reqcore.js': 6,        // 同上（与 api/reqcore.js 逐字镜像）
  'dailyExportMail/report.js': 1, // loadAll(coll)：ORDERS / PRICES
  'export/index.js': 1,          // 2026-10-03 A2-4 readById(coll)（人工核过：调用处只有 'users'、'orders' 字面量，只读、按 _id 游标）
  'dailyExportMail/exportCore.js': 1, // 同上（与 export 同一个 readById：'users'、'orders'）
};
(async () => {
  console.log('\n【d420】T3① 集合清单与前端零直连');
  // ① 小程序端
  const mp = walk(path.join(ROOT, 'miniprogram'), []);
  const hit = [];
  for (const f of mp) {
    const t = strip(fs.readFileSync(f, 'utf8'));
    // 2026-09-27 审核 5gp：兜底——解构后裸调 collection( 也拦
    if (/\bcloud\s*\.\s*database\b|\bcloud\s*\[\s*['"]database['"]\s*\]|\.collection\s*\(|(?<![.\w])collection\s*\(|\bdatabase\s*\(\s*\)/.test(t)) hit.push(path.relative(ROOT, f));
  }
  ok(mp.length > 50 && hit.length === 0, '★ 420-小程序端没有直连数据库（' + mp.length + ' 个 js）' + (hit.length ? '：' + hit.join('、') : ''));
  // ② 云函数集合清单
  const got = {}, dyn = {};
  for (const fn of LIVE) {
    for (const f of walk(path.join(ROOT, 'cloudfunctions', fn), [])) {
      const rel = path.relative(path.join(ROOT, 'cloudfunctions'), f);
      const t = strip(fs.readFileSync(f, 'utf8'));
      const K = {};
      for (const m of t.matchAll(/\b([A-Z][A-Z0-9_]*)\s*=\s*'([A-Za-z_]+)'/g)) K[m[1]] = m[2];
      for (const m of t.matchAll(/\b(?:const|let|var)\s+C\s*=\s*\{([^}]*)\}/g)) for (const mm of m[1].matchAll(/(\w+)\s*:\s*'([A-Za-z_]+)'/g)) K['C.' + mm[1]] = mm[2];
      const add = nm => { (got[nm] = got[nm] || new Set()).add(fn); };
      for (const m of t.matchAll(/collection\(\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_][\w.]*))\s*\)/g)) {
        const nm = m[1] || m[2] || K[m[3]];
        if (nm) add(nm); else dyn[rel] = (dyn[rel] || 0) + 1;
      }
      for (const m of t.matchAll(/\b(?:all|loadAll)\(\s*(?:'([A-Za-z_]+)'|([A-Z][A-Z0-9_]*|C\.\w+))\s*[,)]/g)) { const nm = m[1] || K[m[2]]; if (nm) add(nm); }
      // 2026-11-06 问597：custbook.js 经本文件 readAll(col)／addOnce(col)／hit(col) 传常量读写（DYN 已记 3 处），这三个调用的常量名也计入
      if (rel === path.join('api', 'custbook.js')) for (const m of t.matchAll(/\b(?:readAll|addOnce|hit)\(\s*(?:'([A-Za-z_]+)'|([A-Z][A-Z0-9_]*))\s*[,)]/g)) { const nm = m[1] || K[m[2]]; if (nm) add(nm); }
      // 2026-10-24 审核问092-14：集合名写在 COLLS = ['x','y'] 数组里、再传参调用的，也计入
      for (const m of t.matchAll(/\bCOLLS\s*=\s*\[([^\]]*)\]/g)) for (const mm of m[1].matchAll(/'([A-Za-z_]+)'/g)) add(mm[1]);
      if (K['C.logs']) Object.keys(K).filter(k => /^C\./.test(k)).forEach(k => add(K[k]));
    }
  }
  const G = {}; Object.keys(got).sort().forEach(k => { G[k] = [...got[k]].sort().join(','); });
  const extra = Object.keys(G).filter(k => !(k in PIN)), miss = Object.keys(PIN).filter(k => !(k in G)), diff = Object.keys(PIN).filter(k => k in G && G[k] !== PIN[k]);
  ok(!extra.length, '★ 420-没有清单外的集合' + (extra.length ? '：' + extra.map(k => k + '(' + G[k] + ')').join('、') : ''));
  ok(!miss.length, '420-清单里的集合都还在用' + (miss.length ? '；没人用了：' + miss.join('、') : ''));
  ok(!diff.length, '420-每个集合由哪些云函数碰和清单一致' + (diff.length ? '：' + diff.map(k => k + ' 现 ' + G[k] + ' 钉 ' + PIN[k]).join('；') : ''));
  ok(Object.keys(PIN).length === 77, '420-静态清单77个（11-22 问1184-03 +market_briefs 补登（问1196-02），旧值 76；11-17 问1158 +ai_prog／market_news 补登，旧值 74；11-15 问1081 +ai_toolcfg／expert_views／expert_rejected／expert_ingest_cnt／market_data 补登，旧值 69；11-12 +ai_chip 问629⑤ 追问胶囊点击留痕新建；旧值 68；11-11 +internal_calls 问876 云函数互调本人身份条新建；11-07 +settle_batches 问600 出入库单批次新建；11-07 +ai_traces 问650 全过程留痕新建；11-07 +cust_pay_keys 问658-3 凭证号占位新建；11-06 +cust_books／cust_pays 问597 客户两本账新建；11-04 +plan_drafts 问560 提计划草稿新建；11-03 +ar_entries／ar_follow／ar_terms 问451 应收台账新建；10-24 +ai_metric_gaps／ai_metric_drafts 问089-5-07 新建；10-23 +ai_cust_profile／inv_apply／rule_drafts 问088 L425／L407／L437 新建；10-19 +market_quotes 问088 外网参考行情新建；10-18 +ai_remind_pref 提醒偏好；10-18 +ai_memory 问085 AI 页第二批新建；10-17 +ai_exam_runs Q10 新建；10-17 +ext_consignors/ext_fee_bills 外部单位寄存新建；10-17 +ai_sessions/ops_job_runs/inv_selfcheck/usage_week/usage_active 新建、+ai_trade_tasks api 只读；10-16 +aijobs，J09 ai 读写；10-12 +ai_trade_config，ai 只读；10-10 +ai_trade_runs/ai_trade_outbox，aitrade 现有集合，ai 只读）（10-09 ai_trade_requests 是 aitrade 现有集合，api 新碰，不用新建），新增四项已在上线方案登记（动态寄存集合另由固定COL枚举约束）');
  // ③ 动态调用个数
  const dk = [...new Set(Object.keys(dyn).concat(Object.keys(DYN)))].sort();
  const dd = dk.filter(k => (dyn[k] || 0) !== (DYN[k] || 0));
  ok(!dd.length, '★ 420-变量名调 collection 的地方个数不变（新加的要先人工核）' + (dd.length ? '：' + dd.map(k => k + ' 现 ' + (dyn[k] || 0) + ' 钉 ' + (DYN[k] || 0)).join('；') : ''));
  // 2026-09-27 审核复核 a67d484：orderManualOpen 局部 rd(c) 的集合名按调用处逐个核——第一参数只许 PLANS、ORDERS 常量（PLANS×2、ORDERS×1），别的名字、字面量、表达式都红；rd 不许当值传出去
  {
    const api = strip(fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8'));
    const K = {}; for (const m of api.matchAll(/\b([A-Z][A-Z0-9_]*)\s*=\s*'([A-Za-z_]+)'/g)) K[m[1]] = m[2];
    const heads = [...api.matchAll(/\basync function orderManualOpen\s*\(/g)];
    const s = heads.length === 1 ? heads[0].index : -1, e = s < 0 ? -1 : api.indexOf('\n}\n', s);
    const body = s < 0 || e < 0 ? '' : api.slice(s, e);
    const defs = [...body.matchAll(/\bconst rd = async function \(c, k\) \{ try \{ const g = await db\.collection\(c\)\.doc\(String\(k\)\)\.get\(\);/g)].length;
    const refs = [...body.matchAll(/\brd\b/g)].length;
    const calls = [...body.matchAll(/\brd\s*\(\s*([^,)]*)/g)].map(m => m[1].trim());
    const got = calls.slice().sort().join(',');
    ok(body && defs === 1 && refs === calls.length + 1 && got === 'ORDERS,PLANS,PLANS' && K.PLANS === 'plans' && K.ORDERS === 'orders',
      '★ 420-orderManualOpen 的 rd( 只读 PLANS×2、ORDERS×1（现 ' + (body ? calls.join('、') || '无' : '找不到函数') + '；定义 ' + defs + '、引用 ' + refs + '）');
  }
  // ④ 在用云函数就这八个（迁移类一次性函数不在上线清单内另核；新增云函数这里红）
  const fns = fs.readdirSync(path.join(ROOT, 'cloudfunctions')).filter(d => fs.existsSync(path.join(ROOT, 'cloudfunctions', d, 'index.js')) && !/^_|^migrate/.test(d)).sort();
  ok(fns.join(',') === LIVE.slice().sort().join(','), '420-在用云函数就 ai、aitrade、api、dailyExportMail、expertIngest、export、marketBrief、settle（现 ' + fns.join('、') + '）');
  console.log('\n' + (bad ? '❌ ' + bad + ' 条没过（共 ' + n + '）' : '✅ 全部 ' + n + ' 条通过'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
