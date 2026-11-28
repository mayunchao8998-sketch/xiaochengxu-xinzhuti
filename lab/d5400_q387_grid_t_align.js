// d5400 · 问387：104 帧「成本（元）」数格对齐——长数两格一行（.gc.t）所有格同一居中对齐、行间 32rpx，不被「首格靠左末格靠右」带偏
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const S=fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/index.wxss'),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const al=t=>/\.nlw \.grid\.fin \.gc\.t,[^{]*\.gc\.t:first-child,[^{]*\.gc\.t:last-child\{ align-items:center; text-align:center; \}/.test(t);
ok(al(S),'.gc.t 含首格、末格一律居中');
ok(!al(S.replace('.gc.t:first-child,','.gc.t:x,')),'反证：去掉首格一条必红');
ok(!al(S.replace('.gc.t:last-child{ align-items:center','.gc.t:last-child{ align-items:flex-end')),'反证：末格改靠右必红');
const gap=t=>/\.nlw \.grid\.fin \.gc\.t:nth-child\(n\+3\)\{ padding-top:32rpx; \}/.test(t);
ok(gap(S),'换行后行间 32rpx');
ok(!gap(S.replace('.gc.t:nth-child(n+3){ padding-top:32rpx; }','.gc.t:nth-child(n+3){ padding-top:0; }')),'反证：行间归零必红');
// 一行三格的 首左中中末右 不动
ok(/\.nlw \.grid\.fin \.gc:first-child\{ align-items:flex-start; text-align:left; \}/.test(S)&&/\.nlw \.grid\.fin \.gc:last-child\{ align-items:flex-end; text-align:right; \}/.test(S),'一行三格原对齐规则未动');
console.log(bad?'❌ 红 '+bad+'/'+n:'✅ 全绿 '+n+'/'+n);process.exit(bad?1:0);
