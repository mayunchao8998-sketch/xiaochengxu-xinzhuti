// d5171 · 落地B1 续：回底钮居中中性小圆；思考中单个实心黑点（问206 晚于问066/067）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const W=fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/index.wxml'),'utf8');
const S=fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/index.wxss'),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
// 2026-11-07 问700 旧演练重钉：思考指示由「单个 .wbd 实心点」改为「等待块只有一个头像（.w7av）」（问707／问711 通过稿）；判据不变：思考中只有一个指示，且不得回到三点／实心点
const wait=t=>(t.match(/id="thinking"[\s\S]*?<view class="g2bg"/)||[''])[0];
const one=t=>wait(t).length>0&&(wait(t).match(/class="w7av /g)||[]).length===1&&!/class="wbd"/.test(t);
ok(one(W),'思考中只有一个头像指示 .w7av，没有 .wbd');
ok(!one(W.replace('<view class="w7row"><view class="w7av {{live','<view class="w7row"><view class="w7av w7av"></view><view class="w7av {{live')),'反证：等待块出现两个头像必红');
ok(!one(W.replace('<view class="w7row"><view class="w7av {{live','<view class="wbd"></view><view class="w7row"><view class="w7av {{live')),'反证：回写 .wbd 实心点必红');
const dp=t=>/\.wbr \.wbd\{[^}]*opacity:1;[^}]*animation:none/.test(t);
ok(dp(S),'实心点不透明、无呼吸动画');
ok(!dp(S.replace('.wbr .wbd{ margin:0; background:var(--ink,#1C1C1E); opacity:1;','.wbr .wbd{ margin:0; background:var(--ink,#1C1C1E); opacity:.45;')),'反证：半透明必红');
ok(/<view class="edge /.test(W),'彩光边 .edge 保留（问269）');
const ce=t=>/\.page\.v8:not\(\.incog\) \.toend\{ left:50%; right:auto; width:72rpx;/.test(t);
ok(ce(S),'回底钮水平居中、72rpx 小圆');
ok(!ce(S.replace('left:50%; right:auto;','right:32rpx;')),'反证：改回右侧必红');
ok(/\.toend::after\{ content:''; position:absolute; left:-8rpx/.test(S),'热区外扩到 88rpx');
console.log(bad?'\n❌ d5171 '+bad+' 项不对':'\n✅ d5171 全部通过（'+n+' 项）');process.exit(bad?1:0);
