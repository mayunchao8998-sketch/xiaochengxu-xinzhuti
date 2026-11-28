// 2026-10-29 问108-P4 补齐（问155-02）：看板 wxml 基线 f73ae50d → 55538a5d（只动 kmask 半屏 kx* 块，首屏零差异，见 d3842／d3855），只换基线，判定不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// d900 · 看板首页动效 K1/K2/K3/K5/K6/K7/K8（10-04 设计通过；K4 不做）静态演练
// 查：首屏 wxml 与 D14 快照逐字一致且相对 ab20de66 零改（10-06 由 117d150 换基线）；各 K 选择器与 .lite 降级、reduce-motion 在；无黄；循环卡片不开 backdrop-filter；
// 与已有动画不叠同位置第二个循环（hero/hbig/kmfill 等原本无 animation）。末尾对断言做变异，每个都必须红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

function checks(wxml, wxss, snap) {
  const out = [];
  const t = (c, m) => out.push([!!c, m]);
  const cut = wxml.indexOf('<!-- 走查 G9：取数失败时');
  t(cut > 0 && wxml.slice(0, cut) === snap, '首屏 wxml 与 D14 快照逐字一致');
  const i = wxss.indexOf('看板动效 K1·K2·K3');
  t(i > 0, '动效段存在');
  const e = wxss.indexOf('/* ===== BOARD4 begin');
  const b = i > 0 ? wxss.slice(i, e) : '';
  const has = (re, m) => t(re.test(b), m);
  has(/\.hbig::after[^}]*animation:k1s/, 'K1 .hbig::after 扫光');
  has(/@keyframes k1s/, 'K1 keyframes');
  has(/\.hero::before\{animation:k2b[^;}]*14s 3 both/, 'K2 .hero::before 入场后 14s、3 遍');
  has(/@keyframes k2b/, 'K2 keyframes');
  // 2026-10-11 用户令：看板涨跌百分比胶囊全角色删除，样式随删
  t(!/hbadge|harw/.test(wxss), 'wxss 里已无 hbadge／harw（胶囊已删，K3 随删）');
  has(/\.kpiwrap \.kmfill,\.fund \.fbfill\{animation:k5f/, 'K5 两条进度条充填');
  has(/\.fbfill::after\{animation:k5g/, 'K5 光点');
  has(/\.dp \.dp-chg\{animation:k6c/, 'K6 涨跌小标弹入');
  has(/\.grid \.gi:active \.gicon\{[^}]*scale\(\.92\)/, 'K7 图标按下 .92');
  has(/\.grid \.gi:active \.gt\{[^}]*scale\(\.96\)/, 'K7 文字 .96');
  has(/\.gicon-wrap::after/, 'K7 按点白光');
  has(/\.lanewrap \.truck\.in::after\{[^}]*clip-path/, 'K8 光锥');
  has(/\.truck\.out::after/, 'x') ; out[out.length - 1] = [!/\.truck\.out::after/.test(b), 'K8 出库车不加'];
  has(/\.dp \.dp-row\.hit::after\{[^}]*animation:k6h/, 'K6 行扫光');
  has(/\.sjhero\.lite~\.dp \.dp-chg,\.sjhero\.lite~\.dp \.dp-row\.hit::after\{animation:none/, 'K6 行扫光 .lite 降级');
  // .lite 降级
  for (const [re, m] of [[/\.sjhero\.lite~\.hero \.hbig::after[^{]*\{animation:none/, 'K1'], [/\.sjhero\.lite~\.hero::before[^{]*\{display:none/, 'K2'],
    [/\.sjhero\.lite~\.kpiwrap \.kmfill[^{]*\{animation:none/, 'K5 利润条'],
    [/\.sjhero\.lite~\.fund \.fbfill[^{]*\{animation:none/, 'K5 额度条'], [/\.sjhero\.lite~\.dp \.dp-chg,[^{]*\{animation:none/, 'K6'],
    [/\.sjhero\.lite~\.grid \.gi:active \.gicon,[^{]*\{transform:none/, 'K7'], [/\.sjhero\.lite~\.lanewrap \.truck\.in::after[^{]*\{display:none/, 'K8']])
    has(re, m + ' .lite 降级');
  has(/@media \(prefers-reduced-motion:reduce\)\{[^@]*animation:none!important/s, 'reduce-motion 全停');
  // 无黄：块内所有 rgb/rgba/hex，不许偏黄（r、g 都明显高于 b）
  const cols = [];
  for (const m of b.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)) cols.push([+m[1], +m[2], +m[3]]);
  for (const m of b.matchAll(/#([0-9a-fA-F]{6})\b/g)) cols.push([0, 2, 4].map(k => parseInt(m[1].slice(k, k + 2), 16)));
  for (const m of b.matchAll(/#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])(?:[0-9a-fA-F])?\b/g)) cols.push([m[1], m[2], m[3]].map(x => parseInt(x + x, 16)));
  t(cols.length > 0 && cols.every(([r, g, bl]) => !(r - bl > 25 && g - bl > 25)), '动效段颜色无黄（' + cols.length + ' 个色值）');
  t(!/backdrop-filter/.test(b), '动效段不开 backdrop-filter');
  // 与已有循环不叠：原有规则里 .hero/.hbig/.hbadge/.kmfill/.fbfill/.dp-chg 本来没有 animation（hero 的 rise 是一次性）
  const before = i > 0 ? wxss.slice(0, i) + wxss.slice(e) : wxss;
  t(!/\.(hbadge|kmfill|fbfill|dp-chg)\s*\{[^}]*animation/.test(before), '原规则里这几个选择器本无动画，不叠第二个');
  t(/\.hero,\.cap,\.house,\.impbar,\.add-item\{animation:rise/.test(wxss) && /\.truck\.in\{ top:12rpx; animation:tin 5s/.test(wxss) && /@keyframes gsheen/.test(wxss), '原有 rise/tin/gsheen 在、未被改');
  return out;
}

const wxml = rd('miniprogram/pages/stock/index.wxml'), wxss = rd('miniprogram/pages/stock/index.wxss'), snap = rd('lab/_快照/stock-首屏-D14.wxml');
console.log('d900 看板动效 K 静态检查');
for (const [c, m] of checks(wxml, wxss, snap)) ok(c, m);
// 2026-10-06 wfa 只换基线（判定条件不变）：117d150（加 hit 那一笔之前）→ ab20de66（已含 hit 绑定）「看板首屏四幕＋外轮廓 v2 光带」。依据用户原话「首页这两个轮播图已经明确不要，为什么还在？
//   还有原来定的乔家大院和平遥，还有外轮廓的灯，怎么都没有」，审核派 wfa 改 pages/stock；ab20de66 是 fbf98515（K6 加 hit）之后唯一改 pages/stock 的提交。
//   原断言「相对 117d150 只多 hit 一行」改为「相对 ab20de66 零改动」＋下一行仍单独核 hit 绑定在、条件=item.chg。
// 2026-10-10 K 路只换基线（判定条件不变）：ab20de66 → 67797454（K-4：「用价对账」折叠区 diagps 文字节点一处 `{{item.left}} 吨 × …` → `{{item.line}}`，非首屏、不加节点；其余零差异）
// 2026-10-11 真机反馈：只换基线 67797454 → b274fe9d（pages/stock/index.wxml 乔家、平遥三处图 src 由 .webp 改 .png 并去 webp 属性，真机不渲染本地 webp；结构、wxss、js 零差异）
// 2026-10-11 用户令：只换基线 b274fe9d → e77c7454（用户 10-11 令删看板涨跌胶囊（wxml 3 行＋wxss 死样式），pages/stock 其余零差异）；判定回到「相对基线零改动」
// 2026-10-17 审核：看板基线再换到 e1f22abc（同 d869）。e77c7454/b6130434 之后改 pages/stock 的都是已定或用户令：c4d42546 贸易分公司业务经理库存入口、56fc9646 用户令删车流块、60f4c53a R14 离页暂停动画、748b8901 K1/K2 用户令、aab144ed B 组库存、eac6b153 加载提速、bf76075c d186、e1f22abc d720 死样式；判定仍是相对基线零改动
// 2026-10-25 问108-41：看板基线 4b12ea39 → 983ee781（stock 页 :310／:311 条件改 fund.rc、js 加 _fundSee；首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异），只换基线，判定不变
// 2026-10-24 问093-6 用户令：看板基线 e1f22abc → 4b12ea39（同 d869；中间 问099 specsShow 与本次用价对账展开区，只换基线，判定不变）
// 2026-10-25 问108-13/14/15 Fable 裁定（依据 docs/设计/问108-领导板块经营视角审视-20261025 §2.3）：只换基线 efe113a1 → 8651d34b。pages/stock 改动：index.wxml 三处条件（fbcard 条件整句改为 fbReady && fundSee、进货价格格与趋势块撤 !bossOnly）＋KPI 利润卡副标一行改数格；index.js 加 fundSee 初值与 qBoot 后 setData；index.wxss 加 .kbgrid／.kbcell／.kbcl／.kbcn 四条。hero、grid 结构、其他格零差异，判定条件不变。
// 2026-10-25 问108-16／问108-18（用户看过预览说开工）：pages/stock 基线 8651d34b → ba324e88，只换基线、判定条件不变。差异只有规格结存点开五格（srow 外包 sblk、箭头、.sxg 五格、.stg 小签、.ust 未结算四格＋原胶囊条件加 !pendStat）、资金卡展开区按规格行块迁走（.gb 删）、js 加 specOpen／pendStat／toggleSpec 与 specsShow 挂 rc、wxss 增删对应样式；看板首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异。
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
// 2026-10-31 问335（用户通过）：看板利润块重做，钉点 15562093 → ea4a5693；只换基线，判据不变
// 2026-11-16 问1104-15：看板 wxml 零改动基线 82fe878a → 共用钉点 _stock_pin.BASE（来源提交 767be72aa 问1093-12 等 82fe878a 之后的已登记提交，REG 逐个有编号、d7580 守着；salesInv 两对行此后已在基线里），只换基线，判据不变（须零改动、有 salesInv 入口、无 hbadge）
// 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
// 问1166-05（审核裁定 A，照 d869）：只重钉本项基线 _stock_pin.BASE（b7a60d4f2）→ b88c39a3d（问1166 对 pages/stock/index.wxml 仅改三处文字：首屏 kpi 标签「待核（吨）」→「缺进价或售价（吨）」、未结算角标「待核 N」→「缺进价 N」、出超入数格标签 ‰→占比；对 b7a60d4f2 为 4 增 3 减，wxss 零差异）；判据不变、旧值留此注释
const Q1166_BASE = '4441cd9df';   // 问1305-161 重钉（照问1050／问1169／_stock_pin 惯例只换基线、判据不改）：b88c39a3d → 4441cd9df（问1189-04、问1253、问1257 三处均已在 _stock_pin REG 登记，stock/index.wxml 此后零改动）；旧值 b88c39a3d
//   // 旧：require('./_stock_pin.js').BASE ＝ b7a60d4f2
const dl = cp.execSync('git diff ' + Q1166_BASE + ' -U0 -- miniprogram/pages/stock/index.wxml', { cwd: ROOT }).toString().split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
// 2026-10-16 红清零：c4d42546（10-15 用户令：业务经理库存入口只给贸易分公司，salesInv）合法改了 stock/index.wxml 两处；只放这四行原文（两对），其余任何增删仍判红
const SALESINV_WXML = [
  '-  <view class="grid" wx:if="{{!isSalesV}}">',
  '+  <view class="grid" wx:if="{{!isSalesV || salesInv}}"><!-- 2026-10-15 用户令：业务经理的库存入口只给贸易分公司的业务经理；格子里其余（进货价、经营周报）业务经理仍不看 -->',
  '-    <view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV}}" bindtap="togglePrice">',
  '+    <view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV && !isSalesV}}" bindtap="togglePrice">'];
const dl2 = dl.filter(l => SALESINV_WXML.indexOf(l) < 0);
const dlUsed = dl.length - dl2.length;
ok(dl2.length === 0 && dlUsed === 0 && wxml.indexOf('wx:if="{{!isSalesV || salesInv}}"') >= 0 && !/hbadge/.test(wxml), 'stock/index.wxml 相对 82fe878a 零改动（c4d42546 的 salesInv 入口仍在），且现文件无 hbadge（用户 10-11 令：涨跌百分比胶囊已删）');
ok(/<view class="dp-row \{\{item\.chg \? 'hit' : ''\}\}" wx:for="\{\{dp\.rows\}\}"/.test(wxml) && /<text class="dp-chg \{\{item\.up \? 'up' : 'dn'\}\}" wx:if="\{\{item\.chg\}\}">/.test(wxml), 'hit 与涨跌小标用同一字段 item.chg');

console.log('变异（每个必须红）');
const ins = t => wxss.replace('/* ===== BOARD4 begin', t + '\n/* ===== BOARD4 begin');
const muts = [
  ['wxml 首屏多一个空格', () => [wxml.replace('class="hero"', 'class="hero" '), wxss, snap]],
  ['删 K1', () => [wxml, wxss.replace('{animation:k1s', '{animation:zz'), snap]],
  ['删 K2 的 14s', () => [wxml, wxss.replace('ease-in-out 14s 3 both', 'ease-in-out 3 both'), snap]],
  ['删 K5 .lite', () => [wxml, wxss.split('.sjhero.lite~.fund .fbfill').join('.zz'), snap]],
  ['K8 加到出库车', () => [wxml, ins('.truck.out::after{}'), snap]],
  ['混入黄色', () => [wxml, wxss + '\n/* 看板动效 K1·K2·K3 */', snap].map((x, j) => j === 1 ? wxss.replace('transparent,rgba(255,255,255,.75),transparent', 'transparent,rgba(255,220,100,.75),transparent') : x)],   // 问093-6：锚定到 .hbig 那一处（展开区 .rc 里也有同一色串，不能让变异落到被判范围之外）
  ['开 backdrop-filter', () => [wxml, ins('.hbig::after{backdrop-filter:blur(4px)}'), snap]],
  ['删 K6 行扫光', () => [wxml, wxss.replace('animation:k6h 520ms', 'animation:zz 520ms'), snap]],
  ['首屏 wxml 被改(hero 加类)', () => [wxml.replace('<view class="hero">', '<view class="hero x">'), wxss, snap]],
  ['删 reduce-motion', () => [wxml, wxss.replace('prefers-reduced-motion:reduce', 'prefers-x'), snap]],
];
for (const [n, f] of muts) { const r = checks(...f()); ok(r.some(x => !x[0]), '变异红：' + n); }
console.log('\n' + (bad ? '❌ d900 有 ' + bad + ' 处失败' : '✅ d900 全过'));
process.exit(bad ? 1 : 0);
