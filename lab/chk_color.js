// 问499 用户令改看板，审核 11-03 准重钉：冻结区哈希（_chk113lib.js 的 FROZEN_SHA）与 BG_SHA 已重钉
// 问113-F1 守卫：颜色·文字与线。凡是「面」不换，凡是「字、线」可换（Fable 裁，10-28）。
// ① 非冻结 wxss 的 color:/border*: 不许带 hex 或 rgb()/rgba() 字面值；② 全站 background* 声明字面值集合 sha 与起点逐字相等；
// ③ app.wxss 语义 token ≤ 40；④ 冻结区哈希零差异；⑤ 反证：把 --sand-11 用处改回 #5F6368 须红。
const L = require('./_chk113lib.js'); const crypto = require('crypto');
// 2026-10-29 收口钉点前移（问164 对话页去卡片、问168 选项换 pick-list 删旧 .cand 等死样式、问183 间距；用户令「通过」）：相对 HEAD bb617b11 只有 pages/aiask/index.wxss 的 background 声明集合变（新增 12 条：青瓷渐变 .78/.62、48rpx 点阵尺寸、--ink3／--kink 纯色、流光文字 background-clip:text、#F2F0EC、rgb(168,128,66)、rgb(var(--tc))／rgb(var(--dc))；删除 50 条旧白卡／彩卡渐变），其余 wxss 零差异（已逐文件核）；只换哈希，判据不变
// 2026-10-31 登记问199-己（用户 10-30 看过预览 v4 通过）：只新增看板三本账筛选条 .bkpill／.bkpill.on 两条青瓷渐变（1213→1215 条，无删无改），判据不变；上一钉 c8720d3ed909
// 10-31 问290余帧并入（lite 用户气泡灰底 #E2E2E4 等背景声明，见 m1031-ai 钉点注释）；11-01 合并预演 m1101-merge：三线（含 m1031-prev 删 .quick／深绿改青瓷）合并后按当前文件重算，只换哈希、判据不变
// 11-01 问365 续合并后统一重算（1220 条），只换哈希、判据不变；上一钉 82b5e5c8
// 11-01 续合并3：问301/304 流光字落地（report 新增 background-image 渐变、size、clip 声明）＋d2420 页面修（.n3-steps .s→.stp 改名），1220→1224 条，只换哈希、判据不变；上一钉 254af9ed
// 11-01 续合并4：d4083 修页五处深绿/实心确认钮改染色玻璃，1224→1223 条（去重后少一条），只换哈希、判据不变；上一钉 42c1f7c6
// 11-01 落地清单（共病①③、245/246/248）：aimem 四页去卡删 background 声明、aiask 新增 .mnw 晨会块，只换哈希、判据不变（1220 条）；上一钉 9869b53d
// [1102合并候选 并入前的钉] BG_SHA='23a1b158c648a967acc004bc18b078c6d43dc31c71d239a907036ffb84d8847c'（q6，1227 条）
// [并入 q431 前的钉] BG_SHA='80cccfa39b3acfc7e2a517f56384062824c61bec95a4f76ec236dd4516d5d8c4'（1233 条）
// 11-02 清红二1102（审核授权重钉，判据不变）：背景声明集合 1237→1235 条，变化来自问419 全站黑色实心钮改青瓷染色玻璃（git diff d1f6c974 9612fcc1 已证）与 _q366r 草稿目录移出；上一钉 dc8a5bc51b13a552…
// [问469 落地前的钉] BG_SHA='9ce753073dd2ec0f3efe1b4e2de81184bc8ed4561965e34b7de4f20c0228af98'（1235 条）
// 11-02 问469 落地（用户回「A」）：背景声明集合 1235→1231 条，删 5 增 1——删 .qc-ref 流光条三条（渐变、size、position）、一条 rgba(66,146,150,.45) 实底、一条 1rpx 环线渐变；增一条 0.5px 环线渐变；全在 pages/aiask/*.wxss，git diff e26be486 已证；只换哈希，判据不变
// 问499 用户令改看板，审核 11-03 准重钉：背景声明集合 1231→1242 条（只换哈希、判据不变；相对 ad5db93e9 的 1231 条（旧钉在该点验证为绿）新增 11 条）：pages/stock/index.wxss 2 条（看板丙甲三卡叠放青瓷渐变，用户令）＋ pages/arbook/{ar,pay/index,terms/index}.wxss 9 条（问499／问501 应收新分包，b8412abe3 及工作区未提交改动）；arbook 部分请审核确认；上一钉 533cc6f0…
// 问528／问529 付款条件半屏重排（11-03 审核令）：pages/arbook/terms/index.wxss 背景声明增 1 条净值（胶囊、开关、输入框；开关旋钮由实底改 --white-a11 令牌，其余声明增减相抵），1242→1243 条，只换哈希、判据不变；旧钉='b83af02987ef93c6a85f13bd29ec066fb52812bf50972c23f9c4ccb44bee90b1'
// [11-04 问546 重钉前的钉] BG_SHA='18dde6a7a16f1ac1e140f1c68cc41ca7e21547fe4bf3b41c79a87fab33817538'（问546：emptydraw 去方块图，background 声明集合只减不增）
// [11-04 问551 重钉前的钉] BG_SHA='2d01d80e88185a826a4adfc441d6a66ca83c2eaa1d8d087bf68bb4aea843d0ef'（问551：今天先办 .tdy .gorb 去 conic-gradient 光球改圆形，背景声明集合只减一条不增）
// [11-04 问561 重钉前的钉] BG_SHA='21bb1a6752fa4c030a420afeb93d446989770f7f515c8736292eea066ad1f096'（问561：运维页 pages/opsfix/plancols 新增，背景声明增；只换哈希，判据不变）
// [11-04 问560 重钉前的钉] BG_SHA='cd576b64067d2b71a12d690d1aee4b90d555045aed5ea07ef2f6376970273cde'（问560：草稿多份存云端，plan/plandraft 页新增草稿半屏与存草稿条，背景声明 1246 条；只换哈希，判据不变）
// [问589 d720 去死样式重钉前的钉] BG_SHA='6524bf214e28889132d6e8fdf66261040e226dc4417fb9d2f9f8a2aaa1bd2aab'（1246 条；问589 d720：非冻结页与冻结区 pages/aiask/index.wxss、pages/unitstock 七份 wxss 去死样式（deadcss.py 判死、未被探针钉住的规则），只删不增；改前改后 13 路由×base/lite 共 26 张 375 渲染（750 画布）逐像素一致；只换哈希，判据不变；背景声明集合 1246→1241 只减 5 条无增）
// [问593/594 重钉前的钉] BG_SHA='7f42f92e06a138079c259a3619ab335ca5168f5163809b97cfa0afae95667a72'（1246 条；问593 入库页、工具页入口图标改类别色玻璃圆底，问594 乙「我的」页头部应收通栏＋三枚类别色胶囊，背景声明 1246→1254，只动 pages/add、pages/add-tool、pages/mine 三页样式；只换哈希，判据不变）
// [问594 审核裁甲＋主包压回前的钉] BG_SHA='33297c55629be7511e7c7b44e3886c58591946ef1666983a74087f192d5a31e7'（1254 条；问594 裁甲胶囊内距 24、应收数字 --fs-4 不动背景；主包压回：pages/mine 功能格 13 枚与头部图标圆、pages/add（pgmod 生成 add-tool）6 枚入口图标的 .lite 规则不再重抄整段 SVG，改为 background-size 把两层渐变置 0 0，375 夹具改前改后逐像素一致；背景声明 1254→1256；只换哈希，判据不变）
// [问597 落地前的钉] BG_SHA='0f4871538cebc7a3098110bdc85794d9a723bbdefc8eed133053a96c394b7187'（1256 条；问597 集采、本部客户预付／赊销两本账：pages/custbook 新分包（index/one/cbook）、plan 与 pg-plan 账本块、detail 审批账本块新增背景声明 1256→1263，只增 7 条无删，相对 e1d0207ec 逐条核过全在这几页；只换哈希，判据不变）
// [问641 落地2 前的钉] BG_SHA='7021d1436ea5928537361d0d737ae36f788d443ed150f9b273effb98a3c8a9f8'（1263 条）；问641：额度页接近／超额胶囊改弱化染色、详情页结算胶囊与车号块改玻璃、驳回键中性玻璃，背景声明 1263→1266，只换哈希、判据不变
// [问600 并入 m1105-int 前的钉] BG_SHA='0fa36528c571b9d157af04e06fe4d8acd21157b5ae60e53e491f9f29a3531b1e'（1266 条，问641 之后）；问600 合并重算：iob-card 下载钮 token 引用，背景声明数以实算为准；只换哈希，判据不变
// [问600 重钉前的钉] BG_SHA='0f4871538cebc7a3098110bdc85794d9a723bbdefc8eed133053a96c394b7187'（1256 条；问600 集采出入库单：新增分包组件 pages/add-tool/sheets/iob-card/index.wxss 下载钮青瓷染色玻璃底与 .lite 降级底两条背景声明，只增不删，git diff 已证；此钉只为分支自测过 preflight，合并时审核统一重算；只换哈希，判据不变）
// [问600 按钮改回预览灰绿前的钉] BG_SHA='4f4e016fa3ba569c0ba49c7474603db47a8447d16c88b32b0a966380d7d83680'（1258 条；问600 复核2 C(1)：iob-card 两颗下载钮改用 K 系列雾档 token var(--kbf)，去掉自写青瓷渐变与 .lite 实色底两条背景声明、新增 var(--kbf) 一条，背景声明 1258→1257，净减；此钉只为分支自测过 preflight，合并时审核统一重算；只换哈希，判据不变）
// [问600 复核3 前的钉] BG_SHA='6345b86b34b2c456bc94d5e9dcc0bac940bde7b662190dbc6e45844fa8857675'（1257 条；复核3：iob-card 两颗下载钮由 var(--kbf) 改引新 token var(--kibf)（预览原值灰绿雾渐变），背景声明仅一条互换、总数仍 1257；此钉只为分支自测过 preflight，合并时审核统一重算；只换哈希，判据不变）
// [合并问699 前的钉] BG_SHA='ee5b73c0c18d097bcfa2c9fd1a02fe256b101a67c6936fe30fb5d4f14be33c9b'（1269 条，int）；q699 单线钉 1f4aa2c2d13e73e7426c27cb7fd3fa8f6a15a6e48b48f71c4b5f07a56b699dd6（问734 补价半屏 price-sheet 新增背景声明）；合并后真文件 1271 条，只换哈希、判据不变
// [问770 重钉前的钉] BG_SHA='f75f232d90f62538a46ba57a7b42e52d96c03b10f6c9a7d5b8212c3f0f31f8eb'（问770：pages/stock、detail、plan、pg-plan 等删保本价相关背景声明；只换哈希，判据不变）
// [并入 q774b 前的集成线钉] BG_SHA='594313dc6ccf8f1845eef49c6d23edebfce70ecac4cd74a9d40f8d219d8d8c77'（q770 并入后值；q774b 线相对集成线只多 pages/detail/pickboard 新组件与提计划页 .pkd 带出块的背景声明，且集成线已删 G02 价格底线卡，故哈希须重算）
// [11-08 问774b 重钉前的钉] BG_SHA='f75f232d90f62538a46ba57a7b42e52d96c03b10f6c9a7d5b8212c3f0f31f8eb'（1277 条）
// [11-08 问775 带批卡作图返修重钉前的钉] BG_SHA='3d23da272750c271a75084978eece363b29b6a33d0da8648f55c1aab8c154be5'
// 问774b 第五轮前：630a3c7fd8df12dfee809813ccfcd2edf1223cd957c1f6f4fd792867ab17523e
// [并入 q785 前的集成线钉] BG_SHA='4839c1ca445ef095d06d72348ebada96f6079dafc73dc0e491be56b3108fb464'
// [并入 q785 前的 q785 线钉] BG_SHA='53986833f5ab1914e12b82a24d94d931ddc35c501dc05e7aec96bd82410537fa'（1271 条；合并后 1280 条，只换哈希、判据不变）
// [并入 q805 前的集成线钉] BG_SHA='396b902bf954e28da6164a2e2d3b8f17044acc3765f79c16098b0f9a508617b2'（q785 合并后值）
// [问785/788/800 前的钉] BG_SHA='ee5b73c0c18d097bcfa2c9fd1a02fe256b101a67c6936fe30fb5d4f14be33c9b'
// 旧行：
//   // 11-07 问745 只重钉哈希（审核授权，仅限本批动过的文件，判据不变）：1268→1269 条，相对 1691fc030 仅 pages/aiask/index.wxss 多一条 background:var(--w7am)!important（问700 W7 琥珀态）；上一钉 4a13e6a6838d
// [q805 线自己的钉] BG_SHA='b5896513edf9dfef1a0753be0e97137037e1b02b74ff6b4e04b39ce98e55e7f8'（并入集成线前，q805 线相对其基线）
// [q805 线自己的钉] BG_SHA='b5896513edf9dfef1a0753be0e97137037e1b02b74ff6b4e04b39ce98e55e7f8'（1277 条；合并后 1279 条，只换哈希、判据不变）
// [并入 q810c 前的集成线钉] BG_SHA='bdb59c885256c1d457e509d84a8ddc8217d5c90e758582f64b15c27e11ac0306'（q808 合并后值）
// [问810 重钉前的钉] BG_SHA='4839c1ca445ef095d06d72348ebada96f6079dafc73dc0e491be56b3108fb464'（1278 条；问810 删经营报告渐变与流光等 5 条背景声明，涨跌色只换色值；只换哈希，判据不变）
// [问810c 重钉前的钉] BG_SHA='ab4e36f61b8cb8a5c5eeadb86210f902801cf6122ec166157877fe1ea5e18433'（1273 条；问810c 涨跌类背景声明改引 --up／--down，集合 1273→1275；只换哈希，判据不变）
// [q810c 线自己的钉] BG_SHA='3243c684914ce52d76abb190bd2be772ec23c81009c73677921e1f1ec93c9fa6'（并入集成线前，q810c 线相对其基线）
// [并入 q807 前的集成线钉（q810c 合并后值）] BG_SHA='5808e3f201e2a49d8921266a3c24169938283fec42880e2d8812c5a374b20b5a'
// [11-08 问807 重钉前的钉] BG_SHA='4839c1ca445ef095d06d72348ebada96f6079dafc73dc0e491be56b3108fb464'（问807：六份 wxss 去工具彩色底块与旧 .mic.gxxx 规则，图标集中到 styles/icons.wxss；背景声明只减不增，只换哈希、判据不变）
// [11-08 问807 全站小图标集中替换 重钉前的钉] BG_SHA='9f9441cad9d86f4836c3916e5f2f35ccc0b281884550e42f3698c7b245f9c624'（问807 审核裁定②：全站通用小图标换集中遮罩，新增 22 条 background-image 内联线条 svg 与若干 background:var(--sand-*)/--w3 的 currentColor 遮罩底，去 1 条 #6B7076；只换哈希，判据不变）
// [q807 线自己的钉（并入集成线前）] BG_SHA='df774eb3ddcdca9e7ff7060dc5972d56a2b57369da0539b7bb80cbfb0ce5d9c3'
// 旧行：// [问924 二修 11-12 重钉前的钉] BG_SHA='f8add83537546678347063833fec5d7d3d1b9349dbababff8d92a38c07b498bb'（1250 条；问924 二修：pages/aiask/index.wxss 的 .edge .esp conic-gradient 色标位置 72/145/252→60/149/260，条数不变，只换哈希、判据不变）
const BG_SHA_PREV = '4839c1ca445ef095d06d72348ebada96f6079dafc73dc0e491be56b3108fb464';   // 11-08 问775 带批卡：胶囊、换方案钮背景改定稿取色／青瓷填色渐变，只重钉哈希、判据不变   // 11-08 问774b：pages/detail/pickboard 新组件（逐批明细、两案并排）与提计划页 .pkd 带出块新增背景声明，只重钉哈希、判据不变   // 11-07 问745 只重钉哈希（审核授权，仅限本批动过的文件，判据不变）：1268→1269 条，相对 1691fc030 仅 pages/aiask/index.wxss 多一条 background:var(--w7am)!important（问700 W7 琥珀态）；上一钉 4a13e6a6838d
// [并入 q804 前的集成线钉（q798 合并后值）] BG_SHA='9fdbe17785a017d92c6e1da247ae1e1b88e675d1ed0277478fb798ef975ba979'
// [q804 线自己的钉（并入集成线前）] BG_SHA='535886fe066640567e0b910567f33690b0245ad1cb5d6a1d826994a18e8c021d'
// [问804 退回重钉前的钉] BG_SHA='f06a5ca32cdfcb2557758d53983cae40fc371f207d498e44086a83c597a57eb5'
//   // 11-08 问804 只换哈希、判据不变：pages/list/index.wxss 步骤珠 .tlbead 由实心点改对勾／环／虚线圈，background 声明集合改变（前值 bdb59c885256c1d457e509d84a8ddc8217d5c90e758582f64b15c27e11ac0306，1277 条）
// [问804 重钉前的钉] BG_SHA='bdb59c885256c1d457e509d84a8ddc8217d5c90e758582f64b15c27e11ac0306'
//   // 11-08 问805 只重钉哈希、判据不变：看板规格行就地展开块整块去掉，pages/stock/index.wxss 少 .sblk.sx.op 等染色背景声明，新组件 specbatch 不写 background（1277 条）；上一钉 4839c1ca445e   // 11-08 问775 带批卡：胶囊、换方案钮背景改定稿取色／青瓷填色渐变，只重钉哈希、判据不变   // 11-08 问774b：pages/detail/pickboard 新组件（逐批明细、两案并排）与提计划页 .pkd 带出块新增背景声明，只重钉哈希、判据不变   // 11-07 问745 只重钉哈希（审核授权，仅限本批动过的文件，判据不变）：1268→1269 条，相对 1691fc030 仅 pages/aiask/index.wxss 多一条 background:var(--w7am)!important（问700 W7 琥珀态）；上一钉 4a13e6a6838d
// [问806 返工（合入 d6945e8ca 后）重钉前的钉] BG_SHA='0582926c24339963ef8457ac9b34e517011d15923655e795403b0b7de1dd6d72'（1271 条；关闭钮背景换白→灰渐变，条数不变，判据不变）
// [问805 复核前的钉] BG_SHA='7e6fc8146730cfb086e1094e0e8562557fbbb407b9653f87aeff14b1c7b9a7d5'（1271 条）
// [问820 重钉前的钉] BG_SHA='5c6e1f10a8757a05259d6bdf2af300ee658421e4d2a22611f4de73b01427cd7f';   // 问820（旧钉 f74cd1522333）：去死样式（myplan、pg-myplan、aimem/perm、ledgerdraft、plan 的未引用规则）背景声明 1272→1269 条只减不增，只换哈希、判据不变
// [问815 重钉前的钉] BG_SHA='f74cd1522333dd6804a5d31ba6b23fed43f429ee45e0b2977e1afd1d3493784f'（问815：我的页业务工具全格彩色玻璃图标，按已定稿预览新增背景声明——.tgi .mic 染色底 background-color:rgba(var(--c),.16)、background-image:none、::before 遮罩色 background:rgb(var(--c))，另 icons.wxss 线稿改走 --ic 变量、分组规则 background-image:var(--ic)；只换哈希，判据不变）
// [问832 重钉前的钉] BG_SHA='2b1b496dffeb69ddca418e0dc33a534de082d51ec47b18cfaaf3d54cfa3c7911'（问832：只改 pages/aiask/index.wxss 的 .nav::before 背景声明——旧 .96→0 渐隐换成 1→0 纯渐变，别无增删；只换哈希，判据不变）
// [问855 重钉前的钉] BG_SHA='87071301f3c2844ecd31105f98d243d203a1748fbe40cc670825cce7ace3d80a'（问855：只改 pages/aiask/index.wxss 的 .nav::before 背景声明——渐变改四段渐隐，别无增删，仍 1250 条；只换哈希，判据不变）
// [问855 返工重钉前的钉] BG_SHA='2edb6ad976a650eb3428b13654808fc6560fb9cbb158e7599811af8e3a941b15'（问855 返工：只改 pages/aiask/index.wxss——.nav::before 渐变底删去，换 .npg/.fpg 渐变（与页底 .bglow 基底渐变逐字相同，集合内去重），背景声明 1250→1249 条只减不增；只换哈希，判据不变）
// [问926-02 重钉前的钉] BG_SHA='87587fe10fcecd11323d84670198b7c5f71913837c3bdf8d4e69d120bccbf00f'（问926-02：pages/list/index.wxss 增 .fcx 色框块背景声明——正常态染色玻璃渐变一条；.lite 降级 #FAFAF8 与既有声明重复，集合内去重——无删无改，git diff 已证；只换哈希，判据不变）
// [问929 重钉前的钉] BG_SHA='a76c3833f3c01a497cb0f0b41664d347de5646b0be8e3955d7acd0845dfc4af0'（问929-01／03：pages/stock/index.wxss 增 .kflat 渐变描边背景声明、入口光晕 .gpulse 青绿换中性灰；git diff 已证；只换哈希，判据不变）
// [问811 重钉前的钉] BG_SHA='1af4eb4f03541ca26d95688cb3ec017bbbcf692c8fdcf803e6af0d8bf59b7f57'（问811：报告页 8 周走势点开读数，增 .tdot.pk／.ttip 背景声明；只换哈希，判据不变）
// [问971 回压主包体积前的钉] BG_SHA='f280847cfa774bfea1d78a331c238e85ba993b037830aef96f20cbacd619e881'（去 stock 死样式、list 光晕改 --sh-halo；只换哈希，判据不变）
// [问811 补全站前的钉] BG_SHA='84fceee97caa06995913187c243261d8d70f9329e92703b0ac018ac15feea672'（问811 返修：报告页走势线与读数点改墨色，prices 增 .bd-tp 读数条背景、aiask 增 .g2tp 读数条背景；只换哈希，判据不变）
// [问908＋979 重钉前的钉] BG_SHA='b35a4ca6c919898b851827c5023af4a2a1f96af50320782886f9fe1ca4c1ffb8'（问908＋979：pages/prices/index.wxss 增专家观点卡、外部参考青瓷染色玻璃胶囊、录入半屏的类；只换哈希，判据不变）
// [问981 重钉前的钉] BG_SHA='5a233ee6bb0dfff4887c52e91844c43e36c2a97927ab77610de4e13e48a08123'（1250 条；问981：运维专家观点页 pages/opsfix/expert 新增，看板专家观点录入半屏样式去掉，背景声明集合变为 1249 条，只换哈希、判据不变）
// [问924 边缘光改法 重钉前的钉] BG_SHA='4dc0499380bb8e2bf6c299134c983e59ba73b814339a4f13b81896cdc12e4cbd'（1249 条；问924 边缘光改法：pages/aiask/index.wxss 边缘光三套 conic 色序并成一条、色序按预览改为 橙→粉→紫→蓝→青蓝→橙，背景声明 1249→1247 只减不增；用户看过预览认可；只换哈希，判据不变）
// [问924 落地复核（照预览量 px）重钉前的钉] BG_SHA='e9cacc88c37d314b47e714f093825e599f7768c55c89176b83b3a5b613d78aab'（1248 条；问924 复核：pages/aiask/index.wxss 只改 .edge 青蓝色值取预览光带最亮处 #84C7E1、光带 padding 42rpx、晕光 opacity .36／padding 60rpx，背景声明条数不变，只换哈希，判据不变）
// [问917d 重钉前的钉] BG_SHA='cb8c8bd87cb6888fd067f0f62cdebf238efa2f987fadf482c6c13ddeb278220c'（1248 条；问917d：settle／pg-settle／ioe 入口图标 background-size 按层逐个写，去掉渐变层被缩成 40rpx 方块的浅色方底，背景声明集合新增逐层 size 与 ioe 导出图案层声明，1248→1249 条；只换哈希、判据不变）
// [问924 返修（边缘光深度／色标位置）重钉前的钉] BG_SHA='9b8586f463d8ed9ac9ec6a32a7839ea9740faf314ebe926fd2479ecdc9bb1444'（1250 条；原因：只改 pages/aiask/index.wxss 的 .edge 几个数——光带／晕光 blur、外伸、padding、opacity，conic 色标位置，并新增一条 lite 静帧 .esp 色标；色、色序、呼吸 .75～1 均不变，背景声明条数不变，只换哈希，判据不变）
// [问924 三修 重钉前的钉] BG_SHA='8c5b9821b8c896fcbe79b67b70309895ea584c86bc3bb5c4441bed3e8b1694e9'（1250 条；三修：pages/aiask/index.wxss 只改 .edge 的青蓝色值与色标位置，background 声明里 conic-gradient 字面值变，条数不变；只换哈希，判据不变）
// [问924 四修 重钉前的钉] BG_SHA='4e436b81c70c82e166cfb6f5fe606b353e3ae5e5ad326b1b96ca54b6a8abc745'（1250 条；四修：pages/aiask/index.wxss 只改 lite 的 .esp 色（#84C7E1→#3FB6C8、色标等分）、.rg opacity、mask 淡出宽；lite 与非 lite 的 .esp background 变成同一串，集合 1250→1249 条；只换哈希，判据不变）
// [问968 H 重钉前的钉] BG_SHA='37b1d2d31ec3e732fede9586a3e28dba444b957cf290c406f4c7450cd128d2ef'（问968 H 库存在库批次半屏照定稿：pages/inventory/index.wxss 删旧 .bbtn 胶囊／.bmargin 灰底块／数格，增 .bface 分组面一层；1248 条；只换哈希，判据不变）
// [问991 版二 重钉前的钉] BG_SHA='2dee1e5f96e7b7a9c772b14fbb88211ffd1b86c5bcddf8abd43c6364f3ffa252'（问991 版二：pages/plan 与 pages/add-tool/pg-plan 入口行去底、车卡与规格卡去框、图标圆底新增 background 声明，集合变为 1253 条；只换哈希，判据不变）
// [问1000 尾 ④ 重钉前的钉] BG_SHA='303c63121b68efbb13a0e13f0009d4b64953111a91b12b07572569bd646aa0bf'（1253→1252 条；问1000 尾 ④：pages/aiask/index.wxss 去「我的数」遗留死类 .stk／.sc／.sch／.scd／.scm／.scg／.scc／.sck／.scv／.say*／.wgs／.wg*，只减一条 .scd 圆点 background，不增；只换哈希、判据不变；新钉按 HEAD 其余文件算，plan／pg-plan 两路未提交改动并入时须再重算）
// [问991 版二 删死规则前的钉] BG_SHA = '7890d1dd30bc72c636ebba6ca345d64693374c665aeacb40926d5630c46e8df6'（背景声明 1236 条；问991 版二：plan／pg-plan wxss 删被版二块覆盖的旧规则、改 background:none；改前改后 375／320 base／lite 渲染逐像素一致；只换哈希、判据不变）
// [问991 落地核 重钉前的钉] BG_SHA = 'beb16b2f5c41369aa05721015d2978faceff1f755eff1d9cb8c7d82ba2847135'（背景声明 1236 条；问991 落地核：plan／pg-plan 的 .v2 .cbrow 规格卡底白 .40→.72 照定稿，各一条值变、条数不变；只换哈希，判据不变）
// [问991-R2 重钉前的钉] BG_SHA='9bc94bfd52cfc8c26804af03c2d7e45fa7ebcbf11b141ddc63e0b4a77c3874dd'（1237 条；提货方式轨道底 .dseg 回定稿 rgba(118,118,128,.12)，条数不变、只换哈希，判据不变）
// [问942／946／904乙／923／1000-6/7 并入 hb 重钉前的钉] BG_SHA = '4ad4098ff7938fdc7ab6e99cf32984c2e89bded34c5e3f1ef65c92f2d3aa376e'（背景声明 1237 条）
// [11-14 合入问1044 重钉前的钉] BG_SHA = 'e2bce1494a1cacb7c5dd0c19a3db10a6a6639e3716cbab0ae94d718080c9f4a2'（1239 条）；问1044 全站按钮改中性液态玻璃胶囊：删 40 条彩色／深色按钮底，增 2 条 var(--g1)，1239→1199 条；只换哈希，判据不变
// [问1061-03 重钉前的钉] BG_SHA = 'fcfef682c603f7389ac60d1311c6fd038f6e336aa5c9e3c092709b1c6ce30999';   // 11-14 问1061-03：1191→1192 条；同上冻结区 wxss 改染色玻璃，只换哈希，判据不变
// [问1024-03 重钉前的钉] BG_SHA = 'ca4a1189d32d6d63e18018f09bf4b6b53fef7d041ed9eaf7019060b441ce9b79'
// [问1063～1066 重钉前的钉] BG_SHA = '0b778ef8c15e3ec7e3d2ab2c66bf2e458eed494fe127e265e6d67904b11d5546'（1192 条）；行情分析块 .mb-panel 照作图预览新增 1 条染色玻璃底，1192→1193，只换哈希，判据不变
// [问1067 重钉前的钉] BG_SHA = '224144eb9e2f6830b6349887af39254977b683c3921cf91d878a380a66bdcf7e'（1193 条）；看板滚动条 .tk 照问1076 定稿新增 1 条双层渐变底，1193→1194，只换哈希，判据不变
// [问1081-43 d3786 重钉前的钉] BG_SHA = '5e59714aba0ec84a3367dda3e6fb49b5e235f8e7c43367ee8be55d582b50cc0a'；11-15 三处半屏 .mask（arbook/ar、opsfix/expert、opsfix/plancols）背景由压暗 rgba 改 transparent（问110 半屏只用中性玻璃、不压暗；审核渲染核令），仍 1192 条，只换哈希，判据不变
// [11-15 问1089-02 重钉前的钉] BG_SHA = 'cf130a2f3357007bb2e70ab9615ea037ebf90a778159c6d03d6121e76e4e969a'（1192 条）
// 11-15 问1089-02 重钉（只换哈希，判据不变）：1192→1195 条，相对 HEAD 恰好多三条——background:#E5964A、background:#5B7FE0（入库页单位圆点 .b／.c 两色，pg-approve／detail／list／list-tool 四处）、background:rgba(120,120,128,.14)（新组件 unitseg／inconfirm 的分段底）；其余新增底色（#5CAAAC、rgba(255,255,255,.72)、青瓷渐变、stock .svo 的 rgba(150,96,31,.12)）在集合里本已存在，集合不变
// [问911 重钉前的钉] BG_SHA = '583f955f0f44581b8295bc543995f29616d2d6c805cdfdb8927ea71e0be2379f'（1195 条）；问911 删我的页三格 .mh-c 的 6 条背景声明（通知／待办／任务中心格），只换哈希，判据不松
// [问1093-04 退回二 重钉前的钉] BG_SHA = '76a88e8f0dd28b4c347c512537addfa94e3acebde3999c10d3fbffd1cf6c660a'（1192 条）
// [问1093-04 退回三 重钉前的钉] BG_SHA = '36277451a70b22bf8c6fe78fce301a22828cb2f2232a444416c78c9d09b636ef'（1192 条）
// [问1093-04 退回七 重钉前的钉] BG_SHA = '05558cd5527558f2fbf092be0f8d8ada20352dcc00f696fe154a876e6baa1930'
// [11-17 问1117 重钉前的钉] BG_SHA='63dcd2e9adb0f7476abd9a7c5f8bcbfe4ce28c6eda58ca3caabc9749faaa6e58'（1200 条；问1117 提计划页四项合成分组行 .g17，背景声明 1200→1201，预览用户 11-17「通过」，只换哈希、判据不变）
// [11-17 问1117 退回一 重钉前的钉] BG_SHA='88b19436d1a9f89832163e9f647b9914caecfd8550237333a925e9ce20c469be'（1201 条）；提货方式分段选中底 .g17 .s17.on 由 --cel-a5 改定稿预览灰青渐变（审核退回一，只换哈希、条数不变、判据不变）
// [问1138／1139 重钉前的钉] BG_SHA='3f4eb96836e7125de6509d88840436086b3cd7cc48410978c2c2f0ac5a0a83ae'（1200 条）；问1138／1139／1139-01（预览 q1139 价格页三板块，用户 11-17 通过）：pages/prices/index.wxss 新增三块染色玻璃渐变（黄／珊瑚／靛蓝）共 3 条＋1 条，1200→1204 条，无删无改，只换哈希、判据不变
// [问1143 重钉前的钉] BG_SHA='f8237386fba7a6a6cce5fea076ae4a8f0c636114cbcdec9488c9c261f4ad0ac9'  // 11-17 问1143（审核令落地全站颜色规范，只换哈希、判据不变）：1200→1207 条（去重后红染底复用 --red-a4；上一版钉 e754f1c7…）；来源＝问1143 十页配方与染底令牌（--c-*-bg 三个、通知列表/车辆/送检/询价等页染底声明）
// [问1143-01/02/03 重钉前的钉] BG_SHA='99691098517c4a0aca08e0c23f84562a11b2351f95e4f884bf23118f0b020e37'（1208 条）；11-17 问1143 落地核退回（审核令，照已通过预览，判据不变只换哈希）：aiqc/index.wxss .seg .s.on、sfc/index.wxss .seg .si.on 选中改靛蓝填充胶囊（--c-indigo-bg），notices/index.wxss .pri 改淡琥珀渐变渐隐到白；背景声明集合 sha 变，条数不变（1208）
// [问1253-08 重钉前的钉] BG_SHA='6847d361cc0f22beb0b3c6d36b4a973ddb4d18397cee0988c0bf85b5c23485f0'
// 11-21 问1253-08（审核授权，只换哈希、判据不变，条数仍 1221）：background 声明变动来自 4441cd9df／8fa81d732 的 pages/stock 增量，以及问1253-03 补（新闻大卡 .nc-hot／.nc-pol 底色照定稿预览 .n-sheet 渐变）、问1253-06（新闻两文件还原预览字面值）
// [问1269-03 重钉前的钉] BG_SHA='73a648524a95a5afe267aaa0d73f523dc589559104f5ba514aa06d2e337f34d3'（1233 条）
// 11-21 问1269-03（导入页发货预览 v3，待审核授权，只换哈希、判据不变）：pages/import/shipv3.wxss 新增体检／发货表／明细三块染色数格与状态丸的 background 声明（照作图预览源）。
// [问1269-03（1 利润测算 v3）重钉前的钉] BG_SHA='2d6ac79ab0c172b151683a529674094f28f6b6f0259f06cdbb655f124186e3da'（1233 条）
// 11-21 问1269-03（1 利润测算 v3，待审核授权，只换哈希、判据不变）：pages/profit/v3.wxss 新增 background 声明（染色图标、盈利／亏损丸、总计行等，照作图预览源），1233→1242 条。
// [问1269-03（2 客户账本 v3）重钉前的钉] BG_SHA='562db059df7be47aae77702a5a3ceed92169076d1836fa0dc760e603c96f8d65'（1242 条→1246 条；新增 custbook/v3.wxss 登记为定稿预览字面值文件，待审核授权）
// [问1269-03（5 经营报告 v4）重钉前的钉] BG_SHA='13d48368020e8f4d7f2410e137da382d91e6c861156dab4f885a8497153e9efa'（1246 条→1254 条；新增 report/v4.wxss 登记为定稿预览字面值文件，待审核授权）
// [问1199 重钉前的钉] BG_SHA='83a449a40eb1aedce4e36f7d2a61705f594d08cd7d74abe18f08b9627f95a5d0'（1254→1256 条；问1199 V2 流水：.card.bl-card 改圆角玻璃渐变、.bead 小标底，背景声明集合变，只换哈希判据不变）
// [问1199-01～04 重钉前的钉] BG_SHA='163344099dc6dd1cc08b7954f5d06efb0073cc2d3b562e5f6f3e7e8681e11784'（1256 条）；问1199-03/04：pages/list、list-tool 去 .bdot 三条圆点背景、加已完成小标签底（青瓷透明填色），只换哈希，判据不变
// [问1184-02 重钉前的钉] BG_SHA = '70221a9aec2b5f9965ef398097e9cae6e7827d3e6595c72bbb41b4ff6e86ad78'（只因删 pages/unitstock、pages/ext 共 16 份 wxss 而变，无一份 wxss 被改，只换哈希、判据不变）
// [问1191 重钉前的钉] BG_SHA = '6847d361cc0f22beb0b3c6d36b4a973ddb4d18397cee0988c0bf85b5c23485f0'；11-21 问1191（现 1211 条）（用户「提问卡通过」）：pick-list 提问卡新增中性玻璃／选中圈／染色玻璃钮的 background 声明，只换哈希、判据不变
// [问1293 合入问1191 重钉前的钉] BG_SHA = '7bb8863bf3d25b2a1c25b00322e9f4e4288337950ae43177f265c25bf5cc7d76'；11-22 审核裁：只因 pick-list/index.wxss 新增提问卡 background 声明（1191），底色 #F5F3EE 未动，只换哈希、判据不变
// [问1305-40 重钉前的钉] BG_SHA = '6fe97d6448598e1cc4583a53eccfb2160a316b853782a11f00dee917cf92e874'（1232 条）；11-22 唯一变化＝pages/aiask/index.wxss .pkc.on::after 对勾色 #1F5A5C→#4A4F4E（问1255-02，用户 11-21「解冻」＋问1028 青底青字），集合 1232→1233 条；已实测改回旧色值哈希即与旧钉相等，只换哈希、判据不变
// [问1258-03／05 重钉前的钉] BG_SHA = '01a90c72fa8bce7ae4c9234964453f503f88033325669074f56da958b812b3ca'；11-22 唯一变化＝pages/mine/index.wxss 我的页身份卡、播报条、圆钮、五状态数格照用户看过的预览改低填充液态玻璃（只换哈希、判据不变；该文件改回 HEAD 版即与旧钉相等，已实测）。逐条：【问1258-05 身份卡】.mh-card 渐变 linear-gradient(160deg…) 改 rgba(255,255,255,.18) 低填充；.mh-rbtn 径向渐变改 rgba(255,255,255,.18)；【问1258-03 播报】.mh-ar 蓝渐变两层改 rgba(255,255,255,.18)，.mh-ic 图标的蓝底与 background-size 三项改为单个 40rpx 喇叭图（background-image／position／repeat／size），.mh.lite .mh-ar 由 #EBF1F6 改 #FAF8F4，.mh.lite .mh-ic 的 #DEE8F1 及 size 声明删；【问1263 数格】新增 .tcc 系 rgba(255,255,255,.28) 与 .lite .tcs #FAF8F4。页面底色 .mh 两层 radial-gradient 和 #F5F3EE 一字未动。
// [问1259-02～05 重钉前的钉] BG_SHA = '147dabaae5efa021437c7d84b3f23053ad25124c4c2355cfa003e8b2dc2139b6'；11-22 审核令落地 AI 建议详情（预览去光晕版）：唯一变化＝pages/aitrade/detail.wxss 末尾方案块两条背景声明——① .scn 中性玻璃底 background:rgba(255,255,255,.4)；② .scn.on 选中青瓷染色 background:var(--cel-a4)；现 1228 条；pages/taskcenter/index.wxss 无背景声明增减；冻结区、底色（page/app 背景）零改动，不加光晕／渐变／背景层，只换哈希、判据不变。
const BG_SHA = 'd4cb9bdcd26ff23155533414f73e93e73ea254dfb2583c38d37d1f4c3b84a102';   // 问1199-08 重钉：唯一变化＝流水页分公司标签填色 rgba(160,196,192,.30)→rgb(186,215,211)（list／list-tool 各两条，照 V2），改回即与旧钉相等
// 旧行：BG_SHA = '3e77dcac2bae4fca61bdb8d79c8de2de5557842813be71d92644db3ee2dc2925';   // 问1259-02～05 重钉（见上）
// 旧行：BG_SHA = '147dabaae5efa021437c7d84b3f23053ad25124c4c2355cfa003e8b2dc2139b6';   // 11-17 问1143-01/02/03 重钉（审核授权，只换哈希、判据不变）：见上方「问1143-01/02/03 重钉前的钉」
// 旧行（问1093-04 退回七）：BG_SHA = '99691098517c4a0aca08e0c23f84562a11b2351f95e4f884bf23118f0b020e37';   // 11-16 问1093-04 退回七（审核授权重钉，只换哈希、判据不变）：1192→1200 条，来源提交——767be72aa 问1093-12（看板待核短标 .kgpend 与半屏）、7228e9a78 问1093-25（操作钮去文字改中性玻璃圆钮）、e16814847 问1093-04 退回六（导入页背景加 60% 色标、提交钮两端渐变）、5a7a64ea9 问1093-17 退回一（AI 总结胶囊青瓷染色、复制图标钮）；.mh-pv／.shv／.mh-name 换令牌只动 color／font-size，不进背景集合。
// 旧行：   // 11-13 并入 hb(8dca9a94b) 重钉（审核 11-13 裁准）：冻结区只变 pages/aiask/{index.js,index.wxml,index.wxss,x1024_l6.js,x745_fit.js} 五个文件，来自问942（首屏待问循环滚动）、问946（添加半屏不出拍照/相册/文件）、问904乙（点选过期自动重问）、问923（今天先办 A 版）、问1000-6/7（index.js 净差异无残行）；已核：这五个换回 hb 版哈希与旧钉一致，首屏 7 岗位×2 宽与今天先办×2 宽合并树渲染与定稿图逐像素一致。只换哈希，判据不变。背景声明 1237→1239 条。
// [问745 重钉前的钉] BG_SHA='4a13e6a6838d25006469a17a4f516db9a29488b4e30a07d1f9cadf9854056bcc'
// [问735 旧钉行，仅留注释] BG_SHA 旧 ='4a13e6a6838d25006469a17a4f516db9a29488b4e30a07d1f9cadf9854056bcc';   // 11-07 问735 只重钉哈希（审核授权，判据不变）：1267→1268 条，相对 87ab2bb6a 仅 pages/aiask/index.wxss 多一条山晋国贸渐变字 background；上一钉 b18b648a8959
// [清红二前的钉] BG_SHA='dc8a5bc51b13a552149ce7035ae1993e7fe20f55e6fdfc3241d7f4c14d46206e' // // 并入 q431（问431／432 看板未结算条去青色改中性白玻璃，只动 pages/stock/index.wxss 的 .ust 背景声明）：1237 条，只换哈希，判据不变；上一钉见上行； // 11-02 合并候选 1102合并候选 统一重算：背景声明集合 1233 条（各支新增已在各自分支说明，合并取并集），只换哈希、判据不变 // 11-02 问439／440／444（按惯例，合并时审核统一重算；此钉只为分支自测过 preflight）：冻结区只变 pages/aiask/{index.js,index.wxml,index.wxss,x088_cd.js,aicomp.js,aitoday.js}，git diff 已证；背景声明 1227→1228 条，新增的一条是问440 今天页 .page.v8.seg-today 的页底微灰 background:#F3F2EF（其余改的是入口、待办的 #FFFFFF 原有声明，集合不增）；只换哈希，判据不变；上一钉 7b97c9f0…；以下为更早说明：   // 11-01 问AI 落地（问401/407/408/411/412/435/436/438 定稿）：背景声明集合 1224→1227 条，只增三条无删无改——问407 固定首列右侧渐隐 linear-gradient(90deg,#FFFFFF,…0)、问438 半屏底 #F1F0ED、问438 关闭圆钮白底＋图标；全在 pages/aiask/index.wxss，git diff 已证；只换哈希，判据不变；上一钉 10c67faf…；以下为更早说明：11-01 八路加 q5 合并后重算：背景声明集合 1222→1224 条，相对合并前增 3（#F4F2EC、conic-gradient 虹彩、mine 通栏白渐变）、减 1（119 流光底部泛光渐变），均为 ra／rc 两支各自已说明的改动，git diff 已证；只换哈希，判据不变；上一钉 2393233a…；以下为更早说明：11-01 A组续做：119 流光改回宽幅，去掉底部泛光一条渐变，1225→1224 条（只减不增），只换哈希、判据不变；上一钉 72a32d25…；以下为更早说明：11-01 渲染返修A组：aiask 全屏文稿 lite 降级底 #F4F2EC、思考态虹彩光球与底部泛光两条渐变，背景声明 1222→1225 条，只增三条无删无改，git diff 已证，只换哈希、判据不变；上一钉 9863f693…；以下为更早说明：11-01 落地全（B/C 级）：各页去卡／深色主按钮的背景声明增减，git diff 94544149 已证，只换哈希；上一钉 2464fae8…；   // 11-01 落地A二（A5）：aiask 用户气泡 v8 规则灰实心改中性玻璃，仅此一条背景声明变；git diff 已证，只换哈希；上一钉 67145a49…；以下为更早说明：11-01 问327/357 并入 m1031-q327（手动录入半屏等，wxss 只增 34 行、无删除，新增背景声明经 git diff 核对）：只换哈希，判据不变；上一钉 a293338b915a // 10-31 问329（15562093 灰轨道分段，−3 条）＋问330（通知页重做：去 6 条行首线条图标底图、去 #E5484D 实心点底、换玻璃优先块／分组，+4 −2）：差异逐条经 git 对比，全在 notices／todaycard／app.wxss 分段块，无它页；只换哈希，判据不变；上一钉 39021efba50f //   // 10-29 审核：aiask .sendb 改 var(--kbp)、.sendb .stp 停止图标改青瓷深色（d2510）换钉，判据不变；上一钉 2241b7899d7c // 起点 37005afc 全站 wxss（含冻结）background* 声明的「属性:去空白值」去重排序后 sha256
// [m1101-rc 并入前的钉与说明] BG_SHA='c535ffc88bd41145df0067e3d74be2922682dde1ea38951210fa473ab1ba735c';   // 11-01 问168/177/184 渲染返修C组：pages/mine/index.wxss 末尾增 .mh 头部通栏中性玻璃（白渐变、降级 #FAF8F4、分隔线），另删 mine wxss 里已无 wxml 引用的旧死规则（.user/.ustat/.sec/.r/.pd/.pass/.entry/.el/.en/.badge/.dot/.pb/.p1/.p2/.p-hero/.card.user/.u2-slot，为让主包体积回线），只动 pages/mine，git diff 已证，只换哈希，判据不变；上一钉 9863f693…；以下为更早说明：// 11-01 落地全（B/C 级）：各页去卡／深色主按钮的背景声明增减，git diff 94544149 已证，只换哈希；上一钉 2464fae8…；   // 11-01 落地A二（A5）：aiask 用户气泡 v8 规则灰实心改中性玻璃，仅此一条背景声明变；git diff 已证，只换哈希；上一钉 67145a49…；以下为更早说明：11-01 问327/357 并入 m1031-q327（手动录入半屏等，wxss 只增 34 行、无删除，新增背景声明经 git diff 核对）：只换哈希，判据不变；上一钉 a293338b915a // 10-31 问329（15562093 灰轨道分段，−3 条）＋问330（通知页重做：去 6 条行首线条图标底图、去 #E5484D 实心点底、换玻璃优先块／分组，+4 −2）：差异逐条经 git 对比，全在 notices／todaycard／app.wxss 分段块，无它页；只换哈希，判据不变；上一钉 39021efba50f //   // 10-29 审核：aiask .sendb 改 var(--kbp)、.sendb .stp 停止图标改青瓷深色（d2510）换钉，判据不变；上一钉 2241b7899d7c // 起点 37005afc 全站 wxss（含冻结）background* 声明的「属性:去空白值」去重排序后 sha256
const PROP = /(?<![-\w])(color|border(?:-[a-z]+)*)\s*:\s*([^;}]*)/g;
const LIT = /#[0-9a-fA-F]{3,8}\b|rgba?\((?!\s*var\()[^)]*\)/g;
function bgSha(rd) {
  const S = new Set();
  for (const f of L.wxss) { const t = L.stripC(rd(f)); let m; const re = /(?<![-\w])(background(?:-[a-z]+)*)\s*:\s*([^;}]*)/g; while ((m = re.exec(t))) S.add(m[1] + ':' + m[2].replace(/\s+/g, '')); }
  return [crypto.createHash('sha256').update([...S].sort().join('\n')).digest('hex'), S.size];
}
function tokens(rd) {
  const a = L.stripC(rd('app.wxss')); const m = a.match(/page\s*\{([^}]*)\}/); const names = (m ? m[1] : '').match(/--[a-zA-Z0-9-]+(?=\s*:)/g) || [];
  return names.filter(n => !/^--(sand|cel|white|red|amber|grn)-(a?\d+)$/.test(n) || /^--(red|amber|grn)-(9|11)$/.test(n));   // Radix 阶梯（含 Alpha）不算语义 token；red-9/11、amber-11、grn-11 按语义算
}
const body = (rd, ok, mut) => {
  let n = 0; const ex = [];
  for (const f of L.wxssLitC) { const t = L.stripC(rd(f)); let m; PROP.lastIndex = 0;   // 问1253-06：wxssLit 不含 newscard／news 两个定稿预览字面值文件
   while ((m = PROP.exec(t))) { if (/\.mic\.g/.test(t.slice(0, m.index).split('}').pop().split('{')[0])) continue;   // 图标各自的识别色（.lite 同色细边）不换中性 token，d1850 钉着
      const l = m[2].replace(/var\(--[\w-]+,\s*(?:#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*\)/g, 'var(--x)').match(LIT);   // var(--x,字面值) 的兜底值不算颜色来源（组件脱离页面时的退路，d2213 钉着）
       if (l) { n += l.length; if (ex.length < 3) ex.push(f + ' ' + m[0].slice(0, 50)); } } }
  ok(n === 0, '① 非冻结 wxss 的 color:/border*: 字面值 = 0（实得 ' + n + (ex.length ? '：' + ex.join('；') : '') + '）');
  const [sha, cnt] = bgSha(rd);
  ok(sha === BG_SHA, '② 全站 background* 声明集合 sha 与起点相等（' + cnt + ' 条）' + (sha === BG_SHA ? '' : ' 得 ' + sha.slice(0, 12)));
  { let n7 = 0; const ex7 = [];   // ⑦ 非冻结 wxml 内联 style 里的 color／border* 字面值（js 里拼出来的样式串不在此列，见交回报告）
    for (const f of L.all.filter(f => f.endsWith('.wxml') && !L.isFrozen(f))) { const t = rd(f); const re = /style\s*=\s*"([^"]*)"/g; let q; while ((q = re.exec(t))) { let pm; PROP.lastIndex = 0; while ((pm = PROP.exec(q[1]))) { const l = pm[2].replace(/var\(--[\w-]+,\s*(?:#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))\s*\)/g, 'var(--x)').match(LIT); if (l) { n7 += l.length; if (ex7.length < 3) ex7.push(f); } } } }
    ok(n7 === 0, '⑦ 非冻结 wxml 内联 style 的 color:/border*: 字面值 = 0（实得 ' + n7 + (ex7.length ? '：' + ex7.join('、') : '') + '）'); }
  // 问692（11-07 用户看过对比图「可以通过」）：三张身体图换 898×1200 候选 2x，造型冻结只换清晰度；这三张改按新文件 sha256 逐字钉死（旧钉＝对 37005afc 逐字），其余文件仍对 37005afc 逐字
  // 问692 返工（审核裁：主包超限，2x 图只放 aiask 分包，主包三张恢复 1x 原图）：主包 images/ai-rig 三张仍对 37005afc 逐字；分包 pages/aiask/rig 三张另钉 2x 哈希；components/ai-rig 不改（加属性会让主包多 23 字节、体积闸超 23 字节，aiask 也没有 <ai-rig> 用处，故不加）
  const Q692_PIN = {};   // 主包 components/ai-rig、images/ai-rig 全部对 37005afc 逐字（无例外）
  { const Q692_SUB = { 'pages/aiask/rig/ai-head.png': '88768c29e867a358643d26e108310b2852297ba6f7af948027afc4dda419fbe6', 'pages/aiask/rig/ai-torso.png': '8744333578877eaa9c9860b48d8041356dc89d45c49b3fbfb5facca36f1330ff', 'pages/aiask/rig/ai-arm.png': '45a44d76dc83dcd3ea48f76e2cea7a48d4ae80dca2f81186798adf9c79adaa74' }; const bad = []; for (const f of Object.keys(Q692_SUB)) { let b; try { b = L.rdRaw(f); } catch (e) { bad.push(f + '（缺）'); continue; } if (require('crypto').createHash('sha256').update(b).digest('hex') !== Q692_SUB[f]) bad.push(f); }
    ok(bad.length === 0, '⑧b 问692 aiask 分包 2x 小人三张（pages/aiask/rig）逐字钉 898×1200 版' + (bad.length ? '：' + bad.join('、') : '')); }
  { const cp = require('child_process'); const fs = L.all.filter(f => /^(components|images)\/ai-rig\//.test(f)); let want = []; try { want = cp.execFileSync('git', ['ls-tree', '-r', '--name-only', '37005afc', 'miniprogram/components/ai-rig', 'miniprogram/images/ai-rig'], { cwd: L.ROOT }).toString().split('\n').filter(Boolean).map(x => x.replace(/^miniprogram\//, '')).sort(); } catch (e) {}
    let diff = []; for (const f of want) { let o; try { o = cp.execFileSync('git', ['show', '37005afc:miniprogram/' + f], { cwd: L.ROOT, maxBuffer: 1 << 26 }); } catch (e) { diff.push(f + '（起点读不到）'); continue; } const now = /\.(png|jpg|gif)$/.test(f) ? L.rdRaw(f) : Buffer.from(rd(f)); const pin = Q692_PIN[f]; if (pin ? require('crypto').createHash('sha256').update(now).digest('hex') !== pin : !now.equals(o)) diff.push(f); }
    ok(want.length > 0 && fs.join() === want.join() && diff.length === 0, '⑧ 吉祥物 components/ai-rig、images/ai-rig 对 37005afc 零差异（文件集与内容逐字，10-26 用户令冻结）' + (diff.length ? '：' + diff.join('、') : '')); }
  const tk = tokens(rd);
  // 问1143 全站颜色规范用户已过预览，审核裁（11-17）去重后上限 41→49：新增 8 个——--c-blue、--c-indigo、--c-ink、--c-ink2、--c-ink3（正文墨色三档：现成 --ink／--ink2／--gray 被冻结区页面继承、不许变色，故不能复用）、--c-indigo-bg、--c-amber-bg、--c-green-bg（红染底复用 --red-a4，红／绿／琥珀文字色复用 --red-11／--grn-11／--amber-11）；先例 问1093-04 退回七（40→41）
  ok(tk.length <= 49, '③ app.wxss 语义 token ≤ 49（40＋问1093-04 退回七 --fs-num-l 一个＋问1143 八个；实得 ' + tk.length + '）');
  ok(L.frozenOk(mut), '④ 冻结区哈希零差异');
  ok(rd('app.wxss').includes('--cel-a3:') && rd('app.wxss').includes('--cel-a8:') && /--red-9:/.test(rd('app.wxss')) && /--red-11:/.test(rd('app.wxss')) && /--amber-11:/.test(rd('app.wxss')) && /--grn-11:/.test(rd('app.wxss')), '⑥ app.wxss 已补 --cel-a3～a8、--red-9/11、--amber-11、--grn-11');
};
const firstUse = (t) => { const i = t.search(/color:\s*var\(--sand-11\)/); return i; };
L.suite('chk_color（问113-F1）', body, [
  { name: '把一处 --sand-11 改回 #5F6368', fn: (t, f) => { if (f !== 'pages/approve/index.wxss') return t; const i = firstUse(t); return i < 0 ? t.replace(/color:\s*var\(--[a-z0-9-]+\)/, 'color:#5F6368') : t.replace(/color:\s*var\(--sand-11\)/, 'color:#5F6368'); } },
  { name: '改一处 border 用 rgba 字面值', fn: (t, f) => f === 'pages/approve/index.wxss' ? t + '\n.zz{border:1rpx solid rgba(60,66,72,.12)}' : t },
  { name: '改一处 background 渐变字面值', fn: (t, f) => f === 'pages/approve/index.wxss' ? t + '\n.zz{background:#123456}' : t },
  { name: 'wxml 内联塞一个 color 字面值', fn: (t, f) => f === 'pages/approve/index.wxml' ? t + '\n<view style="color:#123456"></view>' : t },
  { name: '吉祥物 ai-rig 改一个字符', fn: (t, f) => f === 'components/ai-rig/index.wxss' ? t.replace('#4A3024', 'var(--ink2)') : t },
  { name: '冻结文件加一行', fn: (t, f) => f === 'pages/stock/index.wxss' ? t + '\n.zz{color:var(--ink)}' : t },
  { name: '问1300-12：wxtask 动一个字（冻结哈希须红）', fn: (t, f) => f === 'pages/wxtask/index.wxss' ? t + ' ' : t },
  { name: 'app.wxss 价格表块 .dpc1 字重 500→600（冻结哈希须红）', fn: (t, f) => f === 'app.wxss' ? t.replace('.dpc1{ flex:1.25; font-weight:500; }', '.dpc1{ flex:1.25; font-weight:600; }') : t },
  { name: '多加一个语义 token（问1143：上限钉死 49，多一个即红）', fn: (t, f) => f === 'app.wxss' ? t.replace(/(page\s*\{)/, '$1' + Array.from({ length: 1 }, (_, i) => '--zz' + i + ':1;').join('')) : t },
]);
