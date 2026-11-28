// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → b62b05dd（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-11-15 问1081-46-02：skel 右侧方块断言容空白（bf8609faa 问1061-02 把声明间空格压紧腾主包余量，值 32×32 不变）
// 2026-11-15 问1081-46-02～07 重钉（钉点前移，只换基线、判据不变）：看板 stock 钉点→6121af0db（问1075，stock 最近一笔；其间问805／808／810／929／1021／1025／1050／1061／1067 等均已授权并随 d113 FROZEN_SHA 重钉）；customer／pg-spot→36fde6053（问810c 涨跌色 token，仅各 4 行 wxss）；aiask 哈希重钉（其间问924／1000／1021 已于 11-13 定稿冻结，对冻结点 bb4c85965 零差异）
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 b62b05dd（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// 问070：列表首次加载用骨架条代替白塔 loading（流水、审批、我的计划、业务经理计划、提货页首载）
// 结构断言 + 撤修反证；冻结页（wxtask、stock、pg-spot、customer、unitstock）对起点零差异
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path'), cp = require('child_process');
// 2026-10-26 问123／问125／问135／问139／问142 合批（511f9ef9、937319ef、dcc34c0a）：pages/stock、customer、aiask、unitstock 只换基线到 dcc34c0a（盘螺件数记 0、单位进标签、快捷胶囊统一、遮罩透明），判定不变
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram'), BASE = '690abb05', NEWB = 'a2a3ab70', UNB = '4f48fe5f';
// 2026-10-18 集成合并问085 甲路：unitstock 起点由 a2a3ab70 改钉 4f48fe5f（唯一差异＝e17b538d detail.wxml「更正流水」改「更正记录」，照定稿；判据不变）
// 2026-10-18 集成：aiask／unitstock 的起点改钉集成合并并经问072/071 修补后的新起点 a2a3ab70（差异来源已逐处追到 m1017-sp2b／m1018-pfix／m1018-aiux／m1018-aipage 等已核合并，见集成清单）；其余冻结路径（闻喜库、看板、客户现货、nodecard 等）仍对最老基线零差异
let fail = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
const rd = (f, mut) => { let s = fs.readFileSync(path.join(MP, f), 'utf8'); return mut ? mut(s, f) : s; };

const SITES = [
  ['pages/list/index', 'class="seg"', 'class="day-group"'],
  // 2026-11-15 问1081-46-02：pages/planapprove 自 b8bacb849（问1009／1010）退为 slothost 薄壳，骨架与列表归 components/pg-approve（下一行已核同一断言）；本页改核薄壳（见 run 末）
  ['components/pg-approve/index', 'class="seg5-wrap"', 'wx:for="{{list}}"'],
  ['pages/myplan/index', 'class="sq"', 'wx:for="{{shown}}"'],
  ['pages/list-tool/pg-myplan/index', 'class="sq"', 'wx:for="{{shown}}"'],
  ['pages/salesplan/index', '我的计划', 'wx:for="{{mine}}"'],
  ['pages/pickup-tool/pg-salesplan/index', '我的计划', 'wx:for="{{mine}}"'],
  ['pages/plan/index', '我的计划', 'wx:for="{{plans}}"'],
  ['pages/add-tool/pg-plan/index', '我的计划', 'wx:for="{{plans}}"'],
  ['pages/planexport/index', 'class="read-error"', 'wx:for="{{lockedList}}"'],
  ['pages/pickup-tool/index', 'class="read-error"', 'wx:for="{{lockedList}}"']
];

function run(mut) {
  const r = [];
  const t = (c, m) => r.push([!!c, m]);
  const w = rd('components/skel/index.wxml', mut), c = rd('components/skel/index.wxss', mut);
  t((w.match(/wx:for="\{\{\[0,1,2\]\}\}"/g) || []).length === 1 && /class="t"/.test(w) && /class="a"/.test(w) && /class="b"/.test(w) && /class="c"/.test(w) && w.indexOf('class="t"') < w.indexOf('wx:for'), 'skel 首行短标题条＋3 行，每行 主条、副条、右侧方块（照定稿问070-1）');
  t(/\.t\{[^}]*width:168rpx;[^}]*height:24rpx/.test(c) && /\.a\{[^}]*width:232rpx;[^}]*height:24rpx/.test(c) && /\.b\{[^}]*width:148rpx[^}]*margin-top:24rpx/.test(c) && /\.c\{[^}]*width:32rpx;\s*height:32rpx/.test(c), '短标题条 168、主条 232、副条 148（比主条窄），右侧方块 32×32（不偏大）');
  t(/\.r\{[^}]*margin-bottom:48rpx/.test(c), '行距 112rpx（≈定稿 57px），条间距 ≥16');
  t(/\.r:nth-child\(3\) \.a\{ width:200rpx/.test(c) && /\.r:nth-child\(4\) \.a\{ width:244rpx/.test(c), '三行条宽有长短（定稿每行不等宽）');
  t(/rgba\(112,176,170,\.32\)/.test(c), '青瓷染色（不是实心色块，带透明度）');
  t(/@keyframes skmv/.test(c) && /animation:skmv 1400ms linear infinite/.test(c), '带一道闪光');
  t(/animation:skin 300ms ease 250ms both/.test(c), '延后 250ms 才淡入（沿用 brandload 的规则）');
  t(/@media \(prefers-reduced-motion:reduce\)\{ \.sk\{ animation:rmin 180ms ease 250ms both; \} \}/.test(c) && !/infinite/.test(c.split('prefers-reduced-motion:reduce')[1]), '减少动态效果：不闪光，只淡入');
  { const x = rd('pages/planapprove/index.wxml', mut), j = rd('pages/planapprove/index.json', mut);   // 薄壳：只挂 pg-approve，不自带列表、不自带骨架、不注册 brandload
    t(/<pg-approve[\s>]/.test(x) && !/wx:for=/.test(x) && !/<skel/.test(x) && !/<brandload/.test(x) && JSON.parse(j).usingComponents['pg-approve'] === '/components/pg-approve/index' && !/brandload/.test(j), 'pages/planapprove/index：薄壳只挂 pg-approve（骨架与列表在组件内）'); }
  for (const [f, head, body] of SITES) {
    const x = rd(f + '.wxml', mut), j = rd(f + '.json', mut);
    const i = x.indexOf('<skel show='), a = x.indexOf(head), b = x.indexOf(body, i < 0 ? 0 : i);
    t(i >= 0 && !/<brandload/.test(x) && !/brandload/.test(j), f + '：骨架条替换白塔，json 不再注册 brandload');
    t(JSON.parse(j).usingComponents.skel === '/components/skel/index', f + '：json 注册 skel（preflight 要求逐页注册）');
    t(i >= 0 && a >= 0 && a < i && b > i, f + '：骨架条在列表区（头部／分段之后、列表行之前）');
  }
  return r;
}
const base = run();
base.forEach(([c, m]) => ok(c, m));
// 2026-10-25 问108-13/14/15 Fable 裁定：pages/stock 起点换 ba324e88（与 d869／d1881／d2561／d2587／d3720 同一基线；首屏结构、闻喜库、ROLE_TABS 零差异），判定不变
// 冻结页零差异（2026-10-25：components/docchain 起点改 e1d1b1d3——问113-C/D/I 按规范改过它的圆角／字号，此后仍须零差异，判定不放宽）
// 2026-11-22 问1300-12（审核裁，只许更严）：pages/stock、role.js 重钉到 5803d3b76（d2560／d2587 在 5803d3b76 即红＝基线红：之间提交均已登记）；stock 对 5803d3b76 的差异恰好且只有 index.js 一行 stamp＋app.js 一行钩子，role.js 对 5803d3b76 零差，见 lab/_frozen_1300.js；多一字节即红。
for (const p of ['pages/wxtask', 'pages/stock', 'components/pg-spot', 'pages/customer', 'components/nodecard', 'pages/detail/docchain', 'components/brandload', 'miniprogram/utils/role.js'])
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
  // 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
  ok(p === 'pages/detail/docchain' ? require('./_docchain_pin.js').diff('e1d1b1d3') === '' : cp.execSync(`git -C ${ROOT} diff ${/^pages\/unitstock(\/|$)/.test(p) ? UNB : /^pages\/aiask(\/|$)/.test(p) ? NEWB : p === 'pages/stock' ? require('./_stock_pin.js').BASE : (p === 'pages/customer' || p === 'components/pg-spot') ? '36fde6053' : BASE} --stat -- ${p.startsWith('miniprogram') ? p : 'miniprogram/' + p}`).toString().trim() === '' || (p === 'pages/wxtask' && require('./_wx1017.js').only1017(BASE)) || (p === 'pages/stock' && require('./_frozen_1300.js').stockOnlyStamp()) || (p === 'miniprogram/utils/role.js' && require('./_frozen_1300.js').roleZero()), p + ' 对起点零差异');

ok(cp.execSync(`git -C ${ROOT} diff ${BASE} --stat -- miniprogram/pages/aiask`).toString().trim() !== '', '反证：对最老起点 aiask／unitstock 确有差异（零差异检查能识别差异，新起点不是摆设）');
console.log('\n══ 反证 ══');
const muts = {
  '流水页撤掉骨架': (s, f) => f === 'pages/list/index.wxml' ? s.rg('<skel show=', '<view show=') : s,
  '流水页骨架挪到分段之前': (s, f) => f === 'pages/list/index.wxml' ? s.replace(/\s*<skel show="[^"]*" \/>/, '').replace('<view class="v16', '<skel show="{{loading}}" /><view class="v16') : s,
  '白塔又挂回审批页': (s, f) => f === 'components/pg-approve/index.wxml' ? s + '<brandload show="{{loading}}" />' : s,
  '行距改回等距 96rpx': (s, f) => f === 'components/skel/index.wxss' ? s.rg('margin-bottom:48rpx', 'margin-bottom:96rpx') : s,
  '去掉首行短条': (s, f) => f === 'components/skel/index.wxml' ? s.rg('<view class="t" hidden="{{!title}}"></view>', '') : s,
  '右侧方块放大': (s, f) => f === 'components/skel/index.wxss' ? s.rg('width:32rpx;height:32rpx', 'width:96rpx;height:56rpx') : s,
  '计划页首载退回白塔': (s, f) => f === 'pages/plan/index.wxml' ? s.rg(/<skel [^>]*\/>/, '<brandload show="{{loading}}" />') : s,
  '去掉闪光': (s, f) => f === 'components/skel/index.wxss' ? s.rg('animation:skmv 1400ms linear infinite', '') : s,
  '实心色块': (s, f) => f === 'components/skel/index.wxss' ? s.rg('rgba(112,176,170,.32)', '#70B0AA') : s,
  '去掉延后淡入': (s, f) => f === 'components/skel/index.wxss' ? s.rg('300ms ease 250ms both', '300ms ease both') : s,
  '页内注册撤掉': (s, f) => f === 'pages/list/index.json' ? s.rg('"skel"', '"skelx"') : s,
  '提货页首载退回白塔': (s, f) => f === 'pages/planexport/index.wxml' ? s.replace(/<skel [^>]*\/>/, '<brandload show="{{loading}}" />') : s
};
for (const k of Object.keys(muts)) {
  const red = run(muts[k]).some(([c]) => !c);
  ok(red, '撤修：' + k + ' → 报红');
}
console.log(fail ? `❌ d2560 有 ${fail} 处失败` : '✅ d2560 全过');
process.exit(fail ? 1 : 0);
