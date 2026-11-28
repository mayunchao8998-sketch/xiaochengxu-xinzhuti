// 2026-10-31 钉点哈希前移 c066879c → 16788bf9：1cec40b7 之后 aiask 又进 de65afa5(问310)、a1d2e62e(问233)、fe867c50、325693e1(问316)、15562093(问329)、91417c03(问9-16)；git log 1cec40b7..HEAD -- miniprogram/pages/aiask 可证，未跟踪文件仍须为零，判据不变。
// 2026-10-29 问160-续：钉点 ac3e45c3 → 1cec40b7，其间 aiask 只有问160-续数格（aicomp.js 拆字段、明细行数格），role.js／wxtask 两点间零差异，判据不变。
// 2026-10-29 问147-1 补：aiask 起点 7961249a → ac3e45c3，其间只有该提交（.bar 单行居中、.bar.multi 贴底、onLineChange 切 barMulti，无 transition／animation／按压曲线改动），判据不变。
// 2026-10-28 问150：aiask 起点 fd74e5c6 → f18900a2，其间只删了死样式 .scu 一行（问149 单位进标题后无人引用，d720 扫出），判据不变
// 2026-10-28 问150 续：aiask 起点 f18900a2 → 7961249a，其间只把 .scl 图标框由 28×20 改 32×24、图形各移 2rpx（8 倍数，画面不变），判据不变。
// 2026-10-26 问149：aiask 起点由 16b9bf8a 改钉 fd74e5c6。差异只有 pages/aiask/index.wxml、index.wxss 两个文件（问149 用户「预览通过按编号开工」授权的三页去卡落地），role.js、wxtask 零差异；判据一字未放宽
// 2026-10-26 问147-1：aiask 起点由 dcc34c0a 改钉 16b9bf8a。差异只有 index.wxss 两行（.bar 内距四边 16、min-height 120；.sendb 80→88rpx），无 transition／animation／按压变化，d3801 钉住；判据一字未放宽
// 2026-10-25 问088补 C 组：aiask 起点由 e246bf0f 改钉 9c7c4b5d。差异只有 C 组七号落地（hist/hist-sess/index/snap 的 js、wxml、wxss 与 x088c_* 纯函数；.qc-ref 为青瓷一道细线动画，.lite 下静止），判据一字未放宽
// 2026-10-25 问110-03：aiask 起点改钉 e246bf0f。差异只有 aiask/index.wxss、snap/index.wxss、hist/index.wxss 三个半屏面板背景透明度压到 ≤ .8（用户令「半屏无需加背景色」，d3690 钉住），无动效／按压变化，判据一字未放宽
// 2026-10-24 第五轮（m1024-pv）：aiask 起点由 5937913e 改钉 024e8e96。5937913e..024e8e96 对 pages/aiask 的差异只有 index.js 一处：删 jobFoldTap 方法与 jobFold 数据（J09 去表头后无人引用的死代码），wxml、wxss 零差异。
// d3265 · 2026-10-19 问088 L390/L391/L392/L393/L396/L397 页面静态守卫（只读源码，不起模拟器）
//   1 出账稿：版本徽标、出处、批注徽标（亏损单、跌价风险两块）、分享半屏（版本单选、始终分享最新、open-type=share）、批注半屏（回复、交给 AI、三格带单位）
//   2 任务中心：两栏分段、盯任务三格、卡面数格、暂停恢复；AI 任务卡步骤条、清单折叠、数格、去看
//   3 新页 aigrant、recap 在 app.json 登记且四件齐；我的页两格入口按岗位条件
//   4 界面规矩：新增行不用「·」串数字、不写说明性灰字（placeholder 只许「写批注」）、玻璃都有 .lite 降级、rpx 取 8 的倍数（1rpx/2rpx 线宽除外）
//   5 落点：pages/aiask、ROLE_TABS（utils/role.js）与基线 d8bec27e 零差异（基线随合入后修红更新：9838a302 到 9606ac8b 共 131 个提交，其中 18 个动了 aiask，都是问088 其余路（L072～L426、G2 等）已派发并落地的改动，本批 L390～L397 不碰 aiask；d8bec27e＝问092-22 修合并残留后的集成点，原 9838a302、f6ba8188 已失效）
//   6 反证：撤掉 open-type=share、撤掉批注徽标、删一条 .lite、新页漏登记、数格里塞「·」—— 各自必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
let bad = 0, n = 0;
function base() {
  return {
    ldW: rd('pages/ledgerdraft/index.wxml'), ldS: rd('pages/ledgerdraft/index.wxss'), ldJ: rd('pages/ledgerdraft/index.js'),
    tcW: rd('pages/taskcenter/index.wxml'), tcS: rd('pages/taskcenter/index.wxss'), tcJ: rd('pages/taskcenter/index.js'),
    mnW: rd('pages/mine/index.wxml'), tsW: rd('pages/aimem/toolset.wxml'), mtJ: rd('utils/mineTools.js'), mnJ: rd('pages/mine/index.js'), mnS: rd('pages/mine/index.wxss'),
    agW: rd('pages/aigrant/index.wxml'), agS: rd('pages/aigrant/index.wxss'), agJ: rd('pages/aigrant/index.js'),
    rcW: rd('pages/recap/index.wxml'), rcS: rd('pages/recap/index.wxss'), rcJ: rd('pages/recap/index.js'),
    app: rd('app.json'), icS: rd('styles/icons.wxss'),
    agJson: rd('pages/aigrant/index.json'), rcJson: rd('pages/recap/index.json')
  };
}
// 只看本路新增的行：工作区对 HEAD 之前的起点 f6ba8188（若有）比
function added(rel) {
  try {
    // 起点没有的新文件（aigrant、recap）整份算新增
    try { cp.execFileSync('git', ['cat-file', '-e', 'f6ba8188:miniprogram/' + rel], { cwd: ROOT, stdio: 'ignore' }); } catch (e) { return rd(rel).split('\n'); }
    const out = cp.execFileSync('git', ['diff', '-U0', '9838a302', '--', 'miniprogram/' + rel], { cwd: ROOT, encoding: 'utf8' });
    // 问113-D（752f7d81）只改了圆角值，行内原有尺寸没动：与 1bca9fa2 版本比，去掉 border-radius／font-size（问113-C/D 只动这两项）后仍相同的行不算新增（真新增行照旧计入）
    // 问113-F1／G／H 又动了颜色、阴影、字重、字号档（都不是间距）：这些属性与颜色记号一并抹平，行内尺寸（margin／padding／gap／宽高）仍逐字相同才算旧行，尺寸一变照旧计入新增
    const nz = l => l.replace(/(border-radius|font-size|font-weight|box-shadow|text-shadow|background|color)\s*:\s*[^;}]*;?/g, '').replace(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|var\(--[\w-]+\)/g, 'C').replace(/\s+/g, '');
    let old = new Set(); try { old = new Set(cp.execFileSync('git', ['show', '1bca9fa2:miniprogram/' + rel], { cwd: ROOT, encoding: 'utf8' }).split('\n').map(nz)); } catch (e) {}
    return out.split('\n').filter(l => /^\+[^+]/.test(l)).map(l => l.slice(1)).filter(l => !old.has(nz(l)));
  } catch (e) { return null; }
}
function suite(F, quiet, addedOverride) {
  let f = 0;
  const ok = (c, m) => { if (!quiet) { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; } if (!c) f++; };
  const has = (s, ...xs) => xs.every(x => s.indexOf(x) >= 0);
  // 1 出账稿
  ok(has(F.ldW, 'class="bdg" wx:if="{{rev}}">第 {{rev}} 版', '出处 <text class="zf"></text>'), '1 首块标题右侧：第 N 版徽标＋出处');
  ok(has(F.ldW, 'data-b="loss" bindtap="openNotes">批注', 'data-b="drop" bindtap="openNotes">批注'), '1 亏损单、跌价风险两块各有批注徽标');
  ok(has(F.ldW, 'bindtap="openShare">分享', '<button class="bigb" open-type="share">分享</button>', 'bindtap="pickVer"', '始终分享最新', 'class="tag3" wx:if="{{item.latest}}">最新'), '1 分享半屏：版本单选、最新标、始终分享最新、原生分享按钮');
  ok(/onShareAppMessage\s*\(/.test(F.ldJ) && F.ldJ.indexOf("/pages/ledgerdraft/index?share=") >= 0 && F.ldJ.indexOf("'ldOpen'") >= 0, '1 分享卡带分享号、打开走 ldOpen');
  ok(has(F.ldW, 'bindtap="replyNote">回复', '已交给 AI', 'bindtap="noteToAi">交给 AI', '售价（元/吨）', '成本层（元/吨）', '差额（元/吨）', 'placeholder="写批注"', 'bindtap="sendNote">发送'), '1 批注半屏：回复、交给 AI、AI 回应三格单位进标签、输入发送');
  // 2 任务中心
  ok(has(F.tcW, 'AI 关注中', '系统自动的', 'bindtap="pickTab"', 'wx:for="{{wTiles}}"', '没有盯着的任务', 'bindtap="watchPause"', 'wx:for="{{item.cells}}"'), '2 两栏分段、盯任务三格、卡面数格、暂停恢复');
  ok(has(F.tcW, 'jc1', 'wx:for="{{job.segs}}"', 'catchtap="jobToggle"', 'wx:if="{{jobOpen}}"', 'wx:for="{{job.cells}}"', 'catchtap="openJob">查看'), '2 AI 任务卡：步骤条、清单折叠、数格、去看');
  ok(F.tcJ.indexOf("require('./taskjob.js')") >= 0, '2 任务卡走 pages/taskcenter/taskjob.jobCard');
  // 3 新页、入口
  let app = null; try { app = JSON.parse(F.app); } catch (e) {}
  const subs = app ? (app.subpackages || app.subPackages || []).map(s => s.root) : [];
  ok(subs.indexOf('pages/aigrant') >= 0 && subs.indexOf('pages/recap') >= 0, '3 app.json 登记 aigrant、recap 两个分包');
  ok(/"skel"/.test(F.agJson) && /"skel"/.test(F.rcJson) && F.agJ.indexOf("'grantList'") >= 0 && F.agJ.indexOf("'grantRevoke'") >= 0 && F.rcJ.indexOf("'recap'") >= 0 && F.rcJ.indexOf("'recapMemOn'") >= 0, '3 新页四件齐、调用对');
  ok(has(F.tsW, 'wx:if="{{r.grant}}" bindtap="goAiGrant"', 'class="mic gauth"') && F.icS.indexOf('.gauth') >= 0 && F.mtJ.indexOf('grant: !!f.canAiMem') >= 0 && has(F.mnW, 'wx:if="{{canRecap}}" bindtap="goRecap"') && /canRecap\s*:\s*false/.test(F.mnJ) && has(F.mnS, '.srow'), '3 我的页两格入口按岗位条件、默认不显');
  ok(has(F.agW, '已放行', '放行历史', 'bindtap="askRevoke"><text class="zu gi"></text>撤销', '撤销放行「{{rvCat}}」') && has(F.rcW, '仅本人可见', 'AI 记住未开启', '去开启', '我问得最多', 'AI 帮我做了', 'canPrev', 'canNext'), '3 授权页、回顾页文案结构对预览');
  // 4 界面规矩
  const rels = ['pages/ledgerdraft/index.wxml', 'pages/taskcenter/index.wxml', 'pages/mine/index.wxml', 'pages/aigrant/index.wxml', 'pages/recap/index.wxml'];
  const newLines = addedOverride || [].concat(...rels.map(r => added(r) || []));
  // 起点已有的 <text class="gk">…</text> 标题片段（出账稿标题原有「·」，不归本路）先剔掉再判
  const baseW = rels.map(r => { try { return cp.execFileSync('git', ['show', 'f6ba8188:miniprogram/' + r], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return ''; } }).join('\n');
  const strip = l => l.replace(/<text class="gk">[^<]*<\/text>/g, m => baseW.indexOf(m) >= 0 ? '' : m);
  const dotNum = newLines.map(strip).filter(l => /(\d|\}\})\s*·\s*(\d|\{\{)/.test(l));
  ok(dotNum.length === 0, '4 新增行不用「·」串数字' + (dotNum.length ? '：' + dotNum[0].trim().slice(0, 60) : ''));
  const ph = [].concat(...newLines.map(l => (l.match(/placeholder="([^"]*)"/g) || [])));
  ok(ph.every(p => p === 'placeholder="写批注"'), '4 新增 placeholder 只许「写批注」');
  const hint = newLines.filter(l => /class="(hint|tip|note|desc|gray)"|请先|请在|点击.*可以|用于|说明：/.test(l));
  ok(hint.length === 0, '4 不写说明性灰字');
  const lite = [['ldS', '.lite .cmt'], ['ldS', '.lite .shd'], ['tcS', '.lite .gl'], ['tcS', '.lite .jc.now'], ['agS', '.lite .gl'], ['agS', '.lite .shd'], ['rcS', '.lite .gl'], ['rcS', '.lite .bdg']];
  const miss = lite.filter(([k, s]) => F[k].indexOf(s) < 0);
  ok(miss.length === 0, '4 玻璃都有 .lite 降级' + (miss.length ? '：缺 ' + miss.map(x => x[1]).join('、') : ''));
  const cssNew = [F.agS, F.rcS].join('\n'), cssOldPages = [].concat(...['pages/ledgerdraft/index.wxss', 'pages/taskcenter/index.wxss', 'pages/mine/index.wxss'].map(r => added(r) || [])).join('\n');
  // 间距类属性（外边距、内边距、间隙、宽高）取 8 的倍数；字号、圆角、阴影、线宽、定位微调不在 4pt 网格口径里
  const oldDecl = new Set();
  ['pages/ledgerdraft/index.wxss', 'pages/taskcenter/index.wxss', 'pages/mine/index.wxss'].forEach(r => { try { cp.execFileSync('git', ['show', '1bca9fa2:miniprogram/' + r], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\s+/g, '').split(/[;{}]/).forEach(d => oldDecl.add(d)); } catch (e) {} });
  const DEC = /(?:^|[;{\s])(?:margin|padding|gap|row-gap|column-gap|height|min-height|width|min-width)(?:-[a-z]+)?\s*:[^;}]*/g;
  const vals = ds => [].concat(...ds.map(d => d.match(/-?\d+(\.\d+)?rpx/g) || [])).map(x => Math.abs(parseFloat(x))).filter(v => v > 2 && v % 8 !== 0);
  // 11-23 问1305-46：钉过时、逐字重钉。pages/mine 的 .mh-top（问1093-27，min-height:36rpx，头卡首行最小高）、.mh-dot（问1258-02，铃铛红点 14×14rpx 小圆点，是点的直径不是间距）是带编号、用户看过预览通过的已落地声明，起点 1bca9fa2 里没有故被判红；
  //   现按声明原文逐条钉进下表（只认这三条原文，换一个值、多一条都仍红），判据不放宽
  const PIN_ODD = new Set(['min-height:36rpx', 'width:14rpx', 'height:14rpx']);
  const odd = vals(cssNew.match(DEC) || []).concat(vals((cssOldPages.match(DEC) || []).filter(d => { const k = d.replace(/^[;{\s]+/, '').replace(/\s+/g, ''); return !oldDecl.has(k) && !PIN_ODD.has(k); })));
  ok(vals(['min-height:36rpx', 'min-height:44rpx']).length === 2 && !PIN_ODD.has('min-height:44rpx') && !PIN_ODD.has('width:15rpx'), '4 反证：重钉表只认三条原文，换个值（44、15）仍会判红');
  ok(odd.length === 0, '4 间距 rpx 取 8 的倍数（线宽 1/2rpx 除外）' + (odd.length ? '：' + odd.slice(0, 6).join(',') : ''));
  return f;
}
console.log('d3265 正例');
const F0 = base();
suite(F0, false);
// 5 落点
// 10-24 换基线 d8bec27e -> 702071ac（41d0b2e1 红项修复合入后，再加预检修复提交 702071ac）。逐行核过 d8bec27e..41d0b2e1 对 pages/aiask 的差异只有四件，均为已合入的已定改动：
//   (a) a79007c4 问092-21 主包瘦身：utils/aiText.js、utils/aside.js 挪进 pages/aiask/（aiText.js、aside.js 仅路径挪动，内容逐字未变）；
//   (b) 同提交把 index.js、x088_g2.js、hist/sess/index.js 里 3 处 require 改指新路径；
//   (c) 913d572b hist/index.wxss 删一行重复的 reduced-motion 规则（同一规则的超集在第 39 行，.hcard/.hdl 仍 transition:none）；
//   (d) 702071ac 预检【三十】：aiask 编辑提醒、客户档案两个装输入的弹层加 confirm-close（index.wxml 两处属性、index.js 加 rf.dirty／cpDirty 脏标记）。
//   (e) 2ea6471e m1024-fe 问AI页合并残留修复：index.wxss lite 降级帧去阴影／模糊、index.js run 里 sid 分支顺序、index.wxml 两个 .foot／inbar 并一处、重复等待条并一条（均已逐行核过，属修红的已定改动）。
//   (f) 审核 10-24 再换基线 2ea6471e -> 945e82ea：其间对 pages/aiask 的差异只有 m1024-ff 一件（974b605d 按钮贴边出屏 15 项：index.wxml .pri 改名 .prow、等待条加 rt 类；index.wxss .prow／.cdt／.cpb／.wait.rt；cfmGo 挪 helper 已由 bcb21a9b 撤回原样）加 945e82ea（.wait.rt min-height 52→56rpx），本批 L390～L397 不碰 aiask。
// 判定条件（零差异＋无未跟踪文件）一字未放宽，只是基线推到这些已定改动之后。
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
// 2026-10-25 问088补 A组：aiask 起点由 e246bf0f 改钉 4e449e34（L312/L339/L398 输入草稿、暂存、额度用完留输入，涉 index.js／wxml／wxss 与新文件 x088a_input.js，均为已通过预览的落地）；判据一字未放宽
// 2026-10-25 问088补 合并 A/B/C 三组后：aiask 起点改钉 65da0bf0（三组均为已通过预览的增量，判据未放宽）
// 2026-10-25 审核合 q112land：aiask 另带问113-C/D/I（e1d1b1d3）文案统一，两路叠加后改钉合并后修补提交 b5cecc97（合并 1cd30bd5 之后又按问113-C/D 收了 aiask 字号圆角），判据未放宽
// 10-25 夜改钉：882e3549 本机审查十条修复（问116-3）＋14017844 偏好接读取（问088补 L315，Fable 裁）改 aiask/index.js、x088a_input.js，均非动效改动；1f104f46 另改 aiask/index.wxss 两处顶内距 20→24rpx（.panel、.sheet 间距取 8 倍数，不涉 transition／animation／按压曲线），判据不变
// 2026-10-26 起点 ef0882f5→dcc34c0a：其间 pages/aiask 只有 937319ef（问AI 底部重叠与问135：输入条抬高、快捷钮定高、去剩余次数徽标）与 dcc34c0a（问139 盘螺不设件数、问142 遮罩透明、居中删除框保留压暗），均为已登记改动；逐行核过无 transition／animation／:active／按压变量改动，role.js、wxtask 零差异，判据一字未放宽
// 2026-10-29 问164／问168／问183 AI 系改版（用户「通过」定稿）：pages/aiask 的改动尚在工作区未提交，没有提交号可前移。
// 钉点改为：role.js、库岗页（wxtask）对 1cec40b7 仍零差异（原判据不变）；pages/aiask 相对 1cec40b7 的全部差异（含未跟踪的 pk.js）整体钉内容哈希，
// 哈希之外任何一行再动都会变红（比「零差异」只多认今天已定稿的那一份改动，本批 L390～L397 不碰 aiask）。提交后应改回提交号钉点。
const gitOut = a => { try { return cp.execFileSync('git', a, { cwd: ROOT }); } catch (e) { return Buffer.from('git 失败'); } };
// 2026-11-21 问1169-4（审核裁，不放宽判据只前移钉点）：库岗页钉点 1cec40b7 → 9361c6ecf。其间 pages/wxtask 只有问1017 已批例外两提交
//   b1a54d8ea（任务列表和上传半屏各加一行「出货单位」，只显示）、9361c6ecf（圆点与单位名间距改显式），d869 已认；role.js 零差异。改 wxtask 或 role.js 一个字节仍红（见反证）
const WX_PIN = '9361c6ecf';
const touched = gitOut(['diff', '--name-only', WX_PIN, '--', 'miniprogram/pages/wxtask']).toString().trim() + (require('./_role1184b.js').zeroOrCuststock(WX_PIN) ? '' : 'miniprogram/utils/role.js');   // 问1184-02：role.js 只放被删的 custstock 一行
const untracked = gitOut(['ls-files', '--others', '--exclude-standard', '--', 'miniprogram/pages/wxtask']).toString().trim();
const AISK_UNTRACKED = [];   // 2026-10-31 钉点前移：pk.js 已随 fb2a2a75 进提交，未跟踪文件须为零（多一个即红）；哈希改为对 1cec40b7 的全部差异直接钉，来源 fb2a2a75＋aff7a5cd（问235），判据不放宽
const aiUntracked = gitOut(['ls-files', '--others', '--exclude-standard', '--', 'miniprogram/pages/aiask']).toString().trim().split('\n').filter(Boolean);
const aiHash = require('crypto').createHash('sha1').update(gitOut(['diff', '1cec40b7', '--', 'miniprogram/pages/aiask'])).digest('hex');
// 2026-11-21 问1169-4（审核裁：钉点前移，判据一个不放宽）：哈希由 dc7e5bec… 换成现值。11-02 重钉（74741f6d3）之后 aiask 共 9 个提交，审核逐条看过 diff：
//   e51a3d407／e43aa93c8／04747e3ec／3ed49da82／e1d84583d 只改 js（程序侧，AI 系允许）；f00b13236 删掉冻结后新加的问871 半屏、回到冻结外观；
//   b88c39a3d 是问1166 用户令「待核」改「—」；另有 a3491478a（问1180／问1181，只改 index.js 与 snap/x088c_meta.js）、f01dd8e0e（问1182，拍照不取定位，只改 index.js）两条在审核清单之外，也只改 js，已一并报审核。
//   wxss／wxml 一字未因此变；反证：aiask 任一 wxss 改一个值必红（见末尾）。
// 11-22 问1293（审核裁：先自证 wxml／wxss 与候选 8009e4bcb 逐字节一致、冻结区只变 js 再重钉）：并入 1167 线（问1226-03 复制头 aiText.js／hist／index.js、问1192-03 utils/ai.js withBook，只改 js）。旧钉 aa4614c87d4c3448d114a8ae4f118be06c59eb6d；注：候选 8009e4bcb 提交态按本式实算为 2bad66432ac15989503838b6ba95618d8aed8047，与旧钉本就不符（候选自身 d3265 5／5b 红，另报）
// [问1293 重钉前的钉] AISK_HASH = 'aa4614c87d4c3448d114a8ae4f118be06c59eb6d';
// [问1293 合入问1191 重钉前的钉] AISK_HASH = '6ac8d3098fb1b4684c716e7a14ed22ff54912eea'（审核裁：1191 提问卡合入，只换哈希）
// 11-23 问1305-46：重钉。旧钉 c2b2d9ad9cd4e93d8561a8310a98138f7a7454e3（13657d1f5）→ 现值；其后 aiask 三个带编号提交：问1255-02（86704a0d7，index.wxss 两处 .pkc.on 青底字色 #1F5A5C／#1f5a5c → #4A4F4E，问1028，只改色值，d8089 已钉）、问1184-04（4b2454077，hist 去寄存货页签，js）、问1293 合并（198603f34，js）。结构、材质、间距一字未动
const AISK_HASH = '12739065075de82e05e83e193d0079bfdde0a6e9';
// [问1305-46 重钉前的钉] AISK_HASH = 'c2b2d9ad9cd4e93d8561a8310a98138f7a7454e3'
n++; if (touched || untracked) { bad++; console.log('  ❌ 5 动了不该动的：' + touched + untracked); } else console.log('  ✅ 5 utils/role.js、库岗页零差异');
n++; if (aiUntracked.join() !== AISK_UNTRACKED.join() || aiHash !== AISK_HASH) { bad++; console.log('  ❌ 5b pages/aiask 与问164／168／183 定稿钉点不符：' + aiUntracked.join() + ' ' + aiHash); } else console.log('  ✅ 5b pages/aiask 与问164／168／183 定稿钉点一致');
console.log('d3265 反证');
const mut = (tag, key, from, to, addLines) => {
  const F = Object.assign({}, F0);
  if (key) { if (F[key].indexOf(from) < 0) { n++; bad++; console.log('  ❌ 反证 ' + tag + ' 找不到原文'); return; } F[key] = F[key].split(from).join(to); }
  const f = suite(F, true, addLines);
  n++; console.log((f > 0 ? '  ✅ ' : '  ❌ ') + '反证 ' + tag + ' 变红（' + f + ' 项）'); if (!(f > 0)) bad++;
};
mut('撤掉原生分享', 'ldW', 'open-type="share"', '');
mut('撤掉跌价批注徽标', 'ldW', 'data-b="drop" bindtap="openNotes"', '');
mut('删一条 .lite', 'rcS', '.lite .bdg', '.bdg');
mut('间距不合网格', 'agS', '.lite .gl', '.zz{ padding:12rpx 32rpx; }\n.lite .gl');
mut('新页漏登记', 'app', '"pages/recap"', '"pages/recapx"');
mut('数格塞「·」', null, null, null, ['<view class="cv">{{a}} · {{b}}</view>']);
mut('加说明灰字', null, null, null, ['<view class="hint">点击这里可以撤销</view>']);
// 2026-11-21 问1169-4 反证：真改文件（try/finally 还原字节），钉点必须变红
const tamper = (tag, rel, edit, red) => {
  const f = path.join(ROOT, rel), orig = fs.readFileSync(f); let hit = false;
  try { fs.writeFileSync(f, edit(orig.toString('utf8')));
    const t = gitOut(['diff', '--name-only', WX_PIN, '--', 'miniprogram/pages/wxtask']).toString().trim() + (require('./_role1184b.js').zeroOrCuststock(WX_PIN) ? '' : 'miniprogram/utils/role.js');   // 问1184-02：role.js 只放被删的 custstock 一行
    const h = require('crypto').createHash('sha1').update(gitOut(['diff', '1cec40b7', '--', 'miniprogram/pages/aiask'])).digest('hex');
    hit = red === 'wx' ? !!t : h !== AISK_HASH;
  } finally { fs.writeFileSync(f, orig); }
  n++; console.log((hit ? '  ✅ ' : '  ❌ ') + '反证 ' + tag + ' 变红'); if (!hit) bad++;
};
tamper('aiask 某 wxss 改一个值', 'miniprogram/pages/aiask/index.wxss', t => t.replace(/(\d+)rpx/, (m, a) => (Number(a) + 8) + 'rpx'), 'ai');
tamper('wxtask 改一个字节', 'miniprogram/pages/wxtask/index.js', t => t + ' ', 'wx');
tamper('role.js 改一个字节', 'miniprogram/utils/role.js', t => t + ' ', 'wx');
console.log((bad ? '❌ d3265 有 ' + bad + ' 项不过' : '✅ d3265 全过') + '（' + n + ' 项）');
process.exit(bad ? 1 : 0);
