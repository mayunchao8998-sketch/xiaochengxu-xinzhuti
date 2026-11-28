// -*- coding: utf-8 -*-
// 问790 提问后四边流光：边线由外向内渐隐融进晕光，边线与晕光之间没有不透明度断层
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6195_q785_790_edge_fade.js
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const bad = (c, m) => ok(!c, '反证 ' + m);   // 反证：被破坏的版本必须判红
const A = 'pages/aiask/';
const wxss = rd(A + 'index.wxss');
// 问924 边缘光改法（用户看过预览认可）：光带＋晕光两层同一条 conic，光带贴边最亮向内淡出，晕光＝同一条带放宽再虚化
const band = x => { const m = x.match(/\.edge \.rg\{ filter:blur\((\d+(?:\.\d+)?)rpx\);/), n = x.match(/\.edge \.m\{[^}]*left:-(\d+(?:\.\d+)?)rpx;[^}]*padding:(\d+(?:\.\d+)?)rpx (\d+(?:\.\d+)?)rpx (\d+(?:\.\d+)?)rpx (\d+(?:\.\d+)?)rpx;/); return !!m && !!n && +m[1] === 14 && +n[1] === 11.45 && +n[2] === 23.4 && +n[3] === 23.4 && +n[4] === 23.4 && +n[5] === 23.4 && (Math.max(+n[2], +n[3], +n[4], +n[5]) - +n[1]) <= 12; };   // 问924 三修 11-12 新钉（照预览源 g924.js after() band(18,22,.9)：blur 14rpx、外伸 11.45rpx、padding 23.4rpx 四边、露出 11.95rpx）；二修钉：blur 16、外伸 27、padding 38／42／39／39、露出 ≤22；二修 11-12 新钉：外伸 27rpx、padding 上右下左 38／42／39／39rpx（按边照预览量深度）；返修钉：外伸 26rpx、padding 38rpx 单值；问924 返修 11-12 钉：虚化 16rpx、外伸 26rpx、padding 38rpx（照预览量深度）；旧钉：虚化 ≥14／外伸 20／padding 42，   // 虚化 ≥14rpx；露出的带宽（padding－外伸）≤22rpx（落地复核 11-12：padding 42，旧钉 ≤24 留作注释），无硬边
const halo = x => { const m = x.match(/\.edge \.edgl\{ filter:blur\((\d+(?:\.\d+)?)rpx\); opacity:\.55; \}/), n = x.match(/\.edge \.edgl \.m\{[^}]*left:-(\d+(?:\.\d+)?)rpx;[^}]*padding:(\d+(?:\.\d+)?)rpx (\d+(?:\.\d+)?)rpx (\d+(?:\.\d+)?)rpx (\d+(?:\.\d+)?)rpx;/); return !!m && !!n && +m[1] === 44.5 && +n[1] === 25.45 && +n[2] === 50.4 && +n[3] === 50.4 && +n[4] === 51.4 && +n[5] === 51.4; };   // 问924 三修 11-12 新钉（照预览源 band(40,70,.55)：blur 44.5rpx、opacity .55、外伸 25.45rpx、padding 上右下左 50.4／53.4／51.4／51.4rpx）；二修钉：blur 45、opacity .44、外伸 27、padding 61／66／62／61；二修 11-12 新钉：晕光 padding 上右下左 61／66／62／61rpx；返修钉：padding 61rpx 单值；问924 返修 11-12 钉：blur 45rpx、opacity .44、外伸 27rpx、padding 61rpx；旧钉：blur ≥44／opacity .36／外伸 ≥40／padding 60，   // 晕光更宽（外伸 ≥40、padding 60＞光带）、虚化 ≥44rpx、opacity .36（落地复核 11-12 照预览量 px 调定；旧钉 opacity .55、padding >44 留作注释）
ok(band(wxss), '924 三修：光带＝blur 14rpx、外伸 11.45rpx、padding 23.4rpx、露出带宽 11.95rpx');
bad(band(wxss.replace('.edge .rg{ filter:blur(14rpx);', '.edge .rg{ filter:blur(3rpx);')), '924：光带不虚化（硬边）必须判红');
bad(band(wxss.replace('left:-11.45rpx; right:-11.45rpx; top:-11.45rpx; bottom:-11.45rpx; padding:23.4rpx 23.4rpx 23.4rpx 23.4rpx;', 'left:-11.45rpx; right:-11.45rpx; top:-11.45rpx; bottom:-11.45rpx; padding:80rpx;')), '924：光带过宽必须判红');
ok(halo(wxss), '924 三修：晕光＝同一条带更宽、blur 44.5rpx、opacity .55、外伸 25.45rpx、padding 50.4／50.4／51.4／51.4rpx（五修，旧 53.4）');
bad(halo(wxss.replace('padding:50.4rpx 50.4rpx 51.4rpx 51.4rpx;', 'padding:50.4rpx 53.4rpx 51.4rpx 51.4rpx;')), '924 五修反证：晕光右 padding 撤回旧值 53.4 必须判红');
bad(halo(wxss.replace('opacity:.55; }   /* 晕光', 'opacity:.9; }   /* 晕光')), '924：晕光不是 .55 必须判红');
// 不变项：色序（橙→粉→紫→蓝→青蓝→橙，首尾同色）、转一圈 6s linear、呼吸 2.8s、不设圆角、只在提问后出
// 旧钉（返修前）：conic-gradient(from 0deg,#FF9A4D,#FF6FB5,#B36BFF,#4D8BFF,#84C7E1,#FF9A4D) 等分色标，现改显式色标（只调位置，色与色序不变）
// 问924 三修 11-12：青蓝照预览源 g924.js L5 原值 #3FB6C8、色标等分 72/144/216/288（二修钉 #84C7E1、60／149／260／300 留作注释；色序不变）
const conicOk = x => /\.edge \.esp\{[^}]*conic-gradient\(from 0deg,#FF9A4D 0deg,#FF6FB5 72deg,#B36BFF 144deg,#4D8BFF 216deg,#3FB6C8 288deg,#FF9A4D 360deg\); animation:espin 6s linear infinite;/.test(x) && !/\.edge[^{]*\.(gw|edgl \.esp|rg \.esp)\{/.test(x) && !/animation-direction:reverse/.test(x) && /\.edge \.rg\{[^}]*animation:ebrl 2\.8s/.test(x) && /@keyframes ebrl\{ 0%,100%\{ opacity:\.75; \} 50%\{ opacity:1; \} \}/.test(x) && !/\.edge\{[^}]*border-radius/.test(x);
ok(conicOk(wxss), '924：一套色序、一个转速 6s linear、呼吸 .75～1／2.8s、.edge 不设圆角');
bad(conicOk(wxss.replace('animation:espin 6s linear infinite', 'animation:espin 7s linear infinite')), '924：转速改回 7s 必须判红');
bad(conicOk(wxss.replace('#FF9A4D 0deg,#FF6FB5 72deg,#B36BFF 144deg,#4D8BFF 216deg,#3FB6C8 288deg,#FF9A4D 360deg', '#B36BFF,#FF6FB5,#FF9A4D,#4D8BFF,#B36BFF')), '924：色序改回旧序必须判红');
bad(conicOk(wxss.replace('.edge .edgl{ filter', '.edge .edgl .esp{ animation-direction:reverse; }\n.edge .edgl{ filter')), '924：晕光另写反向转必须判红');
bad(conicOk(wxss.replace('.edge{ position:fixed; left:0;', '.edge{ border-radius:44rpx; position:fixed; left:0;')), '924：.edge 加圆角必须判红');
// lite 降级：单条柔带，不转、不虚化、不 display:none
// 旧钉（四修前）：opacity .55、24rpx、#84C7E1、72/145/231/288 色标
const liteOk = x => /\.page\.v8\.lite \.edge, \.page\.v8\.lite \.edge \.esp, \.page\.v8\.lite \.edge \.rg\{ animation:none; \}/.test(x) && /\.page\.v8\.lite \.edge \.rg\{ filter:none; opacity:\.37; \}/.test(x) && /\.page\.v8\.lite \.edge \.m\{[^}]*left\/26.5rpx 100% no-repeat,[^}]*right\/26rpx 100% no-repeat,[^}]*top\/100% 26rpx no-repeat,[^}]*bottom\/100% 25rpx no-repeat/.test(x) && !/\.page\.v8\.lite \.edge \.(rg|m)\{[^}]*display:none/.test(x) && /\.page\.v8\.lite \.edge \.esp\{ background:conic-gradient\(from 0deg,#FF9A4D 0deg,#FF6FB5 72deg,#B36BFF 144deg,#4D8BFF 216deg,#3FB6C8 288deg,#FF9A4D 360deg\); \}/.test(x);   // 问924 四修 11-12：lite 青蓝 #3FB6C8、等分色标 72/144/216/288、opacity .37、淡出宽 上26 右26 下25 左26rpx（三修前钉：#84C7E1、72/145/231/288、opacity .55、24rpx 四边）
bad(liteOk(wxss.split('left/26.5rpx 100%').join('left/26rpx 100%')), '924 五修反证：lite 左淡出宽撤回旧值 26rpx 必须判红');
ok(liteOk(wxss), '924：lite＝单条柔带（animation:none、filter:none、opacity .37、mask 线性淡出 26/26/25/26.5rpx（左 五修，旧 26）、光带不 display:none）');
bad(liteOk(wxss.replace('.page.v8.lite .edge .rg{ filter:none; opacity:.37; }', '.page.v8.lite .edge .rg{ display:none; }')), '924：lite 光带 display:none 必须判红');
bad(liteOk(wxss.replace('#4D8BFF 216deg,#3FB6C8 288deg,#FF9A4D 360deg); }   /* 问924 四修', '#4D8BFF 216deg,#84C7E1 252deg,#FF9A4D 360deg); }   /* 问924 四修')), '924 返修：lite 色标改回偏紫必须判红');
bad(liteOk(wxss.replace('.page.v8.lite .edge .esp, ', '')), '924：lite 下 .esp 仍转必须判红');
ok(!/\.edge \.gw|\.gw \.m|ebrw/.test(wxss), '924：已无 .gw／ebrw 残留');
ok(!/\.wb::after/.test(wxss) && /wx:if="\{\{on && \(thinking \|\| typing\)\}\}"/.test(rd(A + 'index.wxml')), '790：仍只在提问后（thinking／typing）出');

console.log(fail ? '❌ d6195 ' + fail + ' 条失败' : '✅ d6195 全部通过（共 ' + pass + ' 条）');
process.exit(fail ? 1 : 0);
