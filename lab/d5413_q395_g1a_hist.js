// d5413 · 问395 G1a：历史列表去卡去图标全宽细线；压缩分隔灰（反证）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/hist/'+p),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const H=R('index.wxss'),S=R('sess/index.wxss');
const flat=t=>/\.hgc,\.hp\.lite \.hgc\{ background:transparent;[^}]*box-shadow:none;/.test(t)&&/\.hic\{ display:none; \}/.test(t)&&/\.hrw \+ \.hrw::before\{ left:0;/.test(t);
ok(flat(H),'98-100：历史列表无白卡、无圆形图标、细线全宽');
ok(!flat(H.split('.hic{ display:none; }').join('.hic{ display:block; }')),'反证：图标回来必红');
const g=t=>/\.sdv i\{ flex:1; height:1px; background:rgba\(60,60,67,\.18\)/.test(t)&&/\.sdv \.pc\.cel\{ background:none;/.test(t);
ok(g(S),'125/136：会话页压缩分隔灰线灰字');
ok(!g(S.replace('rgba(60,60,67,.18)','rgba(66,146,150,.35)')),'反证：青线必红');
const tab=t=>/\.hseg,\.hp\.lite \.hseg\{[^}]*background:transparent;[^}]*box-shadow:none/.test(t)&&/\.hseg > view\.on::after\{[^}]*height:4rpx/.test(t)&&/\.hmain\{ flex-direction:row;/.test(t);
ok(tab(H),'110：页签下划线式无白卡胶囊，标题左时间右一行');
ok(!tab(H.replace('.hseg > view.on::after{','.hseg > view.zz::after{')),'反证：下划线去掉必红');
console.log(`d5413 ${bad?'有失败':'全过'} ${n} 项`);process.exit(bad?1:0);
