// 问113-F／G／H 三份守卫的共用件：冻结排除表、读文件（可注入改动做反证）、冻结区哈希、断言收集。
// 问113 冻结区补漏：app.wxss 价格表块属看板首屏／客户现货首屏，10-28 审核裁定。块从「待办 1.14（D15）每日指导价」注释起，到 .dp-act:active 止（含 .dp/.dp-hd/.dp-t/.dp-date/.dp-seg/.dp-s/.dp-bar/.dp-region/.dp-th/.dp-row/.dpc1～5/.dp-chg/.dp-more/.dp-ft/.dp-act）；
// 各守卫读 app.wxss 时剔除这一块（dpCut，找不到起止标记直接抛错判红），冻结哈希把这块原文并进去。
// 2026-10-30 登记：10-30 用户令：寄存货进智能体（问200-10）；集采分公司关于资金的任何东西不再显示、本部留着带钱；冻结区哈希不变（miniprogram 零差异），判据不变
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
// 冻结排除：d2561 的 FROZEN 列表再加 custom-tab-bar（整文件含 22rpx 字号）、register、吉祥物素材（images/ai-rig）
const FROZEN = ['pages/wxtask', 'pages/stock/', 'pages/customer/', 'components/pg-spot', 'pages/unitstock/', 'millstock', 'pages/aiask/', 'components/nodecard/', 'pages/detail/docchain/', 'custom-tab-bar/', 'pages/register/', 'pages/market/', 'spot', 'uploadWarehouseBill', 'uploadWenxiBill', 'utils/role.js', 'components/brandload/', 'components/emptydraw/', 'components/oksign/', 'components/opening/', 'components/sheet/', 'components/fade-blur/', 'components/ai-confirm/', 'components/ai-rig/', 'images/ai-rig/'];
// 10-28 起点 37005afc（并入 app.wxss 价格表块原文，取自 1545ae67）：冻结区全部文件（相对 miniprogram，排序，路径＋内容）的汇总 sha256；改冻结区合法时须逐项核过再改钉，不许直接放宽
// 2026-10-28 问108-P 重放到 a051a14e：冻结区相对 a051a14e 仅 pages/stock/index.js 变（openKpi 本月利润段接 qMoneyHint，审核裁定，wxml／wxss／json 零差异），旧钉值已证等于 a051a14e 状态；只换哈希，dpCut 与价格表块原文不动
// 2026-10-29 问155-02 补齐问108-P4 定稿：冻结区相对 a4e67264 仅 pages/stock/index.{js,wxml,wxss} 变（本月利润半屏：公式三格＋2×2 数格＋混元玻璃块＋排名＋合计；wxml 只在 kmask 半屏内两处，看板首屏、wxtask、role.js 零差异，git diff 已证）；只换哈希，dpCut 与价格表块原文不动
// 2026-10-29 同日再钉：冻结区相对 55538a5d 仅 pages/stock/index.js 一处（利润公式待核格负值标签补回「本期待核收入净变动（含冲回）」，d1754 口径），wxml／wxss／其余冻结件零差异；只换哈希
// 2026-10-29 问108-P 补三·3：冻结区相对 075f9472 仅 pages/stock/index.wxss 三处（.kxeq 内边距 0、.kxop 宽 24rpx 字 24rpx、.kxel 不折行：320pt 下「销售额（万元）」单行），其余冻结件零差异（git diff 已证）；只换哈希
// 2026-10-29 收口钉点前移（问164～194 AI 系改动，用户令「通过」各定稿）：冻结区相对 HEAD bb617b11 只有 pages/aiask/*（问164 对话页去卡片、问168 选项换 pick-list、问183 间距、旧选项死样式清除）变，另新增 pages/unitstock/owners.{js,json,wxml,wxss}（运维全功能·单位寄存货主页，问163）；pages/wxtask、custom-tab-bar、pages/stock、utils/role.js、吉祥物素材、app.wxss 价格表块 git diff 零差异（已核）；只换哈希，判据不变
// 2026-10-31 登记问199-己（用户 10-30 看过预览 v4 通过）：冻结区相对 327f15ed 仅 pages/stock/index.{js,wxml,wxss} 变（git diff 已证：三本账筛选条、!noMoney 条件、按人换数；首屏大图、字标、页头、在库合计结构不动），其余冻结件零差异；只换哈希，判据不变；上一钉 b69e605de97c
// 10-31 问261-3：aiask 回答正文里本人有权看的单号可点（index.js goDoc＋links 透传、index.wxml 两处正文接 goDoc、index.wxss 加 .dlk 青瓷细下划线、aiText.js 分段），冻结区只此一处变；钉点前移
// 10-31 问290余帧并入（见下行注释）：
// 11-01 合并预演 m1101-merge：m1031-ai 与 m1030-all 两线合并后按当前冻结区文件重算，只换哈希、判据不变
// 11-01 d2420 修页：冻结区只变 pages/unitstock/* 七页（212→216 等），只换哈希、判据不变；上一钉 f0e39524
// 11-01 续合并4：冻结区只变 pages/unitstock/{opening,detail}.wxss（d4083 修页：确认钮由深绿实心改青瓷染色玻璃，git diff 3a9025a1 已证），只换哈希、判据不变；上一钉 f855c63f…
// 11-01 落地清单：冻结区相对上一钉只变 pages/aiask/index.{js,wxml,wxss}（晨会总览前端 morning.items 排数格、落单末格居中，用户令落地清单 245/246/248），只换哈希、判据不变；上一钉 c75af51b
// 11-01 落地清单裁定追加：pages/aiask/index.wxss 末尾加 .nav .segs 宽度（顶栏三段重叠），只换哈希、判据不变；上一钉 3300f179
// 11-01 落地全（B/C 级）：冻结区只变 pages/aiask/index.{wxml,wxss}（失败行、回底钮、思考中、文稿面板，git diff 94544149 已证），只换哈希，判据不变；上一钉 395a6f13…
// [1102合并候选 并入前的钉] FROZEN_SHA='6cb480a47736edb1f2f26a950349b031d399064ae8aca213107e843140b93595'
// [并入 q431 前的钉] FROZEN_SHA='eeeabc3de14a5fb4a604f3fbf5b1ed9dbf0c4b1d3acae332d059219d13df2174'
// 11-02 清红二1102（审核授权重钉，判据不变）：冻结区相对上一钉变在 pages/stock/index.{wxml,wxss}（项4/5/6）、pages/unitstock、pages/aiask 等（含问419 青瓷钮横扫），aiask 部分待 m1102-ai 合入后须再重钉；上一钉 e096edd8f9fc510231c5…
// [清红二前的钉] FROZEN_SHA='e096edd8f9fc510231c52f6c089d55184b862eb69c45360115fe761f35cc7b8c'
// 11-02 合并 m1102-ai（6da3cb74，审核授权重钉，判据不变）：冻结区相对上一钉只变 pages/aiask/{aiText.js,index.js,index.wxml,index.wxss}（首句粗体、问412/440 修，git diff 15117291 HEAD 已证）；上一钉 e067285e96986032…
// [合 m1102-ai 前的钉] FROZEN_SHA='e067285e96986032ba72b354cb58c6febda9c832a9fc752aa850d72c93ba37aa'
// [问450 前的钉] FROZEN_SHA='e60f2d2886ecc373ae9b7d3b7c0dd378995dfeb36d694bcac958d58c190405df'（11-02 问450：冻结区只变 pages/aiask/aitoday.js 一处——ENTRY_PURCHASE_CSU 去掉「寄存货」入口、只留询价，用户原话「这一版隐藏」；只换哈希，判据不变）
// [问469 落地前的钉] FROZEN_SHA='90497fe317e8939a3759131ddbc3d1d80d7f46fe5fe4f479777bfe9df8233b82'
// 11-02 问469 落地（用户回「A」，审核授权重钉，判据不变）：冻结区相对 e26be486 只变 pages/aiask/{index.wxml,index.wxss,components/report-check/index.wxss,hist/index.wxss,hist/sess/index.wxss,snap/index.wxss}，git diff 已证；pages/wxtask、role.js、看板首屏、custom-tab-bar、吉祥物素材零差异
// [问469 全圆收口前的钉] FROZEN_SHA='cf11fc5d9d91737604da52a5a5dafb56a9f0fcbaefbd0e4416f8d0bba48917ac'（11-02 问469／问472：冻结区只变 pages/aiask/snap/index.wxss 与 pages/aiask/hist/index.wxss 里文字按钮／胶囊的 border-radius 999rpx→16rpx，git diff 已证；只换哈希，判据不变）
// [11-03 问498 重钉前的钉] FROZEN_SHA='556d928e61f26e7265ad8941e9bf442788a7671a8767135113f5be3aa1fad474'
// 11-03 问498 项2（审核令，只换哈希、判据不变）：对 8b84595a 冻结区 pages/stock、pages/wxtask、utils/role.js 零差异（git log 07847c9f..HEAD -- pages/stock 为空）；变的只是 问495 审核令逐项修的 d2488／d1310／d3606／d3742／d3855／d5040 与问448 一处文字——pg-approve／planapprove／unitstock 六页 wxss、aiask 的 index.{js,wxml,wxss}、components/report-check/index.wxml，以及 aiask/index.js DK_MAIN 一处「均价」→「平均售价」；这批非用户逐条裁定，而是审核令下的探针修，已在回信里单列。
// 问499 用户令改看板，审核 11-03 准重钉：冻结区相对上一钉（ad5db93e9 上验证为绿）只变四个文件——pages/stock/index.{js,wxml,wxss}（看板丙甲，用户令）与 pages/aiask/index.js 一行 csuOf（问524 集采开放进项发票，b8412abe3）；已用 git checkout ad5db93e9 回退这四文件复算＝旧钉证实，其余冻结件零差异；只换哈希，判据不变；上一钉 db5e936d…
// [11-04 问546 重钉前的钉] FROZEN_SHA='2d28ac33f6a5e9913cfdd58d5edccbc9107007920ae5101ac328b7191b1601c6'（问546 用户原话「不要这两个方形图标太丑了」：冻结区只变 components/emptydraw/index.{wxml,wxss}——非 legacy 空态去掉 .ex-art/.ex-g 方块图，legacy 与 done 分支一字未动；只换哈希，判据不变）
// [11-04 问557 重钉前的钉] FROZEN_SHA='b95f6db42df2189a376833c35b241312f85b2d6518e2f7d41defddb2578b21ca'（问557：冻结区只变 pages/aiask/pk.js 一行 pid 上限 400→6000，git diff 已证；只换哈希，判据不变）
// [11-04 问548 重钉前的钉] FROZEN_SHA='c341987b47670f5e44ffb55d3404b2f3284cb484965e09ec757c255be1e11c66'（问548：冻结区只变 pages/stock/index.{wxml,wxss}——价格走势半屏行加 dpt 类与行距样式，看板首屏结构零改动；只换哈希，判据不变）
// [11-04 问549：pages/stock/index.{js,wxss}——月进出三格居中、空值吨数 0.000 重钉前的钉] FROZEN_SHA='e7e6ff528234481c6c01d61fb35e7938ed5212dc36926f1757145545510650b4'（问549：pages/stock/index.{js,wxss}——月进出三格居中、空值吨数 0.000：只换哈希，判据不变）
// [11-04 问551：pages/aiask/index.{wxml,wxss}——今天先办招呼去大光球 重钉前的钉] FROZEN_SHA='a886c47439c8d4c872a3ba6dfc18f69b47bce143c96ffe5be825a22ff9c5756b'（问551：pages/aiask/index.{wxml,wxss}——今天先办招呼去大光球：只换哈希，判据不变）
// [11-04 问552：pages/aiask/{aitoday,index,snap}——问AI 入口不清栈 重钉前的钉] FROZEN_SHA='6892d1ff2ed612a9edb46b28da6ad7a7b0dade7d3052257f766f24009bdfc9fe'（问552：pages/aiask/{aitoday,index,snap}——问AI 入口不清栈：只换哈希，判据不变）
// [11-04 问553：aiask/index.js 在库吨 3 位 重钉前的钉] FROZEN_SHA='4c4d09aecf0f24c34c3c89a3a2702b056d39a8d4d72dba28ffe0538ca3c1d0f7'（问553：aiask/index.js 在库吨 3 位：只换哈希，判据不变）
// [11-04 问555：aiask 输入框键盘不上顶 重钉前的钉] FROZEN_SHA='c61570caa2a9814f42afccf3b92f5c90b2b2165144df70a757719c2308829ed1'（问555：aiask 输入框键盘不上顶：只换哈希，判据不变）
// [11-04 问567 report wxss 重钉前的钉] FROZEN_SHA='1f9e7ddd3d789fe89dc847d478b3d8ccec7621787ab649d3f4e60931fded130e'（问567 report wxss：只换哈希，判据不变）
// [11-04 问566 report wxml 重钉前的钉] FROZEN_SHA='49a5a5040a1191a7fff075082cab07e61a2c28c6d04599575ef742b25c3f9436'（问566 report wxml：只换哈希，判据不变）
// [11-04 问564 库存页价格块 重钉前的钉] FROZEN_SHA='70a95cad078ed3edf6788403cc0987d5f3262c70b41617b2ad185130d64e922f'（问564 库存页价格块：只换哈希，判据不变）
// [11-04 问570 aiask atags 重钉前的钉] FROZEN_SHA='97c183c205871bad765872de979e5e241c512deace13fa7d2d7a82a41029c77a'（问570 aiask atags：只换哈希，判据不变）
// [11-04 问570 atags 文档流 重钉前的钉] FROZEN_SHA='a647a10f41ac4d465b1eea1a51af941e957c1ccf41d3b97015211b561ec34829'（问570 atags 文档流：只换哈希，判据不变）
// [11-05 问584／586 重钉前的钉] FROZEN_SHA='282d2d5e15973372f19f1262b0620bf2d7a9caab8917cd8d48ff5fdb226b203f'（问586-554A：pages/aiask/index.wxss 空态建议去线留箭头；问584-①4：pages/aiask/snap/index.js goAdd 空地址不跳；把这两份换回 HEAD 1894852ce 复算＝旧钉，已证其余冻结件零差异；只换哈希，判据不变）
// [问589 d720 去死样式重钉前的钉] FROZEN_SHA='d9326cf61bb3e4c5ec09f2a69826dded1ae7c3de598c6982b0e55e9543a16b95'（问589 d720：非冻结页与冻结区 pages/aiask/index.wxss、pages/unitstock 七份 wxss 去死样式（deadcss.py 判死、未被探针钉住的规则），只删不增；改前改后 13 路由×base/lite 共 26 张 375 渲染（750 画布）逐像素一致；只换哈希，判据不变）
// [问595② 重钉前的钉] FROZEN_SHA='d58eab640b5879791e962edafc2e05ace773f7287c93c1798252fb689924cdaf'（问595②：冻结区只变 pages/stock/index.{js,wxml,wxss}——规格结存展开区去「账本均价」列、对账行文案去均价；基线工作树 4660fc93d 复算＝旧钉，已证其余冻结件零差异；只换哈希，判据不变）
// [问646 aiask 无痕输入条图标 重钉前的钉] FROZEN_SHA='25a8649bf9c234cba5e6589d80a355ff02f4f1cb46f3a5113339be443012a977'（问646：冻结区只变 pages/aiask/index.wxss 新增 3 行——无痕深色输入条的「+」、麦克风、发送箭头加 filter 反白，lite 下发送箭头保持原色；无新增 background 声明、无新色值，git diff 已证；只换哈希，判据不变）
// [问692 返工前的钉] FROZEN_SHA='0d9c15270248dd5d08cf06e5140f2131d3552020c6c21865c14aa433a0635196'（主包 images/ai-rig 为 2x 的版本）
// [问773 合入问772 前的钉] FROZEN_SHA='5273de92991aed282282c4144d32cd5fefd8946ec07bd8493c45b197c6a05099'（11-08 问773 合入 m1108-q772：冻结区相对本线只多 pages/detail/docchain/index.{js,wxml,wxss} 三份＝问772 圆点按格居中，docchain 对 e1d1b1d3 的唯一差异登记在 _docchain_pin.js；已验：把这三份还原成合入前后哈希复现 5273…；只换哈希，判据不变）
// [问773 版式补丁前的钉] FROZEN_SHA='5726992729d621c7440358bcf2a044d015423bb820593045cd7b5eb9086a93be'（11-08 问773 渲染核：冻结区只再变 pages/detail/docchain/index.{js,wxml,wxss} 三份——标签 kl／时间栈 tl 手动分行，差异登记在 _docchain_pin.js；已验：撤回这三份哈希复现 5726…；只换哈希，判据不变）
// [并入 q773 线（含 q772）前的钉] FROZEN_SHA='1bf2b83793b256f41191cdd4c402310e71438c484d9f80f53f702476fe50d532'（并入问770 后的集成线值；q773 线冻结区相对集成线只多 pages/detail/docchain 三份，由 git diff 证）
// [问774a 重钉前的钉] FROZEN_SHA='5273de92991aed282282c4144d32cd5fefd8946ec07bd8493c45b197c6a05099'（问774a 审核裁甲：冻结区只变 pages/aiask/remindDeck.js 一处——G30 四档提醒的 MAG／keyOf／contentOf 与 cloudfunctions/aitrade/remind_scan.js 镜像同口径，wxml／wxss／json 零差异；回退该文件后哈希即等于此钉；只换哈希，判据不变）
// [并入 q774a 前的集成线钉] FROZEN_SHA='91925f6ddbb10a4f635de20c1feb568901651f45b205907db1c7686e1b9fa387'（q774a 线冻结区相对集成线只变 pages/aiask/remindDeck.js，由 git diff 证）
// [并入 q785 前的集成线钉] FROZEN_SHA='d0e46bf59971742385a2e76e4c66652825b81d819f605a7d854158e5b19d5ab9'
// [问805 退回前的钉] FROZEN_SHA='4e3a6bad696c03a833c1c746abf53ee67291b5492f3d8913931719a22205e40b'
// [q805 线自己的钉] FROZEN_SHA='feff1e2e09630b5f7aa3e2f9e4da486c1c2d5f2f8a4eae9c0574e7ee4756d028'（并入集成线前，q805 线相对其基线）
// [并入 q808 前的集成线钉] FROZEN_SHA='864e5743e705417159644719bf6d6a76951b34e3fc38c173aae0472718e5808b'（q805 合并后值）
// 11-08 问808 只重钉哈希：冻结区相对上一钉只变 pages/stock/index.wxml 一处（未结算数格标签「加权压（天）」→「平均压（天）」，审核令，git diff 已证），其余零差异；上一钉 d0e46bf5…
// [q808 线自己的钉] FROZEN_SHA='857d9b18047895daff38faf96ca5f16747ccb549cfdd2ea03662f1c191888254'（并入集成线前，q808 线相对其基线）
// [并入 q810c 前的集成线钉] FROZEN_SHA='fdfca20e42f789e6beb507fb72b170f4d096895fb9f1b154e077531d7d4ff98d'（q808 合并后值）
// [问810 重钉前的钉] FROZEN_SHA='d0e46bf59971742385a2e76e4c66652825b81d819f605a7d854158e5b19d5ab9'（冻结区只变 pages/stock/index.wxss 涨跌色值与 pages/customer 等页涨红跌绿；git diff 已证；只换哈希，判据不变）
// [q810c 线自己的钉] FROZEN_SHA='57160ecc2a5e0e221a8da7a7296811b9cf609af7aa17e5cbb1a8664c6c45f739'（并入集成线前，q810c 线相对其基线）
// [并入 q807 前的集成线钉（q810c 合并后值）] FROZEN_SHA='3d638ad8eb1df2eb5bf48d225ed57ce667989b0437e1a982b324160e29fe71e6'
// [问807 重钉前的钉] FROZEN_SHA='d0e46bf59971742385a2e76e4c66652825b81d819f605a7d854158e5b19d5ab9'（问807：冻结区只变 images/tab/spot-d.png、spot-m.png 两张底栏图，线条图标换新，文件名不变；git diff 已证；只换哈希、判据不变）
// [11-08 问807 裁定② 重钉前的钉] FROZEN_SHA='74391f486fed177162427e1b93696d2b7b9eafb60575a9244d01760d459d2803'（问807 裁定②：冻结区只变通用小图标的 wxml/wxss——components/sheet、pages/aiask/{index,snap,hist/sess}、pages/register/{index,orgsheet}、pages/unitstock/{apply,detail,fixes,index,opening,owners}；wxtask、millstock、stock、customer、pg-spot 零差异；只换哈希，判据不变）
// [11-08 问807 text 自闭合改成对闭合 重钉前的钉] FROZEN_SHA='6ce6ef222b751c2802971174d20616beb60989e593e07b05dce883dbc342994d'（preflight【三】wxml 标签配平不认自闭合 text，冻结区同批 wxml 里 zX 占位全部改 <text …></text>；只换哈希，判据不变）
// [q807 线自己的钉（并入集成线前）] FROZEN_SHA='a7d0f51eec78b764219bf149de93318b10fce7872c5aad5aae74f6a5182add6c'
//   // 11-08 问797 只重钉哈希：冻结区相对上一钉只变 pages/stock/index.wxss（待核角标回数字行）；上一钉 fd0ebec758c5…   // 11-08 问774a 只重钉哈希（审核裁甲）：冻结区相对上一钉只变 pages/aiask/remindDeck.js；上一钉见上行   // 11-08 问692 返工只重钉哈希（审核裁：主包超限，2x 图只放分包）：冻结区相对 031eca424 变 images/ai-rig 三张退回 1x 原图（＝dc98bffa9~1）、components/ai-rig 不改（加 dir 属性会让主包多 23 字节而超限）、pages/aiask/index.wxml 底栏小人三图改指 /pages/aiask/rig/、新增 pages/aiask/rig 三张 2x；其余零差异；上一钉 0d9c1527…
// [并入 q798 前的集成线钉（q807 合并后值）] FROZEN_SHA='28c1db7c1555a926f26266d650e85ab118c8753eb660b5f211853c9583085a3e'
// [问798 重钉前的钉] FROZEN_SHA='fdfca20e42f789e6beb507fb72b170f4d096895fb9f1b154e077531d7d4ff98d'（问798：冻结区只变 pages/aiask/{index.js,pk.js}——追问标题与正文去重、选完规格不重发整句；只换哈希，判据不变）
// [q798 线自己的钉（并入集成线前）] FROZEN_SHA='f79f8b074ca55a3a75e576ac36926593bdfcfedbf361bb4fd15d393f16735afd'
// [问806 返工（合入 d6945e8ca 后）重钉前的钉] FROZEN_SHA='c98b8b86b1d6a932aeaaffa0825daf4357ca1a305069f037169cdd7f9893dbd8'（冻结区只变 pages/stock/index.wxml 看板半屏容器挂 sxh 类，判据不变）
// [问806 二次返工前的钉] FROZEN_SHA='2b5d585e82e283c26d3335c18cd06973c64e92ab1fb50bb11bf8844d7a4af948'（冻结区只变 pages/stock/index.wxml：kpi 标题挂 sxt sxj、去 sxsp，判据不变）
// [问821 重钉前的钉] FROZEN_SHA='c46684fc110cca76afb6abb0c36d8bd15ce05d604374beba610721149932748a'（问820 值）
// [问829／832／833 重钉前的钉] FROZEN_SHA='d658535b077600b93c11aaa81dc20b5e52fb36e882c2a72c0116ea6d05ee6158'（问829／832／833：冻结区只变 pages/aiask/index.{js,wxml,wxss}——输入条多行判定、聚焦不滚页面、顶栏底垫改纯渐变，git diff 已证；只换哈希，判据不变）
// [问843／844 重钉前的钉] FROZEN_SHA='a6f1e2e7c62edf94ed37e342d638ebf19dcc178b27a99b10594ee14150cd85ce'（问843／844：冻结区相对上一钉只变 pages/aiask/index.{wxml,wxss}——删返回键右边装饰光球及其样式、页签胶囊补左距、四边流光 z-index 19→31，git diff 已证；只换哈希，判据不变）
// [问837 补做 重钉前的钉] FROZEN_SHA='918225c29895bfbbc252e12951f1cd4bfe8233c77f81b7c6c13d5aae5fe122f7'
// [问855 重钉前的钉] FROZEN_SHA='918225c29895bfbbc252e12951f1cd4bfe8233c77f81b7c6c13d5aae5fe122f7'（问855：冻结区相对上一钉只变 pages/aiask/index.{js,wxml,wxss}——顶栏底垫页面在顶透明、滚进才显出、下缘四段渐隐；只换哈希，判据不变）
// [问855 返工重钉前的钉] FROZEN_SHA='3c4d8c5d448555bc69c20fdae7275f3ceadc35e306cb1bf02d471f2a124fe63b'（问855 返工：冻结区相对上一钉只变 pages/aiask/index.{wxml,wxss}——顶栏底垫改与页底同层渐变三片、输入条以下加底垫；wxtask 对 476af8a0e 零差异；只换哈希，判据不变）
// [问855 并入集成线重钉前的钉] FROZEN_SHA='04b20d2fba7000bed802d91426eb0b8523d44d79ea6e392543ac1ae0d832782f'（问837 补做值）
// [问929 重钉前的钉] FROZEN_SHA='c853775fd9f7417cbd742b08de1aa20fa928846fd11b52e501dd9be7c49120af'（问929-01／03：冻结区只变 pages/stock/index.{js,wxml,wxss}——在库合计块改数格、自营块一处色框、入口图标改中性深灰、数字滚入；依据问929 ④ 用户原话；git diff 4e516807f 已证；只换哈希，判据不变）
// [问971 回压主包体积前的钉] FROZEN_SHA='84f3117df90fed23128b8aefb523f2c799dfc2976fbe39a992a27358b88c7496'（冻结区只变 pages/stock/index.wxss 去死样式；只换哈希，判据不变）
// [问811 补全站前的钉] FROZEN_SHA = '760810742dad14b0da315422276bc3f7452bd12b30540879ff6d53979d665cb2';   // 11-11 问811 补全站（审核令 R3）：冻结区只变 pages/aiask/{index.js,index.wxml,index.wxss,x088_g2.js}（小图表落点点开读数、线改墨色），git diff 已证；pages/stock、wxtask 一字未动；只换哈希，判据不变
// [问980 重钉前的钉] FROZEN_SHA='1623ff92e500076f2366d79ecf24886f2b745fdae837d695777a9b9c00ef6f73'（11-11 问980 用户令隐藏无痕开关：冻结区只变 pages/aiask/x1024_l6.js 一处——新增 INCOG_SHOW 总闸、开关行加 INCOG_SHOW 条件，git diff 已证；只换哈希，判据不变）
// [问924 边缘光改法 重钉前的钉] FROZEN_SHA='9030b61bb9b306362feea0cbbf39951ceb559c4ef9e7bc544ca362ad7d023d45'（问924 边缘光改法：冻结区只变 pages/aiask/index.{wxml,wxss}——.edge 去圆角、光带＋晕光两层共用一条 conic（6s linear）、lite 改单条柔带，用户看过预览认可；git diff 已证；只换哈希，判据不变）
// [问924 落地复核 重钉前的钉] FROZEN_SHA='a0855f8891b2b0f346548e1bb38131a80824b4748ed56aef721df408fffa1650'（冻结区只变 pages/aiask/index.wxss 的 .edge 几个数：青蓝 #84C7E1、光带 padding 42rpx、晕光 opacity .36／padding 60rpx；只换哈希，判据不变）
// [问924 返修 重钉前的钉] FROZEN_SHA='1c6ff28bb92df0e195d171f830cfbb029579ffdd953acc97771098baf4f2eac4'（冻结区只变 pages/aiask/index.wxss 的 .edge 几个数与 lite 静帧色标位置，由 git diff 核对；只换哈希，判据不变）
// [问924 二修 11-12 重钉前的钉] FROZEN_SHA='74a466df576b5da591bb021f5aa1db124a266136137fe6b3652dc2c9a5df2248'（冻结区只变 pages/aiask/index.wxss 的 .edge 几条规则：色标位置、光带与晕光 padding 改上右下左四值，git diff 已证；只换哈希、判据不变）
// [问924 三修 重钉前的钉] FROZEN_SHA='f3d5273fc88cf08ba0e524add20bc0bff0315426f8ecb951e10d61113e67682a'（冻结区只变 pages/aiask/index.wxss 的 .edge 几条规则：几何按预览源、青蓝色值 #3FB6C8、色标等分；只换哈希，判据不变）
// [问924 四修 重钉前的钉] FROZEN_SHA='67f8fa22b57bc55411971943e44852c7b6c6820327257bcd2ed5ec05c44e8567'（冻结区只变 pages/aiask/index.wxss 的 lite .edge 三条规则：色、opacity、mask 淡出宽；只换哈希，判据不变）
// [问986 重钉前的钉] FROZEN_SHA = '2d07a9237dbed9b64cc15d1d55f6c740b9e909c3c25e6808dc92e0c09a19079b'（问986：冻结区只变 pages/aiask/index.wxss 新增两条 .fcd .nmg 换行规则，git diff 已证；只换哈希，判据不变）
// [问1000 尾 ④ 重钉前的钉] FROZEN_SHA='1b7674f5270c527f65d345e1eaf3aa932c32f1e56810e1a9bd121669a06e75b5'（冻结区相对上一钉只变 pages/aiask/index.wxss 一件：删「我的数」遗留死类，24 行；只换哈希、判据不变）
// [问629⑤ 重钉前的钉] FROZEN_SHA='4e34ec8e567ea9872d320dedf76b80cd17c13f5f1e659f9b03c6b547b1f4c528'（问629⑤：冻结区只变 pages/aiask/index.js 一行——tapPick 里点追问胶囊多一条静默 chipTick 请求，只记次数；git diff 已证，只换哈希，判据不变）
// [问924 五修 重钉前的钉] FROZEN_SHA = 'a87fa2377624d08575f34e072c7495f3210fe8f6fa5efd8ae105faa7f77fd454';   // 审核准：冻结区只变 pages/aiask/index.wxss 两处数（晕光右 padding 53.4→50.4rpx、lite 左淡出宽 26→26.5rpx，依据作图候选值渲染验证），只换哈希、判据不变
// [问1021 重钉前的钉] FROZEN_SHA = 'dc16c41d12e74013b4006a5e97ebb9500404ac10aa15ac202a5de18487608fef';   // 问1021-03／-07：冻结区只变 pages/aiask/index.wxss 加 .achip::after 热区外扩（88rpx）与 pages/aiask/index.js 来源半屏元／吨补千分位（git diff f89895d94 HEAD 已证，其余冻结文件零差异）；只换哈希、判据不变，待审核确认
// [问1021／问1004-35 重钉前的钉] FROZEN_SHA = 'f24e6d6b4ceb3520446bb97d8c8ada813d5ab514039cc9f70ef1bf90a941b123';   // 11-13 审核准重钉：冻结区相对 0067f3235 只变 pages/stock/index.{js,wxml,wxss} 三件（问1021-10/12/13/14 最近单据行数格与日历票内边距、问1004-35 单位名取自 bookunits），看板首屏结构、aiask／wxtask／custom-tab-bar／role.js 零差异；把 stock 三件换回 0067f3235 复算＝旧钉 f24e6d6b，已证其余冻结件零差异；只换哈希，判据不变
// [问1025／问1026 重钉前的钉] FROZEN_SHA = 'f1b207b05f1c99d41e1111f5d4f5ebcbaf77b1102023d645ee506af87ebc188a';   // 11-13 冻结区相对上一钉只变 pages/stock/index.js 一处（bookTabs 由 bookunits.booksFor 按岗位＋单位生成、_bad 降级员工回 flat；首屏结构、wxml、wxss 零差异，git diff 已证），只换哈希、判据不变。
// [问1025 瘦身前的钉] FROZEN_SHA = '4ee04fddf695b2be21d7948933b7906ea6cb41b877ed0d41fae4b3ae8a2db1ca';   // 主包估算超限 110 字节，booksFor／setAllow／stock 取数压缩同义；冻结区仍只变 pages/stock/index.js，wxml／wxss 零差异
// [压缩内联 wxs 前的钉] FROZEN_SHA='94e7ab664211b680f9e4ede580cadbb1696926e7dbdc7f162a3d9415f08f41e8'（冻结区只变 pages/unitstock/{index,owners,detail}.wxml 首行内联 wxs 写短，换名规则不变；只换哈希，判据不变）
// [问1028 重钉前的钉] FROZEN_SHA = '4ee04fddf695b2be21d7948933b7906ea6cb41b877ed0d41fae4b3ae8a2db1ca';   // 问1028 重钉：冻结区只变 miniprogram/app.wxss 三处颜色——--cel-ink 令牌值 #1F5348→#4A4F4E、两条按钮规则 color:var(--cel-11)→var(--cel-ink)（用户令青底不配青字，字色深灰；git diff cf677d14b -- app.wxss 已证只改颜色），pages/stock、market、custom-tab-bar、wxtask、aiask、role.js 零差异；上一钉 0bc2f753fea69c797206247431f7aacaf47814926753532fd36943650d80a5e0；   // 问924 五修 重钉（审核准）：   // 问629⑤ 重钉：旧值见上一行；   // 问1002 ④ 重钉：旧值 0a8dee81d77a40935cd850b6be183c8f4df2be75b33cddea1a1da078a4d1062c；冻结区只变 pages/register/index.wxss（.ap-in/.ap-in2 热区放大到 ≥88rpx，布局盒不变）；问980 重钉；   // 11-11 问869／问870 并入集成线（审核准重钉，条件照问882 先例）：冻结区相对 8814fb053 只变 pages/aiask/{index.js,brief187.js,hist/index.js} 三件（问869 导出 cols 随表带；问870 下载带 20 秒超时、遮罩不锁整页），把这三件换回 8814fb053 复算＝旧钉 fb778a20，已证其余冻结件零差异；只换哈希，判据不变
// [问942／946／904乙／923／1000-6/7 并入 hb 重钉前的钉] FROZEN_SHA = '0bc2f753fea69c797206247431f7aacaf47814926753532fd36943650d80a5e0';   // 问924 五修 重钉（审核准）：   // 问629⑤ 重钉：旧值见上一行；   // 问1002 ④ 重钉：旧值 0a8dee81d77a40935cd850b6be183c8f4df2be75b33cddea1a1da078a4d1062c；冻结区只变 pages/register/index.wxss（.ap-in/.ap-in2 热区放大到 ≥88rpx，布局盒不变）；问980 重钉；   // 11-11 问869／问870 并入集成线（审核准重钉，条件照问882 先例）：冻结区相对 8814fb053 只变 pages/aiask/{index.js,brief187.js,hist/index.js} 三件（问869 导出 cols 随表带；问870 下载带 20 秒超时、遮罩不锁整页），把这三件换回 8814fb053 复算＝旧钉 fb778a20，已证其余冻结件零差异；只换哈希，判据不变
// [AI 线并入 hb 前的钉] FROZEN_SHA = 'bebbd7acdbaee525ae7e8524dbd1644cdcdf42b1a546e890c37815504124f0ef';
// [合 q1025fe(f9abc1d93) 进 hb 前的钉] FROZEN_SHA = '5a99d1bc2c6e2f2b55a1bc4b1b71f89ff78ed005576fa220d17f270e7cf1570a';
// [问1050 前的钉] FROZEN_SHA='f7a5187972333db732211a4a7d1914318c691d1856044327647648f81de61fc9'
// [问1029-01 返修 重钉前的钉] FROZEN_SHA = '014ddd38c4a1abce33bd3fe80fb1b957f62dd5a14466fa38fc5cd552daeaabc5';   // 11-13：冻结区相对上一钉只变 pages/unitstock/index.js 两行（引入 ORG_CANCELLED，初始候选扣除已撤单位，与服务端 US_UNITS 同一份），git diff 已证；只换哈希，判据不变（待审核准重钉）
// [问1004-128 重钉前的钉] FROZEN_SHA = '958134860fb8f608e8f001e4fc19d9be4a9f1f1b8205174dcece88e804b4bd2c';   // 11-13 问1004-128：冻结区只变 pages/unitstock/{index,owners,detail}.wxml 的 wxs 一行与调用点、{index,owners,detail}.js 的 data 加 nm（单位显示名表，取自 bookunits.DISPLAY）；git diff 已证，只换哈希、判据不变，待审核认
// [问1061-03 重钉前的钉] FROZEN_SHA = '8cbb253ab3400d861f21a8ce2810118950b2cbffbb6a4c2371a2acae62f6c5ae';   // 11-14 问1061-03：冻结区只变 wxss——market 删 5 条死规则、stock .kxai/.rc .gl 字色、unitstock 详情/修正/开账/申请页 .dav .forr .btn.main 改染色玻璃并删死规则、register .submit/.ap-orb/.ap-t-* 改染色玻璃、unitstock fixes／orders 删死规则 .n3-hk i；只换哈希，判据不变
// [问1024-13 重钉前的钉] FROZEN_SHA = 'e1b56edc48156798277497a956dfd6dacc70c2cb8e08dbda8783da1304474ccd';   // 11-14 问1024-13／问1061-03补：冻结区只变 pages/stock/index.wxss 一处（.kxat 字色改 var(--cel-ink)）（只换哈希，判据不变）
// [问1017 重钉前的钉] FROZEN_SHA = 'e84642bf8208f8129c7e1ac97990c504fd16ef2d2c73e414c21bf6a0e16860d0';   // 11-14 问1017（审核定、预览已过）：冻结区只变 pages/wxtask/index.{js,wxml,wxss} 加「出货单位」一行（只显示），git diff 已证，d869 已登记目录指纹；只换哈希，判据不变
// [问1067 重钉前的钉] FROZEN_SHA = '75fd5ebba3e9484a5213cdfcda9507afda8881badb596f084a402862141dff41'
// [11-14 问1067 退回改条前的钉] FROZEN_SHA='8d52dd2dd46c28b691c94eea73c533eec88fd7bde98ed9910ef74f2868a84422'
// [问1075 滚动条 320 字号 30rpx 重钉前的钉] FROZEN_SHA = '49052288ca96ac07825b8f23e490939754da38731ab4b5794104d9490aee9457';   // 11-14：冻结区只变 pages/stock/index.wxss 一个数（≤340 档 .tk-i 字号 26→30rpx）；只换哈希，判据不变
// [11-15 问1082-08／问1089-02 重钉前的钉] FROZEN_SHA = 'c907068cad802b846e1b2812b7368906af56dfc034adeaa6dc4b5b19c6bb3050'
// 11-15 问1082-08／问1089-02 重钉（只换哈希，判据不变）：冻结区相对上一钉只变 6 个文件——pages/stock/index.{js,wxml,wxss}（问1082-08 盘螺「出超入」行内标记＋数格，审核令许可）、pages/unitstock/apply.{js,json,wxml}（问1089-02 入库确认半屏、单位显示名）；pages/wxtask、ROLE_TABS、看板首屏零改动，用 HEAD 版换回这 6 个文件重算得旧钉、现状得新钉已证
// [问1089-15 重钉前的钉] FROZEN_SHA = '9aad0cfeaac0489f0067a2af422b3a3f6d7857fdd548cebf7b61615f256319fe';   // 问1089-15：冻结区只变 pages/unitstock/apply.wxml 去 hide-close（问1089-11，d6400 口径），只换哈希，判据不变；已证：git diff edf21173c cc312ca6b 冻结区仅此一行，回退该文件后哈希复现旧钉
// 11-16 审核合 dm-911 进 hb4 重钉：冻结区＝问1093-05 的 pages/aiask/index.js 两处（程序侧，外观不动）＋问1094-01／问1096-01/02 的 pages/stock/index.js require 一行与 onShow 一句；两边各自已证，合并只把两处叠在一起，只换哈希、判据不变
// [问1097 重钉前的钉] FROZEN_SHA = '53d9e4b81e0a70377f12143f392e154077d6c447ce71272939f860b790114003';   // 问1097：冻结区只变 pages/aiask/index.js 一处（领导提醒条取数挪到 onReady，d752 aiask 转绿）；wxml／wxss／json 零差异（diff -rq 已证）；只换哈希，判据不变
// [合 m1116-q1081c 前 hb4 侧钉] FROZEN_SHA = '1eb2dc8173fd98bd8f3ec74c178ba83cab5af66d6ed489f0a377811af1ecc18d'
// [问1093-04 退回七 重钉前的钉] FROZEN_SHA = '53d9e4b81e0a70377f12143f392e154077d6c447ce71272939f860b790114003'
// 11-16 问1093-04 退回七（审核授权重钉，只换哈希、判据不变）：冻结区相对上一钉只变 6 个文件——pages/stock/index.{js,wxml,wxss}（767be72aa 问1093-12 问972 看板灰字改可点短标「待核（吨）」，审核已收回执）、pages/unitstock/index.wxml（7228e9a78 问1093-25 问1043 操作钮去文字）、components/sheet/index.{wxml,wxss}（5a7a64ea9 问1093-17 退回一 半屏 hdr 插槽放复制图标钮）；git diff 4f6f617ab 冻结文件清单已核，闻喜库 pages/wxtask 与 role.js 零差异。
// [问1104-01 重钉前的钉] FROZEN_SHA = 'c11291dbea016036e2d68ed609fb7ef3483c9dc1fc6b8ff584f2f3cdb07a6d3f'（冻结区只变 pages/stock/index.wxss 末尾一条 KPI 青瓷玻璃上字色改深灰 #4A4F4E，问1028；只换哈希，判据不变）
// [合 m1116-q1081c 前代码侧钉] FROZEN_SHA = 'b9ed247904f16da15d502f33c58a6ece2ae724754cc832a9450b52ec4fbb9820'
// 11-16 审核合 m1116-q1081c 5813e1b3d 进 hb4 重钉：两侧各自已授权的冻结区改动叠加（hb4 侧问1097 pages/aiask/index.js 一处；代码侧问1093-04 退回七 stock/unitstock/sheet 与问1104-01 stock wxss 末尾字色），只换哈希、判据不变
// [问1103 重钉前的钉] FROZEN_SHA = '1eb2dc8173fd98bd8f3ec74c178ba83cab5af66d6ed489f0a377811af1ecc18d';   // 11-16 问1103-01：冻结区只变 pages/aiask/aitoday.js greet() 文字来源（问候句换成 utils/greet.js sentenceOf），git diff 已证；只换哈希，判据不变
// [合 ai1103 前 hb4 侧钉] FROZEN_SHA = '0cf2da089913dc0f080c54a634c876c73cac79c67a3cb8f2cb5ae02e2eb21707'
// 11-16 问1104-35 合 ai1103 进 hb4 重钉（审核令，只换哈希、判据不变）：新钉来源两个——① hb4 侧钉 0cf2da08…（叠加问1097／问1093-04 退回七／问1104-01）；② ai1103 侧问1103-01（pages/aiask/aitoday.js greet() 问候句改取 utils/greet.js sentenceOf）。合成树冻结文件对 474a30473 的差只有 aitoday.js 这一处，与 ai1103 自 e83152d3e 起的改动逐行相同，q1104c 在冻结区零新增；新钉在合成树上重算。
// [问1111 重钉前的钉] FROZEN_SHA = 'f29d4c17c5d9d89c034a21da12a063d933b34595f19fc765aad71bb2d931af77';   // 11-16 问1111：问890续 修法（77d92b476）合入主线，冻结区相对上一钉只变 components/sheet/{index.js,index.wxml,index.wxss}（叉样式写进组件、去 hideClose），只换哈希、判据不变
// [问1111 二次重钉前的钉] FROZEN_SHA = '472ec0cc3f0df2b2e00aaca50be9abaa3ac0414578d0392f411546eac8a9c0ce';
// 11-17 问1111 通篇检查：冻结区相对上一钉只变 components/ai-confirm/index.wxss（组件样式隔离，自带 .sxb 叉底与叉线、标题行让位，和 sheet 组件同一根因）；git diff 已证，只换哈希、判据不变
// 2026-11-17 问1112（补落问871／问909续）：冻结区相对 c0f4e82b7 只变 pages/aiask/{index.js,index.wxml,index.wxss,x088_cd.js}（问871 语音前走麦克风授权闸，隐私授权半屏，bfa54c772）与 pages/stock/index.js 一行（问909续 load() 参数非函数不调用，32fcbeef0，审核已准）；git diff 已证，其余冻结件零差异；只换哈希、判据不变；上一钉 0438ccd4
// [hb5 合 q1116 前的钉] FROZEN_SHA = 'd240d535991d942a00b19619f0f4d57a09ec2ffa0c5dcba48e2d6c48b56978c5';
// 11-17 问1116-06：冻结区只变 pages/unitstock/index.js 两行（单位候选 UNITS 滤掉别名＝海南山晋，git diff 9f27da0bc 已证），只换哈希、判据不变；上一钉 f29d4c17…
// [q1116 分支上的钉，基于 hb4 未含 q1111 的冻结改动] FROZEN_SHA = '2c2dc7ef4e3b94540aa6a47a6f15820b9451075a143b39d6b2b8fac07e1a4956';
// 11-17 hb5 合入：q1111 链（问1111／问1112 冻结区改动）与 q1116（问1116-06 unitstock UNITS 两行）两边冻结改动叠加，按合后冻结区实际内容重钉，只换哈希、判据不变
// [hb5 合 q1120 前的钉] FROZEN_SHA = 'e81704189cc98b7b1e2ec3ef7835d189f80cf1c18199c9a702854fe0f6e1327e';
// [问1120 前的钉] FROZEN_SHA='f29d4c17c5d9d89c034a21da12a063d933b34595f19fc765aad71bb2d931af77'（11-17 问1120：冻结区只变 custom-tab-bar/index.js 两行——退出登录后不再轮询 qTodo/notice.unread；只换哈希，判据不变）
// [q1120 分支上的钉] FROZEN_SHA = '5db80375a3c1113aae43c1c1e542639eaadbdf90cabadae4e17f6b33d69be520';
// 11-17 hb5 合入：在 q1111＋q1116 钉之上再叠 q1120 冻结改动（custom-tab-bar/index.js 两行），按合后冻结区实际内容重钉，只换哈希、判据不变
// [hb5 合 q1111 新头前的钉] FROZEN_SHA = '559a1becd495f14f6bb9cf521be0c120587c0fff0894fb0f2a0eededc1c1d579';
// [问871 撤半屏前的钉] FROZEN_SHA='d240d535991d942a00b19619f0f4d57a09ec2ffa0c5dcba48e2d6c48b56978c5'（11-17 问871 撤半屏：冻结区只变 pages/aiask 里隐私指引半屏整块删除，改走原生弹窗；问AI 外观回到 11-13 冻结态；只换哈希，判据不变）
// [q1111 新头分支上的钉] FROZEN_SHA = 'e6afdf956ddb58089d323a22f48d0fa0c275fae88bf62e7e2314513d8d68ed9a';
// 11-17 hb5 续合：q1111 新头（问871 撤半屏，pages/aiask 隐私半屏整块删）叠在 q1116／q1120 两钉之上，按合后冻结区实际内容重钉，只换哈希、判据不变
// [hb5 合 q1124 前的钉] FROZEN_SHA = '2ef78e5e36f202b61a5719d94c48e7b7c43dded29eb06545274e0a2d4fa1dd54';
// [问1124 前的钉] FROZEN_SHA='f29d4c17c5d9d89c034a21da12a063d933b34595f19fc765aad71bb2d931af77'（11-17 问1124：冻结区只变 components/sheet、components/ai-confirm 的 index.wxss——补隔离组件缺的图标表与问806 关闭钮样式；只换哈希，判据不变）
// [q1124 分支上的钉] FROZEN_SHA = '8a4dfbac6dc3b7a5499d455187c125e9f6e6a9426f595cfb7524d371a57c3884';
// 11-17 hb5 续合：在 q1111 新头钉之上叠 q1124 冻结改动（components/sheet、ai-confirm 的 index.wxss），按合后冻结区实际内容重钉，只换哈希、判据不变
// [hb5 去 sheet 重复关闭钮前的钉] FROZEN_SHA = '3b51435f7e4377adfdb6c536618ebc6e1d4bc4993fc96899b0255b89108369fe';
// 11-17 hb5 续合：q1111（问890续）与 q1124 各给 components/sheet/index.wxss 加了一份 .sheet-x／.zx，同页类名重复定义（preflight 七红）；去掉 q1124 的重复份（保留问890续整套＋q1124 的图标表 @import），冻结区仅此文件再变，重钉，只换哈希、判据不变
// [问1137 重钉前的钉] FROZEN_SHA = '3e331d9b2fc1c37326dfcb68fabe51800973a443cd5e1a0e14ba87f19954ebfa';   // 11-17 问1137（审核裁定，判据不变、只换哈希）：冻结区只变 pages/aiask/index.js 的 upFile——Word 与 xlsx／PDF 同走 readFile、去掉按扩展名硬分流到报告核数的分支（git diff 已证仅此一处，页面外观不动）
// [问1125 重钉前的钉] FROZEN_SHA = '38b36ba4f2030c3b0a1b1afaec996e93ef5748c86cc56acb35af2a6b9d496832';   // 11-17 问1125（用户「预览通过」、审核令）：冻结区只变 pages/stock/index.js（库管多账 _kb／_kone／kfront、_bad 不按 bookCan 收库管条）、index.wxml 两处 wx:if 认 kfront；wxss／json 零差异，只换哈希、判据不变
// [问1147 重钉前的钉] FROZEN_SHA = '2fae74322535c75d3bb2c137697a95478701cb4915767cd3a54307d3572a782e';   // 11-17 问1147（审核批准五条件，判据不变、只换哈希）：冻结区只变 pages/stock/index.js 两行取数——结存行与合计优先取服务端 left（没给才 inW−outW），结构、wxml、wxss 不动
// [问1153 重钉前的钉] FROZEN_SHA = '41dd440d4dceddbd951e503400152084de7242daa67f510e0ab26bc25eb9f532';   // 11-17 问1153（审核令）：冻结区只变 pages/stock/index.js 一行（_kb 由仅库管放宽到贸易物采、业务经理，出自营／本部切换条），判据不变、只换哈希
// [11-17 问1166 重钉前的钉] FROZEN_SHA='24580c1ea8bb300d4234fe422ad57304aadc6459b2157966fd0bd1c59f8f3777'（问1166 用户原话「以后任何单据及不要出现待核的情况，磅差也不准体现」，审核裁 A：冻结区只变 pages/stock 看板「待核／出超入」文字与 pages/aiask 周报「待核」一行文字，标签结构与样式零差异）
// [问1182 前的钉] FROZEN_SHA='eba97bcaef1220acf568f51e7e79296e9aad2d1e4106b7c43ff5477efd0848b6'（11-17 问1182：冻结区只变 pages/aiask/snap/x088c_meta.js 的 locate()——微信审核退回 getLocation 未声明，改为不取定位、恒回 null，外观不变；把该文件换回 HEAD 版哈希与旧钉一致，已核；只换哈希，判据不变）
// [问1180 重钉前的钉] FROZEN_SHA = 'ae00fea94bf3336293a96fc251c228d535b658612885dd2b87dc98c65827813a';   // 11-20 问1180（审核派单，判据不变、只换哈希）：冻结区只变 pages/aiask/aiText.js isLong（文稿卡只看正文长度、不再数表行数）和 pages/aiask/index.js 一处调用实参（去掉表行数）；外观零改
// [问1189-04 重钉前的钉] FROZEN_SHA = 'b94674380547216558c1db3f7b052d3379ba742ad896634092659a6074beaa8a';   // 11-21 问1189-04（审核令、预览已批，判据不变、只换哈希）：冻结区只变 pages/stock/index.{wxml,wxss}——行情滚动条从指导价卡标题区挪出、独立一条黄玻璃夹在利润卡与指导价卡之间，git diff 已证；闻喜库、ROLE_TABS 零差异
// [问1253-08 重钉前的钉] FROZEN_SHA='334ed27cd44bdba68a5dcbbbfcd559a9e2081070e2af3a5cc17e5832ec8ff82c'
// 11-21 问1253-08（审核授权，逐行 diff 已核）：冻结区只变 pages/stock/index.{js,json,wxml,wxss}，来自 4441cd9df（问1257 规格名拆段，增量）和 8fa81d732（问1253 滚动条帧点开新闻大卡片，增量）；看板首屏、客户现货首屏结构没变
// [问1173-01 重钉前的钉] FROZEN_SHA = 'b94674380547216558c1db3f7b052d3379ba742ad896634092659a6074beaa8a';   // 11-21 问1173-01（审核派单，判据不变、只换哈希）：冻结区只变 pages/aiask/index.js 的 loadSalesNames 一处——业务经理名单请求带 owner（所选账），wxml／wxss 零差异，git diff 已证
// 合候选时两处冻结区改动（问1253-08 的 stock 页、问1173-01 的 aiask loadSalesNames）叠在一起，哈希重算（各自的判据不变）
// [问1184-02 重钉前的钉] FROZEN_SHA = '105f2fd1d071fd01e9a51af868606d65d828b7102c158dfe617a17f287f2a099';   // 问1184-02：冻结区只少 pages/unitstock/ 整页（寄存货取消，用户令；git rm 已证），其余冻结文件零改动；只换哈希、判据不变
// [11-22 问1184-03 重钉前的钉] FROZEN_SHA='b5c236e65bca7d3ed5851b9839ee8800673ea7bfa6298671f9f2390f0727ed88'（问1184-03：冻结区只多 pages/unitstock/{index.js,json,wxml,wxss} 四个文件——旧通知路径的跳转壳，js 一行 go.js goTab（失败有兜底），wxml／wxss 为空；移走壳则旧钉值逐位相等，已证；只换哈希，判据不变，待审核认）
// [问1293 重钉前的钉] FROZEN_SHA = 'b5c236e65bca7d3ed5851b9839ee8800673ea7bfa6298671f9f2390f0727ed88';   // 11-22 问1293（审核裁、已自证）：冻结区相对候选 8009e4bcb 只变 pages/aiask/{aiText,hist/index,index}.js 与 utils/ai.js 四个 js（1167 线：复制头带账本名、histExport／AI 读口带 book），wxml／wxss 逐字节同候选；判据不变、只换哈希
// [问1191 重钉前的钉] FROZEN_SHA = 'b94674380547216558c1db3f7b052d3379ba742ad896634092659a6074beaa8a';   // 11-21 问1191（用户「提问卡通过」）：冻结区只解冻 pick 这一处——pages/aiask/{pk.js,index.js,index.wxml} 只动选项卡的接线（pk.js 加 questions 归一与 cardHead、index.js tapPick 加跳过／自己填／多题、wxml pick-list 加 selt），pick-list 组件本身不在冻结哈希内；判据不变、只换哈希
// [问1191 续 重钉前的钉] FROZEN_SHA = '0282feba1c15c37d3b7f29b5014bd183ac089c95d7b088e7bc47214374256284';   // 11-21 问1191 审核裁定③（只换哈希、判据不变）：冻结区只变 pages/aiask/index.js tapPickCard 无默认项跳过按「未指定」继续
// [问1293 合入问1191 重钉前的钉] FROZEN_SHA = 'd22979a97319dea51e0670f51ef643c8960dfa6f308729e7ccb0e652dbe4d5f2'；11-22 审核裁：1191 提问卡（用户原话放开）合入，冻结区相对候选 8009e4bcb 的 wxml／wxss 差只在 pick-list 三文件与 aiask/index.wxml 引用提问卡一段，只换哈希
// [问1293 合并重钉] 候选 HEAD 钉 39429d84…（1184-03 壳）＋ AI系钉 49f7c718…（1191 提问卡／1293）两者之并，合并后实算：
// [问1300-12 重钉前的钉] FROZEN_SHA = '6cd92611f59bc9bb75c5d758719de9eb030e2ecadd7c884b3c3daedf86548833';   // 候选 5803d3b76 上的值
// 11-22 问1300-12（审核裁：准重钉、只许更严）：冻结区相对 5803d3b76 只多 pages/stock/index.js 一行 bookepoch.stamp（＋app.js 一行全局钩子，app.js 不在哈希内）。已在 5803d3b76 干净检出上打这一个补丁实算，哈希与本钉相同。
//   同时 frozenOk() 另断言：对 5803d3b76 的差异恰好且只有那两行，wxtask／闻喜库分支、role.js 字节零差（lab/_frozen_1300.js）；多一字节即红。
// [问1255-02 重钉前的钉] FROZEN_SHA = '076d8105c96ecc8945d94ad76a9cadfdc5c522878530436121d9f32ac8330ba3';   // 11-22 问1305-37 按候选现状重做：冻结区只变 pages/aiask/index.wxss 一处（.pkc.on::after 对勾 background #1F5A5C→#4A4F4E，青底青字，问1028），判据不变只换哈希
const FROZEN_SHA = '1dea50265520a1b26c26dfec37649b2275ad2882ebd7227aebf41178c1ee3d6f';
// 11-16 问1093-05：冻结区相对上一钉只变 pages/aiask/index.js（等待步骤改取服务端真实工具步骤，去按问句猜步和定时推进；页面外观不动，git diff 060484603~1 HEAD -- miniprogram 已证），只换哈希、判据不变；上一钉 27bf164a
// 11-16 问1093-05 审核补：pages/aiask/index.js 的 w7Wait 取步加 .catch 复位 _w7busy（不改外观），只换哈希、判据不变；上一钉 f1ce538e
// [问1093-05 钉，合 dm-911 前] FROZEN_SHA = '5ae36567d5500041089998f5092c209148242ee5232b67c6da374b59270b3585';   // 11-14 问1067 退回五处（作图落地核）：冻结区仍只变 pages/stock/index.{js,wxml,wxss} 里那条滚动条（观点句式、方向箭头、间距、chev 改图），闻喜库零差异，只换哈希、判据不变；前一次：11-14 问1067（审核裁①：用户原话点名，只在看板每日指导价卡标题行下新建 .tk 一行）：冻结区只变 pages/stock/index.{js,wxml,wxss}，git diff f35c17b00 已证，闻喜库零差异；只换哈希，判据不变
// [问1096 重钉前的钉] FROZEN_SHA = '56b84b4869c61cb2a64875847d7e9697b981e078966ffe6e0af915b681edc235'
// [问1096 钉，合 hb4 前] FROZEN_SHA = 'fcf92d1437919b35c444488a2282de71b8f08e0e97a24a634542180db779f828';   // 11-16 问1096-01/02 重钉：冻结区只多 pages/stock/index.js onShow 第一行底栏刷新一句（try 包住）；承问1094-01 重钉：冻结区只变 pages/stock/index.js 一行——顶层 require('../prices/brief.js')（跨分包同步引用，真机整页脚本加载失败致看板空白）改为主包 require('../../utils/marketbrief.js')，其余一字未动；
// [问1094 前的钉] FROZEN_SHA = '27bf164abc93e111d3a69d518027139e11aa2593eed64c71991d0057a12d8d94';
//    // 11-14 问1067 退回五处（作图落地核）：冻结区仍只变 pages/stock/index.{js,wxml,wxss} 里那条滚动条（观点句式、方向箭头、间距、chev 改图），闻喜库零差异，只换哈希、判据不变；前一次：11-14 问1067（审核裁①：用户原话点名，只在看板每日指导价卡标题行下新建 .tk 一行）：冻结区只变 pages/stock/index.{js,wxml,wxss}，git diff f35c17b00 已证，闻喜库零差异；只换哈希，判据不变
// 上一钉说明：   // 11-14 问1017 补（审核令）：出货单位圆点与单位名间距改显式——.wt-dot 加 margin-right 8rpx、去掉字面空格，冻结区只变 pages/wxtask/index.{wxml,wxss} 两处（只换哈希，判据不变）；上一钉的说明见下一行起
// [问1017 补 重钉前的钉] FROZEN_SHA = '9b40628fe047b7860ef2c0130c314d57d0c906136882bb68492061cdba79e98d';   // 11-14 问1024-13／问1061-03补（只换哈希，判据不变）；上一钉的说明见下一行起
// 11-13 问1050：stock/index.js 一行恢复「按被代办人的岗位取账」（booksFor 实参），冻结区相对 69b64dad3 只变这一处；只换哈希、判据不变（wxtask/ROLE_TABS/看板首屏结构零改）
// [问869／870 重钉前的钉] FROZEN_SHA = 'fb778a20963debd618bc83ba9a1f02ab24f424b03f7e38f636cad1a27d6f329a';   // 11-11 问882 用户令「键盘…立马修复」：冻结区只变 pages/aiask/index.js 两处——startType 先清旧打字计时器、finishType 无 id 时也复位 typing；把该文件换回 HEAD 复算＝旧钉 845bdbae，已证其余冻结件零差异；只换哈希，判据不变
// [问882 重钉前的钉] FROZEN_SHA = '845bdbae1dbe6a90b25acf6942f2debc574a5a5ff6360b392bb0f7ddca08cd31';   // 11-11 问879 用户令「领导库存也得导出」：冻结区只变 pages/stock/index.wxml 一处——导出现货图按钮去掉 wx:if="{{!bossOnly}}"，把该文件换回 HEAD f135b3fa0 复算＝旧钉 8a3088d1，已证其余冻结件零差异；只换哈希，判据不变
// [问879 重钉前的钉] FROZEN_SHA = '8a3088d1e47d082cb153138a426ac7e948b459e4efb79c03ecac53a2d9c2bbc4';   // 问855 并入集成线（审核，只换哈希、判据不变）：冻结区为问837 补做与问855 返工两边改动之和，pages/aiask/index.{js,wxml,wxss}、pages/stock/index.js；wxtask／role.js 零差异
const _UNUSED_Q692B = null;   // 11-07 问692 只重钉哈希（用户看过对比图「可以通过」）：冻结区只变 images/ai-rig/{ai-head,ai-torso,ai-arm}.png 三张，由 449×600 换 898×1200 候选 2x 近无损调色板，造型不动；其余零差异；上一钉 e82e2f84…
// [问692 重钉前的钉] FROZEN_SHA='e82e2f842721eff460cbf98ac1491a722f548b79699e8f4d1b8f9413a295c433'
const _UNUSED_Q692 = null;   // 11-07 问745 只重钉哈希（审核授权，仅限本批 m1107-q700 动过的文件，判据不变）：冻结区相对 1691fc030 只变 pages/aiask/{index.js,index.wxml,index.wxss,x735_bub.js,x745_fit.js(新)}，wxtask、role.js、看板、app.wxss 价格表块零差异（五个文件撤回基线后旧钉全绿已验）；上一钉 f9149f10810f
// [问770 重钉前的钉] FROZEN_SHA='e82e2f842721eff460cbf98ac1491a722f548b79699e8f4d1b8f9413a295c433'（问770：冻结区只变 pages/stock/index.{wxml,wxss}——规格结存去保本价列、三列网格，git diff 已证；只换哈希，判据不变）
// [问770 审核追加 重钉前的钉] FROZEN_SHA='1d52ff294c20aff34e49ecbf7e940ca01f8a88350ce30797a1a9aa47b130a959'（问770 追加：冻结区 pages/stock/index.{wxml,wxss} 再去「差额」格、网格收成两列，git diff 已证；只换哈希，判据不变）
// [问766 重钉前的钉] FROZEN_SHA='e82e2f842721eff460cbf98ac1491a722f548b79699e8f4d1b8f9413a295c433'
// [问745 钉行原文] FROZEN_SHA = 'e82e2f842721eff460cbf98ac1491a722f548b79699e8f4d1b8f9413a295c433';   // 11-07 问745 只重钉哈希（审核授权，仅限本批 m1107-q700 动过的文件，判据不变）：冻结区相对 1691fc030 只变 pages/aiask/{index.js,index.wxml,index.wxss,x735_bub.js,x745_fit.js(新)}，wxtask、role.js、看板、app.wxss 价格表块零差异（五个文件撤回基线后旧钉全绿已验）；上一钉 f9149f10810f
// [问790 补前的钉] FROZEN_SHA='135806251ca6b356589dd4b0f0d4c1c2e5264dfe76a8bad10c8a6a1053793fe0'（问790 只改 pages/aiask/index.wxss 的 .edge .rg 一行）
// [问785～800 前的钉] FROZEN_SHA='31b01a8dcb34b3cb3f121dfbd5d282cc4a5abfbd355fbd88c94193e130f1b692'
// [并入 q785 前的 q785 线钉] FROZEN_SHA='eba8ba3915585f66bb66a79a2420abd732442d7772b1578d5c090e7eb410bf16'（11-08 合并 m1108-q785 进集成线，按合并后真文件重算，只换哈希、判据不变）
// [并入 q805 前的集成线钉（q785 合并后值）] FROZEN_SHA = 'e6b11953dc797b15b1c219621038188ce8b37fc81c7488dc0b50eabe5d590260';   // 11-08 问785～800 只重钉哈希（审核授权，仅限本批动过的冻结文件 pages/aiask/{index.js,index.wxml,index.wxss,x088b_ver.js,x793_keep.js,hist,snap}），判据不变；旧行：   // 11-08 问766 只重钉哈希（审核授权，仅限本批动过的冻结文件 pages/aiask/index.{js,wxml,wxss}：删吉祥物气泡），判据不变
// [问745 重钉前的钉] FROZEN_SHA='f9149f10810fcbb39b59bca394aa90d38b9f92a714ecb03d1135c8a50ab65286'
// [问735 旧钉行，仅留注释] FROZEN_SHA 旧 ='f9149f10810fcbb39b59bca394aa90d38b9f92a714ecb03d1135c8a50ab65286';   // 11-07 问735 只重钉哈希（审核授权，判据不变）：冻结区相对 87ab2bb6a 只变 pages/aiask/{index.js,index.wxml,index.wxss,x735_bub.js,x735_ents.js}，wxtask、role.js、看板、app.wxss 价格表块零差异；上一钉 bbf12362a464；更早上一钉 db5e936df3df36e4891284ff071ad35d3af8508584e4e3aacdeb04b4684e724c
 // // 并入 q431 后重算：冻结区多变 pages/stock/index.{wxml,wxss}（未结算条），只换哈希，判据不变； // 合并修正（补 stop 类、plan .cbin 回 72、去死规则 .bar.thk）后重算，只换哈希；上一钉 5f71a748…（再上一钉 d3a20de7…）
// [上一行前的钉] FROZEN_SHA_OLD = 'd3a20de742d7d82724e552da69292ffff3a2b50309b839e9fd37d82fecb4833d'; // 11-02 合并候选 1102合并候选 统一重算（q416/417/419/420/422/426/437/447/395s/396/r385b-G1a～G4/r389/q6），只换哈希、判据不变；冻结区相对 4baad453：pages/wxtask 零差异，其余只变 aiask／stock／unitstock 等各支已声明处；上一钉见上行 // 11-02 Fable 五项裁定（d2488 短名示例样式、问401／408 追问收进重新回答菜单、问412 结论一句＋六格数格＋中英数空格＋文稿标题 36 字）：冻结区变 pages/aiask/{index.js,index.wxml,index.wxss,aiText.js}，只换哈希、判据不变（按惯例，合并时审核统一重算；此钉只为分支自测过 preflight）；上一钉 43936827…；以下为更早说明：// 11-02 问394-5／问440 小标题改「为你精选」：冻结区只变 pages/aiask/{index.wxml,index.wxss} 各一行，git diff 已证；只换哈希，判据不变；上一钉 900876a4…；以下为更早说明：// 11-02 问439／440／444（按惯例，合并时审核统一重算；此钉只为分支自测过 preflight）：冻结区只变 pages/aiask/{index.js,index.wxml,index.wxss,x088_cd.js,aicomp.js,aitoday.js}，git diff 已证；只换哈希，判据不变；上一钉 8876efad…；以下为更早说明：   // 11-01 问AI 落地（问401/407/408/411/412/435/436/438 定稿）：冻结区只变 pages/aiask/{index.js,index.wxml,index.wxss,pk.js,aiText.js,x1024_l6.js,hist/sess/index.wxml,hist/sess/index.wxss}，miniprogram 其余零差异，git diff 已证；只换哈希，判据不变；上一钉 9ece9898…；以下为更早说明：11-01 八路加 q5 合并（q377／q3／q4／q5／ra／rb／rc／rd／r384）后统一重算：冻结区只变上列各支已逐条换钉过的 aiask／unitstock 页内容，合并结果一次重算；只换哈希，判据不变；上一钉 e59db842…；以下为更早说明：11-01 问383-1：冻结区只变 pages/unitstock/index.js 一行（可用合计取全页才出），git diff 已证；只换哈希，判据不变；上一钉 096895a5…；以下为更早说明：// 11-01 问377：冻结区只再变 pages/aiask/{index.wxss（.bar／.inp 改回单行细条）,hist/sess/index.wxss（.sbar 单行）}，git diff 已证；只换哈希，判据不变；上一钉 bf22838d…；以下为更早说明：// 11-01 渲染返修：冻结区只变 pages/aiask/{index.js（回答对象行内注释吞字段修复）,index.wxss（g3 改两格一行）}，只换哈希，判据不变；上一钉 6e924e00…；以下为更早说明：// 11-01 Fable 裁两审存疑：撤回问360，冻结区只变 pages/unitstock/{owners.js,owners.wxml}（本部留钱，只集采去钱，问199），git diff 已证；只换哈希，判据不变；上一钉 f11fb0e4…；以下为更早说明：// 11-01 落地全补：冻结区只变 pages/aiask/index.js（周报入库／出库／毛利、在库提醒吨数、批次余额万元改三位小数，用户令小数位规矩，git diff 已证）；只换哈希，判据不变；上一钉 3695fe1e…；以下为更早说明：// 11-01 落地A二（裁定-落地A回信与复渲A-1101）：aiask 的 index.{js,wxml,wxss} 改 g3 三格一行、晨会块去重、数格整形、用户气泡中性玻璃，git diff 已证；只换哈希，判据不变；上一钉 2ab5377c…；以下为更早说明：11-01 合并 m1101-consign（问358／360／363）：相对上一钉冻结区只变 pages/aiask/{aimine,aisnap,aitoday,index}.js（去钱字段）与 pages/unitstock/{owners.js,owners.wxml,detail.js,unitStock.js}（本部不出货、出库数取闻喜库已填数），git diff 已证；只换哈希，判据不变；上一钉 dc0b2015…；以下为再早的说明：11-01 问365 合并预演：并入 m1101-q336fe（问336fe／337／340／338／342 的 aiask 页冻结区内改动，用户令）后一次重算；BG_SHA 无变化
// [m1101-ra 并入前的钉与说明] FROZEN_SHA='54563a2a4085702d80442b8958eceea2ef4b83a5cffcb1ca16b45d277237e21f';   // 11-01 问387：冻结区只变 pages/aiask/index.wxss 末尾 2 条（长数两格一行 .gc.t 各格同居中、行间 32rpx，git diff 已证），只换哈希、判据不变；上一钉 3e725d2f…
// 上一版（A组续做）：3e725d2fa9d8   // 11-01 A组续做：冻结区只变 pages/aiask/index.{wxml,wxss}（在途半屏与文稿卡去「行数」、119 流光改回宽幅，删 1 条 background 声明），git diff a4367a09 已证，pages/wxtask 零差异；report-check 挪进 pages/aiask/components/ 但仍按非冻结查；只换哈希，判据不变；上一钉 fe872e97…；以下为更早说明：11-01 渲染返修A组：冻结区只变 pages/aiask/index.{js,wxml,wxss}（全屏文稿头部、澄清选项不冒充导出、数格两列、重试去青瓷等），git diff 已证，pages/wxtask 零差异；只换哈希，判据不变；上一钉 096895a5…；以下为更早说明：11-01 问377：冻结区只再变 pages/aiask/{index.wxss（.bar／.inp 改回单行细条）,hist/sess/index.wxss（.sbar 单行）}，git diff 已证；只换哈希，判据不变；上一钉 bf22838d…；以下为更早说明：// 11-01 渲染返修：冻结区只变 pages/aiask/{index.js（回答对象行内注释吞字段修复）,index.wxss（g3 改两格一行）}，只换哈希，判据不变；上一钉 6e924e00…；以下为更早说明：// 11-01 Fable 裁两审存疑：撤回问360，冻结区只变 pages/unitstock/{owners.js,owners.wxml}（本部留钱，只集采去钱，问199），git diff 已证；只换哈希，判据不变；上一钉 f11fb0e4…；以下为更早说明：// 11-01 落地全补：冻结区只变 pages/aiask/index.js（周报入库／出库／毛利、在库提醒吨数、批次余额万元改三位小数，用户令小数位规矩，git diff 已证）；只换哈希，判据不变；上一钉 3695fe1e…；以下为更早说明：// 11-01 落地A二（裁定-落地A回信与复渲A-1101）：aiask 的 index.{js,wxml,wxss} 改 g3 三格一行、晨会块去重、数格整形、用户气泡中性玻璃，git diff 已证；只换哈希，判据不变；上一钉 2ab5377c…；以下为更早说明：11-01 合并 m1101-consign（问358／360／363）：相对上一钉冻结区只变 pages/aiask/{aimine,aisnap,aitoday,index}.js（去钱字段）与 pages/unitstock/{owners.js,owners.wxml,detail.js,unitStock.js}（本部不出货、出库数取闻喜库已填数），git diff 已证；只换哈希，判据不变；上一钉 dc0b2015…；以下为再早的说明：11-01 问365 合并预演：并入 m1101-q336fe（问336fe／337／340／338／342 的 aiask 页冻结区内改动，用户令）后一次重算；BG_SHA 无变化
// [m1101-r384 并入前的钉与说明] FROZEN_SHA='81d31215c94852e3448bccd0da34d775d317bcea8109997f99631129838dfe7a';   // 11-01 问384 换钉（审核认，判据不变）：冻结区只变 pages/unitstock/{apply.wxss,detail.wxml,detail.wxss,fixes.wxss,opening.wxss}（热区抬到 88rpx、底部固定条换行并让位），git diff 已证；只换哈希，判据不变；上一钉 096895a5…；以下为更早说明：// 11-01 问377：冻结区只再变 pages/aiask/{index.wxss（.bar／.inp 改回单行细条）,hist/sess/index.wxss（.sbar 单行）}，git diff 已证；只换哈希，判据不变；上一钉 bf22838d…；以下为更早说明：// 11-01 渲染返修：冻结区只变 pages/aiask/{index.js（回答对象行内注释吞字段修复）,index.wxss（g3 改两格一行）}，只换哈希，判据不变；上一钉 6e924e00…；以下为更早说明：// 11-01 Fable 裁两审存疑：撤回问360，冻结区只变 pages/unitstock/{owners.js,owners.wxml}（本部留钱，只集采去钱，问199），git diff 已证；只换哈希，判据不变；上一钉 f11fb0e4…；以下为更早说明：// 11-01 落地全补：冻结区只变 pages/aiask/index.js（周报入库／出库／毛利、在库提醒吨数、批次余额万元改三位小数，用户令小数位规矩，git diff 已证）；只换哈希，判据不变；上一钉 3695fe1e…；以下为更早说明：// 11-01 落地A二（裁定-落地A回信与复渲A-1101）：aiask 的 index.{js,wxml,wxss} 改 g3 三格一行、晨会块去重、数格整形、用户气泡中性玻璃，git diff 已证；只换哈希，判据不变；上一钉 2ab5377c…；以下为更早说明：11-01 合并 m1101-consign（问358／360／363）：相对上一钉冻结区只变 pages/aiask/{aimine,aisnap,aitoday,index}.js（去钱字段）与 pages/unitstock/{owners.js,owners.wxml,detail.js,unitStock.js}（本部不出货、出库数取闻喜库已填数），git diff 已证；只换哈希，判据不变；上一钉 dc0b2015…；以下为再早的说明：11-01 问365 合并预演：并入 m1101-q336fe（问336fe／337／340／338／342 的 aiask 页冻结区内改动，用户令）后一次重算；BG_SHA 无变化
// 上一版：b062a2ef…ebf268e16   // 10-31 问329（用户通过，灰轨道分段，15 处含 aiask／pg-approve／stock 筛选条）＋问335（用户通过，看板利润块三数格、周转两格、去进度条）：相对 325693e1 冻结区变的只有这些（git diff 已证）；只换哈希，判据不变；上一钉 d9c2a31c71d6 //   // 10-31 审核令问316（用户：按 Claude 的样子定死）：冻结区仅 pages/aiask/index.wxss（输入条改两行：上行输入区、下行＋左发送右，去缩放角）与 pages/aiask/hist/sess/index.wxss（会话页输入条同构）变，其余冻结件零差异（含引用胶囊行间距 8→16，消 d2442 相邻可点 E）；只换哈希，判据不变；上一钉 5eec94394316 // 10-31 审核令（奇数格落单格落第一列不拉宽）：冻结区仅 pages/aiask/index.wxss 两行（.gc.t 与 .narrow 落单格 flex:0 0 50%），其余冻结件零差异；只换哈希，判据不变；上一钉 d2368faac6ab //   // 10-31 审核令问310：冻结区仅 pages/aiask/index.{wxml,wxss} 变（@ 引用胶囊从输入条移到条上方一行），其余冻结件零差异；只换哈希，判据不变；上一钉 366b33d934eb //   // 10-31 审核令问233 同类：冻结区仅 pages/aiask/index.{js,wxml,wxss} 变（晨会数格长数两格一行、横滚表吸顶首列留右内距），其余冻结件零差异；只换哈希，判据不变；上一钉 8e342c93ec00 //   // 10-31 审核令问300（用户：撤回键不要了）：aiask 输入条拿掉「上一问」键（index.wxml／index.js／index.wxss／x1024_l6.js 只删不加），换钉，判据不变；上一钉 602a03104576 // 10-31 审核令问235：aiask 回答行「已核对」有未核准的数或撤回过就不出（aff7a5cd，pages/aiask/index.js 仅 sfOf 一行，只加严），换钉，判据不变；上一钉 03d61bba0cd6 // 10-29 审核：aiask 输入条回问173 定稿（发送钮 64 圆＋::after 热区 88、条高 96、左右内距 16），表格 .tcg 复原玻璃面（问164），判据不变；上一钉 dbf9a4c3b852 // 10-29 审核：aiask .tcg 照问164 规格复原表格玻璃面＋降级帧（d2601 E05 缺陷修）换钉，判据不变；上一钉 e5a26ffe465b // 10-29 审核：aiask 发送钮复原 88×88、输入条复原问147-1 内距 16／最小高 120（热区 ≥88，d3801/d2442 缺陷修）换钉，判据不变；上一钉 28592443c0d6 // 10-29 审核：aiask 发送键改 K 系列标准青瓷主档（d2510 不透明度 ≤.45 缺陷修）换钉，判据不变；上一钉 2b8fa7491145 // 10-29 审核：aiask 小组件数字照定稿改回 40rpx（问085-z 甲、问149-2，d2620）换钉，判据不变；上一钉为收口重录 // 10-29 用户令看板未结算四格居中（760f3b64，仅 pages/stock/index.wxss .ust 四条）换钉，判据不变（上一钉 23aa0ac3d092，问160-续 aiask 数格）
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const all = walk(MP).map(f => path.relative(MP, f).split(path.sep).join('/'));
const isFrozen = f => FROZEN.some(z => f.includes(z)) && !f.includes('pages/aiask/components/report-check/') && !f.includes('pages/aiask/components/pick-list/');   // 问576 补：pick-list 同理，从主包 components/ 挪进 aiask 分包目录，原本不在冻结区，挪后仍按非冻结查；新目录另钉 PICK_SHA，原冻结文件的 FROZEN_SHA 一字不动   // 11-01 report-check 从主包 components/ 挪进 aiask 分包目录：它原本不在冻结区，挪后仍按非冻结查（不因搬家少一道检查）
const wxss = all.filter(f => f.endsWith('.wxss'));
const wxssNF = wxss.filter(f => !isFrozen(f));
// 问1253-06 定稿预览字面值：新闻大卡、新闻详情两个文件严格照定稿预览写字面色/字号/阴影，按文件登记，只豁免 chk_color①、chk_font①⑤、chk_shadow① 这几条字面值判据，其余文件与判据不动
const PREVIEW_LIT = f => f === 'components/newscard/index.wxss' || f === 'pages/prices/news.wxss' || f === 'pages/import/shipv3.wxss' || f === 'pages/profit/v3.wxss' || f === 'pages/custbook/v3.wxss' || f === 'pages/report/v4.wxss';   // 问1269-03：导入页发货预览 v3 定稿预览字面值（取值照作图预览源，字面色／阴影／字号只豁免本文件）
const wxssLit = wxssNF.filter(f => !PREVIEW_LIT(f));
const wxssLitC = wxssLit.filter(f => f !== 'pages/mine/index.wxss');   // 问1253-06 定稿预览字面值：pages/mine 页头铃铛白边 rgba(255,255,255,.9／.95) 两行，只豁免 chk_color①，字号阴影判据照旧
const rdRaw = f => fs.readFileSync(path.join(MP, f));
const DP_S = '/* ===== 2026-09-23 待办 1.14（D15）每日指导价', DP_E = '.dp-act:active{ transform:scale(.97);transition:var(--pr);}';
function dpRange(t) { const i = t.indexOf(DP_S); const j = i < 0 ? -1 : t.indexOf(DP_E, i); if (i < 0 || j < 0 || t.indexOf(DP_S, i + 1) >= 0 || t.indexOf(DP_E, j + 1) >= 0) throw new Error('app.wxss 价格表块起止标记找不到或不唯一（冻结区，不许静默）'); return [i, j + DP_E.length]; }
const dpCut = t => { const [i, j] = dpRange(t); return t.slice(0, i) + t.slice(j); };
const stripC = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
function frozenSha(mut) {
  const h = crypto.createHash('sha256');
  for (const f of all.filter(isFrozen).sort()) { let b = rdRaw(f); if (f === 'pages/aiask/index.json') b = Buffer.from(b.toString('utf8').replace('"/pages/aiask/components/pick-list/index"', '"/components/pick-list/index"'));   // 问576 补：pick-list 挪进分包，aiask/index.json 里只此一行路径变；哈希前把这一行还原成旧路径，原钉 FROZEN_SHA 一字不动，其余字节仍逐字钉
    if (mut && f.endsWith('.wxss')) b = Buffer.from(mut(b.toString('utf8'), f)); h.update(f + '\0'); h.update(b); h.update('\0'); }
  { let a = rdRaw('app.wxss').toString('utf8'); if (mut) a = mut(a, 'app.wxss'); const [i, j] = dpRange(a); h.update('app.wxss#dp\0'); h.update(a.slice(i, j)); h.update('\0'); }
  return h.digest('hex');
}
// 跑一遍 body(rd)，rd(f) 读文件（可被 mut 改动）；返回失败数。反证：每条 mut 必须让 body 至少红一条
function suite(title, body, muts) {
  let fail = 0; const line = [];
  const mk = (mut, quiet) => { let bad = 0; const ok = (c, m) => { if (c) { if (!quiet) console.log('  ✓ ' + m); } else { bad++; if (!quiet) console.log('  ✗ ' + m); } };
    body(f => { let t = rdRaw(f).toString('utf8'); if (mut) t = mut(t, f); return f === 'app.wxss' ? dpCut(t) : t; }, ok, mut); return bad; };
  console.log(title);
  fail += mk(null, false);
  for (const m of muts || []) { const b = mk(m.fn, true); if (b > 0) console.log('  ✓ 反证「' + m.name + '」判红（' + b + ' 条）'); else { fail++; console.log('  ✗ 反证「' + m.name + '」没有判红'); } }
  console.log(fail ? '\n✗ ' + title + ' 共 ' + fail + ' 条红' : '\n✓ ' + title + ' 全绿');
  process.exitCode = fail ? 1 : 0;
}
function pickSha() { const h = crypto.createHash('sha256'); for (const f of all.filter(f => f.startsWith('pages/aiask/components/pick-list/')).sort()) { h.update(f + '\0'); h.update(rdRaw(f)); h.update('\0'); } return h.digest('hex'); }
// 哈希＋git 精确差异双断言；mut 为反证变异时只看哈希（变异在内存里，不在 git 里）
function frozenOk(mut) { if (frozenSha(mut) !== FROZEN_SHA) return false; if (mut) return true; const F = require('./_frozen_1300.js'); return F.stockOnlyStamp() && F.wxtaskZero() && F.roleZero(); }
module.exports = { frozenOk, PREVIEW_LIT, wxssLit, wxssLitC, pickSha, ROOT, MP, FROZEN, FROZEN_SHA, all, isFrozen, wxss, wxssNF, rdRaw, stripC, dpCut, frozenSha, suite };
