// d5446 · 问AI 落地（11-01，定稿预览已过）：问401 甲／407／408＋409／411 甲／412／435／436／438
// 只钉结构与接线（渲染另看渲染图）；每组配撤修反证（撤掉改动断言必红）。末行「共 N 项，通过 M，失败 K」
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const R = f => fs.readFileSync(path.join(MP, f), 'utf8');
const load = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, require); return m.exports; };
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const W0 = R('index.wxml'), S0 = R('index.wxss'), J0 = R('index.js'), L0 = R('x1024_l6.js'), T0 = R('aiText.js'), P0 = R('pk.js');
const HW0 = R('hist/sess/index.wxml'), HS0 = R('hist/sess/index.wxss');

// 岗位矩阵：plusRows 是全部入口的总表，plusView 分区后一个都不能丢
const MATRIX = [];
[true, false].forEach(upOk => [[], [{ k: 'settle' }]].forEach(snaps => ['sales', 'guest'].forEach(role => [{}, { deep: 1 }, { mode: 1, full: 1, voice: 1 }].forEach(fx => [false, true].forEach(memOn => MATRIX.push({ upOk, snaps, role, fx, memOn, incog: false, cdDirect: false, deepOn: false }))))));

function suite(F) {
  const { W, S, J, L, T, P, HW, HS } = F, out = [], put = (c, m) => out.push([!!c, m]);
  let X = null, A = null; try { X = load(L); } catch (e) { X = null; } try { A = load(T); } catch (e) { A = null; }
  // 问401 甲：去「查数」标、去 pick-list 模式行，换模式只走重新回答菜单
  put(!/x342/.test(W + S) && !/act: 'mode'/.test(P) && /catchtap="rtMenuPick"/.test(W), '问401：页面无 .x342 路由标；pk.local 不出模式行；换模式走「重新回答」菜单');
  // 问407：首列与卡同色＋右侧渐隐；降级帧 0.5px 线
  put(/\.tcg \.tbc:first-child\{ background:#FFFFFF; \}/.test(S) && /\.tcg \.tbc:first-child::after\{[^}]*linear-gradient\(90deg,#FFFFFF,rgba\(255,255,255,0\)\)/.test(S)
    && /\.lite:not\(\.incog\) \.tcg \.tbc:first-child::after\{ display:none; \}/.test(S) && /\.lite:not\(\.incog\) \.tcg \.tbc:first-child\{ border-right:0\.5px solid/.test(S), '问407：固定首列纯白、右侧白→透明渐隐；降级帧去渐隐改 0.5px 线');
  // 问408＋409：只留结论句、数表、操作行；口径并进结论句括号；局限有内容才出一行
  const Wn = W.replace(/<!--[\s\S]*?-->/g, '');   // 注释里写的旧名不算
  put(!/class="fsl/.test(Wn) && !/未取到/.test(Wn) && /<view class="lmt fin" wx:if="\{\{item\.done && \(item\.lim \|\| item\.sf\.chk\) && \(!item\.nl \|\| !item\.z\.c\.length\)\}\}">/.test(Wn) && !/class="ckq"/.test(Wn) && /class="flm[^"]*" wx:if="\{\{[^}]*\.lim\}\}"/.test(Wn), '问408＋409：去独立出处／局限块；口径并进结论句（nl 且有结论句时不再单出「已核对」行，无结论句才退回）；局限有内容才在表下出一行');
  // 问411 甲：思考中输入条整条收起，光球正中＋停止在右；导航光球让位；重试行留在 .wait；吉祥物不改
  put(/<view class="thkd" wx:if="\{\{thinking\}\}">\s*<view class="tko"[^>]*><view class="pico th"><\/view><\/view>\s*<view class="tkstop" bindtap="stopAsk"/.test(W)
    && /<view class="bar \{\{down \? 'down' : ''\}\} \{\{barMulti && input \? 'multi' : ''\}\}" wx:else>/.test(W) && !/norb/.test(W) && !/\.norb/.test(S)
    && /class="wait[^"]*" wx:if="\{\{thinking\}\}"[\s\S]{0,1600}?bindtap="waitRetry"/.test(W) && /class="egl" wx:if="\{\{thinking && !lite\}\}"/.test(W) && !/\.bar\.thk/.test(S), '问411 甲：思考行（光球＋停止钮接 stopAsk）与输入条互斥；导航光球已删（问843，不存在）；.wait 重试行与 .edge 流光保留');
  put(/\.thkd \.tko\{ width:88rpx; height:88rpx;/.test(S) && /\.thkd \.tkstop\{[^}]*width:88rpx; height:88rpx;/.test(S) && /\.thkd::before\{[^}]*width:88rpx;/.test(S), '问411：光球、停止钮热区 88，左侧等宽占位让光球居中');
  // 问412：日期整块不折、正文常规字重、文稿标题不截短
  let nwOk = false;
  try { const segs = A.parse('2026-10-02 到 11-01 涨 70.00 元，编号 12-3456-7').blocks[0].segs; nwOk = segs.some(g => g.s === '2026-10-02' && g.nw) && segs.some(g => g.s === '11-01' && g.nw) && !segs.some(g => g.nw && /3456/.test(g.s)); } catch (e) { nwOk = false; }
  put(nwOk, '问412：aiText 把日期切成整块 nw 段，不误判「12-3456-7」');
  put((W.match(/\{\{g\.nw \? 'nw' : ''\}\}/g) || []).length >= 4 && /\.ap \.nw, \.ap \.bd, \.cb \.nw\{ white-space:nowrap; \}/.test(S) && /\{\{s\.nw \? 'nw' : ''\}\}/.test(HW) && /\.sbk \.nw\{ white-space:nowrap; \}/.test(HS), '问412：回答页四处分段与历史会话页都挂 nw 类、样式不换行');
  put(/\.atx \.ap, \.page\.v8 \.nlw \.cb\{ font-weight:400;/.test(S) && /\.dt1\{ white-space:normal; word-break:break-all; \}/.test(S) && /clip\(t, 36\)|slice\(0, 36\)|, 36\)/.test(T), '问412：正文常规字重；文稿卡标题可折两行、截断放到 36 字');
  // 问435：卡纯白、无边无影无模糊
  put(/\.page\.v8:not\(\.incog\) \.tcg, \.page\.v8:not\(\.incog\) \.doc\{ background:#FFFFFF; border:none; box-shadow:none;/.test(S), '问435：表格卡、文稿卡纯白，不描边、不加阴影');
  // 问436：操作行／出处中性灰、无底；热区 88
  put(/\.page\.v8 \.tbs, \.page\.v8 \.shs, \.page\.v8 \.remsrc, \.page\.v8 \.gs\{ color:var\(--ink3\); \}/.test(S) && /\.cashchip, [^{]*\.wks[^{]*\{[^}]*background:none;[^}]*color:var\(--ink3\)/.test(S) && /\.cashchip::after, \.page\.v8 \.wks::after\{[^}]*height:88rpx/.test(S), '问436：出处、去原页中性次级灰、无胶囊底，热区 88');
  // 问438：＋半屏分区
  put(/<view class="sheet snapsh p438[^"]*">[\s\S]{0,200}?<view class="p4x" bindtap="plusClose"[^>]*><\/view><text class="p4t">添加<\/text>/.test(W) && /wx:for="\{\{plusV\.tiles\}\}"[^>]*bindtap="plusPick"/.test(W) && /wx:for="\{\{plusV\.rows\}\}"[^>]*bindtap="plusPick"/.test(W), '问438：左上关闭圆钮＋居中「添加」；三块大按钮与设置行都接 plusPick');
  put(/\.sheet\.p438\{ background:#F1F0ED;/.test(S) && /\.p438 \.p4b\{[^}]*background:#FFFFFF;/.test(S) && /\.p4r\{[^}]*min-height:104rpx;[^}]*background:#FFFFFF;/.test(S) && /\.p438 \.p4x::after\{ content:''; position:absolute; left:-8rpx; right:-8rpx; top:-8rpx; bottom:-8rpx; \}/.test(S), '问438：半屏底 #F1F0ED、按钮和行纯白；关闭钮 72＋外扩到 88 热区');
  let pvOk = false, guestOk = false, tileOk = false;
  if (X && X.plusView) {
    pvOk = MATRIX.every(d => { const v = X.plusView(d); return v.lost.length === 0 && (v.rows[0] || {}).k === 'mode'; });
    guestOk = MATRIX.filter(d => d.role === 'guest').every(d => !X.plusView(d).rows.some(r => r.k === 'incog')) && MATRIX.filter(d => d.role !== 'guest').every(d => !X.plusView(d).rows.some(r => r.k === 'incog')) && /INCOG_SHOW = false/.test(L0) && /INCOG_SHOW && d\.role !== 'guest'\) rows\.push\(\{ k: 'incog', t: d\.incog \? '关闭无痕' : '无痕'/.test(L);
    tileOk = MATRIX.every(d => X.plusView(d).tiles.length === 0 && X.plusView(d).lost.length === 0);   // 问946：识别没有十足把握，拍照／相册／文件三块整块不出（代码留着）
  }
  put(pvOk, '问438：全部岗位组合（' + MATRIX.length + ' 种）plusView 无漏项，首行＝回答方式');
  put(guestOk, '问438＋问980：无痕开关所有岗位都不出（总闸 INCOG_SHOW＝false），开关行代码与客户不出的判断仍在');
  put(tileOk, '问946：添加半屏不出拍照／相册／文件块，且无漏项');
  put(/<view class="mic" wx:if="\{\{!fx\.voice && !down\}\}" bindtap="cdVoiceMode"/.test(W) && /<view class="fsx" wx:if="\{\{fx\.full && barMulti && input && !down\}\}" bindtap="fullOpen"/.test(W) && /is="inbar" data="\{\{input, barMulti,/.test(W), '问438：按住说话回到输入条话筒，全屏编辑回到输入条展开钮；barMulti 显式传进 inbar');
  put((S.match(/(^|\n)\.fxb\{/g) || []).length === 1 && /\n\.fsx\{[^}]*width:88rpx; height:88rpx;/.test(S) && /\n\.fsxi\{/.test(S), '问438：展开钮用独立类 .fsx（热区 88），不覆盖「已改正」徽标 .fxb');
  put(/show="\{\{xs === 'mode'\}\}"[\s\S]{0,400}?data-k="direct" bindtap="xsToggle"[\s\S]{0,400}?data-k="deep" bindtap="xsToggle"[\s\S]{0,1600}?bindtap="detailPick"/.test(W) && /xsToggle\(e\) \{[^}]*cdToggleDirect\(\)[^}]*toggleDeep\(\)/.test(J) && /modeOpen\(\)[\s\S]{0,400}?dopts: AC\.detailOpts/.test(J), '问438：直查、深度查证、详略并进回答方式半屏，原函数照接');
  return out;
}
const F0 = { W: W0, S: S0, J: J0, L: L0, T: T0, P: P0, HW: HW0, HS: HS0 };
suite(F0).forEach(([c, m]) => ok(c, m));
const mut = o => Object.assign({}, F0, o);
const bad = [
  ['路由标回来', mut({ W: W0.replace('<pick-list ', '<view class="x342"></view><pick-list ') })],
  ['首列渐隐撤掉', mut({ S: S0.replace('linear-gradient(90deg,#FFFFFF,rgba(255,255,255,0))', 'none') })],
  ['降级帧不画 0.5px 线', mut({ S: S0.replace('.tcg .tbc:first-child{ border-right:0.5px solid', '.tcg .tbc:first-child{ border-right:1px solid') })],
  ['口径括号撤掉', mut({ W: W0.replace("&& (!item.nl || !item.z.c.length)}}\">", "}}\">") })],
  ['思考时输入条不收', mut({ W: W0.replace(`{{barMulti && input ? 'multi' : ''}}" wx:else>`, `{{barMulti && input ? 'multi' : ''}}">`) })],
  ['停止钮不接 stopAsk', mut({ W: W0.replace('class="tkstop" bindtap="stopAsk"', 'class="tkstop"') })],
  ['导航光球不让位', mut({ W: W0.replace('<view class="thkd" wx:if="{{thinking}}">', '<view class="norb"></view><view class="thkd" wx:if="{{thinking}}">') })],
  ['重试行被删', mut({ W: W0.replace('bindtap="waitRetry"', '') })],
  ['停止钮热区缩到 64', mut({ S: S0.replace('.thkd .tkstop{ position:relative; width:88rpx; height:88rpx;', '.thkd .tkstop{ position:relative; width:64rpx; height:64rpx;') })],
  ['日期不切段', mut({ T: T0.replace('nw: true', 'nw: false') })],
  ['历史页不挂 nw', mut({ HW: HW0.replace("{{s.nw ? 'nw' : ''}}", '') })],
  ['卡片加回阴影', mut({ S: S0.replace('.page.v8:not(.incog) .doc{ background:#FFFFFF; border:none; box-shadow:none;', '.page.v8:not(.incog) .doc{ background:#FFFFFF; border:none; box-shadow:0 2px 8px #000;') })],
  ['出处改回青', mut({ S: S0.replace('.page.v8 .gs{ color:var(--ink3); }', '.page.v8 .gs{ color:var(--kink); }') })],
  ['关闭钮不接 plusClose', mut({ W: W0.replace('<view class="p4x" bindtap="plusClose"', '<view class="p4x"') })],
  ['半屏底改白', mut({ S: S0.replace('.sheet.p438{ background:#F1F0ED;', '.sheet.p438{ background:#FFFFFF;') })],
  ['拍单据又标成不进半屏', mut({ L: L0.replace('const TILES_OPEN = false;', 'const TILES_OPEN = true;') })],
  ['回答方式行丢了', mut({ L: L0.replace("rows.push({ k: 'mode', t: '回答方式', v: modeNow(d), sw: false });", '') })],
  ['客户也出无痕', mut({ L: L0.replace("if (INCOG_SHOW && d.role !== 'guest') rows.push({ k: 'incog'", "if (INCOG_SHOW) rows.push({ k: 'incog'") })],
  ['无痕开关又打开', mut({ L: L0.replace('const INCOG_SHOW = false;', 'const INCOG_SHOW = true;') })],
  ['话筒不接 cdVoiceMode', mut({ W: W0.replace('<view class="mic" wx:if="{{!fx.voice && !down}}" bindtap="cdVoiceMode"', '<view class="mic" wx:if="{{!fx.voice && !down}}"') })],
  ['barMulti 不传进 inbar', mut({ W: W0.split('data="{{input, barMulti,').join('data="{{input,') })],
  ['展开钮又借用 .fxb', mut({ S: S0.replace('\n.fsx{ position:absolute;', '\n.fxb{ position:absolute;') })],
  ['回答方式半屏丢了直查', mut({ W: W0.replace('data-k="direct" bindtap="xsToggle"', 'data-k="direct"') })]
];
bad.forEach(([n, F]) => { let r; try { r = suite(F); } catch (e) { r = [[false]]; } ok(r.some(x => !x[0]), '反证：' + n + ' → 变红'); });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
