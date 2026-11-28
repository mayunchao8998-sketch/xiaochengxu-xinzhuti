// 问031-2、问075-1～6 钉子：数格单位写进标签；半屏壳／公共样式间距取 8 的倍数；详情页按钮不切字；闻喜库零差异。每条带撤修反证。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (m, v) => { n++; if (!v) { bad++; console.log('✗', m); } };
const rule = (css, sel) => { const i = css.indexOf(sel + '{'); if (i < 0) return ''; return css.slice(i, css.indexOf('}', i) + 1); };
const pins = (F) => [
  ['031-2 数格数字格里没有单位节点', !/class="gv[^"]*"[^>]*>\{\{g\.v\}\}<text class="gu">/.test(F.wxml)],
  ['031-2 数格标签用 kl（单位写进标签）', (F.wxml.match(/\{\{g\.kl \|\| g\.k\}\}/g) || []).length >= 3],
  ['031-2 前端拼标签「名（单位）」', /kl: g\.u \? g\.k \+ '（' \+ g\.u \+ '）' : g\.k/.test(F.js)],
  ['031-2 标签折行时数字同基线（标签贴底、数格纵向 flex）', /\.page\.v8 \.grid \.gc\{ display:flex; flex-direction:column; \}/.test(F.aiss) && /\.page\.v8 \.grid \.gc > \.gk\{ flex:1 0 auto; display:flex; align-items:flex-end; justify-content:center; \}/.test(F.aiss)],
  ['.ait 内距为间距类、取 8（说明：细线/圆点尺寸不动）', /\.ait\{[^}]*padding:8rpx 16rpx/.test(F.tag)],
  ['031-2 320pt 不再有单位另起一行规则', !/\.gv \.gu\{ display:block/.test(F.aiss)],
  ['075-1 sheet-band 下内边距 0、与内容间距 margin-bottom 16（问806 改：钮占满标题行）', /\.sheet-band\{[^}]*padding-bottom:0; margin-bottom:16rpx;/.test(F.sheet)],
  ['075-1 sheet-hd 上内边距 16、下 0、行高 88（问806 改）', /\.sheet-hd\{ padding:16rpx 32rpx 0 !important; min-height:88rpx;/.test(F.sheet)],
  ['075-1 sheet-sub 下内边距 8（8 的倍数）', /\.sheet-sub\{[^}]*padding:0 32rpx 8rpx/.test(F.sheet)],
  ['075-3 .nmc 内边距 24', /\.nmc\{[^}]*padding:0 24rpx;/.test(F.app)],
  ['075-3 .ait 胶囊内距 8 的倍数', /\.ait\{[^}]*padding:8rpx 16rpx/.test(F.tag) && !/GRID-OK/.test(rule(F.tag, '.ait'))],
  ['075-4 .ex-t 上边距 0（问546 方块图已去，文案居中）', /\.exb \.ex-t\{[^}]*margin-top:0;/.test(F.ed) && !/ex-art/.test(F.ed.split('.dn{')[0].split('/* ===== 空态（问546')[1] || 'x')],
  ['075-6 详情页按钮不定死高度、不切字、热区≥92', /\.btn\{[^}]*min-height: 92rpx/.test(F.dss) && /\.btn\{[^}]*overflow: visible/.test(F.dss) && !/\.btn\{[^}]*[^-]height: 92rpx/.test(F.dss)],
  ['075-6／077 核对上传按钮保持原文案「核对无误　确认上传」，靠 btns fit 换行分宽放得下', /'核对无误　确认上传'/.test(F.dwx) && !/核对无误并上传/.test(F.dwx) && /<view class="btns fit">\s*<view class="gcap">\s*<button class="btn ghost gcap-b"[^>]*doUploadWb/.test(F.dwx) && /\.btns\.fit\{[^}]*flex-wrap:\s*wrap/.test(F.dss) && /\.btns\.fit \.btn\{[^}]*flex:\s*1 1 auto[^}]*padding:\s*\d+rpx (?:2[4-9]|[3-9]\d)rpx/.test(F.dss)],
  ['075-5 半屏输入框长名整字省略号收尾', /\.ri\{[^}]*text-overflow:ellipsis/.test(F.rss)],
  ['076 .nmv 上边距 8（原 6 非 8 倍数）', /\.nmv\{ margin-top:8rpx;/.test(F.app)],
  ['076 cash 半屏单位进标签（无 cshu 节点、标签用 kl）', !/cshu/.test(F.wxml + F.aiss) && /class="cshk">\{\{item\.kl \|\| item\.k\}\}/.test(F.wxml) && /cells\.map\(g => \(\{ k: g\.k, kl: g\.kl \|\| g\.k,/.test(F.js)],
  ['P61 半屏底栏按钮满宽（.ft 撑满、.btn flex:1）', /\.ft\{display:flex;width:100%;\}/.test(F.pss) && /\.btn\{[^}]*flex:1;[^}]*padding:0 32rpx/.test(F.pss) && /slot="foot" class="ft"/.test(F.pwx)],
  ['P64 半屏底栏按钮满宽（计划页同款）', /\.ft\{display:flex;width:100%;\}/.test(F.qss) && /\.btn\{flex:1;min-width:0;/.test(F.qss) && /slot="foot" class="ft"[^>]*><view class="gcap full">/.test(F.qwx) && /\.gcap\.full \.gcap-b\{ flex:1; \}/.test(F.app)],
  ['P61 半屏标题与 × 留 16 且标题可收缩', /\.sheet-t\{[^}]*flex:1; min-width:0; margin-right:16rpx/.test(F.sheet)],
  ['P61 × 热区 ≥88（60+32）', /\.sheet-x::after\{[^}]*top:-16rpx; bottom:-16rpx; left:-16rpx; right:-16rpx/.test(F.sheet)],
  ['P62/66/67 数格换行后行首格无孤立竖线（外层裁掉首格左线）', ['merge','health','transfer','invcheck','usage'].every(n => /\.grid\{display:flex;padding:32rpx 0;overflow:hidden;\}/.test(F['of_' + n]) && /\.cell\{flex:1 1 auto;min-width:0;position:relative;left:-1rpx;padding:0 16rpx;/.test(F['of_' + n]))],
  ['P74 相邻选中行留 8rpx', /\.row\.sel \+ \.row\.sel\{margin-top:8rpx;\}/.test(F.rcss)],
  ['P76 数格单位进标签、去 .gu 节点', /label: !miss && x\.unit \? label \+ '（' \+ x\.unit \+ '）' : label/.test(F.djs) && !/class="gu"/.test(F.dxml) && !/\.gu\{/.test(F.rss)],
  ['P77 步进器（J05 定稿 ① 改：−／数值带单位／+ 成一组靠右并排，不撑满整行）与按钮留 16', /<text class="k">低于（吨）<\/text>\s*<view class="stg">/.test(F.stwx) && /<text class="tv">\{\{ton\}\}<\/text>/.test(F.stwx) && !/\{\{ton\}\} 吨/.test(F.stwx) && /\.stg\{ display:flex; align-items:center; margin-left:auto; \}/.test(F.stss) && /\.tv\{ min-width:136rpx; margin:0 16rpx;/.test(F.stss) && !/\.tv\{ flex:1/.test(F.stss) && /\.stp \.k\{ flex:none; margin-right:16rpx; \}/.test(F.stss)],
  ['P77 步进钮热区 ≥88（72+2×8 宽、56+2×16 高）', /\.pm::after\{[^}]*left:-8rpx; right:-8rpx; top:-16rpx; bottom:-16rpx/.test(F.stss)],
  // 问085-z 甲 N16 帧5 改钉终稿：三格去框、列间竖线，一行均分不换行（flex:1 1 0 + min-width:0 保证不被切出屏）
  ['cash 半屏三格一行均分、列间竖线、不被切出屏', /\.cshg\{\s*display:flex;\s*flex-wrap:nowrap;\s*\}/.test(F.aiss) && /\.cshc\{\s*flex:1 1 0;\s*min-width:0;/.test(F.aiss) && /\.cshc:first-child\{\s*border-left:none;/.test(F.aiss)],
  ['P76 半屏数格放不下时换行、格内留 8rpx', /\.ng\{ display:flex; flex-wrap:wrap; row-gap:16rpx;/.test(F.rss) && /\.gc\{ flex:1 1 auto; min-width:0; padding:0 8rpx;/.test(F.rss)],
  ['P65 夹具：人数步数秒数次数用整数、不造小数', /CUR_ROUTE\.endsWith\('opsfix\/usage'\)/.test(F.srend)],
  ['P60 recent 标题与胶囊留 16 且可收缩', [F.of_recent, F.of_phone, F.qss].every(c => /\.t\{flex:1;margin-right:16rpx;/.test(c) && /\.jn,\.t\{min-width:0;word-break:break-all;\}/.test(c))],
  ['P63 invcheck 圆点不被压扁', /\.pd\{flex:none;width:16rpx;/.test(F.of_invcheck)],
  ['P70 错题页顶部胶囊可换行', /\.seg\{ margin:8rpx 0 32rpx; \}/.test(F.ew) && /\.segt\{ display:flex; align-items:stretch;/.test(F.app) && /\.segi\{[^}]*flex:1 1 0; min-width:0;/.test(F.app)],
  ['075 渲染器还原被页面样式串染的 .sheet.in', /\.sheet\.in\[data-c\]\{height:auto!important/.test(F.lib)],
];
const F = { wxml: rd('miniprogram/pages/aiask/index.wxml'), js: rd('miniprogram/pages/aiask/index.js'), aiss: rd('miniprogram/pages/aiask/index.wxss'), sheet: rd('miniprogram/components/sheet/index.wxss'), app: rd('miniprogram/app.wxss'), tag: rd('miniprogram/components/ai-tag/index.wxss'), ed: rd('miniprogram/components/emptydraw/index.wxss'), dss: rd('miniprogram/pages/detail/index.wxss'), dwx: rd('miniprogram/pages/detail/index.wxml'), lib: rd('lab/d2433_render_lib.js'), rss: rd('miniprogram/pages/aitrade/detail.wxss'), rss0: rd('miniprogram/pages/aitrade/detail.wxss'), pss: rd('miniprogram/pages/opsfix/phone.wxss'), pwx: rd('miniprogram/pages/opsfix/phone.wxml'), qss: rd('miniprogram/pages/opsfix/plan.wxss'), qwx: rd('miniprogram/pages/opsfix/plan.wxml'), ew: rd('miniprogram/pages/aiexam/wrong.wxss'), rcss: rd('miniprogram/pages/remindcfg/index.wxss'), djs: rd('miniprogram/pages/aitrade/detail.js'), dxml: rd('miniprogram/pages/aitrade/detail.wxml'), stwx: rd('miniprogram/pages/aitrade/remind.wxml'), stss: rd('miniprogram/pages/aitrade/remind.wxss'), srend: rd('lab/d2430_stress_render.js'), ...Object.fromEntries(['merge','health','transfer','invcheck','usage','recent','phone'].map(n => ['of_' + n, rd('miniprogram/pages/opsfix/' + n + '.wxss')])) };
for (const [m, v] of pins(F)) ok(m, v);
// 闻喜库零差异（相对本任务起点 75abbb60）
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
const g = cp.spawnSync('git', ['-C', root, 'diff', '--stat', '75abbb60', 'HEAD', '--', 'miniprogram/utils/role.js'], { encoding: 'utf8' }).stdout.trim();
const w = cp.spawnSync('git', ['-C', root, 'diff', '--stat', '--', 'miniprogram/pages/wxtask', 'miniprogram/utils/role.js'], { encoding: 'utf8' }).stdout.trim();
const gWx = cp.spawnSync('git', ['-C', root, 'diff', '--stat', '75abbb60', 'HEAD', '--', 'miniprogram/pages/wxtask'], { encoding: 'utf8' }).stdout.trim();
ok('闻喜库、ROLE_TABS 零改动（wxtask 仅问1017 出货单位两笔那几行除外）', (!g || require('./_role1184b.js').onlyCuststock('75abbb60')) && (!w || require('./_role1184b.js').onlyCuststock('HEAD')) && (!gWx || require('./_wx1017.js').only1017('75abbb60')));
ok('闻喜库空态仍走 legacy（.exb 不影响）', /legacy="\{\{true\}\}"/.test(rd('miniprogram/pages/wxtask/index.wxml')));
// 反证：逐条撤修，对应钉子必须变红
const undo = [
  ['单位又塞回数字格', 'wxml', s => s.rg('{{g.v}}</view></view></view>', '{{g.v}}<text class="gu">{{g.u}}</text></view></view></view>')],   // 问469 删了数格下的 .gs 行，锚点改到 .gv 收尾处,
  ['标签不拼单位', 'js', s => s.rg("kl: g.u ? g.k + '（' + g.u + '）' : g.k", 'kl: g.k')],
  ['sheet-band 改回 12', 'sheet', s => s.rg('.sheet-band{ flex:0 0 auto; padding-bottom:0; margin-bottom:16rpx;', '.sheet-band{ flex:0 0 auto; padding-bottom:0; margin-bottom:12rpx;')],
  ['sheet-hd 改回 20', 'sheet', s => s.rg('.sheet-hd{ padding:16rpx 32rpx 0 !important;', '.sheet-hd{ padding:20rpx 32rpx 0 !important;')],
  ['.nmc 改回 20', 'app', s => s.rg('align-items:flex-start; padding:0 24rpx; }', 'align-items:flex-start; padding:0 20rpx; }')],
  ['.ait 改回 4', 'tag', s => s.rg('padding:8rpx 16rpx', 'padding:4rpx 16rpx')],
  ['.ex-t 改回 44', 'ed', s => s.rg('margin-top:0; text-align:center; }', 'margin-top:44rpx; text-align:center; }')],
  ['.ex-art 塞回（问546）', 'ed', s => s.rg('.exb.lite .ex-t', '.exb .ex-art{ width:200rpx; }\n.exb.lite .ex-t')],
  ['.nmv 改回 6', 'app', s => s.rg('.nmv{ margin-top:8rpx;', '.nmv{ margin-top:6rpx;')],
  ['cash 单位塞回数值', 'wxml', s => s.rg('{{item.v}}</text>', '{{item.v}}<text class="cshu"> {{item.u}}</text></text>')],
  ['phone 按钮不撑满', 'pss', s => s.rg('.ft{display:flex;width:100%;}', '')],
  ['plan 按钮不撑满', 'qss', s => s.rg('.ft{display:flex;width:100%;}', '')],
  ['标题去掉与 × 的间距', 'sheet', s => s.rg('margin-right:16rpx; font-weight:600', 'font-weight:600')],
  ['× 热区改回 12', 'sheet', s => s.rg(/(\.sheet-x::after\{[^}]*)-16rpx/, '$1-12rpx')],
  ['输入框去掉省略号', 'rss', s => s.rg('text-overflow:ellipsis;', '')],
  ['数格标签不再贴底', 'aiss', s => s.rg('align-items:flex-end; justify-content:center; }', 'align-items:flex-start; justify-content:center; }')],
  ['详情按钮改回定高', 'dss', s => s.rg('min-height: 92rpx;line-height: 44rpx;', 'height: 92rpx;line-height: 92rpx;')],
  ['上传按钮文案缩短', 'dwx', s => s.rg("'核对无误　确认上传'", "'核对无误并上传'")],
  ['上传行不再换行分宽', 'dss', s => s.rg('.btns.fit{flex-wrap:wrap;', '.btns.fit{')],
  ['上传按钮内边距缩回 16', 'dss', s => s.rg('.btns.fit .btn{flex:1 1 auto;padding:24rpx 32rpx;}', '.btns.fit .btn{flex:1 1 auto;padding:24rpx 16rpx;}')],
  ['recent 标题不留间距', 'of_recent', s => s.rg('.t{flex:1;margin-right:16rpx;', '.t{flex:1;')],
  ['invcheck 圆点可被压扁', 'of_invcheck', s => s.rg('.pd{flex:none;', '.pd{')],
  ['错题页胶囊轨道不均分收缩', 'app', s => s.rg('.segi{ position:relative; flex:1 1 0; min-width:0;', '.segi{ position:relative; flex:none;')],
  ['merge 数格改回无裁剪', 'of_merge', s => s.rg('.grid{display:flex;padding:32rpx 0;overflow:hidden;}', '.grid{display:flex;padding:32rpx 0;}')],   // 2026-10-19 P019：.btn.danger 也有 overflow:hidden，反证改指 .grid 那条
  ['merge 数格去掉 left:-1rpx 外移', 'of_merge', s => s.rg('position:relative;left:-1rpx;', '')],
  ['相邻选中行不留间距', 'rcss', s => s.rg('.row.sel + .row.sel{margin-top:8rpx;}', '')],
  ['数格单位标签退回', 'djs', s => s.rg("label: !miss && x.unit ? label + '（' + x.unit + '）' : label", 'label: label')],
  ['数格单位节点放回', 'dxml', s => s.rg('{{item.num}}</text></view></view>', '{{item.num}}<text class="gu" wx:if="{{item.unit}}"> {{item.unit}}</text></text></view></view>')],
  ['步进器单位挪回数值', 'stwx', s => s.rg('<text class="tv">{{ton}}</text>', '<text class="tv">{{ton}} 吨</text>')],
  ['步进数值与按钮不留间距', 'stss', s => s.rg('margin:0 16rpx; ', '')],
  ['cash 数格改回换行', 'aiss', s => s.rg('.cshg{ display:flex; flex-wrap:nowrap; }', '.cshg{ display:flex; flex-wrap:wrap; }')],
  ['P76 半屏数格不换行', 'rss', s => s.rg('.ng{ display:flex; flex-wrap:wrap; row-gap:16rpx;', '.ng{ display:flex;')],
  ['夹具改回造小数', 'srend', s => s.rg("CUR_ROUTE.endsWith('opsfix/usage')", "CUR_ROUTE.endsWith('x')")],
];
for (const [name, key, f] of undo) {
  const F2 = Object.assign({}, F, { [key]: f(F[key]) });
  ok('反证：' + name + ' → 钉子变红', F2[key] !== F[key] && pins(F2).some(([, v]) => !v));
}
// 反证（运行态）：临时改 detail.js，d524 必须变红；无论成败都还原
{
  const dp = path.join(root, 'miniprogram/pages/aitrade/detail.js'), orig = fs.readFileSync(dp, 'utf8');
  const d524s = rd('lab/d524_aitrade_detail_page.js');
  ok('d524 同时断言 key、带单位的 label、num 不带单位', /map\(c => c\.key\)[^\n]*'数量\/收入\/毛利'/.test(d524s) && /map\(c => c\.label\)[^\n]*'数量（吨）\/收入\/毛利'/.test(d524s) && /吨\|万元\|元/.test(d524s));
  const run = () => cp.spawnSync('node', [path.join(__dirname, 'd524_aitrade_detail_page.js')], { timeout: 60000, encoding: 'utf8' });
  const lab = "label: !miss && x.unit ? label + '（' + x.unit + '）' : label";
  const unitInNum = "num: miss ? '—' : ";
  try {
    ok('d524 在现状下为绿', run().status === 0);
    ok('反证：单位从标签挪走 → d524 变红', orig.includes(lab) && (fs.writeFileSync(dp, orig.rg(lab, 'label: label')), run().status !== 0));
    fs.writeFileSync(dp, orig);
    ok('反证：单位挪回数字后 → d524 变红', orig.includes(unitInNum) && (true) && (() => { const t = fs.readFileSync(dp, 'utf8'); const m = t.match(/num: miss \? '—' : ([^,}]+)/); if (!m) return false; fs.writeFileSync(dp, t.rg(m[0], m[0].rg(m[1], "(" + m[1] + ") + (x.unit ? ' ' + x.unit : '')"))); return run().status !== 0; })());
  } finally { fs.writeFileSync(dp, orig); }
  ok('detail.js 已还原', fs.readFileSync(dp, 'utf8') === orig);
}
console.log(bad ? 'd2434 失败 ' + bad + '/' + n : 'd2434 全过 ' + n + ' 条');
process.exit(bad ? 1 : 0);
