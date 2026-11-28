// d5414 · 问402：问AI 输入条空态与回答后同宽同高（单行恒 96，多行才长高；反证）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const W=fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/index.wxss'),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const one=t=>/\.bar:not\(\.multi\)\{ height:96rpx; \}/.test(t)&&/\.bar:not\(\.multi\) \.inp\{ height:96rpx !important;/.test(t);
ok(one(W),'单行态外框与输入区恒 96rpx，不受 auto-height 残留影响');
ok(!one(W.replace('.bar:not(.multi) .inp{ height:96rpx !important;','.bar:not(.multi) .inp{ height:auto;')),'反证：去掉输入区定高必红');
ok(/\.page\.v8\.seg-ask \.foot\{ left:32rpx; right:32rpx; \}/.test(W)&&/\.foot\{ position:fixed; left:32rpx; right:32rpx;/.test(W),'两态共用同一 foot，左右 32rpx 相同');
ok(!/\.foot\{[^}]*(left|right):(?!32rpx)[^;}]*;/.test(W.replace(/\.page\.v8\.seg-today[^\n]*\n/,'').split('\n').filter(l=>/^\.foot\{|^\.page\.v8\.seg-ask \.foot/.test(l)).join('\n')),'无其他规则改 foot 左右');
ok(/\.bar\.multi\{ align-items:flex-end; \}/.test(W),'多行仍向上长高（multi 不被定高）');
console.log(`d5414 ${bad?'有失败':'全过'} ${n} 项`);process.exit(bad?1:0);
