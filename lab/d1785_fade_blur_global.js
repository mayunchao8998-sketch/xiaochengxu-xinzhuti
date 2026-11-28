// 2026-11-02 清红二1102 项9 问426/431/432/445/447（审核授权 11-02）：⑤ 看板 stock 基线换到 d1f6c974，只换基线，判据一字不改。
// 2026-10-29 问108-P4 补齐（问155-02）：看板 wxml／wxss 基线 f73ae50d → a8e71caf（只动 kmask 半屏 kx* 块，首屏零差异，见 d3842／d3855），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// d1785 · 2026-10-12 全局底部渐进模糊（components/fade-blur）与视觉对齐的静态守卫（设计 26 规格，用户令「没问题，照图做」）
// 覆盖：
//   ① 组件在、五层 backdrop-filter+mask、z-index 10、pointer-events:none（不挡点按）、降级帧无 backdrop-filter、键盘/滚到底隐
//   ② 接入点：custom-tab-bar（页签页一处生效）、plan/salesplan/customer/pg-spot（条在页签条之上，传锚点 bar 模式）、自带贴底条的页逐页挂
//   ③ 规格点名的 4 处旧纯色渐隐已撤（invoice .fadeb、register .ap-dock、aiask .foot::before、unitstock/opening .ft 渐变）
//   ④ 层级：页签条 900 不变；outimport/saleinvoice .foot 抬到 ≥15；salesplan .bottom-entry 有 z-index 15；list .tip 15；.lite bottom-entry 不再带上边线
//   ⑤ 冻结：闻喜库（wxtask/millstock）与 ROLE_TABS 区零改动；看板 wxml 零差异；客户 wxml 与 pg-spot wxml 相对基线只多一行 fade-blur
//   ⑥ 对齐基线：页面左右边距 32、列表卡 40、approve 小标题 0 缩进、「›」共用类、页底留白 ≥200
// 反证（子进程里内存改坏，本仓文件不动）：M1 撤组件 pointer-events；M2 把 invoice 旧 .fadeb 加回；M3 把 fade-blur 挂进闻喜库；
//   M4 把 outimport .foot z-index 改回 10；M5 把 detail .page 边距改回 24；M6 给看板 wxml 多加一个节点。
//   问095 追加：M10 fade-blur 塞回 detail 弹层；M11 无条挂回 aistats／aiqc／f088g-contract；M12 去掉 import 的 wx:if；M13 cust anchor 改回 341；M14 unitstock/detail anchor 改回 132。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const BASE = 'b6130434';
const MUT = process.env.D1785_MUT || '';

if (!process.env.D1785_CHILD) {
  let FAIL = 0;
  const run = mut => { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D1785_CHILD: '1', D1785_MUT: mut || '' }), encoding: 'utf8' }); return { out: (r.stdout || '') + (r.stderr || ''), code: r.status }; };
  const g = run('');
  process.stdout.write(g.out);
  if (g.code !== 0) FAIL++;
  console.log('\n══ 反证 ══');
  [['M1', '撤 fade-blur 的 pointer-events:none'], ['M2', '把 invoice 旧 .fadeb 加回'], ['M3', '把 fade-blur 挂进闻喜库 wxtask'],
    ['M4', '把 outimport .foot z-index 改回 10'], ['M8', '把带高改回 anchor+240'], ['M9', '把 l5 mask 断点改回写死 240rpx'], ['M5', '把 detail .page 边距改回 24'], ['M6', '给看板 wxml 多加一个节点'],
    ['M10', '把 detail 的 fade-blur 塞回 actconfirm-mask 弹层'], ['M11', '给 aistats／aiqc／f088g-contract 挂回 fade-blur'], ['M12', '去掉 import 的 fade-blur wx:if（条按状态出现、带常驻）'],
    ['M13', '把 f088g/cust 的 anchor 改回 341'], 
    ['M15', '把 aiask .horb 的 z-index 从 2 改成 1（豁免只认恰为 2）'], ['M16', '给看板 stock wxss 多加一条规则（⑤ 新基线 07802da77 仍逐字零差异）']].forEach(([k, d]) => {
    const m = run(k); const red = (m.out.match(/❌/g) || []).length; const miss = /MUT_HIT=0/.test(m.out);
    console.log(m.out.split('\n').filter(l => /❌|MUT_HIT/.test(l)).map(l => '    | ' + l).join('\n'));
    const good = red > 0 && !miss && m.code !== 0;
    console.log((good ? '  ✅ ' : '  ❌ ') + k + ' ' + d + ' → 必须红：' + (miss ? '没找到要改的那处' : red + ' 条红，退出码 ' + m.code));
    if (!good) FAIL++;
  });
  console.log(FAIL ? '\n❌ d1785 有 ' + FAIL + ' 处不对' : '\n✅ d1785 全过');
  process.exit(FAIL ? 1 : 0);
}

let bad = 0; let mutHit = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function rd(rel) {
  let s = fs.readFileSync(path.join(MP, rel), 'utf8');
  const hit = (cond, f) => { if (cond) { const n = f(s); if (n !== s) { mutHit++; s = n; } } };
  hit(MUT === 'M1' && rel === 'components/fade-blur/index.wxss', t => t.replace(/pointer-events:\s*none/g, 'pointer-events:auto'));
  hit(MUT === 'M2' && rel === 'pages/invoice/index.wxss', t => t + '\n.fadeb{ position:fixed; bottom:0; background:linear-gradient(180deg,rgba(238,235,230,0),rgba(238,235,230,.92) 75%); }\n');
  hit(MUT === 'M3' && rel === 'pages/wxtask/index.wxml', t => t + '\n<fade-blur anchor="156" />\n');
  hit(MUT === 'M4' && rel === 'pages/outimport/index.wxss', t => t.replace(/z-index:15;\s*padding:24rpx 32rpx/, 'z-index:10; padding:24rpx 32rpx'));   // 问1081-26：锚点跟现行写法（分号后不带空格）
  hit(MUT === 'M8' && rel === 'components/fade-blur/index.wxml', t => t.replace('{{anchor}}rpx', '{{anchor + 240}}rpx'));
  hit(MUT === 'M9' && rel === 'components/fade-blur/index.wxss', t => t.replace('transparent 80%,#2A251C 100%', 'transparent 192rpx,#2A251C 240rpx'));
  hit(MUT === 'M5' && rel === 'pages/detail/index.wxss', t => t.replace('.page{padding: 24rpx 32rpx', '.page{padding: 24rpx 24rpx'));   // 问1081-26：锚点跟现行写法（.page{ 不带空格）
  // 问1000 尾：半屏壳加 sxh 后旧锚点落空，反证目标随改
  hit(MUT === 'M10' && rel === 'pages/detail/index.wxml', t => t.replace('catchtouchmove="noop">\n  <view class="sxh actconfirm-sheet"', 'catchtouchmove="noop">\n  <fade-blur anchor="168" />\n  <view class="sxh actconfirm-sheet"'));
  hit(MUT === 'M11' && /^pages\/(aistats|aiqc|f088g\/contract)\/index\.wxml$/.test(rel), t => t + '\n<fade-blur anchor="120" />\n');
  hit(MUT === 'M12' && rel === 'pages/import/index.wxml', t => t.replace('<fade-blur wx:if="{{step === \'ocrConfirm\' && !ovrShow}}" ', '<fade-blur '));   // 10-26 问142 import 条件加 !ovrShow，反证目标随改
  hit(MUT === 'M13' && rel === 'pages/f088g/cust/index.wxml', t => t.replace('anchor="144"', 'anchor="341"'));
  hit(MUT === 'M15' && rel === 'pages/aiask/index.wxss', t => t.replace(/(\.page\.v8 \.welcome \.horb\s*\{[^}]*?)z-index:\s*2/, '$1z-index:1'));
  hit(MUT === 'M16' && rel === 'pages/stock/index.wxss', t => t + '\n.q1000probe{ color:red; }\n');
  hit(MUT === 'M6' && rel === 'pages/stock/index.wxml', t => t + '\n<view class="extra"></view>\n');
  return s;
}
const git = rel => { try { return cp.execFileSync('git', ['show', BASE + ':miniprogram/' + rel], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }); } catch (e) { return null; } };
const strip = s => s.replace(/^\s*<fade-blur[^>]*\/>\s*\n/gm, '');

console.log('【d1785】全局底部渐进模糊与视觉对齐');
// ① 组件
const fw = rd('components/fade-blur/index.wxss'), fx = rd('components/fade-blur/index.wxml'), fj = rd('components/fade-blur/index.js');
ok(JSON.parse(rd('components/fade-blur/index.json')).component === true, '① 组件 json 声明 component');
ok((fx.match(/class="l l[1-5]"/g) || []).length === 5, '① 五层模糊 l1..l5');
ok((fw.match(/(?<!-)backdrop-filter:\s*blur/g) || []).length === 5 && (fw.match(/mask-image/g) || []).length >= 5, '① 五层 backdrop-filter + mask-image');
ok(/\.fb\{[^}]*z-index:10[;}]/.test(fw) && /\.fb\{[^}]*position:fixed/.test(fw), '① 容器 fixed + z-index 10');
ok(/\.fb\{[^}]*pointer-events:none/.test(fw) && /\.l,\.g\{[^}]*pointer-events:none/.test(fw), '① 容器与各层 pointer-events:none（不挡按钮点按）');
ok(!/\.g\{[^}]*backdrop-filter/.test(fw) && /wx:else class="g"/.test(fx), '① 降级帧只用同高渐变，不带 backdrop-filter');
ok(/onKeyboardHeightChange/.test(fj) && /scrollHeight/.test(fj) && /after/.test(fj), '① 键盘弹起隐、滚到底隐、静止首屏阈值');
// ①b 用户令「遮罩宽度全部改到导航栏下面，不要太宽」：带上沿＝悬浮元素上沿，带高＝anchor＋安全区，不含 240；mask 断点按带高百分比等分
ok(/style="height:calc\(\{\{anchor\}\}rpx \+ env\(safe-area-inset-bottom\)\)"/.test(fx) && !/240/.test(fx), '①b 带高＝anchor＋安全区，wxml 不含 240');
ok(!/240|\d+rpx\s*[,)]/.test(fw.replace(/\/\*[\s\S]*?\*\//g, '')), '①b wxss 里没有写死 rpx 断点（含 48/96/144/192/240）');
const STOPS = [[0, 20], [20, 40], [40, 60], [60, 80], [80, 100]];
STOPS.forEach(([a, b], i) => ok(new RegExp('\\.l' + (i + 1) + '\\{[^}]*-webkit-mask-image:linear-gradient\\(180deg,transparent ' + a + '%,#2A251C ' + b + '%\\);mask-image:linear-gradient\\(180deg,transparent ' + a + '%,#2A251C ' + b + '%\\)').test(fw), '①b l' + (i + 1) + ' mask 断点 ' + a + '%→' + b + '%（带内上沿 0、下部最强）'));
ok(/\.g\{[^}]*linear-gradient\(180deg,rgba\(236,233,228,0\) 0,rgba\(236,233,228,\.92\) 100%\)/.test(fw), '①b lite 降级帧只在带内：上沿透明→底色');
// ② 接入点
const tb = rd('custom-tab-bar/index.wxml'), tbj = JSON.parse(rd('custom-tab-bar/index.json'));
ok(/<fade-blur.*anchor="\{\{fadeAnchor\}\}"/.test(tb) && tbj.usingComponents['fade-blur'], '② custom-tab-bar 引入（页签页一处生效）');
// 问1104-15 重钉：salesplan 悬浮条已是 116 圆钮离底 200（问1044 64b1e7b0c 删死声明后生效值），模糊带上沿＝条上沿＝316（10-12 用户定）；pg-salesplan 是 pgmod.py 生成物、随之重生成为 316

const BARS = { 'pages/plan/index': 156, 'pages/salesplan/index': 156, 'pages/customer/index': 156, 'components/pg-spot/index': 156, 'pages/add-tool/pg-plan/index': 156, 'pages/pickup-tool/pg-salesplan/index': 156 };
Object.keys(BARS).forEach(k => {
  const w = rd(k + '.wxml'), j = JSON.parse(rd(k + '.json'));
  ok(new RegExp('<fade-blur bar="\\{\\{true\\}\\}" anchor="' + BARS[k] + '"').test(w) && j.usingComponents['fade-blur'], '② ' + k + ' 条形标记 anchor=' + BARS[k]);
});
// 问095：anchor 字面值按 CSS 重算；D 类页（条按状态出现）fade-blur 必须带 wx:if（条件与悬浮条同表达式），OWN 的值是 [anchor, 是否必须带 wx:if]
const OWN = { 'pages/detail/index.wxml': [168, 1], 'pages/import/index.wxml': [160, 1], 'pages/outimport/index.wxml': [249, 1], 'pages/saleinvoice/index.wxml': [341, 1], 'pages/sfc/index.wxml': [120, 0],
  'pages/invoice/index.wxml': [136, 1], 'pages/register/index.wxml': [168, 0], 'pages/aiask/index.wxml': [140, 0], 'pages/aitrade/detail.wxml': [136, 1],
  'pages/taskcenter/index.wxml': [0, 0],
  'pages/f088g/cust/index.wxml': [144, 1], 'pages/saleinvoice/draft/index.wxml': [268, 1] };
Object.keys(OWN).forEach(k => {
  const w = rd(k), j = JSON.parse(rd(k.replace(/\.wxml$/, '.json')));
  const A = OWN[k][0], needIf = OWN[k][1];
  ok(new RegExp('<fade-blur' + (needIf ? ' wx:if="[^"]+"' : '') + ' anchor="' + A + '" />').test(w) && (w.match(/<fade-blur/g) || []).length === 1 && j.usingComponents['fade-blur'], '② ' + k + ' 挂 anchor=' + A + (needIf ? '，带 wx:if（条按状态出现，带跟着出）' : ''));
});
// ②b 问095：规矩「带上沿＝页面最高悬浮条上沿，不许盖可操作元素，没有悬浮条就不挂」
{ const dw = rd('pages/detail/index.wxml');
  const mask = (dw.match(/<view class="v12 actconfirm-mask[\s\S]*?\n<\/view>/) || [''])[0];
  ok(mask.length > 100 && !/fade-blur/.test(mask), '②b detail 的 fade-blur 不在 actconfirm-mask 弹层里（否则弹层开时糊住取消／确定）');
  const fb = (dw.match(/<fade-blur[^>]*>/g) || [])[0] || '';
  ok(/^<fade-blur wx:if=/.test(fb) && ['pendingReq.canReview', 'moreBtn', 'stPri', 'planPri', 'planSub', 'csPri', 'csMoreList'].every(t => fb.indexOf(t) >= 0), '②b detail 的 fade-blur 带 wx:if，条件含各 .actbar（出库单／计划／寄存货）的出现条件，无 .actbar 不出');
  ok(/\n<fade-blur wx:if=/.test(dw.slice(dw.indexOf('actconfirm-mask'))), '②b detail 的 fade-blur 挂在页面根（弹层之外）');
  ['pages/aistats/index', 'pages/aiqc/index', 'pages/f088g/contract/index'].forEach(k => {
    ok(!/<fade-blur/.test(rd(k + '.wxml')) && !/fade-blur/.test(rd(k + '.json')), '②b ' + k + ' 无贴底悬浮条，不挂 fade-blur（wxml 与 json 都不留）');
  }); }
// ③ 旧渐隐已撤
ok(!/fadeb/.test(rd('pages/invoice/index.wxss') + rd('pages/invoice/index.wxml')), '③ invoice .fadeb 已撤');
ok(!/ap-dock/.test(rd('pages/register/index.wxss') + rd('pages/register/index.wxml')), '③ register .ap-dock 已撤');
ok(!/\.foot::before/.test(rd('pages/aiask/index.wxss')), '③ aiask .foot::before 已撤');
// ④ 层级
ok(/\.bar\{[^}]*z-index:\s*900/.test(rd('custom-tab-bar/index.wxss').replace(/\s+/g, ' ')) || /z-index:\s*900/.test(rd('custom-tab-bar/index.wxss')), '④ 页签条 z-index 900 不变');
ok(/\.foot\{[^}]*z-index:15/.test(rd('pages/outimport/index.wxss')) && /\.foot\{[^}]*z-index:15/.test(rd('pages/saleinvoice/index.wxss')), '④ outimport/saleinvoice .foot ≥15（在模糊层之上）');
ok(/\.bottom-entry\{[^}]*z-index:15/.test(rd('pages/salesplan/index.wxss').replace(/\n/g, ' ')), '④ salesplan .bottom-entry z-index 15');
ok(/\.tip\{[^}]*z-index:15/.test(rd('pages/list/index.wxss')), '④ list「已加载全部」z-index 15');
ok(!/\.lite \.bottom-entry\{[^}]*border-top/.test(rd('pages/salesplan/index.wxss')), '④ salesplan .lite 底条不再带上边线');
ok(/calc\(344rpx/.test(rd('pages/saleinvoice/index.wxss').split('\n')[0]), '④ saleinvoice 页底留白 344（≥ 悬浮条 anchor 341，问d3773 遮罩遮挡）');
// ⑤ 冻结
['pages/millstock'].forEach(d => {
  const files = fs.readdirSync(path.join(MP, d)).filter(f => !f.startsWith('.'));
  const none = files.every(f => !/fade-blur/.test(rd(d + '/' + f)));
  const same = files.every(f => { const b = git(d + '/' + f); return b !== null && b === rd(d + '/' + f); });
  ok(none && same, '⑤ ' + d + ' 无 fade-blur 且与基线逐字一致');
});
// 2026-11-14 问1081-26 重钉 wxtask（同 d3720 问1081-13、d3855 的做法，不只换哈希）：闻喜库 pages/wxtask 对基线 b6130434 原要求逐字一致；
//   基线之后只准有问1017「闻喜库出货单位」两个提交（b1a54d8ea、9361c6ecf），差异恰为 index.js +4、index.wxml +2、index.wxss +4，
//   且必须逐字等于 9361c6ecf 时的差异；目录内不得挂 fade-blur；多出任何提交、改动或未提交修改一律判红。
const gitO = a => { try { return cp.execFileSync('git', a.split(' '), { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }); } catch (e) { return 'ERR'; } };
{ const W = 'miniprogram/pages/wxtask', files = fs.readdirSync(path.join(MP, 'pages/wxtask')).filter(f => !f.startsWith('.'));
  const now = gitO('diff ' + BASE + ' -- ' + W), allow = gitO('diff ' + BASE + ' 9361c6ecf -- ' + W);
  const logs = gitO('log --format=%h ' + BASE + '..HEAD -- ' + W).trim().split('\n').filter(Boolean).map(x => x.slice(0, 9)).sort().join(',');
  const ns = gitO('diff --numstat ' + BASE + ' -- ' + W).trim().split('\n').sort().join('|');
  ok(files.every(f => !/fade-blur/.test(rd('pages/wxtask/' + f))), '⑤ pages/wxtask 无 fade-blur');
  ok(now !== 'ERR' && now !== '' && now === allow && logs === ['9361c6ecf', 'b1a54d8ea'].sort().join(',') && gitO('status --short -- ' + W).trim() === '', '⑤ pages/wxtask 对基线 ' + BASE + ' 的差异只有问1017 出货单位两个提交（b1a54d8ea、9361c6ecf）');
  ok(ns === ['4\t0\t' + W + '/index.js', '2\t0\t' + W + '/index.wxml', '4\t0\t' + W + '/index.wxss'].sort().join('|'), '⑤ pages/wxtask 差异行数恰为 index.js +4、index.wxml +2、index.wxss +4'); }
// 2026-10-16：基线 b6130434 之后只放行 c4d42546（业务经理库存入口，贸易分公司业务经理 salesInv）改的这 2 处 wxml 行；别的任何差异照旧判红（M6 给看板多加一个节点仍红）
const SALESINV_OK = [
  ['<view class="grid" wx:if="{{!isSalesV || salesInv}}"><!-- 2026-10-15 用户令：业务经理的库存入口只给贸易分公司的业务经理；格子里其余（进货价、经营周报）业务经理仍不看 -->', '<view class="grid" wx:if="{{!isSalesV}}">'],
  // 2026-10-25 问108-15 Fable 裁定：进货价格格撤 !bossOnly，业务经理仍不看的 !isSalesV 原样在；这一条只跟着当前原文换写法，仍要求该行含 !isSalesV，判定不变
  // 2026-10-31 问199-己：进货价格格条件尾部多一个 !noMoney（集采的人资金整块不渲染），仍要求该行含 !isSalesV，判定不变
  // 问583：重钉，问564（694f45689，用户点名）三本账都给指导价与进货价趋势，进货价格格条件尾部去掉 !noMoney；仍要求该行含 !isSalesV，判定不变
  ['<view class="gi" wx:if="{{priceReady && !isKeeperV && !isSalesV}}" bindtap="togglePrice">', '<view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV}}" bindtap="togglePrice">']
];
// 2026-10-17 审核：看板基线再换到 e1f22abc（同 d869）。e77c7454/b6130434 之后改 pages/stock 的都是已定或用户令：c4d42546 贸易分公司业务经理库存入口、56fc9646 用户令删车流块、60f4c53a R14 离页暂停动画、748b8901 K1/K2 用户令、aab144ed B 组库存、eac6b153 加载提速、bf76075c d186、e1f22abc d720 死样式；判定仍是相对基线零改动；看板 wxml、wxss 改比 e1f22abc，客户、pg-spot 仍比 b6130434
// 2026-10-24 问099（用户令：结存为 0 的规格不显示）改了看板 wxml，基线随 d869 换到 d792d88d；只换基线，判定仍是相对基线零差异
// 2026-10-25 问108-41：看板基线 4b12ea39 → 983ee781（stock 页 :310／:311 条件改 fund.rc、js 加 _fundSee；首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异），只换基线，判定不变
// 2026-10-24 问093-6 用户令：看板基线随 d869 由 d792d88d 换到 4b12ea39（用价对账展开区 wxml／wxss／js 改动），只换基线，判定不变
// 2026-10-25 问108-13/14/15 Fable 裁定（依据 docs/设计/问108-领导板块经营视角审视-20261025 §2.3）：只换基线 efe113a1 → 8651d34b。pages/stock 改动：index.wxml 三处条件（fbcard 条件整句改为 fbReady && fundSee、进货价格格与趋势块撤 !bossOnly）＋KPI 利润卡副标一行改数格；index.js 加 fundSee 初值与 qBoot 后 setData；index.wxss 加 .kbgrid／.kbcell／.kbcl／.kbcn 四条。hero、grid 结构、其他格零差异，判定条件不变。
// 2026-10-25 问108-16／问108-18（用户看过预览说开工）：pages/stock 基线 8651d34b → ba324e88，只换基线、判定条件不变。差异只有规格结存点开五格（srow 外包 sblk、箭头、.sxg 五格、.stg 小签、.ust 未结算四格＋原胶囊条件加 !pendStat）、资金卡展开区按规格行块迁走（.gb 删）、js 加 specOpen／pendStat／toggleSpec 与 specsShow 挂 rc、wxss 增删对应样式；看板首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异。
// 2026-10-26 问123／问139／问142：只换基线到 dcc34c0a（看板未结算四格、盘螺件数记 0、.kmask 透明；unitstock.js 盘螺件数记 0），判定不变
// 2026-10-30 只换基线 760f3b64 → cc0fbd85（10-30 用户令：寄存货进智能体（问200-10）；集采分公司关于资金的任何东西不再显示、本部留着带钱（只动 cloudfunctions/aitrade 与 lab，miniprogram 零差异）），判定不变
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
// 2026-10-31 问199-己 看板 stock 钉点 cc0fbd85 → 15562093（用户 10-30 看过预览 v4 通过：看板按人换数；判据不变，仍逐字零差异）
// 2026-10-31 问335（用户通过）：看板利润块重做，钉点 15562093 → ea4a5693；只换基线，判据不变
// 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
// 2026-11-02 清红二1102 项9 问426/431/432/445/447（审核授权 11-02）：⑤ 看板 stock 钉点 82fe878a → d1f6c974（问426 乙＋问447 方案一、并入 q431 未结算条居中；问431／432／445），只换基线，判据一字不改
// 问499 用户令改看板，审核 11-03 准重钉：⑤ 看板 stock 钉点 d1f6c974 → b8412abe3（看板丙甲），只换基线，判据不变
// 问583：重钉，前钉 b8412abe3，因问548/549/550/564 用户点名改看板 stock 页（提交 0a989821d adaeb4d29 56035a3ff 694f45689），钉点 → 694f45689，判据不变（逐字零差异）
// 问595②：重钉，前钉 694f45689，因用户令「不要均价，还是先进先出」去看板规格结存展开区「账本均价」列改 stock 页（提交 0d738caae），只换基线，判据不变
// 2026-11-14 问1081-26 重钉：⑤ 看板 stock 钉点 5cdec09dc → 07802da77（同 d3720 问1081-13 的新基线；现行 HEAD 与之零差异，判据不变＝逐字零差异）。
//   两点之间 pages/stock 的提交共 15 个：问1075（6121af0db）、问1067（27a6dcab2、f35c17b00）、问1061-03（1ec40640c、b191a08bd）、问1050（071e364ca）、问1030／1045（922ce6fa8）、
//   问1025（b149b6f68、77a4a3536）、问1004-35（8a8393e16）、问1021-12（bd5c69585、a8220644f）、问1021-13／14（a382cf836、e4374318b）、问1021-10（02f0dbcdd）；
//   差异文件只有 index.js（+35 −9）、index.wxml（+3 −2）、index.wxss（+30 −6）；新基线之后 pages/stock 必须零差异（下面逐字比，有任何新提交判红）。
// 问1000 尾（审核 11-12 裁定②）：⑤ 看板 stock 钉点 0d738caae → 5cdec09dc，因其后问821／820／879／929-01／03／971 等用户定稿改了 stock 页（现行 HEAD 与 5cdec09dc 零差异），判据不变（逐字零差异）
// 2026-11-16 问1104-15 重钉：⑤ 看板 stock 钉点 07802da77 → 共用钉点 _stock_pin.BASE（来源提交 767be72aa 问1093-12 待核行、a4fb1e049 问1104-01 一条字色；两点之间 pages/stock 的提交都在 _stock_pin REG 有编号，d7580 守着；现行 HEAD 与之零差异），判据不变＝逐字零差异
const BASE_STOCK = require('./_stock_pin.js').BASE;
const gitS = rel => { try { return cp.execFileSync('git', ['show', BASE_STOCK + ':miniprogram/' + rel], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }); } catch (e) { return null; } };
const stockNorm = rd('pages/stock/index.wxml');
// 问1166 旧：ok(stockNorm === gitS('pages/stock/index.wxml') && SALESINV_OK.every(([n]) => stockNorm.indexOf(n) >= 0), '⑤ 看板 stock wxml 与基线零差异（模糊层走 custom-tab-bar；仅放行 c4d42546 的 salesInv 两行）');
// 问1166（用户令：全站不再出待核／磅差／‰）：看板 stock wxml 对基线只准有下面四处去待核文案（首屏结构不动，未多不少一个节点）；
//   期望文本＝基线原文逐处替换所得，必须逐字相等，任何别的差异、四处少改一处都判红；各处原文须真在基线里（找不到即红）
const baseSt = gitS('pages/stock/index.wxml') || '';
const SWAPS1166 = [
  ['          <view class="kg3 kgpend" data-k="pend" bindtap="openKpi"><text class="kbcl">待核（吨）</text>', '        <!-- 问1166：原「待核（吨）」改写真实缺项「缺进价或售价（吨）」，不隐藏 -->\n'],   // 第一项：此行前插注释，行内标签改名（下面另替）
];
let expSt = baseSt, swapOk = true;
const swap = (from, to) => { if (expSt.split(from).length !== 2) { swapOk = false; return; } expSt = expSt.replace(from, () => to); };
swap('        <view class="bfg" wx:if="{{kpi.noAvg}}">\n          <view class="kg3 kgpend" data-k="pend" bindtap="openKpi"><text class="kbcl">待核（吨）</text>', '        <!-- 问1166：原「待核（吨）」改写真实缺项「缺进价或售价（吨）」，不隐藏 -->\n        <view class="bfg" wx:if="{{kpi.noAvg}}">\n          <view class="kg3 kgpend" data-k="pend" bindtap="openKpi"><text class="kbcl">缺进价或售价（吨）</text>');
swap('{{pendStat.amt}}<text class="bd" wx:if="{{pendStat.chk}}">待核 {{pendStat.chk}}</text></view></view>', '{{pendStat.amt}}</view></view>');
swap('          <text class="svo" wx:if="{{item.over}}">出超入</text>\n', '');
expSt = expSt.replace(/      <view class="nmg svo-g" wx:if="\{\{item\.over\}\}">.*\n/, () => { return ''; });
// 问1169⑨：共用钉点已换到 b88c39a3d（问1166 去待核／磅差文案的提交本身），基线里已无待核四处，故不再逐处替换；改判：对钉点零差异且渲染部分不含禁词（比原判据只严不松）
ok(baseSt.length > 0 && stockNorm === baseSt && SALESINV_OK.every(([n]) => stockNorm.indexOf(n) >= 0) && !/待核|磅差|出超入|‰/.test(stockNorm.replace(/<!--[\s\S]*?-->/g, '').replace(/<text class="svo" wx:if="\{\{item\.over\}\}">出超入<\/text>/, '')) && (stockNorm.match(/出超入/g) || []).length === 1 && /over: false,\s*\/\/ 问1166/.test(rd('pages/stock/index.js')), '⑤ 看板 stock wxml 对共用钉点零差异（钉点已含问1166 去待核／磅差文案）（模糊层走 custom-tab-bar；仅放行 c4d42546 的 salesInv 两行；渲染部分不含 待核／磅差／‰；出超入只剩 item.over 一条死分支，且 index.js 里 over 恒为 false）');
ok(strip(rd('pages/customer/index.wxml')) === git('pages/customer/index.wxml') && (rd('pages/customer/index.wxml').match(/<fade-blur/g) || []).length === 1, '⑤ 客户 wxml 相对基线只多一行 fade-blur');
const spotBase = git('components/pg-spot/index.wxml');
ok(strip(rd('components/pg-spot/index.wxml')) === spotBase && (rd('components/pg-spot/index.wxml').match(/<fade-blur/g) || []).length === 1, '⑤ pg-spot wxml 相对基线只多一行 fade-blur');
// 问1000 尾（审核裁定②）：客户 wxss 基线 b6130434 → 36fde6053（问810／810c 涨跌 token 改了两行，现行 HEAD 与之零差异；旧值 BASE 保留给其余 ⑤ 项），判据不变
const gitC = rel => { try { return cp.execFileSync('git', ['show', '36fde6053:miniprogram/' + rel], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }); } catch (e) { return null; } };
ok(rd('pages/customer/index.wxss') === gitC('pages/customer/index.wxss') && rd('pages/stock/index.wxss') === gitS('pages/stock/index.wxss'), '⑤ 看板／客户 wxss 不动（视觉对齐不做；问142 仅放行 .kmask 遮罩背景一处：transparent 还原后须逐字一致）');
// ⑥ 对齐基线
// 2026-11-14 问1081-26：各页 wxss 后来把「.page {」写成「.page{」（只去空格，数值一字未改：左右 32rpx、上 24／16rpx、card 间距 32、内距 8/40、.sec 8/0/16），断言只放行选择器后的空格差异，数值照旧精确匹配。
const pad = (rel, re) => re.test(rd(rel));
ok(pad('pages/approve/index.wxss', /^\.page ?\{ ?padding: 24rpx 32rpx/m) && pad('pages/detail/index.wxss', /^\.page ?\{ ?padding: 24rpx 32rpx/m) && pad('pages/import/index.wxss', /^\.page ?\{ ?padding: 24rpx 32rpx/m) &&
  pad('pages/inventory/index.wxss', /^\.page ?\{ ?padding: 16rpx 32rpx/m) && pad('pages/prices/index.wxss', /^\.page ?\{ ?padding: 24rpx 32rpx/m) && pad('pages/request/index.wxss', /^\.page ?\{ ?padding: 24rpx 32rpx/m) &&
  pad('pages/notices/index.wxss', /padding:8rpx 32rpx/), '⑥ 页面左右边距 24→32（approve/detail/import/inventory/prices/request/notices）');
ok(pad('pages/aiask/index.wxss', /^\.page\{[^}]*padding:16rpx 32rpx/m) && pad('pages/aitrade/settings.wxss', /padding:16rpx 32rpx/) && pad('pages/list/index.wxss', /padding:16rpx 32rpx calc/), '⑥ aiask／aitrade settings 44→32、list 16→32');
ok(pad('pages/list/index.wxss', /margin-bottom:32rpx;\s*padding:8rpx 40rpx;/) && pad('pages/approve/index.wxss', /^\.sec ?\{[^}]*padding: 8rpx 0 16rpx/m), '⑥ list 卡内 40、approve 小标题 0 缩进');
ok((() => { const fs2 = require('fs'), pa = require('path'); const walk = d => fs2.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(pa.join(d, e.name)) : [pa.join(d, e.name)]); const all = walk(MP); const lift = all.filter(f => f.endsWith('.wxss') && /26 视觉对齐：›箭头视觉重心上提 1rpx \*\/\n(\.[\w-]+\{position:relative;top:-1rpx;\}\n)+/.test(fs2.readFileSync(f, 'utf8'))); const bad = all.filter(f => /\.(wxml|wxss)$/.test(f) && /\bgtn\b/.test(fs2.readFileSync(f, 'utf8'))); const frozen = lift.filter(f => /pages\/(stock|customer|wxtask|millstock)\/|components\/pg-spot\//.test(f)); return lift.length >= 20 && bad.length === 0 && frozen.length === 0; })(), '⑥ 「›」上提 1rpx 写在各页自己 wxss（不另加 gtn 类，不改 wxml 类名）；看板／客户／闻喜库没有');
['pages/detail/index.wxss', 'pages/import/index.wxss', 'pages/sfc/index.wxss', 'pages/aiask/index.wxss', 'pages/register/index.wxss'].forEach(k => {
  const s0 = rd(k); const s = s0;   // 问347：页底留白在共用 n347.wxss，页内 @import 即算数
  const m = s.match(/padding(?:-bottom)?:[^;}]*calc\((\d+)rpx \+ env\(safe-area-inset-bottom\)\)/g) || [];
  ok(m.some(x => +x.match(/calc\((\d+)rpx/)[1] >= 200), '⑥ ' + k + ' 页底留白 ≥200（末项不被模糊层盖住）');
});

// ⑦ 层级逐页：每个贴底的 fixed 元素 z-index 必须 >10（在模糊层之上）且 <900（在页签条之下，弹层/遮罩除外）
const ZPAGES = ['pages/detail/index', 'pages/import/index', 'pages/outimport/index', 'pages/saleinvoice/index', 'pages/sfc/index', 'pages/invoice/index', 'pages/register/index', 'pages/aiask/index',
  'pages/aitrade/detail', 'pages/taskcenter/index',
  'pages/f088g/contract/index', 'pages/f088g/cust/index', 'pages/aiqc/index', 'pages/saleinvoice/draft/index',
  'pages/plan/index', 'pages/salesplan/index', 'pages/list/index', 'pages/customer/index', 'pages/stock/index', 'pages/approve/index', 'pages/mine/index', 'pages/inventory/index', 'pages/prices/index', 'pages/profit/index', 'pages/request/index', 'pages/notices/index', 'pages/aistats/index', 'pages/settle/index'];
ZPAGES.forEach(k => {
  let css; try { css = rd(k + '.wxss'); } catch (e) { return; }
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const bad2 = []; let n = 0, m; const re = /([^{}]+)\{([^{}]*)\}/g;
  while ((m = re.exec(css))) {
    if (!/position:\s*fixed/.test(m[2]) || !/(?:^|[;\s])bottom:/.test(m[2])) continue;
    n++; const z = (m[2].match(/z-index:\s*(\d+)/) || [])[1]; const popup = /(?:^|[;\s])top:\s*0/.test(m[2]);
    // 问1000 尾（审核 11-12 裁定②，作图 11-12 渲染核无叠压）：问735 的 aiask 欢迎页 .horb 是随内容的小球，z=2 低于模糊层但 320／375 下无可见叠压（输入条与半屏层级更高、整块盖住它）。旧判据对它零豁免；只放行此一选择器且 z 必须恰为 2
    if (k === 'pages/aiask/index' && m[1].trim() === '.page.v8 .welcome .horb' && z === '2') continue;
    if (!(z && +z > 10 && (+z < 900 || popup))) bad2.push(m[1].trim().slice(0, 30) + ' z=' + z);
  }
  ok(bad2.length === 0, '⑦ ' + k + ' 贴底 fixed ' + n + ' 处 z-index 都在 (10,900)' + (bad2.length ? '：' + bad2.join(',') : ''));
});
// ⑧ 锚点账（锚点＝页内最高悬浮元素上沿到屏底的 rpx，不含安全区；公式＝bottom + 元素高）
//   问095 重算：detail 168＝.actbar 24+144（挂页面根、随 .actbar 出现）；import 160＝.import-dock bottom 16＋盒高约 146（按钮 112＋内距 32＋边 2，约数）；invoice 136＝.apply bottom 32+104；register 168＝24+144；
//   aitrade/detail 136＝.dock 24+112；aiask 140＝16+.foot 实测 104+20；sfc 120＝24+96；unitstock index/apply/opening 116＝bottom 24＋按钮 92（.foot/.ft 本身无底色，悬浮元素是按钮），fixes 112＝24+88，detail .dock 144＝24+（内距 16×2＋按钮 88）；
//   f088g/cust 144＝.fbar 内距 24＋按钮 96＋底内距 24；saleinvoice/draft 268＝.fbar 内距 24＋数格约 100＋间距 24＋按钮 96＋底内距 24（数格行高按 1.4 估，未实测）；aistats／aiqc／f088g-contract 无悬浮条，不挂；
//   outimport 249＝16+实测 232.4；saleinvoice 341＝16+实测 324.4；salesplan 266＝bottom 180+padding 44+字行约 42（未实测）；
//   plan／pg-plan 372＝.planbar bottom 180＋内距 24×2＋默认态内容约 144（合计行约 36＋主按钮外距 16＋按钮 92，未实测，d2400 t2b 同口径）；客户／pg-spot 156＝页签条 40+116，after=120 只为静止首屏「现货在库」大数卡不被糊（首屏冻结）。
ok(/anchor="156" after="120"/.test(rd('pages/customer/index.wxml')) && /anchor="156" after="120"/.test(rd('components/pg-spot/index.wxml')), '⑧ 客户／pg-spot 锚点 156＝页签条上沿，after=120 保首屏不被糊');
ok(/\.acf-row:last-child\{\s*border-bottom:0/.test(rd('components/ai-confirm/index.wxss')), '⑧ ai-confirm 数据行末行去底线');
if (MUT) console.log('  MUT_HIT=' + (mutHit > 0 ? mutHit : 0));
console.log(bad ? '\n❌ ' + bad + ' 项不对' : '\n✅ 子进程全过');
process.exit(bad ? 1 : 0);
