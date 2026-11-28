// 2026-11-08 问810：customer 与 pg-spot 起点改钉涨跌色提交 fa44e7938（其间只有各一行 wxss 涨红跌绿的色值，无 transition／animation／按压曲线改动），判据不变。
// 2026-11-15 问1081-46-02～07 重钉（钉点前移，只换基线、判据不变）：看板 stock 钉点→6121af0db（问1075，stock 最近一笔；其间问805／808／810／929／1021／1025／1050／1061／1067 等均已授权并随 d113 FROZEN_SHA 重钉）；customer／pg-spot→36fde6053（问810c 涨跌色 token，仅各 4 行 wxss）；aiask 哈希重钉（其间问924／1000／1021 已于 11-13 定稿冻结，对冻结点 bb4c85965 零差异）
// 2026-11-01 问365 做法：aiask 钉点哈希 16788bf9 → bd3c4452，合并后前移；新增差异只有问358／363 去钱字段（aimine／aisnap／aitoday／index.js），git diff d6fa0bd5 HEAD 对 aiask 无任何 transition／animation／:active／按压改动，只换哈希，判据不变。
// 2026-10-31 aiask 钉点哈希前移 430766e1 → 16788bf9：1cec40b7 之后 aiask 又进 问310／问233／问316／问329／问9-16（git log 1cec40b7..HEAD -- miniprogram/pages/aiask 可证），只换哈希，判据不变。
// 2026-10-31 问329／问316：pages/stock 基线 f5576201 → 15562093、aiask 差异哈希重钉（其间只有问316 输入条、问329 分段控件两笔已授权改动，逐行核过）。只换钉点，判据不变。
// 2026-10-29 问160-续：aiask 起点 ac3e45c3 → 1cec40b7，其间只有该提交（明细行改数格 .lvs／.lvc／.lvl／.lvn、.qcn 不折行、aicomp 拆数格字段，无 transition／animation／按压曲线改动），判据不变。
// 2026-10-29 问147-1 补：aiask 起点 7961249a → ac3e45c3，其间只有该提交（.bar 单行居中、.bar.multi 贴底、onLineChange 切 barMulti，无 transition／animation／按压曲线改动），判据不变。
// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → b62b05dd（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 b62b05dd（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 2026-10-28 问150：aiask 起点 fd74e5c6 → f18900a2，其间只删了死样式 .scu 一行（问149 单位进标题后无人引用，d720 扫出），判据不变
// 2026-10-28 问150 续：aiask 起点 f18900a2 → 7961249a，其间只把 .scl 图标框由 28×20 改 32×24、图形各移 2rpx（8 倍数，画面不变），判据不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// 2026-10-25 问088补 C 组：aiask 起点由 e246bf0f 改钉 65da0bf0。差异只有 C 组七号落地（hist/hist-sess/index/snap 的 js、wxml、wxss 与 x088c_* 纯函数；.qc-ref 为青瓷一道细线动画，.lite 下静止），判据一字未放宽
// 2026-10-25 问110-04 只换基线（判定条件不变，与问107-06 给 d2562 的换法同一口径）：unitstock 起点 8f023c5b → 0647149c（问095 渐进模糊收口）；看板 pages/stock 起点 690abb05 → 4b12ea39（问099 d792d88d＋问093-6 6db513b0，用户令，首屏结构零差异）。
// 2026-10-25 问110-03：aiask 起点改钉 e246bf0f，差异只有三个半屏面板背景透明度压到 ≤ .8，判据一字未放宽
// 2026-10-24 第五轮（m1024-pv）：aiask 起点由 5937913e 改钉 024e8e96。5937913e..024e8e96 对 pages/aiask 的差异只有 index.js 一处：删 jobFoldTap 方法与 jobFold 数据（J09 去表头后无人引用的死代码），wxml、wxss 零差异。
// 问071：全站按压缩放统一成两条曲线——按下 120ms cubic-bezier(.2,0,0,1)，弹回 440ms cubic-bezier(.2,1.8,.4,1)；
// 缩放两档：小控件 .97、整行大面 .985。范围外（看板、闻喜库、客户现货首屏、AI 页、闻喜库共用的 nodecard）对起点零差异。
// 2026-10-23 问092-22：aiask／unitstock 起点由 d135ae71 改钉 d8bec27e（本路修红提交）。差异来源均为已按号落地的问088（aiask 全页）、问091-1（unitstock/index.js UNITS 过滤一行）、问070-F（寄存单骨架），逐处核过，按压曲线无改动，判据不变；老起点反证保留
const fs = require('fs'), path = require('path'), cp = require('child_process');
// 2026-10-24 审核：aiask 起点由 7b31760e 改钉 f1917758。差异只有问070-E 清死代码（index.wxss 删 .sp.spin 与 @keyframes spspin 两行、index.js 删 data.spin 两处，无元素引用），判据一字未放宽
// 2026-10-24 晚审核：aiask 起点由 f1917758 改钉 4fb4bb39。差异只有问092 审查修复五处（index.wxml 删重复旧输入框、x1024_l6 无拍照能力不出拍照相册、hist 分区空态 segNone、hist/sess 重点输入不在打字时清洗），d3482 逐项钉住并配反证，判据一字未放宽
// 2026-10-24 深夜审核：aiask 起点由 4fb4bb39 改钉 d4506e05。另 d4506e05 只给 index.js 的 procFold、rmSave 加空数据前置返回（tapfuzz ✗），差异只有 index.wxss 删 9 条死样式（snapb、snapi、cdvm、deepi、fuli、modep，L327 输入条改版后无人引用，d720 死样式闸要求清掉），无一行模板与脚本改动；判据一字未放宽
// 2026-10-24 审核合入 l6：aiask 起点由 7f526f69 改钉集成合入提交 7b31760e。逐行核过 7f526f69..7b31760e 对 pages/aiask 的差异只有集成上早先已合入的 m1024-ra／rb 四个 wxss（d2410 间距取 8 的倍数、d2510／d2586 青瓷玻璃），都是审核核过的改动，判据一字未放宽
// 2026-10-24 m1024-l6 换基线原因＋差异只有 m1024-l6 这 6 张：aiask 起点由 945e82ea 改钉 7f526f69。逐行核过 945e82ea..7f526f69 对 pages/aiask 的差异只有问088 补定稿六张（L175 历史搜索按分区、L314 先归档再删除、L327-2／L327 输入栏收成＋／上一问／麦克风／发送、L341 上一问、L343 压缩前补重点、L386 回退到这一轮），共 12 个文件（hist、hist/sess、index 的 js／wxml／wxss 与三个 x1024_l6.js 纯函数），判据一字未放宽
// 2026-10-24 下午代码（补预览落地）：aiask 起点由 d4506e05 改钉 acda2acf。差异只有本批四号落地的改动（L342 换成研判／导出入口、L320 小时上限提示、L363 锁形占位，涉 index.js／wxml／wxss、aimine.js），均为已通过预览的落地；判据一字未放宽
// 2026-10-24 第四轮（m1024-pv）：aiask 起点由 24f7ac21 改钉 5937913e。24f7ac21..5937913e 对 pages/aiask 的差异：index.wxml 两处（.mk 补 ai-arm 层、删 J09 提醒后帧「清单／已完成／总数」表头数格与折叠条件）；index.wxss 两处（.mk .arm 原点与动画，.arm 并入 lite／减弱动态的 animation:none）；均为用户真机截图与 J09 定稿要求，判据一字未放宽。
// 2026-10-24 预览落地核对（m1024-pv）：aiask 起点由 d4506e05 改钉 24f7ac21。逐行核过 d4506e05..24f7ac21 对 pages/aiask 的差异只有 index.wxss 一个文件三处：J07 悬空注释补闭合（原把 .page.incog 一整段吞成注释）、J07 无痕下快捷钮去方框（.qp 一行）、J10 待核胶囊改琥珀（.wkh 配色与 .lite 一行）；index.wxml／index.js 零差异，判据一字未放宽。
// 2026-10-24 审核合并 m1024-imp 与 m1024-pv：两路都改了 aiask，起点统一改钉到集成合并提交 91015d6b；acda2acf／024e8e96 之后的差异只有对方那一路上面注释所列的已核改动，判据一字未放宽
// 2026-10-24 审核合并续：起点 91015d6b→eddd43c5，差异只有 aiask/index.wxss 两处图标几何（x342 换向、x88li 锁形收 4pt 网格，无 transition／animation／:active／按压变量）与 lab/d529 切片定位；判据一字未放宽
// 2026-10-24 问AI页演练修红（丁路）：起点 eddd43c5→de18ca25，差异只有 aiask/index.wxss 一个文件：锁形 .x88li::before／::after 两条挪到 K 块之前（内容不变，d2586）、删 .snapb 死选择器（d2620）、删 .jfh／.jft／.jfg 三条无人引用的死样式；无 transition／animation／:active／按压变量，index.wxml／index.js 零差异；判据一字未放宽
// 2026-10-24 F2 修红（审核）：起点 de18ca25→8f023c5b，差异只有 F2-02 一件——unitstock/index.js 的 onLoad 收 query 落定位钥匙、onShow 取钥匙直达寄存单详情（删 1 增 7，逐字见 lab/_unitstock_pin.js 的 F2_02）；无 transition／animation／:active／按压变量，wxss／wxml 零差异；aiask 在两起点间零差异，改钉不放宽
// 2026-10-26 问123／问125／问135／问139／问142 合批（511f9ef9、937319ef、dcc34c0a）：pages/stock、customer、aiask、unitstock 只换基线到 dcc34c0a（盘螺件数记 0、单位进标签、快捷胶囊统一、遮罩透明），判定不变
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram'), BASE = '690abb05', NEWB = '0647149c', STOCKB = 'dcc34c0a', AIASKB = '1cec40b7'; /* 10-27 问149：aiask 起点由 dcc34c0a 改钉 fd74e5c6（其间只有问147-1 16b9bf8a、问149 fd74e5c6 两笔授权改动），判据一字未放宽 */ /* 10-25 红基线：1462643d → ef0882f5，差异只有 aiask/index.wxss 三处——.page.v8.lite .qp.imp 去阴影去模糊（降级帧）、.qp/.qp.imp 圆角 36→999rpx（问113-D 胶囊档），不涉 transition／animation／按压曲线，判据不变 */ /* 10-25 夜改钉：882e3549 本机审查十条修复（问116-3）＋14017844 偏好接读取（问088补 L315，Fable 裁）改 aiask/index.js、x088a_input.js，均非动效改动；1462643d 另改 aiask/index.wxss 两处顶内距 20→24rpx（.panel、.sheet 间距取 8 倍数，不涉 transition／animation／按压曲线），判据不变 */ /* 2026-10-25 审核合 q112land：aiask 同时带问088补 A/B/C（原钉 65da0bf0）与问113-C/D/I（原钉 e1d1b1d3）两路已定改动，没有旧提交能做零差异起点，改钉合并后修补提交 b5cecc97（合并 1cd30bd5 后又按问113-C/D 收了 aiask 字号圆角），判据不变 */ /* 10-25 审核：4b12ea39→ba324e88，差异只有问093-6-02、问108-41、问108-13/14/15 三件合法改看板，判定不变 */ /* 10-24 换基线 702071ac→2ea6471e（m1024-fe）：差异只有该提交一件——问AI页合并残留修复，改 index.wxss（lite 降级帧去阴影／模糊，不涉动效与按压曲线）、index.js（run 里 sid 分支顺序）、index.wxml（两个 .foot／inbar 并一处、重复等待条并一条）；逐行核过；判定条件未放宽；以下旧注：  10-24 换基线 d8bec27e→702071ac（41d0b2e1 之后只多预检【三十】提交 702071ac：aiask 两个装输入弹层加 confirm-close 与脏标记）：逐行核过 d8bec27e..41d0b2e1 在 aiask／unitstock 的差异只有已定改动——a79007c4 问092-21 主包瘦身（utils/aiText.js、aside.js 挪入 pages/aiask、utils/unitStock.js 挪入 pages/unitstock，内容逐字未变，各页 require 改指新路径）、913d572b 红项修复（unitstock 的 apply／opening／orders 三个 wxss 末尾加 reduced-motion 降级段、aiask/hist 删一行重复规则）；判定条件未放宽 */ /* 2026-10-19 集成：fixB 的 unitstock/detail（P033～036）与 fixC 的 aiask 两处差异都在此点之前，集成落地后改钉到落地提交 */ // 2026-10-19 审核：再前移到 052aa978（只删已无元素用的 .newc 主规则，无动效）；集成克隆摘入后提交号变成 635ccf48，另含 snap 页 goImport 空值守卫一行（无动效），改钉此点；修红原注：aiask 起点改钉 d79a32e4（相对 294e92a1 的 aiask 差异经逐行核，无 transition／animation／:active／按压变量改动，仅问085-y3／L005／问089-6-05 的功能与青瓷样式及死样式清理），unitstock 对该点同样零差异，判据不变；以下为旧注：2026-10-18 问087：aiask 起点改钉 36579998，差异仅 index.wxss 的窄屏数字保护；2026-10-18 集成合并问001 K 批：aiask 起点由 acb48023 改钉 bbe83e82，差异仅 index.wxss 的 K 系列青瓷（62 增 13 删，K 分支 419206aa 同文），判据不变
// 2026-10-24 m1024-ff：aiask／unitstock 起点由 2ea6471e 改钉 974b605d（修红提交）。差异只有该提交一件，仅 aiask 四个文件：index.wxml（.pri 改名 .prow 避开全局按钮类、等待条加 rt 类）、index.wxss（.prow／.cdt／.cpr／.cpb 热区与间距、.wait.rt 换行）、index.js 与 x088_tier.js（cfmGo 的导出请求挪进 exportConfirmed），均为 d2488／d752 修红，不涉按压曲线与减少动态，判据不变
// 2026-10-24 审核：起点再由 974b605d 改钉 bcb21a9b。差异只有审核这一件：aiask index.js 的 cfmGo 把 exportDo 请求放回页面、x088_tier.js 删掉 exportConfirmed，两处恢复为 27ba624d 原样，与按压曲线／减少动态无关；判据未动
// 2026-10-24 审核：起点再由 bcb21a9b 改钉 945e82ea。差异只有 945e82ea 一件：aiask index.wxss 的 .wait.rt min-height 52rpx 改 56rpx（取 8 的倍数，d3241／d3273 查出），与按压曲线／减少动态无关；判据未动
// 2026-10-18 问085-z 甲再补：aiask 起点由 05fbe0f7 再改钉 %s，差异为 .eic／快捷图标底改青瓷玻璃（index.wxss）与 snap「出处 ›」内边距，判据不变
// 2026-10-18 问085-z 甲补修：aiask 起点由 5a428e9f 再改钉 05fbe0f7，差异为 P82「AI 说 ✦」与小组件数字字号（index.wxml／index.wxss），判据不变
// 2026-10-18 问085-z 甲补修：aiask 起点由 5a428e9f 再改钉 05fbe0f7，差异为 P82「AI 说 ✦」与小组件数字字号（index.wxml／index.wxss），判据不变
// 2026-10-18 问085-z 甲：aiask 起点由 c4222af4 再改钉 5a428e9f，差异为 aiask 七项补齐（N12 边缘光、N15 时间戳、C05 文稿面板、F03 描边、P82、P88、N16 帧5），判据不变；老起点反证保留
// 2026-10-18 集成 问085 乙路：aiask 起点由 36579998 再改钉 c4222af4，差异全部来自乙路 402e5b35／792990ca 与合并 c4222af4（N10 以 K04-10 青瓷为准、E01/E05/G03/N14 补齐），审核逐处核过；unitstock 两起点间零差异；老起点反证保留
// 2026-10-18 集成：aiask／unitstock 的起点改钉集成合并并经问072/071 修补后的新起点 a2a3ab70（差异来源已逐处追到 m1017-sp2b／m1018-pfix／m1018-aiux／m1018-aipage 等已核合并，见集成清单）；其余冻结路径（闻喜库、看板、客户现货、nodecard 等）仍对最老基线零差异
// 2026-10-18 集成 问082：aiask 起点由 93986049 再改钉 acb48023，差异仅三处——index.js 两行（remindDeck 的 require 与注释路径）、index.json 的 saleinvoice-sheet 路径改指 add-tool 分包并加 componentPlaceholder、新增 remindDeck.js（自 utils 原样挪入）；wxml／wxss 零差异
// 2026-10-19 fixC：aiask 起点由 052aa978 再改钉 d135ae71，差异为首载骨架条替换「正在载入…」（index.wxml／index.json）、.pbn.pri 改青瓷玻璃与三点呼吸注释更正（index.wxss），判据不变；合并后提交号变更须再改钉
let fail = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
const FROZEN = ['pages/wxtask', 'pages/stock/', 'pages/aiask/', 'components/pg-spot', 'millstock', 'pages/customer/', 'pages/unitstock/', 'components/nodecard/', 'pages/detail/docchain/'];
const PRESS = 'transform 120ms cubic-bezier(.2,0,0,1)', REL = 'transform 440ms cubic-bezier(.2,1.8,.4,1)';
// 为守主包体积，各页 :active 与松手规则引用 app.wxss 里 page{} 声明的两个变量；这里先核变量值，再把引用展开成字面量逐条核
const vars = mut => { let a = fs.readFileSync(path.join(MP, 'app.wxss'), 'utf8'); if (mut) a = mut(a, 'app.wxss'); const V = {};
  (a.match(/page\{--pr:[^;]*;--rl:[^;]*;\}/) || [''])[0].replace(/--(pr|rl):([^;]*);/g, (m, k, v) => { V[k] = v; return m; }); return V; };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(MP).filter(f => f.endsWith('.wxss')).map(f => path.relative(MP, f)).filter(f => !FROZEN.some(z => f.includes(z)));

function run(mut) {
  const r = []; let nAct = 0; const VAR = vars(mut); const expand = s => s.replace(/var\(--(pr|rl)\)/g, (m, k) => VAR[k] || m);
  for (const f of files) {
    let s = fs.readFileSync(path.join(MP, f), 'utf8'); if (mut) s = mut(s, f);
    s = expand(s.replace(/\/\*[\s\S]*?\*\//g, ''));
    const rules = []; s.replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => { rules.push([sel.trim(), body]); return m; });
    for (const [sel, body] of rules) {
      if (!/:active/.test(sel) || !/scale\(/.test(body) || /::/.test(sel)) continue;
      nAct++;
      const v = body.match(/scale\(([\d.]+)\)/)[1];
      r.push([v === '.97' || v === '.985', `${f} ${sel.slice(0, 40)}：缩放只有 .97／.985 两档（得 ${v}）`]);
      r.push([body.indexOf(PRESS) >= 0, `${f} ${sel.slice(0, 40)}：按下 120ms`]);
      for (let p of sel.split(',')) {
        p = p.trim(); if (!p.endsWith(':active')) continue; const b = p.slice(0, -7);
        let last = null; for (const [s2, b2] of rules) { if (s2.split(',').map(x => x.trim()).includes(b) && /transition\s*:/.test(b2) && !/:active/.test(s2)) last = b2; }
        r.push([!!last && last.indexOf(REL) >= 0, `${f} ${b.slice(0, 40)}：松手弹回 440ms`]);
      }
    }
  }
  r.push([nAct > 100, `范围内按压规则 ${nAct} 条（>100）`]);
  return r;
}
ok(vars().pr === PRESS && vars().rl === REL, 'app.wxss 变量 --pr＝按下 120ms 曲线、--rl＝弹回 440ms 曲线');
const base = run(); const bad = base.filter(([c]) => !c);
ok(!bad.length, `全站按压规则逐条核：${base.length} 项` + (bad.length ? '，红 ' + bad.slice(0, 5).map(x => x[1]).join('；') : ''));
const RM_COUNT = { 'pages/aiask/components/ai-orb/index.wxss': 1, 'pages/aiask/hist/index.wxss': 2, 'pages/aiask/hist/sess/index.wxss': 1, 'pages/aiask/index.wxss': 7, 'pages/aiask/snap/index.wxss': 1, 'pages/unitstock/apply.wxss': 1, 'pages/unitstock/detail.wxss': 2, 'pages/unitstock/fixes.wxss': 1, 'pages/unitstock/opening.wxss': 1, 'pages/unitstock/orders.wxss': 1 };
const rmNow = {}; (function w(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?w(path.join(d,e.name)):[path.join(d,e.name)]);})(MP).filter(f => f.endsWith('.wxss')).map(f => path.relative(MP, f)).filter(f => /^pages\/(aiask|unitstock)\//.test(f)).forEach(f => { const n = (fs.readFileSync(path.join(MP, f), 'utf8').match(/prefers-reduced-motion/g) || []).length; if (n) rmNow[f] = n; });
ok('减少动态效果段数钉死（aiask 5 文件 12 段、unitstock 5 文件 6 段；较 d135ae71 只多问088 落地的 ai-orb 1、hist 1、hist/sess 1 共 3 段，unitstock 零增减）：' + JSON.stringify(rmNow).length + ' 字节', JSON.stringify(Object.keys(RM_COUNT).sort().map(k => [k, RM_COUNT[k]])) === JSON.stringify(Object.keys(rmNow).sort().map(k => [k, rmNow[k]])));
for (const p of FROZEN.filter(z => z !== 'millstock'))
{
  /* 2026-10-29 问164／168／183 AI 系改版（用户「通过」定稿）：pages/aiask 的改动尚在工作区未提交，无提交号可前移；
     改为对 AIASKB 的全部差异（含未跟踪的 pk.js）钉内容哈希，哈希之外再动一行即红，判据不放宽；提交后应改回提交号钉点。 */
  /* 2026-10-31 钉点前移：问164／168／183 定稿已随 fb2a2a75（基线：10-30 工作区快照）进提交、pk.js 已被跟踪，另有 aff7a5cd（问235 只加严一行）；哈希改为对 AIASKB 的全部差异（pk.js 已含在内）直接钉，旧哈希 3ecf8ce8 作废。判据仍是整体哈希，哈希之外再动一行即红，不放宽。 */
  // 问1093-05（审核派活已批）：e51a3d407／e43aa93c8 两提交改 aiask 等待步骤取数（外观不动），只换哈希 6537fcfd→74cfdc15，判据不变
  if (/^pages\/aiask(\/|$)/.test(p)) { const aiH = require('crypto').createHash('sha1').update(cp.execSync(`git -C ${ROOT} diff ${AIASKB} -- miniprogram/pages/aiask`)).digest('hex'); // 问1293-02 重钉：旧值 aa4614c87d4c3448d114a8ae4f118be06c59eb6d→82933d36cc7c3908115433e1216172282fe66cf6，新进 aiask 的四个合并提交（198603f34／4b2454077／13657d1f5／7c49e7b82）及问1191／1226-03／1173-01 对 aiask 的改动经查零 transition／animation／:active／keyframes 行，判据不变；问1166 旧哈希：74cfdc159ce64e24e3fef3621022108d86c16231；问1166（用户令：全站不再出待核／磅差）在 aiask 改三处文案（DK_TAG.G14 磅差→少收、周报条「项待核」→「项未过核」、周报格 待核→—），只换哈希，判据不变（整体哈希，再动一行即红）
    ok(aiH === '82933d36cc7c3908115433e1216172282fe66cf6', p + ' 对起点只有问164／168／183 定稿差异＋问1166 三处去待核文案（哈希钉点）'); continue; }
  // 问1166：pages/stock 对钉点 BASE 只有问1166 去待核／磅差的差异（index.js 44 行、index.wxml 7 行）；与 aiask 同做法钉整体 diff 哈希，再动一行即红（旧判据：对 BASE 零差异 --stat 为空）
  if (p === 'pages/stock/') { ok(require('./_stock_pin.js').diff() === '', p + ' 对起点恰零差异，或只多 bookepoch.stamp 一行（问1300-06／问1293-02：_stock_pin.diff 逐行精确判）'); continue; }
  if (/^pages\/unitstock(\/|$)/.test(p)) continue;   // 问1184-02：页面已删   // 2026-10-31 钉点前移：寄存货页改走 lab/_unitstock_pin.js 的逐行登记（同 d2587／d2560 的做法，来源提交 fb2a2a75 带进的问163 owners、问139 等），逐字判定不放宽
  // 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
  // 2026-11-14 问1017（审核定）：pages/wxtask 只多「出货单位」一行；与 d869 w1 同一目录指纹，再动一字即红
  if (p === 'pages/wxtask') { const h = require('crypto').createHash('sha1'); const fl = fs.readdirSync(path.join(MP, 'pages/wxtask')).map(x => 'miniprogram/pages/wxtask/' + x).sort(); fl.forEach(f => h.update(f + '\t' + require('crypto').createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex') + '\n')); ok(h.digest('hex') === '01a6b13bdf7f25ff375c01b2131bc100693a432a', p + ' 对起点零差异（仅问1017 出货单位一行已登记指纹）'); continue; }
  ok(/^pages\/detail\/docchain/.test(p) ? require('./_docchain_pin.js').diff('e1d1b1d3') === '' : cp.execSync(`git -C ${ROOT} diff ${/^pages\/aiask(\/|$)/.test(p) ? AIASKB : /^pages\/unitstock(\/|$)/.test(p) ? 'dcc34c0a' : /^pages\/unitstock(\/|$)/.test(p) ? NEWB : p === 'pages/stock/' ? require('./_stock_pin.js').BASE : (p === 'pages/customer/' || p === 'components/pg-spot') ? '36fde6053' : BASE} --stat -- miniprogram/${p}`).toString().trim() === '', p + ' 对起点零差异');
}
const gen = cp.spawnSync('python3', ['../lab/v2fx.py', '--check'], { cwd: MP }), gen2 = cp.spawnSync('python3', ['../lab/v2btnx.py', '--check'], { cwd: MP });
ok(gen.status === 0 && gen2.status === 0, '生成段与生成器一致（v2fx、v2btnx --check）');
ok(cp.execSync(`git -C ${ROOT} diff ${BASE} --stat -- miniprogram/pages/aiask`).toString().trim() !== '', '反证：对最老起点 aiask／unitstock 确有差异（零差异检查能识别差异，新起点不是摆设）');
console.log('\n══ 反证 ══');
const muts = {
  '一处弹回改回 792ms': (s, f) => f === 'app.wxss' ? s.replace('transition:transform 440ms cubic-bezier(.2,1.8,.4,1)', 'transition:transform 792ms cubic-bezier(.2,2.2,.4,1)') : s,
  '一处缩放改成 .95': (s, f) => f === 'pages/mine/index.wxss' ? s.replace(/scale\(\.97\)/, 'scale(.95)') : s,
  '一处按下改回 .12s': (s, f) => f === 'pages/detail/index.wxss' ? s.replace('transition:var(--pr)', 'transition:transform .12s cubic-bezier(.2,0,0,1)') : s,
  '变量值被改': (s, f) => f === 'app.wxss' ? s.replace('--rl:transform 440ms', '--rl:transform 200ms') : s,
  '一页松手释放规则删掉': (s, f) => f === 'pages/plan/index.wxss' ? s.replace(/\/\* 问071：弹回曲线统一 \*\/\n[^\n]*\n/, '') : s
};
for (const k of Object.keys(muts)) ok(run(muts[k]).some(([c]) => !c), '撤修：' + k + ' → 报红');
console.log(fail ? `❌ d2561 有 ${fail} 处失败` : '✅ d2561 全过');
process.exit(fail ? 1 : 0);
