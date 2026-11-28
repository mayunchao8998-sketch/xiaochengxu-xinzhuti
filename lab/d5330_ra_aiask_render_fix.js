// d5330 · 渲染返修 A 组（aiask）：数格 g3 两列、澄清不显示导出行、109 去青瓷、94 灰字一行、125/136、96/97 全屏文稿、219、192
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/'+p),'utf8');
const W=R('index.wxml'),S=R('index.wxss'),J=R('index.js');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
// 1 .nlw .grid.fin.g3 两格一行、有分隔
const g3=t=>/\.page\.v8 \.nlw \.grid\.fin\.g3 \.gc,[^{]*\.gc:first-child,[^{]*\.gc:last-child\{[^}]*flex:0 0 50%[^}]*border-right:0\.5px solid/.test(t)&&/\.nlw \.grid\.fin\.g3 \.gc:nth-child\(2n\)\{ border-right:none/.test(t);
ok(g3(S),'数格：.nlw .grid.fin.g3 每行两格等宽、有分隔线');
ok(!g3(S.replace('flex:0 0 50%; max-width:50%; box-sizing:border-box; padding:16rpx; align-items:center','flex:1 1 0; padding:16rpx; align-items:center')),'反证：去掉 50% 必红');
// 2 澄清（pick.opts）不得变成导出勾选行
ok(/pick: d\.pick && Array\.isArray\(d\.pick\.items\) && d\.pick\.items\.length \?/.test(J),'澄清 pick 无 items 时不生成导出 pick');
ok(!/pick: d\.pick \? Object/.test(J),'反证：旧写法已无');
ok(/item\.pick && item\.pick\.items && item\.pick\.items\.length/.test(W),'wxml：导出勾选行要求 items 非空');
// 3 109
const rt=t=>/\.page\.v8 \.errln \.rt,\.page\.v8 \.errln \.cpl\{[^}]*border:0\.5px solid rgba\(60,66,72,\.28\)[^}]*color:var\(--ink,#1C1C1E\)/.test(t);
ok(rt(S),'109：重试／重新提问中性细边、主色字');
ok(!rt(S.replace('color:var(--ink,#1C1C1E); background:none; }\n.page.v8 .errln .rt::after','color:var(--kink); background:none; }\n.page.v8 .errln .rt::after')),'反证：改回青瓷字必红');
// 4 94
ok(/\.page\.v8 \.boot-err\{[^}]*color:var\(--ink3/.test(S)&&!/boot-err\{[^}]*background:rgba\(160,70,60/.test(S),'94：错误行灰字一行，无红底条');
ok(/加载失败\{\{bootEid \? ' ' \+ bootEid : ''\}\} 重试/.test(W),'94：文案「加载失败 E-xxxx 重试」，无编号只显「加载失败 重试」');
// 5 125/136
ok(!/已压缩 \{\{cmpN\}\} 轮/.test(W),'125：去「已压缩 N 轮」胶囊');
ok(/<view class="qb-dvc[^>]*><view class="qb-dvl"><\/view><text class="qb-dvt">\{\{item\.dvc\}\}<\/text><view class="qb-dvl"><\/view><\/view>/.test(W),'125（问395 改）：上文已整理两侧灰细线居中');
ok(/\.qb-dvc \.qb-dvt[^{]*\{[^}]*background:none[^}]*font-size:24rpx/.test(S),'125：12px 灰字无胶囊');
ok(/查了 \{\{item\.used\}\}/.test(W),'125：展开区补「查了 X」行');
// 6 219
ok(/次数（次）/.test(J)&&/用时（秒）/.test(J)&&/t: '写回答'/.test(J)&&/t: '查数'/.test(J),'219：过程两组数格（查数／写回答，次数（次）／用时（秒））');
ok(/usedpg/.test(W)&&/\.usedx\.half\{ width:50%/.test(S),'219：wxml 数格标签在上两格等宽');
// 7 96/97
ok(/class="ic i-copy phi"/.test(W)&&/class="ic i-dl phi"/.test(W)&&/class="ic i-close phi"/.test(W),'96：右上复制／下载／关闭三图标');
ok(!/i-back" wx:if="\{\{panel\.full\}\}"/.test(W),'96：全屏去返回钮');
ok(/class="pcon" wx:if="\{\{panel\.full && panel\.brief\.pts\.length\}\}"/.test(W)&&/panel\.brief\.pts\.length && !panel\.full/.test(W),'96：顶部结论块，全屏去「要点」直排');
ok(/\.panel\.full \.psub\.glass,\.panel\.full \.c88g\.glass/.test(S),'96：元信息、数据各一块玻璃');
ok(/<view class="pbar" wx:if="\{\{panel\.full\}\}"><view class="pbn pri"/.test(W),'96：底部只留「导出」');
ok(/\.panel\.full \.phi\{ width:88rpx; height:88rpx/.test(S),'96：图标热区 88rpx');
// 8 122/133
ok(/i-share phi" wx:if="\{\{!panel\.full && panel\.sh\}\}"/.test(W)&&/'panel\.sh': !!m\.g2sh/.test(J),'122：半屏头部补分享，在关闭左侧');
// 9 192
// 11-01 问411 甲版（用户看过预览）：思考中输入条整条收起，底部正中光球＋右侧停止钮；原「输入条光晕 .bar.thk」随输入条一起不再出现，改钉思考行（更严：多钉停止钮接线与 bar 互斥）
ok(/\.pico\.th::after/.test(S)&&!/\.bar\.thk/.test(S)&&/<view class="thkd" wx:if="\{\{thinking\}\}">[\s\S]{0,200}?class="pico th[\s\S]{0,300}?class="tkstop" bindtap="stopAsk"/.test(W)&&!/\.egl\{ background:radial-gradient/.test(S)&&/\.egl\{ position:fixed[^}]*inset 0 0 64rpx 8rpx[^}]*inset 0 0 160rpx/.test(S),'192/119：吉祥物光球、输入条光晕；四边流光保持改前宽幅（不收成底部泛光，Fable 11-01 裁）');
ok(!/thinking \? 'thk' : ''/.test(W)&&/<view class="bar \{\{down \? 'down' : ''\}\} \{\{barMulti && input \? 'multi' : ''\}\}" wx:else>/.test(W),'192→问411：思考态不再给输入条加类，输入条与思考行互斥（wx:else）');
ok(!(/<view class="thkd" wx:if="\{\{thinking\}\}">[\s\S]{0,200}?class="pico th[\s\S]{0,300}?class="tkstop" bindtap="stopAsk"/.test(W.replace('bindtap="stopAsk" aria-role="button" aria-label="停止"','aria-role="button" aria-label="停止"'))),'反证：停止钮不接 stopAsk，上上条必红');
ok(/\.egl\{ background:radial-gradient/.test(S+'\n.page.v8:not(.lite) .egl{ background:radial-gradient(130% 34% at 50% 100%,#fff,#fff); }'),'反证：把底部泛光塞回去，上一条必红（判据可触发）');
// 10 问377 输入条不被改坏、共享分段类不动
ok(!/\.bar\.thk\{[^}]*(height|min-height|padding)/.test(S),'问377：光晕不改输入条几何');
const app=fs.readFileSync(path.join(__dirname,'..','miniprogram/app.wxss'),'utf8');
// 问471（用户 11-02 原话「按 Claude」＝字重只用 400/500）→ 问469 落地 9c4beeeb0d 加了页面级 .page.v8 .segi.on/.segc.on 字重 500；只精确放行这一条（选择器、属性、值全等），其余 .segt/.segi 仍一概不许动
const SEG_OK='.page.v8 .segi.on, .page.v8 .segc.on{ font-weight:500; }';
const segTail=(css)=>css.slice(css.indexOf('渲染返修 109'));
const segClean=(css)=>segTail(css).split(SEG_OK).join('');
ok(/\.segt/.test(app)&&/\.segi/.test(app)&&!/\.segt|\.segi/.test(segClean(S))&&segTail(S).split(SEG_OK).length===2,'.segt/.segi 共享分段类未被动（仅问471 放行 .segi.on／.segc.on 字重 500 一条，精确全等）');
ok(/\.segi/.test(segClean(S+'\n.page.v8 .segi{ padding:0; }')),'反证：多一条 .segi 规则 → 报红');
ok(/\.segi/.test(segClean(S.replace(SEG_OK,'.page.v8 .segi.on, .page.v8 .segc.on{ font-weight:600; }'))),'反证：放行那条字重改成 600 → 报红');
console.log(bad?'\n❌ d5330 '+bad+' 项不对':'\n✅ d5330 全部通过（'+n+' 项）');process.exit(bad?1:0);
