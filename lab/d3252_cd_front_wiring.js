// d3252 · 问088 CD 组页面接线：wxml 结构、wxss 样式（含 .lite 降级帧）、index.js 挂钩
// 反证：撤掉任一处接线，对应断言变红。
const L = require('./lib_d313x');
const PKS = 'miniprogram/pages/aiask/components/pick-list/index.wxss', PKW = 'miniprogram/pages/aiask/components/pick-list/index.wxml', PKJ = 'miniprogram/pages/aiask/pk.js';
const W = 'miniprogram/pages/aiask/index.wxml', S = 'miniprogram/pages/aiask/index.wxss', J = 'miniprogram/pages/aiask/index.js';
L.mutate({
  cam: [W, 'class="cam"', 'class="camx"'],
  pop: [W, 'class="cpop"', 'class="cpopx"'],
  nq: [J, "fups: nq88 ? [nq88] : fupsOf(d.fups)", "fups: fupsOf(d.fups)"],   // 2026-10-29 问168：下一问药丸并入 pick-list，撤修锚点跟到 PK.local 的 fups
  pkhot: [PKS, 'min-height: 88rpx; box-sizing', 'min-height: 40rpx; box-sizing'],
  voice: [W, 'class="cdhold ', 'class="cdholdx '],
  dsheet: [W, 'class="cdsh"', 'class="cdshx"'],
  lite: [S, '.page.v8.lite .cam{', '.page.v8.lite .camx{'],
  hook: [J, "require('./x088_cd.js'));", "{});"],
  mix: [J, 'Page(X88.mix(G2x({', 'Page((G2x({'],   // 2026-10-23 合并后修红：外层现为 X88.mix(G2x({，撤修锚点跟着改（去掉 X88.mix 仍须变红）
  compose: [J, 'X88.compose(', 'String('],
  directreq: [J, 'direct: true', 'direct: false'],
  ripple: [S, '.cdt::after{', '.cdtx::after{']
});
const w = L.src(W), s = L.src(S), j = L.src(J);
L.ok(/class="cam"/.test(w) && /camt/.test(w) && !/<view class="camc"/.test(w.slice(w.indexOf('class="cam"'), w.indexOf('class="quotatip"'))), '1 问444 额度卡：只一句业务话，不再有数格');
L.ok(!/class="ctg"/.test(w) && !/class="ctk"/.test(w) && !/今日剩余/.test(w), '2 问135：剩余次数小标前端不再显示（节点不存在）');
L.ok(/class="cdr/.test(w) && /cdre/.test(w) && /class="cpl/.test(w), '3 L323 限流卡＋重试药丸');
L.ok(/class="cpop"/.test(w) && /class="cptb/.test(w) && /class="cpi/.test(w), '4 L324／L325 弹层：页签与条目');
L.ok(/k === 'direct'\) \{ this\.cdToggleDirect\(\)/.test(L.src(J)) && /k: 'direct'/.test(L.src('miniprogram/pages/aiask/x1024_l6.js')) && /class="cdtag"/.test(w), '5 L357 直查开关与回答上的「直查」标');
L.ok(/class="cdp"/.test(w) && /class="cdsh"/.test(w) && /cdOpenDrafts/.test(w) && /cdGoDraft/.test(w), '6 L362 稿件药丸与列表');
L.ok(/class="cdhold /.test(w) && /cdVoiceStart/.test(w) && /cdVoiceEnd/.test(w) && /class="vrec"/.test(w), '7 L367 按住说话与录音浮层');
// 2026-10-29 问168（用户「开工」、168-1/2/3 定稿）：旧「下一问」胶囊 .fwp.cfs 与候选胶囊由 pick-list 组件取代；下一问仍是追问选项的首项（PK.local 的 fups，nq88 优先），点它走 send，不与导航段冲突
const pkw = L.src(PKW), pks = L.src(PKS), pkj = L.src(PKJ);
L.ok(/fups: nq88 \? \[nq88\] : fupsOf\(d\.fups\)/.test(j) && /nq: nq88/.test(j) && /\(parts\.fups \|\| \[\]\)\.forEach\(f => \{ if \(f\.q\) add\(f\.t, \{ send: f\.q \}\)/.test(pkj) && /class="pk-r /.test(pkw) && /<pick-list wx:if="\{\{item\.done && item\.pk/.test(w) && !/fwp|'cfs'/.test(w) && !/class="sg" data-q="\{\{item\.nq/.test(w), '8 L340 下一问并入 pick-list 首项（问168），旧 .fwp／cfs 胶囊节点不存在');
// 降级帧：pick-list 是无底无线的行，样式里没有毛玻璃、阴影、动画、底色，.lite 下无物可降；若将来加了这些，必须同时补 .lite
L.ok(!/backdrop-filter|box-shadow|animation|transition|background|border(?!-box)/.test(pks.split('/* 问1191 提问卡')[0]), '9b 降级帧：pick-list 行无毛玻璃／阴影／动画／底色，.lite 下无物可降');
// 重试药丸 .cpl 问164 去底后是纯文字钮（只有颜色，无毛玻璃／底色），.lite 无物可降；其余仍要 .lite 帧
const cplBase = (s.match(/(^|\}|\n)\.cpl\{[^}]*\}/) || [''])[0];   // 基础规则；回答区 .errln .cpl 是问412 的细线描边钮（background:none），另钉
  L.ok(/min-height:88rpx/.test(cplBase) && !/(backdrop-filter|background|box-shadow)/.test(cplBase) && /\.errln \.cpl\{[^}]*background:none/.test(s), '9 降级帧 cpl：纯文字钮 88rpx 热区，无底无毛玻璃（回答区描边钮无底）');
for (const c of ['cam', 'cpop', 'cdp', 'cdhold', 'vrec']) {
  L.ok(new RegExp('\\.page\\.v8\\.lite \\.' + c + '\\{').test(s), '9 降级帧 .lite ' + c);
}
L.ok(/\.cdt::after\{/.test(s) && /\.cdch::after\{/.test(s) && /\.pk-r\s*\{[^}]*min-height:\s*88rpx/.test(pks), '10 小控件外扩热区（≥88rpx）：胶囊 .cdt／.cdch，选项行 .pk-r（问168 取代旧下一问药丸）');
L.ok(/\.cpl\{[^}]*height:88rpx/.test(s) && /\.cdhold\{[^}]*height:88rpx/.test(s) && /class="cptb segi /.test(L.src(W)) && /\.segi\{[^}]*min-height:88rpx/.test(L.src('miniprogram/app.wxss')), '11 主要按钮高 88rpx（引用弹层分段项走共享 .segi，问329）');
const blk = s.slice(s.indexOf('问088 CD 组（g1）'));
L.ok(blk.length > 500, '12 样式块存在');
const celadon = (blk.match(/rgba\(92,170,172,\.\d+\)/g) || []).map(x => Number(x.slice(x.lastIndexOf(',') + 1, -1)));
L.ok(celadon.length > 0 && celadon.every(v => v <= 0.45), '13 青瓷染色不透明度全部 ≤.45（' + celadon.length + ' 处）');
L.ok(!/说明|提示：|请先|教你/.test(w.slice(w.indexOf('class="cdx"'))), '14 输入栏新增部分无说明性文字');
L.ok(/require\('\.\/x088_cd\.js'\)/.test(j) && /Page\(X88\.mix\(G2x\(\{/.test(j), '15 index.js 并入方法（外层 X88.mix 包 G2x，两路并存）');
L.ok(/X88\.compose\(/.test(j) && /direct: true/.test(j) && /X88\.rateView\(/.test(j) && /cdNext\(/.test(j), '16 发送带芯片、直查带标、限流出卡、下一问');
L.ok(!/wxtask|闻喜/.test(w + s.slice(s.indexOf('问088 CD 组（g1）')) + L.src('miniprogram/pages/aiask/x088_cd.js') + L.src('cloudfunctions/ai/x088_cd.js')), '17 新增内容不涉及冻结区');
L.done(__filename, { cam: 1, pop: 1, nq: 1, voice: 1, dsheet: 1, lite: 1, hook: 1, mix: 1, compose: 1, directreq: 1, ripple: 1, pkhot: 1 });
