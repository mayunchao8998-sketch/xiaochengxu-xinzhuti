// 2026-11-13 问1050（审核令）：w4 看板 pages/stock 基线 f9abc1d93 → 071e364ca，只换基线、判据一字不改（该提交只把 stock/index.js 一行 booksFor 实参恢复为按被代办人的岗位取账；wxtask／role.js 零差异）。
// 2026-11-13 合入 q1025fe（f9abc1d93，问1029-04／1046／1047／1048）进 hb（审核令）：w4 看板 pages/stock 基线 817618fa5 → f9abc1d93，只换基线，判据一字不改。pages/stock 唯一差异为 index.js 取数压缩同义（问1025 收尾 b149b6f68，bookTabs／setAllow／stock 取数），wxml／wxss 与看板首屏零差异，wxtask、role.js 零差异；原 q1025_d869_repin.patch 因 hb 已先换过一次基线无法直接打，按同一内容手工落同一处。
// 2026-11-13 问1025／问1026（审核令 11-13 换钉）：w4 看板 pages/stock 基线 8a8393e16 → 817618fa5（合入 q1025fe 的合并提交），只换基线，判据一字不改。差异只有 pages/stock/index.js 共 7 行：bookTabs 由 bookunits.booksFor 生成、CURBOOK.setAllow 兜底拒收越界账、员工降级回甲单块；首屏 wxml、wxss 零差异。
// 2026-11-13 问1029-13（审核令 11-13 换钉惯例）：w4 看板 pages/stock 引用的基线 5cdec09dc → 8a8393e16，只换基线，判据一字不改。逐段差异均有编号：问1021-10／-12（最近单据行「·」串数改数格：index.js trimSpecLine/specLine/specN/specPcs、wxml 两处行、wxss .rng* 数格样式）、问1021-12 返修（.rngd/.rngy 定宽）、问1021-13／-14（.rcalm/.rcald 上下内边距 4→8rpx）、问1004-35 前端半（bookTabs／bookTops 单位名取自 utils/bookunits.js，值不变）；看板首屏 hero／KPI／fbcard／grid（D14 段）零差异，wxtask、role.js 零差异。
// 2026-11-02 清红二1102 项9 问426/431/432/445/447（审核授权 11-02）：w4 看板 pages/stock 引用的基线换到 d1f6c974，只换基线，判据一字不改。
// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → a8e71caf（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 eec91ba4（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 2026-10-26 问146 授权改 pages/stock 三文件，只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。
// 2026-10-27 问108-P 第二轮：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// d869 · 2026-10-04 审核派三件（改为客户选单位、流水录入时间、已处理补注册申请）的红线守卫：
//   闻喜库一概不碰（pages/wxtask、pages/millstock、uploadWarehouseBill / uploadWenxiBill、wxTask 类接口和闻喜库角色）；
//   ROLE_TABS、utils/role.js、看板首屏（pages/stock）不动。对基线 117d150 逐文件比（git 读基线，比工作区）。
// 反证（临时副本，子进程重跑）：W1 给 pages/wxtask/index.js 末尾加一行注释 → w1 必须红。
// 2026-10-05 wint 终版合并（用户在主会话放行，逐条点允许）：只换比对基线，判定条件不变——
//   w3 role.js 基线 117d150 → c301a33c（库管页签 5→4「出入库」，10-04 用户定「库管出入库 5 收 4」）；
//   w4 看板 pages/stock 基线 117d150 → fbf98515（看板 K6 行扫光，10-04 用户放开看板首页只加动效光效）；
//   w5 改动行仍对 117d150 比，已逐行人工核过的命中行按「文件\t行」sha1 前 16 位登记在 W5_REVIEWED（52 行：注释、排除闻喜库角色的判断、
//      用户 10-05 定的「退闻喜库」分段调既有 returnOrderToWenxi、jobDto 缩进），不在单里的新命中行照旧红。
//   反证加 W3（role.js 加一行）、W4（stock wxml 加一行）、W5（api/index.js 加一行带 wxTask 的注释），各自目标项必须红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const CHILD = process.env.D869_CHILD === '1';
const BASE = '117d150';
const BASE_ROLE = '7b7b208ae';    // w3：问1184-02 删 T.custstock 定义行之后（该行 09-23 起不在 ROLE_TABS 里，审核 11-22 准换钉）；ROLE_TABS 整段另由 w3b 钉在 c301a33c
const BASE_ROLE_TABS = 'c301a33c';   // w3b：ROLE_TABS 对象整段逐字比（问1184-03 加严）
// 2026-10-06 wfa 只换基线（判定条件不变）：fbf98515 → ab20de66「看板首屏四幕＋外轮廓 v2 光带」。依据用户原话「首页这两个轮播图已经明确不要，为什么还在？
//   还有原来定的乔家大院和平遥，还有外轮廓的灯，怎么都没有」，审核派 wfa 改 pages/stock；ab20de66 是 fbf98515 之后唯一改 pages/stock 的提交。
// 2026-10-09 夜审核只换基线（判定条件不变）：ab20de66 → b19f818b。依据用户原话「统一 FIFO」（看板毛利改先进先出）；
//   pages/stock 只改 _renderKpi 利润明细浮层文字（出库成本标「先进先出」、有待核收入时多一行），首屏布局、wxml、wxss 零差异。
// 2026-10-10 审核只换基线（判定条件不变）：b19f818b → f2719f1d，K 路看板均价＝在库成本÷有价吨（Codex 10-10 §一，用户放行的均价），wxml 零改动
// 2026-10-10 审核合并 K＋Pe＋B 后只换基线（判定条件不变）：f2719f1d → 306fa549（wcs 上 K 合并提交；对 f2719f1d 的差异＝K-4 wxml 一处文字节点＋Pe 路 f7eddf33 index.wxss 动效，B 路已核 wxss 只此一处）（K-4，Codex 0003 §一 K-4 看板用价对账行如实写有价吨／未计价吨，属数字准确）。
//   与 f2719f1d 的全部差异：index.wxml 只一处——「用价对账」折叠区 diagps 文字节点 `{{item.left}} 吨 × {{item.avg}} ＝ {{item.amt}} 万元` → `{{item.line}}`（不加节点、不改布局、不在首屏）；
//   index.js 只 costRows 那段（加 ucSnap、return {…} 改 const row＋row.line 拼句）；wxss 零差异。理由：全无价 30 吨原渲染「0.000 吨 × 待定价 ＝ 0.000 万元」假等式
// 2026-10-11 终审复核 P1-X1/X2：只换基线 306fa549 → 4b0b1c3f（pages/stock/index.js 待核分支与负待核收入符号；wxml／wxss 零差异），判定条件不变。
// 2026-10-11 真机反馈：只换基线 4b0b1c3f → b274fe9d（pages/stock/index.wxml 乔家、平遥三处图 src 由 .webp 改 .png 并去 webp 属性，真机不渲染本地 webp；结构、wxss、js 零差异）
// 2026-10-11 用户令：只换基线 b274fe9d → e24969a1（看板在库合计旁涨跌百分比胶囊 hbadge 3 行全角色删除；pages/stock 其余文件与 wxml 其余行零差异）
// 2026-10-11 用户令：只换基线 e24969a1 → e77c7454（用户 10-11 令删看板涨跌胶囊（wxml 3 行＋wxss 死样式），pages/stock 其余零差异）
// 2026-10-17 审核：换基线 e77c7454 → eac6b153。中间各笔都是用户令或已定的功能／提速改动，逐行核过不动首屏结构：c4d42546 贸易分公司业务经理库存入口（原 SALESINV_OK 放行那几行）、56fc9646 用户令删「今日进出」车流块、60f4c53a R14 离页暂停动画与静默刷新、748b8901 用户令 K1/K2（specKey、盘螺不显示件数）、eac6b153 boardSnap 改异步写
// 2026-10-17 审核：再换 eac6b153 → e1f22abc。之后只两笔：bf76075c（d186，onShow 不重拉时把 onHide 清掉的测算加价重画回 +15，一行）、e1f22abc（d720，删用户令已删车流块留下的 .lanek/.lki/.lko/.lk-idle 死样式）
// 2026-10-24 问099 用户令（「库存是 0 的不显示，有了库存再显示」）：只换基线 e1f22abc → d792d88d（规格结存循环改 specsShow、空态跟随，js 加一行过滤；首屏结构、wxss 零差异），判定条件不变。
// 2026-10-25 问108-41：看板基线 4b12ea39 → 983ee781（stock 页 :310／:311 条件改 fund.rc、js 加 _fundSee；首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异），只换基线，判定不变
// 2026-10-24 问093-6 用户令（「预览通过，带编号写代码」）：只换基线 d792d88d → 4b12ea39（看板资金卡「用价对账」展开区由 .diag 换成 .rc 数格，js 加 recon 取数与排版、wxml 折叠区、wxss 新增 .rc 与删 .diag；首屏结构、闻喜库、ROLE_TABS 零差异），判定条件不变。
// 2026-10-25 问108-20／问093-6-02：只换基线 983ee781 → efe113a1（用价对账展开区 wxss 间距改 8 的倍数、recon.js 全未计价库龄出「—」；首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异），判定不变
// 2026-10-25 问108-13/14/15 Fable 裁定（依据 docs/设计/问108-领导板块经营视角审视-20261025 §2.3）：只换基线 efe113a1 → 8651d34b。pages/stock 改动：index.wxml 三处条件（fbcard 条件整句改为 fbReady && fundSee、进货价格格与趋势块撤 !bossOnly）＋KPI 利润卡副标一行改数格；index.js 加 fundSee 初值与 qBoot 后 setData；index.wxss 加 .kbgrid／.kbcell／.kbcl／.kbcn 四条。hero、grid 结构、其他格零差异，判定条件不变。
// 2026-10-25 问108-16／问108-18（用户看过预览说开工）：pages/stock 基线 8651d34b → ba324e88，只换基线、判定条件不变。差异只有规格结存点开五格（srow 外包 sblk、箭头、.sxg 五格、.stg 小签、.ust 未结算四格＋原胶囊条件加 !pendStat）、资金卡展开区按规格行块迁走（.gb 删）、js 加 specOpen／pendStat／toggleSpec 与 specsShow 挂 rc、wxss 增删对应样式；看板首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异。
// 2026-10-26 问123／问139／问142：只换基线 ba324e88 → dcc34c0a（未结算四格单位进标签与列宽、盘螺件数记 0 不进合计、.kmask 遮罩背景透明；首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异），判定不变；原 .kmask 文本放行随基线收回
// 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变（11-01 续合并取 m1030-all 新钉点）
const BASE_STOCK = '3cfd7b7f';   // 11-02 合并1102 重钉（审核令，Fable 核过）：看板 pages/stock 相对 b0548f24 的差只来自问426 乙＋问447 方案一（并入 q431 的未结算条居中也含在内，问431／432／445）；问416 已含于 b0548f24；首屏 D14 段零差异；只换基线，判据不变；上一钉 b0548f24 ——问416：代办按被代办人判筛选条、回包核对、序号守卫（只换基线，判据不变；首屏结构未动）；此前钉点 82fe878a——问329：三本账筛选条改灰轨道分段（仅 .bookbar／.bkpill 两处，行总高 128 不变）；此前钉点 f5576201（w4 看板毛利统一 FIFO 之后，原 ab20de66 四幕＋外轮廓光带）
const W5_REVIEWED = new Set([ 
  // 问1305-19（11-23 代码加宽 w5 范围到 shared＋tools，并关闭改名检测；以下为加宽后首次出现的命中，代码自核、待审核复核）：
  //   miniprogram 三处「改名搬家」（pages/add→add-tool、pages/planexport→pickup-tool、utils/aiTradeResults→pages/aitrade）关掉改名检测后表现为成对的 −／＋，行文逐字相同，不是新增逻辑；
  '0362fd62fb0737a8', '64ca37e1b7e55035', '0004f753cfd76e05', '1ce7eb63474c75f3', 'ea8db788a4bf3cb2', 'a25abf0273a3d069', 'e0b3576963f56688', '15b1e195da1b444d', 'f80cefef17489bcf', '7721650341c99832', 'dbc73bf2cafae35f', '681fb2966ec89930', 'a0b7591a8d53a583', '12b842380b7e2864', '2b548bc5a8ea4d67', 'ea5a85ad0789b3e8', '115879bc65e96b16', '9946b5859e4eb9d9', '7dfaaa5217abfe2b', '6acc7cd575430d01', '25b01859b322d63d', '2d62c76d367ae826', 'cf8baa6fca16ee68', '397f53b654a07c69', '727277feb0095acd', '2d10713df2069101',
  //   shared／tools：fifo.js 注释与 wxCounted 判断（问1081-05，10-25 用户定）、wbmismatch.js 只读订单已存凭证、writegate.js 写闸分类（闻喜库四个动作归「照常」，全停时闻喜库照旧能干活）、
  //   tools 下生成器与厂边库同步脚本里的文案、示例行、库名常量；没有一处改闻喜库页面或其云函数入口。
  '90db18a0d3c1e2b9', '359e00f6311e486a', '15bf02ff47d0f11d', '057a92d4f134bd12', '0dc86d7c9ad922db', 'c775fdf4bee9a8f8', '19a2ea730dec5949', 'f354c835f3528239', 'bcb567182d7fa8c3', 'b47f3cc2768d8f5a', '1ede4e6127901f06', '5f35b16a8f02c799', '567cd31a6f4fc1b2', '0a3a7d268419fa87', 'dda244c9623c7513', '0b4ae9884c1d6b7d', 'a766a7cc11124c0d', '140e2e3f04442fb2', 'cf98918e3756bb55', 'f163cce9177e1d18', 'a681ed256934b3d3', 'd4694e307920dd88', '171edc87d727a979', 'c9e5dd3b916a3cec', 'b12ec9342d994374', 'fe3a74a61ca848ac', '9574106877076898', '1dc08ff122499bc8', '1cce8be623c890e0', 'f2282248d2b795a3', 'f74c2bab7f4ddd18', '47507cf934ad979d', '9dafed70216d7c5f',
  'd87bd5ef98327fc8', // 问1184-03 审核 11-22 已核：pages/unitstock/index.js 删页带出的一行删除注释（句末「闻喜库不进这页」），不涉闻喜库逻辑，规则不放宽
  'b31bca10b5abcedd', // 问1226-16 审核已核：export/index.js 运营报告 orgName 一行，bookView 只在集采／本部且有权时为真，其余与改前表达式一字不差，闻喜库分支语义不变
  'ce573375e646a1fb', // 问894 审核 11-11 已裁合规：export/oprreport.js:83 报告注脚固定文案「出库数量一律以闻喜库现场所填数量为准」，仅文字，不调闻喜库口、不写
  '3fa56ca3a776d731', // 问495（d4800）审核已核：cloudfunctions/ai/preroute.js 一行注释，句中点名「闻喜库」只是举例说明预取范围词，不调闻喜库口、不碰其页面和逻辑
  // 问599 审核核过 11-06：cloudfunctions/ai/capq.js 三行只读引用（单据拍齐注释、只读出库单已存 wenxiBills 凭证、排除闻喜库角色），不调闻喜库口、不写闻喜库数据
  'cd65e9cd6268e29e', 'b46742975a44c2a0', '3763db1841b7dc47',
  'ffc93ec6623349f7', // W14e extconsign.js 进度链节点标签「闻喜库已拍」：只读订单 wxStatus 状态显示，不调闻喜库任何口、不写
  // 11-01 问363（用户：出库最后必须以闻喜库为准）：内部寄存出库吨数改读闻喜库已填数；以下命中行均为 stockagg／consignrep／export／api 的注释、提示语和「已填」判断，只读订单 wxStatus／wbConfirmed，不调闻喜库任何口、不写闻喜库（lab/d5044 钉住），pages/wxtask 一字未动
  'd8c24ed6ef96df0d', 'beec880b82409793', 'dd725aa14110b693', '3c09a6bbc0b6d010', 'c748a1e4e87c7d55', 'c97e2db0235b1821', 'acd751f5504b40d9', '3c49d1baa66969f8', '14f2fd260f4d7a84', 'b4e7566e393eb189', 'eaa8fcbb4ca633d0', '98e3710abd05bf8c', 'eed6097df520adce', 'd80f13c5c8e8a3f4', '043dedb1c6e6b042', '82ef2fc2ccd75a75', '301484f9ecf1453d', '71f29b6b3c8b7f81', 'b836329ac1be01b4', '5512854e9a1c552c', '30dae83ca6e7e6d8', '209b218680e82f6d',
  // 10-25 审核已核（问140）：cloudfunctions/api、dailyExportMail 的 wbmismatch.js（shared 生成的两份镜像）各两行只读出库单／任务上已存的 wenxiBills 凭证、在读取侧判定盘螺吨差不算不符；闻喜库上传段、页面、接口零改动
  '427113738938e3e6', '9295b97942c60eac', '6776bcffe9dd6e05', '813a6e54280e8c4f',
  '65539b6644e54a96', '4724542b04d75943', // W14 index.js REQ_ACT_CN 动作中文名表：只给 extApprovePlan／extRejectPlan 加两个名字，uploadWenxiBill 条目原文不动（行里带它仅因同一行）
  '91212d831790c30e', // W14 index.js actExtDecide 注释：说明闻喜库那一步由原流程照旧、本动作不碰（纯注释）
  'a5d277dafc079ea6', // 问088 L023 cloudfunctions/ai/assistant.js 岗位行（旧行）：只在岗位名后拼每岗一句角色，wenxi 映射原样、ROLE_LINE 无 wenxi 键，该角色提示词不变
'4d5bae012804ab15', // 问088 L023 cloudfunctions/ai/assistant.js 岗位行（新行）：只在岗位名后拼每岗一句角色，wenxi 映射原样、ROLE_LINE 无 wenxi 键，该角色提示词不变
'3b7ddcc70431e380', // 问089-6-02 cloudfunctions/ai/metrics.js query() 入口「+  if (!me || me.role === 'wenxi' || !me.role) return REFUSE();」：闻喜库账号一律拒查指标，与 assistant.js:265 同一排除判断，不碰闻喜库分支代码、页面和接口
  // 2026-11-22 问1293（合入问1196 briefDesk 云函数，逐行核过 5 行，判据不变只登记）：06d2cfedcc65e7fd／36658f0675e7c5d2／49262263dffaa890／b03d9c360e270e7c 是 briefDesk 里 4 行注释（口径说明、不对闻喜库下指令），9189358bfea7182b＝briefDesk/runtime/fifo.js「if (!wxCounted(o)) return;」只读过滤（没闻喜库填数不计入），都不碰闻喜库代码、页面和接口
  '06d2cfedcc65e7fd', '36658f0675e7c5d2', '49262263dffaa890', 'b03d9c360e270e7c', '9189358bfea7182b',
  '0142801a37e27b42', 'a3026815c5190a6c', // 问084-⑨ 生成物 api/route_meta.js 里 uploadWarehouseBill／uploadWenxiBill 两个动作名：0142801a37e27b42＝route_meta.js:259「+    uploadWarehouseBill: 1,」、a3026815c5190a6c＝route_meta.js:260「+    uploadWenxiBill: 1,」，都只在 ROUTE_ACTS（审计动作名白名单，safeAct 用它判动作名合法，仅影响审计里记的名字）里各一行；两个名字不在 NO_PEOPLE_ACTS（免读名录，问084-⑬ 03eb91aa 起排除闻喜库动作）。分发源码里本就有这两个名字，与源码逐项相同由 d2563 B2 钉住，不碰闻喜库分支代码、页面和接口，闻喜库行为零改动
  'c837d49ba189012b', 'df9ff4b464e34979', '604f85c1a5166470', '115f690526602537', // 10-12 账号资料页方向 A（register/index.js 头像染色表里的 wenxi 键＝闻喜库不出入口也有色，仅数据；index.wxml 三行＝旧样式整块只给 wenxi、方向 A 给其余岗位的互斥条件与注释，闻喜库所见由 d1782 w1 逐字证零差异）
  'f9238547107f8120', // 10-12 AI 额度表重定（cloudfunctions/ai/index.js 注释里删掉旧额度说明行，该行末尾提到闻喜库无入口；闻喜库行为零改动），子代理核、待审核复核
  '1f4db8f1732c05f9', // 10-11 盘螺过磅吨守卫 coilWeighedOf：只读订单上仓库岗已提交的记录来判库管能否改吨，仓库岗接口与页面零改动，审核人工核
  '4c7e66c973d0a8d7', 'd07322f6b9d2e9de', // 10-09 V 路 aitrade 库管行：注释里「库管≠闻喜库」，审核人工核
  
  '491a1125219edb6e',   // 10-12 任务中心 pages/taskcenter/index.js 的状态码字面 wenxi_pending（只作步骤条显示定位；闻喜库岗位无入口、服务端拒，页面岗位闸是名单外一律拒）
  '79f83376c290bafe',   // cloudfunctions/api/fieldreg.js
  'd95f7076efa46936',   // 问092-22 审核已核：cloudfunctions/ai/detail.js 工具名中文标签表里 getWxTasks／wxTasks →「提货任务」一行，只是显示用的标签，不碰闻喜库页面和逻辑
  '761f7991c04024a3', '153021ab4eafcff4',   // 问092-22 审核已核：cloudfunctions/ai/metricgap.js 「闻喜库岗不记缺口」两行（注释一行＝761f7991…，判断 me.role === 'wenxi' 直接 return false＝153021ab…），是排除闻喜库，不碰闻喜库页面和逻辑
  '40b23f87824296ef', '619aa098d734b36e', '3b010b074ed15e93', '8bcaa9f3a1fee230',   // 问092-22 审核逐行核过：ai/secx.js 注释、ai/weighbill.js 注释、ai/x088_g2.js 拒绝 wenxi、pages/aiask/x088_g2.js 的 roleOk 排除 wenxi，都是排除闻喜库或说明，不碰闻喜库页面和逻辑
  '19058611e32aef5b',   // cloudfunctions/api/fieldreg.js
  'cb631d77b961cb3e',   // cloudfunctions/api/fieldreg.js
  '79d0e92c9ba779ce',   // cloudfunctions/api/fieldreg.js
  'abfc16cf17343952',   // cloudfunctions/api/index.js
  '42051fd2ff7ceef8',   // cloudfunctions/api/index.js
  '9a46f0a0879e629f',   // cloudfunctions/api/index.js
  '0878fd19ff302a42',   // cloudfunctions/api/index.js
  'af65d5ce3767e49d',   // cloudfunctions/api/index.js
  'bea57e745fafb81a',   // cloudfunctions/api/index.js
  // 问734 30d9b5810 issuePickup isLocked→isLockedPriced 收紧，审核 11-08 逐行核准
  '6bb1c2675ec95def', 'fa933bf20a02ebac', 'd16fa88e03654558',
  // 问734 30d9b5810 issuePickup isLocked→isLockedPriced 收紧，审核 11-08 逐行核准（前端镜像 utils/permtable.js）
  'be01c794e60b14ec', '26127223947b8670',
  '9aef231c54fcf1d0',   // miniprogram/pages/inventory/index.js（问736：n19On 只加在 sales 分支，闻喜库逻辑未动，审核 11-07 核）
  '44be39e1eb864f1a',   // cloudfunctions/api/index.js
  '467b1a2fd8a7c47c',   // cloudfunctions/api/index.js
  '0f593a6eb1018a39',   // cloudfunctions/api/index.js
  '7402e44bd13770be',   // cloudfunctions/api/index.js
  '7d11c0df1ebaf7dc',   // cloudfunctions/api/index.js
  '9bd0d48ee9ca89da',   // cloudfunctions/api/unitstock.js
  'b09c537ac5db647c',   // cloudfunctions/api/unitstock.js
  '2bb779aca7101458',   // cloudfunctions/settle/index.js
  '1c8de0d5086adb9d',   // miniprogram/pages/add-tool/index.wxml
  'c45082550f8e2a00',   // miniprogram/pages/add-tool/index.wxml
  '24972effa4e98fb0',   // miniprogram/pages/add/index.wxml
  '8a44e6e06f7e842c',   // miniprogram/pages/add/index.wxml
  '6893b2cec60eddec',   // miniprogram/pages/binder/index.wxml
  '8ee19ba7c45b4725',   // miniprogram/pages/binder/index.wxml
  'b8c347e7d7ffea04',   // miniprogram/pages/customer/logic.js
  'ca2d6d9337d9bc71',   // miniprogram/pages/custstock/index.js
  'd2a1020a30032114',   // miniprogram/pages/custstock/index.js
  'b2a55b784da63245',   // miniprogram/pages/custstock/index.js
  '3a4b0441520fa7bf',   // miniprogram/pages/custstock/index.js
  'cbef4f81cf94c6f7',   // miniprogram/pages/custstock/index.wxml
  '283c56c5fc19cf6d',   // miniprogram/pages/custstock/index.wxml
  'c12fc6769f664cff',   // miniprogram/pages/detail/index.js
  'e54eb5be3a5e39d2',   // miniprogram/pages/detail/index.js
  '4a097c11f77e3336',   // miniprogram/pages/detail/index.js
  'cef59bc02c928421',   // miniprogram/pages/detail/index.js
  'ef6afcecdf2d026e',   // miniprogram/pages/detail/index.js
  '69337e1fa484492c',   // miniprogram/pages/detail/index.wxml
  '821df30828fb4541',   // miniprogram/pages/detail/index.wxml
  '308c695d54c3524b',   // miniprogram/pages/detail/index.wxml
  '5b3019b1906db652',   // miniprogram/pages/detail/index.wxml
  'f8bf7f73e8c16a9c',   // miniprogram/pages/mine/index.js
  'e902bd5266cf2bbb',   // miniprogram/pages/mine/index.js
  'a24107ed0d7f6076',   // miniprogram/pages/opsfix/phone.js
  'cab65d3cf39a4eb4',   // miniprogram/pages/report/index.js
  '9d47859863b2c53b',   // miniprogram/pages/report/index.js
  '57608b124aef83ed',   // miniprogram/utils/notice.js
  'f6051b380d500a9a',   // miniprogram/utils/notice.js
  'f8a994f513615917',   // miniprogram/utils/route.js
  '8157c2d8eb01628f',   // miniprogram/utils/route.js
  '65ab3d258597db06',   // miniprogram/utils/route.js
  '826b53453a079be9',   // miniprogram/utils/submitFlow.js
  'f1c4780bb173ca5d',   // miniprogram/utils/upimg.js
  // 2026-10-09 审核逐行核（m1009 合并后新命中 3 行）：两行注释（emptydraw 新规则只挂 .exb.v2、legacy 分支 wxml 未动；
  //   sheet neutral 默认 false，wxtask/millstock 不引 sheet）；detail 退回按钮置灰条件含 10-05 用户定的「退闻喜库」sfSeg，不加接口
  '8f8cb639f6f7a3ab',   // miniprogram/components/emptydraw/index.wxss
  '9ea91bb879a26817',   // miniprogram/components/sheet/index.js
  '5d9ce91a9972febe',   // miniprogram/pages/detail/index.wxml
  // 2026-10-10 T路 P1-2 停写闸（审核逐行核）：命中行全在 writegate.js 动作表（及其三份镜像）与 api 一行注释，只把闻喜库作业和现场事实列为「全停时照常」，
  //   闻喜库自己的代码（pages/wxtask、millstock、WENXI_ALLOW、各 action 处理）零差异
  'c7f78f69eebcb0d6',   // cloudfunctions/aitrade/runtime/writegate.js
  '05e44ecd55644143',   // cloudfunctions/aitrade/runtime/writegate.js
  '902d4f8b9c374dee',   // cloudfunctions/aitrade/runtime/writegate.js
  '945a497cb10af750',   // cloudfunctions/api/index.js
  '414f3ba406025d19',   // cloudfunctions/api/writegate.js
  '602b7db51460868d',   // cloudfunctions/api/writegate.js
  '9e6fc4c36ca1af97',   // cloudfunctions/api/writegate.js
  'd93358cac5f4be81',   // cloudfunctions/export/writegate.js
  'f9112fc99f089520',   // cloudfunctions/export/writegate.js
  '9ba1579b8ac64804',   // cloudfunctions/export/writegate.js
  '0f2a6ed9d81f0661',   // cloudfunctions/settle/writegate.js
  '82775eaeaffba0be',   // cloudfunctions/settle/writegate.js
  '0802ffd2b28d0ede',   // cloudfunctions/settle/writegate.js
  '6836a057e8880a8e', 'ca4a1eb3dfcdbf11',   // 10-25 问088补 L315（Fable 裁）问AI偏好页库名：alias.js own 别名加「闻喜承岳库」、x088a_local.js PREF 显示名——都是库名字符串（本公司自营库的叫法），不碰 pages/wxtask、不是闻喜库接口或角色；逐行核过
  'bbc10fa1c45417c5',   // cloudfunctions/ai/writegate.js（10-24 最终审⑥ 第五份镜像，三行与上面四份逐字相同，gen_shared 生成，审核核过）
  'f6111fe5312dcf10', '09c189668ee7c961', '263a91590e04d871',   // 10-29 问166／问185 审核逐行核过：ai/index.js 员工名补查跳过 guest 与闻喜库角色（排除，不碰其接口）；aiask/index.wxss 快捷入口「提货任务」图标两行重画（问185 输入条改版，原 HEAD 已有同名两行），只是 aiask 页样式，不碰 pages/wxtask
  '449aff30ec323474',   // cloudfunctions/ai/writegate.js
  'b6f39ffdb279611f',   // cloudfunctions/ai/writegate.js
  '00619f53b34c9250',   // 10-12 api/index.js 注释「用户真机（JH-202610-009）：闻喜库实发盘螺填 0 吨…」：已上线 b5581a7e 提货页实发 0 吨修复的说明注释，闻喜库接口零改动，审核人工核
  'bde32c888a0bbc74',   // 10-12 api/index.js 注释「改令2（JH-202610-009 闻喜库盘螺实发 0 吨）…」：同上，仅注释，审核人工核
  '7887f79b6f0a0408',   // 10-14 mine/index.wxml 删除的注释行「10-04 20 号单位寄存货…闻喜库/其他岗不出」：用户 10-14 令收掉「我的」寄存货入口，连带删注释，审核人工核
  '3f09f8a1958e6171',   // 10-14 mine/index.wxml 同一条注释改写为「10-04 20 号入口（10-14 已收）…」的新增行，仅 wxml 注释，闻喜库所见零差异，审核人工核（审核点名三行之外的对应新增行，交回时已单列）
  // 2026-10-16 red 路逐行读过（12 行）：全是注释或「闻喜库没有／不给」的排除条件，没有一行给闻喜库加接口、岗位或入口——
  //   E01 exportFile／E05 导出名单注释（客户、闻喜库没有）、G04 qPriority 名单注释与 core.js 注释（不对闻喜库下取货指令）、api 注释（闻喜库一律 NOPE_MSG）、
  //   ai/style.js 欢迎页问候与建议问题（role==='wenxi' 直接 return []／''，即闻喜库不出问候、不出建议）、aiask.wxss 两条既有快捷钮 wxTasks（我的提货任务）的彩色图标样式（快捷钮本身起点前就有，非新增入口）
  'c00127f00f896139',   // cloudfunctions/ai/assistant.js
  '6946012a451d07d0',   // cloudfunctions/ai/core.js
  '16ffd6e204d79800',   // cloudfunctions/ai/index.js
  '752c82d26248f08d',   // cloudfunctions/ai/index.js
  'a082c71e8ede9715',   // cloudfunctions/ai/style.js
  'e664a39be591ba70',   // cloudfunctions/ai/style.js
  '4bf9cc263b1cb4c6',   // cloudfunctions/ai/style.js
  '9b7ee8b4e2452b01',   // cloudfunctions/ai/style.js
  'b198b2e8e9ccce00',   // cloudfunctions/ai/style.js
  '1becec519d68cd4e',   // cloudfunctions/api/index.js
  '0354a57bf87f8156',   // miniprogram/pages/aiask/index.wxss
  '7b7a36175ad40ca4',   // miniprogram/pages/aiask/index.wxss
  // 2026-10-16 m1016-red2 逐行读过（57 行）：全是注释、「闻喜库不给／不出」的排除条件、或起点已有行的镜像拷贝，没有一行给闻喜库加接口、岗位、入口或改闻喜库行为；闻喜库自己的 pages/wxtask、millstock、role.js 仍逐字零差异（w1～w4 绿）
  'a72c8ad5a1ccac23',   '6d5218470ce8327c',   // cloudfunctions/ai/assistant.js：J02 custOverview 名单与 limitFor 的闻喜库排除条件（role==="wenxi" 返回空），不给闻喜库加任何东西
  '88f4cbebe362d9c8',   // cloudfunctions/ai/overview.js：J02 计划状态展示文字「等闻喜库出库」（只读文案，闻喜库接口、页面零改动）
  'b5efc266a00bd87f',   // cloudfunctions/ai/remind_trend.js：G 趋势提醒名单注释：闻喜库一律不给
  '37b9450cd394f537',   '5136c79fe90aabe9',   'e1784bd96289b5b5',   // cloudfunctions/aitrade/runtime/custname.js：runtime 镜像新文件 custname.js：三行与起点 cloudfunctions/{ai,api,export}/custname.js 逐字相同（闻喜库→显示名「闻喜库」，只读）
  '7d049325e77da684',   '2b531dc514e06b4d',   '87fad29dbb815329',   'b0563b39737a4fe7',   'cf7335802f17011f',   '6199d52e4dec975b',   'e8e4fbdab98ef7d1',   'b200143bf9996116',   '4c2671992088f7ce',   'b459f65755e93e59',   'b4722a1b7168e6de',   '066f23f3eb4ac218',   '4f157cebd50a3733',   'c36ec766dcd1695f',   'b5b51c37b7f4fdb9',   '92c020cbb78460e2',   'bce62f937c0e8c5c',   '30f511820c5b81bf',   '8eb8e1285853227d',   '50747e9d46296673',   '3e056ca6d5267f86',   '8bb4bcc506576917',   'f8398066d9810167',   '3d45c91316f2bfba',   '9e25c6f0b263cec8',   '21ae87d4a38574ec',   '65ad47d92c90cab8',   '62c18a25b1037e56',   '93de9e11cde0de0d',   'f3868c977eb4b67f',   'e0293eb2245b0e42',   '631e3da753ab419b',   '4c14c77cfc90e12f',   '89b7051c0b58cc82',   'cab89e42b12c5cb7',   '66b478b5dc2adc4e',   '00411f7d68e3c677',   'ff69025b256f56de',   'bdf3a3fbaaea4cc4',   '0b7681e81c03836e',   // cloudfunctions/aitrade/runtime/permtable.js：runtime 镜像新文件 permtable.js（90fcb94d 同步三份）：这 40 行每一行都与起点 cloudfunctions/api/permtable.js 或 miniprogram/utils/permtable.js 现有行逐字相同，权限表语义零变化
  'eaf29e85a955cb03',   // cloudfunctions/aitrade/runtime/remind_trend.js：同上（runtime 镜像）
  '88493e4248c1eb7d',   'fb62afbecba6539a',   // cloudfunctions/api/index.js：REQ_MUST 列表整行重写，仅多一个 confirmLossSettle（G08 亏损确认，与闻喜库无关），其余动作名一字未动；该行含 uploadWenxiBill 等名字才命中
  '27fe90d33d81b409',   // cloudfunctions/api/remind_trend.js：同上（api 镜像）
  'c07a4e3d9647ba6b',   '3bd8c2ab6909a9fc',   '75d2b21050592506',   'e1ad07f4258aee4f',   'cd6afa3c2ec2d8c8',   // miniprogram/pages/aiask/index.js：问 AI 页：wxTasks 快捷钮标签行续写（钮起点前就有）、J08b 自动发前 getRole()!=="wenxi" 的排除、onShow 里闻喜库 return 的排除，均为不给闻喜库发 AI
  '065b75705a9552a4',   // 10-24 审核已核：同一行随乙组从 utils/aiText.js 挪到 pages/aiask/aiText.js，逐字未变，只换路径登记
  '947ff20b305191f7',   // miniprogram/utils/aiText.js：C02/C06「去原页」表 ORIGIN：getWxTasks→已有页 /pages/wxtask/index 的跳转胶囊（给用过该工具的非闻喜库岗；wxtask 页本身与闻喜库接口零改动）——请审核复核
  // 2026-10-17 审核逐行读过（3 行）：followups 追问名单闻喜库返回空、history 注释「闻喜库没有 AI」、ai ALLOW histList 行注释「闻喜库不在名单」，都是排除，不给闻喜库加东西
  'dc3e43348fd2636d',   'd91c104a49f9aea4',   '6929488e202d403b',
  // 同日：N13-v4 审批页 AI 建议卡注释「闻喜库一律拒」、N03 usage.js 两行注释（闻喜库前端零改动、只计打开次数，服务端记数不改闻喜库行为）
  '13a94a92b01e8856',   '994fa15bb3744247',   '8e360ebc3eaacee7',
  // 审核 10-31 逐行读过，问311 批：carry219 注释只说明「闻喜库无 AI」；policy P08「一切出库以闻喜库填的数为准」是用户 10-25 定的口径；两行都不给闻喜库加东西
  'b7f26f7322ade8f1',   '46392ffa1ccec871',
  // 同日：N03 usage.js 岗位名表、动作中文名表（含 uploadWarehouseBill 的显示名）、guest/wenxi 不记动作名的排除条件；记数在 api 分发层且 try/catch 吞错，闻喜库调用结果不变
  '4c9a731e596f9c4e',   '788197156e05bbef',   'a954da636115e7e9',
  // 同日续 24 行：usage.js 闻喜库只计打开次数三行；export／dailyExportMail X02 注释；aiask/hist、aiask 历史会话闻喜库退回；approve/aisug、inventory N19/N23、n23.js 的闻喜库不出；opsfix N03 周表「客户与闻喜库打开次数」；welcome 加载提速闻喜库照旧等、不预发；stockcard X14 抬头（闻喜入口不传，沿用原抬头）
  '78051075cde79f83',   'e7c1d462721c2af1',   'eb2d4ed14c386aa0',   '638b51013383ea03',   '20466147b84fc033',   '22e79962a1d5b238',   'c44aca35b139d4ff',   '4537832daa0c4638',   'f1a943956d05357b',   '339ac43b0aa44a34',   '7d8c590e78db3f71',   '5b3dc830138c6b8a',   'ecc9edc02f76641c',   '81de7e7edb85583b',   'cda5e2f17bfc985a',   '5c47f1c6412a74a3',   'b38b6033b09e67b4',   '1b68e42c31aa7fac',   '45aac61dfb811059',   'a62c4453a5ad3dae',   'f0606699ebf412f7',   '250df53ffb40c5c1',   '19f2dc909c85625c',   'dd01c412c4e992c3',
  // 2026-10-25 问088补 L354 审核待核：mine 页「清理本机缓存」入口的显示判断 canClr，只是排除闻喜库岗（不给闻喜库加入口），不碰闻喜库页面和逻辑
  '5edbdf547797cfa4',
  // 2026-10-31 收-1（问200）13 行逐行核过：askfirst/judgex/staffq 闻喜库岗一律不答、不补数、拒答的排除判断（4 行）；judgex 岗位闸注释；
  // bizexport 导出文稿口径文案「出库以闻喜库填数为准」两行（只是文字）；六份 orgunits 两单位重开注释（货寄存在闻喜库）。都不调闻喜库任何口、不写
  'ce0f63973d4a9ff7',   // 10-31 问237 审核裁句号：ai/staffq.js 闻喜库岗拒答的排除判断那一行，只在拒答句末加「。」，判断条件与接口零变化
  '1e36ce08334910f6',   // 10-31 问237 审核裁范围外同类：ai/x088_g2.js act 闸排除闻喜库岗的那一行，只在拒答句末加「。」，判断条件与接口零变化
  '1f22c17cd7ced064',   '471d795ad535b3bd',   '161607714e82800c',   'c9bb2a996ee91b2b',   '6fff12fddb505408',   '3f38f461f5aeb2a6',   'a1b2ab2c8f94b2eb',
  '599dcd9fa2e18ed2',   '042a7cdc0f3d4785',   '297591a9ac5cc92f',   'c21133704f403164',   '9a671ae813f628f7',   '54bea445a3c90597',
  // 10-31 问261-3 审核待核：ai/doclinks.js 一行注释＋一行 wenxi 岗直接返回空（闻喜库岗不出任何链接，是排除判断），不调闻喜库任何口
  'd768197e62ed4430', 'd543ea27f25dd56f',
  // 审核 11-01 核过（合并预演 m1101-merge，只登这 9 行，都不碰闻喜库逻辑与接口）：
  'f2cbbad1faf95731',   // 审核 11-01 核过：api/index.js 一行注释，写明库管、物采、客户、闻喜库不开某接口（排除说明），无代码变化
  '38799e6a66a2dd85',   // 审核 11-01 核过：export/index.js 运营报告 OPR.model 的 orgName 兜底显示名 '闻喜厂边库'，仅是报告抬头文字
  'd0c457f8163a2575',   // 审核 11-01 核过：export/oprreport.js 报告注脚固定文案「出库数量以闻喜库现场所填为准」，仅文字
  'afebe5b2da4eebbd',   // 审核 11-01 核过：export/oprreport.js 报告「执行口径」固定文案，含「出库数量以闻喜库现场所填为准」，仅文字
  '463547e1226ec55d',   // 审核 11-01 核过：settle/stmtcheck.js 注释，说明系统出库以闻喜库所填数为准（问205 口径），无代码变化
  'c2f000ac519d7abe',   // 审核 11-01 核过：settle/stmtcheck.js 注释，说明系统侧按闻喜库凭证 warehouseBills 汇总（只读已有字段），无代码变化
  'a6c740b5c86ea7bd',   // 审核 11-01 核过：stmt-check 组件的标签文字「闻喜库单据」，仅显示文案
  '311e179176a2af59',   // 11-01 A组续做：同一行随 stmt-check 从 components/ 挪进 pages/import/components/（git 认重命名，行内容逐字未变，哈希含路径所以换号）；上一行为旧路径哈希
  '8213e184dd9089e7',   // 审核 11-01 核过：aiask/index.wxss 一行 CSS 注释，说明只收敛答完页、不动闻喜库与吉祥物
  'ae27eac07517cdc5',   // 2026-11-13 并入 AI 系 q71（问1004-114）：assistant.js 一行是排除闻喜库角色的判断（me.role !== 'wenxi'），不碰闻喜库页面和接口；代码一核过，审核 11-13 已追认
  '8641ee2770278e88',   // 审核 11-01 问382 核过：api/index.js findProxyTarget 加「岗位是 wenxi 就不认被代办」＝运维代办不含这个冻结区岗位，只收严，不碰闻喜库页面与逻辑
  '348ab2d742d6d8e5', '4aab54bfeb3e749d', 'a056292be2c08f8a', '3ff9344155252f1a', '7f3815200ada69a0',   // 问1004-61 审核裁（休假代办只许运维设）：三份 permtable 的 setAway 一行去掉 boss:'unit'，行内 'wenxi' 只是 adminOnlyTargets 的被设对象名单原样保留，不碰闻喜库页面和逻辑；审核 11-13 已追认
  // 问1064 marketBrief（审核已核 11-14）：9 行都是注释、数据口径说明或「闻喜库、客户不给读」的排除判断，不调闻喜库任何口、不碰其页面和逻辑；runtime 两行是 consignrep 注释的原样副本
  '417d4b785ca3e31c',
  '47288c64f1d3054a',
  'e503b79e575b572f',
  'e6e212677962cb01',
  '52bb44bc2ce75dd3',
  'd17d8512e57dfe74',
  'd2e87a075c0b619e',
  '2b6d265314170aec',
  'f1ed3def33014c2e',
  // 问1081-05 审核 11-14 已核：904e4ebf0 把 FIFO 读数改判「闻喜库是否已填」（一行注释＋一行 if (!wxCounted(o)) return），八份镜像 fifo.js（ai／aitrade／api／dailyExportMail／export／marketBrief／settle／miniprogram utils）逐字同文；只读判断，不调闻喜库口、不碰 pages/wxtask。
  'c6fd15f6d077ec20', '01e7ccf815716163',
  'd76897526c92715f', '3bf52bbe4f2d5c35', '3b53872ebe21542b', '3e5ccc1db3198f34',
  'fcb284ca8ba876ce', '2f0cdc0cbbf8f8e8', '803933568564ec21', '81a0394acab0a86a',
  'ff34b7a88198ccf5', 'fe2ab0c2302dbfd4', 'f7b616305b28ae47', '5a2dce6cf7fa57c4',
  'ff4fe9886685f8d1', '618398a884abdcc6',
  // 问1081-10 审核 11-14 已核：7da93871b cloudfunctions/api/index.js 一行注释，说明作废入库单的在库校验口径同 qStock（集采／本部出库只计闻喜库已填的），仅文字。
  '55a68745bb39318c',
  // 问1081-18 审核 11-15 已核：7fa31e83f cloudfunctions/ai/stockxcheck.js 一行 require fifo.js 的 wxCounted，注释说明出库没有闻喜库填数不计入，只读判断，不调闻喜库口、不碰 pages/wxtask。
  '0e91cb5565bebcdf',
  // 问1226-10 审核已核（照问140／问1081-05 先例）：dailyExportMail 的 exportCore.js 一行（闻喜库入库明细表抬头由常量改走 billTitleOrg() 按账本取单位名）、index.js 一行（日报邮件主题前加账本单位名）；只改导出表抬头／邮件主题的文字拼接，不调闻喜库口、不碰 pages/wxtask。只登记这四个哈希，别的判据不动。
  '1ba86402bce9003e', '19434002cc45d69b', 'a7b37e150d3ad44b', '309ad3523c220b54',
  // 问1303-09 审核 11-23 裁（逐字登记两行，不用通配）：tools/厂边库/recon_daily.py 入仓库后的两行文案——文件头说明「闻喜库每日对账 · 一键跑」与对账抬头 P('  闻喜库每日对账 · 外部锚点检查 …')，只是对账脚本的标题字样，不调闻喜库口、不碰 pages/wxtask。
  'b0f6c0302073e153', 'e3028b8e91a0b884',
  '025eabb07a172379', // 问1305-51 审核 11-23 已核：api/index.js stateView 一行（问1298-14 改前行），admin→isRealAdmin 的判断，仍排除 wenxi，不动闻喜库
  'ccce0532765f6970', // 问1305-51 审核 11-23 已核：同上（问1298-14 改后行）
  '91dba0b20d2ed3c1', // 问1305-51 审核 11-23 已核：pages/mine/index.js 问1263 注释「闻喜库不读」，仅注释
  'ac185bfbdd1ebd58', // 问1305-51 审核 11-23 已核：pages/mine/index.js 问1263 `if (role === 'wenxi') return;` 排除闻喜库角色的判断，不读任务中心数
]);
const W5_CAP = { 'dc3e43348fd2636d': 2 };   // 问1305-17：同一哈希允许命中的次数（缺省 1），当前登记行出现多次者在此写明
const W5_POS_FP = 'ab7a6ca1dccb1a00';   // 问1305-17：命中行整体指纹（含所在函数头）；问1303-09 登记 recon_daily 两行后由 0be4657c73efe76e 重钉（命中集只多这两行，别的命中行不变）
const ROOT = path.resolve(__dirname, '..');
const GITDIR = process.env.D869_GITDIR || path.join(ROOT, '.git');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const git = args => cp.execFileSync('git', ['--git-dir=' + GITDIR, '--work-tree=' + ROOT].concat(args), { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
const baseFiles = (dir, base) => git(['ls-tree', '-r', '--name-only', base || BASE, '--', dir]).split('\n').filter(Boolean);
// 2026-10-16：看板首屏（w4）只放行 c4d42546（业务经理库存入口，贸易分公司业务经理 salesInv）改的这几行逐字文本，换回起点原行再比；别的差异照旧红（变异 W4 仍红）
const SALESINV_OK = {
  'miniprogram/pages/stock/index.js': [
    ['isSalesV: false, salesInv: false, dpRole: false,', 'isSalesV: false, dpRole: false,'],
    ["      // 2026-10-15 用户令：业务经理的库存功能开了，仅限贸易分公司的业务经理（单位取本机缓存的我，同上 scopeTag）；别的单位、没填单位的一律不开\n      salesInv: r === 'sales' && !!_me && _me.role === 'sales' && String(_me.orgUnit || '') === '贸易分公司',\n", '']],
  'miniprogram/pages/stock/index.wxml': [
    ['<view class="grid" wx:if="{{!isSalesV || salesInv}}"><!-- 2026-10-15 用户令：业务经理的库存入口只给贸易分公司的业务经理；格子里其余（进货价、经营周报）业务经理仍不看 -->', '<view class="grid" wx:if="{{!isSalesV}}">'],
    ['<view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV && !isSalesV}}" bindtap="togglePrice">', '<view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV}}" bindtap="togglePrice">']]
};
const same = (f, base) => { let b; try { b = cp.execFileSync('git', ['--git-dir=' + GITDIR, 'show', (base || BASE) + ':' + f], { cwd: ROOT, maxBuffer: 1 << 26 }); } catch (e) { return false; } const p = path.join(ROOT, f); if (!fs.existsSync(p)) return false; let cur = fs.readFileSync(p); if (base === 'e77c7454' && SALESINV_OK[f]) cur = Buffer.from(SALESINV_OK[f].reduce((t, [n, o]) => t.split(n).join(o), cur.toString('utf8')), 'utf8'); return b.equals(cur); };
const dirSame = (dir, base) => { const want = baseFiles(dir, base); const have = []; (function walk(d) { if (!fs.existsSync(path.join(ROOT, d))) return; fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(x => { const r = d + '/' + x.name; if (x.isDirectory()) walk(r); else have.push(r); }); })(dir); const bad = want.filter(f => !same(f, base)).concat(have.filter(f => want.indexOf(f) < 0)); return bad; };

function main() {
  // 2026-11-14 问1017（审核定、预览已过）：闻喜库任务列表和上传半屏各加一行「出货单位」，只显示、不改任何操作。
  // 例外只登记这一个哈希：pages/wxtask 整个目录（文件名＋内容 sha1）的指纹；再动任何一个字，指纹变，w1 照红（W1 反证仍在）。
  const W1_DIR_1017 = '01a6b13bdf7f25ff375c01b2131bc100693a432a';
  const w1dirHash = (() => { const h = require('crypto').createHash('sha1'); const fl = []; (function walk(d) { if (!fs.existsSync(path.join(ROOT, d))) return; fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(x => { const r = d + '/' + x.name; if (x.isDirectory()) walk(r); else fl.push(r); }); })('miniprogram/pages/wxtask'); fl.sort().forEach(f => h.update(f + '\t' + require('crypto').createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex') + '\n')); return h.digest('hex'); })();
  const w1raw = dirSame('miniprogram/pages/wxtask');
  const w1 = (w1raw.length && w1dirHash === W1_DIR_1017) ? [] : w1raw;
  ok('w1', w1.length === 0, '★ pages/wxtask 对 ' + BASE + ' 逐字一致（仅问1017 出货单位一行已登记指纹）' + (w1.length ? '（有差：' + w1.join('、') + '；当前指纹 ' + w1dirHash + '）' : ''));
  const w2 = dirSame('miniprogram/pages/millstock');
  ok('w2', w2.length === 0, '★ pages/millstock 逐字一致' + (w2.length ? '（有差：' + w2.join('、') + '）' : ''));
  ok('w3', same('miniprogram/utils/role.js', BASE_ROLE), 'utils/role.js（ROLE_TABS）对 ' + BASE_ROLE + ' 逐字一致');
  { const tabsBlk = s => { const i = s.indexOf('const ROLE_TABS = {'); if (i < 0) return null; const j = s.indexOf('\n};', i); return j < 0 ? null : s.slice(i, j + 3); };
    let baseTabs = null; try { baseTabs = tabsBlk(git(['show', BASE_ROLE_TABS + ':miniprogram/utils/role.js'])); } catch (e) {}
    const curTabs = tabsBlk(fs.readFileSync(path.join(ROOT, 'miniprogram/utils/role.js'), 'utf8'));
    ok('w3b', !!baseTabs && baseTabs === curTabs, '★ 问1184-03 加严：ROLE_TABS 对象整段对 ' + BASE_ROLE_TABS + ' 逐字一致'); }
  // 2026-11-02 清红二1102 项9 问426/431/432/445/447（审核授权 11-02）：w4 引用的看板基线换到 d1f6c974（BASE_STOCK／BG_SHA／FROZEN_SHA 三个冻结钉本身不动，等最后统一重钉），判据一字不改
  // 问499 用户令改看板，审核 11-03 准重钉：w4 看板 pages/stock 基线 d1f6c974 → b8412abe3（看板丙甲，只换基线，判据不变）
  // 11-04 问548／549（审核令，价格走势半屏行距、月进出三格居中、吨数 3 位）：基线 b8412abe3 → adaeb4d29（只换基线，判据不变）；上一基线 b8412abe3
  // 问595②：重钉，前钉 694f45689，因用户令「不要均价，还是先进先出」去看板规格结存展开区「账本均价」列改 stock 页（提交 0d738caae），只换基线，判据不变
  // 问770（用户令：保本价不要显示、不能说加权均价）：规格展开去「保本价」列改 stock 页（提交 ddd88acc7），按问595② 先例只换基线，判据不变；上一基线 0d738caae
  // [并入 q810c 前的集成线基线] W4_BASE = '357ff85f0'；[q810c 线自己的基线] W4_BASE = '36fde6053'；合并后 pages/stock 对合并提交 7e655b5b5 逐字（只换基线，判据不变）
  // [并入 q808 前的集成线基线] W4_BASE = 'bcca786f3'；[q808 线自己的基线] W4_BASE = '91e916b13'；合并后 pages/stock 对合并提交 357ff85f0 逐字（只换基线，判据不变）
  // [问806 返工前的基线] W4_BASE = '912127662'（返工只在 pages/stock/index.wxml 看板半屏容器挂 sxh 类，只换基线，判据不变）
  // [问806 二次返工前的基线] W4_BASE = '052658620'（只在 pages/stock/index.wxml 把 kpi 标题挂 sxt sxj、去掉 sxsp，只换基线，判据不变）
  // 问820 重钉（审核裁定）：看板 pages/stock 只变 index.wxml 第 115 行与 index.js 一个属性，只换基线，判据不变；上一基线 82c7f5bf4
  // 问837 补做再钉（审核令，只换基线，判据不变）：看板 pages/stock 仅 index.js goList 一处跳转目标 switchTab→navigateTo 流水二级页，wxml／wxss 与首屏结构零差异；上一基线 4b3a33def
  // 问929 再钉（用户 11-11 令看板首屏改数格＋自营块一处色框＋入口图标中性，依据问929 ④ 用户原话；pages/stock 只变 index.{js,wxml,wxss} 三份，闻喜库未碰；只换基线，判据不变；上一基线 497766751）
  // 2026-11-14 问1061-03（审核令）：w4 基线 071e364ca → b191a08bd，只换基线、判据一字不改；pages/stock 差异只有 index.wxss 三处：删死规则 .kmfill、.rc .gl 与 .kxai（非首屏）字色改 var(--cel-ink)，wxml／js 零差异，首屏 hero／KPI／fbcard／grid、wxtask、role.js 零差异
  // 2026-11-16 问1093-12（问972，审核令）：w4 看板 pages/stock 基线 6121af0db → 767be72aa，只换基线，判据一字不改。差异只有看板灰字「出库待核」一行改成可点「待核（吨）」短标（wxml 一处、wxss 三条、js 一个 pend 半屏数据块，首屏结构不动）。
  // 2026-11-16 问1104-32（审核令，照问1104-34）：w4 钉点 767be72aa → a4fb1e049，只换基线、判据一字不改；之间只有 1 个提交 a4fb1e049（问1104-01～08：青底字改深灰 #4A4F4E，台账有行）。
  // 2026-11-17 问1112（补落问909续）：w4 钉点 a4fb1e049 → 32fcbeef0，只换基线、判据一字不改；之间 pages/stock 只多 index.js load() 一行（done 非函数则置空，轮询 {silent:true} 不再抛 TypeError，原提交 117cc26e3，问909续、审核准）。
  // 2026-11-17 问1125（用户「预览通过」，审核令）：w4 钉点 32fcbeef0 → 63f58ebf2，只换基线、判据不变；之间 pages/stock 只改 index.js（库管多账 _kb／_kone／kfront、_bad 不按 bookCan 收库管条）、index.wxml 两处 wx:if 认 kfront。
  // 2026-11-21 问1257（预览「可以的」，审核令）：w4 钉点 2d4b00066 → 4441cd9df，只换基线、判据一字不改；之间 pages/stock 的差异：问1253 新闻大卡（index.js／json／wxml 登记 newscard 组件）、问1257 规格结存规格名拆段（index.js 一行 sseg、wxml 规格名拆段、wxss 追加 .sgn 规则，规格结存在首屏之下）；hero／KPI／fbcard／grid、wxtask、role.js 零差异。
  const W4_BASE = '4441cd9df';   // 上一钉点 2d4b00066   // 11-21 问1189-04 只换基线、判据不变（预览已批：行情滚动条挪出指导价卡独立一条，stock/index.{wxml,wxss} 两处，闻喜库零差异；上一基线 b88c39a3d）
  // [问1189-04 前的基线] W4_BASE = 'b88c39a3d';   // 问1166 重钉（审核裁 A，只换基线、判据不变；之间 pages/stock 只有文字：首屏 kpi 标签「待核（吨）」→「缺进价或售价（吨）」、未结算角标「待核 N」→「缺进价 N」、出超入数格标签 ‰→占比，wxml 标签结构、wxss 零差异；js 为 over 恒 false、待核文案改写真实缺项）；上一基线 b7a60d4f2；  问1153-01 重钉（只换基线，判据不变；之间只有 stock/index.js 一行）；上一基线 624eed7a2；  问1147 重钉（只换基线，判据不变；之间只有取数两行）；上一基线 63f58ebf2；更早 32fcbeef0；更早基线 a4fb1e049；上上基线 767be72aa；   // 上一基线 6121af0db；   // 上一基线 27a6dcab2（问1075：320 档滚动条字号 30rpx，只换基线，判据不变）、f35c17b00（问1067 首次）、071e364ca；以下为更早说明：   // 问879 再钉（用户令领导库存也得导出：pages/stock/index.wxml 导出现货图按钮去掉 wx:if，对旧基线 d7fedcfaa 在 pages/stock 下唯一差异；只换基线，判据不变；上一基线 d7fedcfaa）；问821 再钉（只换基线，判据不变；上一基线 9cff72d36）；问806 再钉（半屏右上关闭钮，pages/stock 批次半屏补 sxb 钮与 relative 两处，只换基线，判据不变；上一基线 7e655b5b5）；问805 退回再钉（stock wxml 领导岗绑 noop，只换基线，判据不变；上一基线 8ac55a208）；问805 再钉（规格行改弹批次半屏、就地展开块去掉，pages/stock 四文件变，只换基线，判据不变；上一基线 cf2257c4b）；问795/796/797 再钉（pages/stock/index.wxss 用价对账待核角标回数字行，只换基线，判据不变；上一基线 637abb079）；问770 追加再钉（去差额格；上一基线 ddd88acc7，只换基线，判据不变）；   // 上一基线 694f45689 ——   // 问564 再钉（库存页三处 wx:if 去 !noMoney）；上一基线 56035a3ff；问550 只在 index.js 加三行 CURBOOK（所选账全站共用），首屏结构不动；旧基线 adaeb4d29
  // 2026-11-15 问1082-08（审核令许可改 pages/stock 三文件，只加「出超入」行内标记＋数格，不碰看板首屏）：pages/stock 目录指纹登记于 lab/_stockfp.js，对基线有差时只认这一个指纹；再动一个字指纹变、w4 照红（只换登记、判据不变）
  const w4raw = dirSame('miniprogram/pages/stock', W4_BASE);
  // 2026-11-22 问1300-12（审核裁，只许更严）：w4 对 W4_BASE 的差异只认一种：stock/index.js 恰好一行 bookepoch.stamp（＋app.js 一行全局钩子），见 _frozen_1300.js；多一字节照红。
  const w4 = (w4raw.length && require('./_stockfp.js').only1082()) ? [] : (w4raw.length && require('./_frozen_1300.js').stockOnlyStamp() && w4raw.length === 1 && w4raw[0].indexOf('index.js') >= 0) ? [] : w4raw;
  ok('w4', w4.length === 0, '看板首屏 pages/stock 对 ' + W4_BASE + ' 逐字一致（仅问1082-08 出超入已登记目录指纹）' + (w4.length ? '（有差：' + w4.join('、') + '）' : ''));
  { const F = require('./_frozen_1300.js');
    ok('w4b', F.stockOnlyStamp(), '★ 问1300-12：pages/stock 对 5803d3b76 的差异恰好且只有 index.js 一行 bookepoch.stamp（＋app.js 一行全局钩子），多一字节即红');
    ok('w7', F.wxtaskZero(), '★ 问1300-12：pages/wxtask 与闻喜库分支（uploadWarehouseBill、uploadWenxiBill、millstock）对 ' + F.PIN + ' 字节零差（含未提交、未跟踪）');
    ok('w7r', F.roleZero(), '★ 问1300-12：utils/role.js 对 ' + F.PIN + ' 字节零差'); }
  // 云函数：本次改动的增删行里不许出现闻喜库相关接口和角色
  // 问1305-19（只许更严）：基线本身要核——117d150 是提交、闻喜库两目录在基线里真有文件（防基线被换成空树让逐字比空转）；改动范围由 cloudfunctions＋miniprogram 加宽到 shared＋tools（含云端镜像源、写闸分类、路由生成器）
  { let bt = ''; try { bt = git(['cat-file', '-t', BASE]).trim(); } catch (e) {}
    ok('w5base', bt === 'commit' && baseFiles('miniprogram/pages/wxtask').length >= 3 && baseFiles('miniprogram/pages/millstock').length >= 1 && baseFiles('miniprogram/utils').indexOf('miniprogram/utils/role.js') >= 0, '★ 问1305-19：基线 ' + BASE + ' 是提交且 wxtask／millstock／role.js 在基线里都有文件'); }
  let f5 = '', c5 = ''; const d = [];
  git(['-c', 'core.quotepath=false', 'diff', '--no-renames', BASE, '--', 'cloudfunctions', 'miniprogram', 'shared', 'tools']).split('\n').forEach(l => { if (/^diff --git /.test(l)) { f5 = l.split(' b/')[1]; c5 = ''; } else if (/^@@ /.test(l)) c5 = (/^@@[^@]*@@ ?(.*)$/.exec(l) || [])[1] || ''; else if (/^[+-][^+-]/.test(l)) d.push([f5, l, c5]); });
  const sha16 = x => require('crypto').createHash('sha1').update(x).digest('hex').slice(0, 16);
  const allHit = d.filter(x => /uploadWarehouseBill|uploadWenxiBill|wxTask|WxTask|wenxi|闻喜/.test(x[1]));
  const hit = allHit.filter(x => !W5_REVIEWED.has(sha16(x[0] + '\t' + x[1]))).map(x => x[0] + '：' + x[1]);
  // 问1305-17（只许更严）：登记只认「文件＋行文」不认位置，同一行文换个地方再出现照样算已核。加两道：① 每个哈希命中次数不得超过登记次数（默认 1）；
  //   ② 命中行带所在函数头（git hunk 头）整体指纹——已核行搬到别的函数里、或多出一处，指纹变即红，换钉须审核核过。
  { const cnt = {}; allHit.forEach(x => { const h = sha16(x[0] + '\t' + x[1]); cnt[h] = (cnt[h] || 0) + 1; });
    const over = Object.keys(cnt).filter(h => W5_REVIEWED.has(h) && cnt[h] > (W5_CAP[h] || 1));
    ok('w5cap', over.length === 0, '★ 问1305-17：已核哈希命中次数不超过登记次数（同行文换处再出现照红）' + (over.length ? '（超：' + over.slice(0, 3).join('、') + '）' : ''));
    const pos = sha16(allHit.map(x => sha16(x[0] + '\t' + x[2] + '\t' + x[1])).sort().join('\n'));
    if (process.env.D869_PRINTPOS === '1') console.log('POSFP ' + pos + ' ' + JSON.stringify(Object.keys(cnt).filter(h => cnt[h] > 1).reduce((o, h) => { o[h] = cnt[h]; return o; }, {})));
    ok('w5pos', pos === W5_POS_FP, '★ 问1305-17：命中行（含所在函数头）整体指纹与登记一致，已核行搬位置即红'); }
  { const F = require('./_frozen_1305.js'), fr = F.fnResults(), lr = F.lineResults();
    ok('w5fn', Object.keys(fr).every(k => fr[k]), '★ 问1305-16／18：闻喜库云端函数体（收任务、定位、取数量、拍单据校验、寄存货上传、补拍、状态判断）逐字对基线或钉死指纹' + Object.keys(fr).filter(k => !fr[k]).map(k => '（' + k + ' 有差）').join(''));
    ok('w5line', Object.keys(lr).every(k => lr[k]), '★ 问1305-15：库管判定、WENXI_ALLOW、闻喜库动作分发、route_meta、wenxi 角色字面量行指纹一致' + Object.keys(lr).filter(k => !lr[k]).map(k => '（' + k + ' 有差）').join('')); }
  ok('w5', hit.length === 0, '★ 改动行里没有未经核过的 uploadWarehouseBill / uploadWenxiBill / wxTask / wenxi / 闻喜' + (hit.length ? '（命中：' + hit.slice(0, 3).join(' ‖ ') + '）' : '') + '（改动行 ' + d.length + '，已核命中 ' + (allHit.length - hit.length) + '）');
  // 2026-11-13 问1052-01（审核裁，加严）：闻喜库服务端三个函数按函数体整段对基线 a35538735（92e31bf70^，问1004-73 改收件人之前）逐字比，函数体内任何改动行都报红，不再只看 wenxi 字样
  { const W5F_BASE = 'a35538735', fb = (s, n) => { const m = new RegExp('async function ' + n + '\\(me, e\\) \\{[\\s\\S]*?\\n\\}\\n').exec(s); return m ? m[0] : null; };
    const curApi = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8'), baseApi = git(['show', W5F_BASE + ':cloudfunctions/api/index.js']);
    ['actUploadWenxiBill', 'actUploadCustStockWenxi', 'actApplyRetake'].forEach(n => { const a = fb(baseApi, n), b = fb(curApi, n);
      let diff = ''; if (a && b && a !== b) { const al = a.split('\n'), bl = b.split('\n'); for (let i = 0; i < Math.max(al.length, bl.length); i++) if (al[i] !== bl[i]) { diff = '第 ' + (i + 1) + ' 行：' + String(bl[i] || '').trim().slice(0, 80); break; } }
      ok('w5f_' + n, !!a && !!b && a === b, '★ 问1052-01：' + n + ' 函数体对 ' + W5F_BASE + ' 逐字一致' + (!a || !b ? '（找不到函数）' : diff ? '（有差：' + diff + '）' : '')); }); }
  // 问382（用户选 B）：运维代办不含闻喜库岗位——前端名单不含、服务端不认；去掉任一处必红
  { const R_ = require('path').join(__dirname, '..'), rf = f => require('fs').readFileSync(require('path').join(R_, f), 'utf8');
    const gm = /const GROUP_ROLES = \[([^\]]*)\]/.exec(rf('miniprogram/utils/proxy.js'));
    ok('w382a', !!gm && gm[1].indexOf('wenxi') < 0, '问382：utils/proxy.js GROUP_ROLES 不含 wenxi（运维代办不含闻喜库岗位）');
    const fm = /async function findProxyTarget\(uid\) \{[\s\S]*?\n\}\n/.exec(rf('cloudfunctions/api/index.js'));
    ok('w382b', !!fm && /u\.role === 'wenxi'\) return null/.test(fm[0]), '问382：服务端 findProxyTarget 不认闻喜库岗位当被代办人'); }
  // m1016-red2：只看代码部分——整行注释、行尾 // 注释里提到 ROLE_TABS（如「不是 ROLE_TABS 范围」）不算动 ROLE_TABS；代码里出现仍红（变异 W6）
  // 问1305-19 加宽：shared 与 tools 的 js 也看（tools 的 py 注释提到 ROLE_TABS 不是动 ROLE_TABS，故只看 js）
  const tabs = git(['diff', BASE, '--', 'miniprogram', 'cloudfunctions', 'shared', ':(glob)tools/**/*.js']).split('\n').filter(l => /^[+-][^+-]/.test(l) && /ROLE_TABS/.test(l.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '')));
  ok('w6', tabs.length === 0, 'ROLE_TABS 没有出现在改动行里');
}

(function () {
  console.log('\n【d869】闻喜库零差异与冻结守卫');
  try { main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：动一处闻喜库文件，目标项必须报红 ══');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd869-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
  fs.copyFileSync(path.join(__dirname, '_frozen_1300.js'), path.join(tmp, 'lab', '_frozen_1300.js'));   // 问1300-12：子进程里 w4b／w7 也要读
  fs.copyFileSync(path.join(__dirname, '_stockfp.js'), path.join(tmp, 'lab', '_stockfp.js'));   // 问1082-08：子进程里 w4 也要读目录指纹登记，ROOT 取自自身位置，即临时副本
  fs.cpSync(path.join(ROOT, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'cloudfunctions'), path.join(tmp, 'cloudfunctions'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'shared'), path.join(tmp, 'shared'), { recursive: true });   // 问1305-19：w5／w6 加宽后子进程也要读 shared／tools
  fs.cpSync(path.join(ROOT, 'tools'), path.join(tmp, 'tools'), { recursive: true });
  ['_frozen_1305.js', '_frozen_1305_pins.json'].forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));   // 问1305-15／16／18
  const MUTS = [['W1', 'w1', 'miniprogram/pages/wxtask/index.js', '\n// 变异\n'], ['W3', 'w3', 'miniprogram/utils/role.js', '\n// 变异\n'], ['W3b', 'w3b', 'miniprogram/utils/role.js', ['const ROLE_TABS = {', 'const ROLE_TABS = { __变异: 1,']],
    ['W4', 'w4', 'miniprogram/pages/stock/index.wxml', '\n<!-- 变异 -->\n'], ['W4b', 'w4b', 'miniprogram/pages/stock/index.js', '\n// 变异：stock 再多一行\n'], ['W4c', 'w4b', 'miniprogram/pages/stock/index.wxss', ' '], ['W7', 'w7', 'miniprogram/pages/wxtask/index.wxss', ' '], ['W7b', 'w7', 'miniprogram/pages/millstock/index.js', ' '], ['W7r', 'w7r', 'miniprogram/utils/role.js', ' '],
    ['W5', 'w5', 'cloudfunctions/api/index.js', '\n// 变异 wxTask\n'], ['W6', 'w6', 'miniprogram/pages/mine/index.js', '\nconst ROLE_TABS = {};\n'],
    ['W382a', 'w382a', 'miniprogram/utils/proxy.js', ['\'sales\'];', '\'sales\', \'wenxi\'];']], ['W382b', 'w382b', 'cloudfunctions/api/index.js', ['if (u.role === \'wenxi\') return null;', '']],
    ['W5F1', 'w5f_actUploadWenxiBill', 'cloudfunctions/api/index.js', ['      const who = await keeperAudience();\n      await sendApproveNotice(who, {\n        orderCode: order.code', '      const who = await keeperAudienceFor(order);\n      await sendApproveNotice(who, {\n        orderCode: order.code']],
    ['W5F2', 'w5f_actUploadCustStockWenxi', 'cloudfunctions/api/index.js', ['sendApproveNotice(await keeperAudience(), { orderCode: j.code, result: \'待确认\'', 'sendApproveNotice(await keeperAudienceFor({}), { orderCode: j.code, result: \'待确认\'']],
    // 问1305-15／16／17／18／19 反证（只许更严，各自目标项必须红）
    ['W5G1', 'w5fn', 'cloudfunctions/api/index.js', ['async function actQWenxiStock(me) {', 'async function actQWenxiStock(me) {\n  // 变异']],
    ['W5G2', 'w5fn', 'cloudfunctions/api/index.js', ['function csAtWenxi(j) { return !!j &&', 'function csAtWenxi(j) { return true && !!j &&']],
    ['W5G3', 'w5fn', 'cloudfunctions/api/index.js', ['async function keeperAudience(doc) {', 'async function keeperAudience(doc) {\n  // 变异']],
    ['W5L1', 'w5line', 'cloudfunctions/api/index.js', ["function isKeeper(u)   { return !!u && (u.role === 'keeper'   || u.role === 'admin'); }", "function isKeeper(u)   { return !!u && (u.role === 'keeper'   || u.role === 'admin' || u.role === 'wenxi'); }"]],
    ['W5L2', 'w5line', 'cloudfunctions/api/index.js', ["  'qWenxiLocate'];", "  'qWenxiLocate', 'saveMillStock'];"]],
    ['W5L3', 'w5line', 'cloudfunctions/api/index.js', ["case 'qWenxiStock':    return await actQWenxiStock(me);", "case 'qWenxiStock':    return await actQWenxiStock(null);"]],
    ['W5L4', 'w5line', 'cloudfunctions/api/route_meta.js', ['    qWenxiTasks: 1,\n', '']],
    ['W5L5', 'w5line', 'cloudfunctions/api/index.js', '\nconst _x1305 = (u) => u.role === \'wenxi\';\n'],
    ['W5cap', 'w5cap', 'shared/fifo.js', '\n      if (!wxCounted(o)) return;   // 问1081-05：出库没有闻喜库填数不计入\n'],
    ['W5pos', 'w5pos', 'cloudfunctions/api/index.js', src => { const m = /^REQ_MUST\.splice\(REQ_MUST\.indexOf\('reviewDiff'\), 1\);.*$/m.exec(src); return m ? src.replace(m[0] + '\n', '') + '\n' + m[0] + '\n' : src; }],   // 已核行整行搬到文件末尾：行文不变、哈希与次数都不变，只有函数头变
    ['W5wA', 'w5', 'shared/fifo.js', '\n// 变异 wenxi\n'],
    ['W5wB', 'w5', 'tools/gen_route_meta.js', '\n// 变异 wxTask\n'],
    ['W6w', 'w6', 'shared/fifo.js', '\nconst ROLE_TABS = {};\n'],
    ['W5F3', 'w5f_actApplyRetake', 'cloudfunctions/api/index.js', ['async function actApplyRetake(me, e) {', 'async function actApplyRetake(me, e) {\n  // 变异']]];
  MUTS.forEach(([name, id, file, add]) => {
    const src = path.join(ROOT, file), keep = fs.readFileSync(src);
    if (typeof add === 'function') { const cur = fs.readFileSync(path.join(tmp, file), 'utf8'); fs.writeFileSync(path.join(tmp, file), add(cur)); } else if (Array.isArray(add)) { const cur = fs.readFileSync(path.join(tmp, file), 'utf8'); fs.writeFileSync(path.join(tmp, file), cur.replace(add[0], add[1])); } else fs.appendFileSync(path.join(tmp, file), add);
    const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D869_CHILD: '1', D869_GITDIR: GITDIR }), encoding: 'utf8', maxBuffer: 1 << 26 });
    fs.writeFileSync(path.join(tmp, file), keep);
    const red = (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0;
    ok('m' + name, red, name + ' 报红 ' + (red ? '1/1' : '0/1') + '（' + id + '）');
  });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(bad ? `\n❌ d869 有 ${bad} 处不对` : '\n✅ d869 全部通过');
  process.exit(bad ? 1 : 0);
})();
