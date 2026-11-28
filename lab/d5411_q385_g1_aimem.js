// d5411 · 问385 返修 G1：385-04 工具集图标统一灰、385-14 aimem 页边对齐 32rpx（反证：旧写法必红）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aimem/'+p),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
// 2026-11-16 问1104-33 重钉：问807（f8476a10b／2372779bc）把业务工具图标集中到 styles/icons.wxss，改成 --ic 遮罩、一律墨色 %231F1E1D（线宽 1.5 圆头），toolset.wxss 里不再有 base64 图标，旧的「#5F6368 描边＋恰好 6 个」判据已无落点。
//   现行判据（同一件事「385-04 工具集图标统一单色」，且加严）：toolset.wxml 用到的每个 .mic.gxxx 在 icons.wxss 都有 --ic 定义、全部 .mic.g* 定义的描边只准是墨色一种、toolset.wxss 不许自带 base64 图标。
const T=fs.readFileSync(path.join(__dirname,'..','miniprogram/styles/icons.wxss'),'utf8');
const TS=R('toolset.wxss');
const XW=R('toolset.wxml');const used=[...new Set((XW.match(/\bmic (g[a-z0-9]+)/g)||[]).map(x=>x.slice(4)))];
const icons=(t,ts)=>{ts=ts==null?TS:ts;const defs=t.match(/\.mic\.g[a-z0-9]+\{--ic:url\("data:image\/svg\+xml,[^")]+"\)/g)||[];const defd=used.length>0&&used.every(c=>new RegExp('\\.mic\\.'+c+'\\{--ic:url\\("data:image/svg\\+xml,').test(t));return defd&&defs.length>=used.length&&defs.every(u=>{const c=(u.match(/stroke='(%23[0-9A-Fa-f]{3,6})'/g)||[]);return c.length>0&&c.every(x=>/%231F1E1D/i.test(x));})&&!/base64,/.test(ts);};
ok(icons(T),'385-04：工具集图标（wxml 用到的 '+used.length+' 类全有 --ic 定义）描边统一墨色 #1F1E1D、toolset.wxss 不自带 base64');
ok(!icons(T.replace(/\.mic\.gappr\{[^\n]*/,'')),'反证（问583）：删掉一个用到的图标定义必红');
ok(!icons(T.replace(/\.mic\.gaiset\{/,'.mic.gzzz{')),'反证（问583）：换掉一个点名图标必红');
ok(!icons(T.replace(/(\.mic\.gauth\{[^\n]*?)%231F1E1D/,'$1%233E8F86')),'反证：图标改回青瓷色必红');
ok(!icons(T,TS+'\n.mic.gextra{background-image:url("data:image/svg+xml;base64,AAAA")}'),'反证：toolset.wxss 又自带 base64 图标必红');
const pads=['index.wxss','gate.wxss','pref.wxss'].map(R).join('\n');
const sel=['\\.mg','\\.sr','\\.mi','\\.tp'];
const clean=t=>sel.every(s=>!new RegExp('(^|\\n)'+s+'\\{[^}]*padding:[^;}]*\\b16rpx\\b[^;}]*\\b16rpx\\b').test(t));
ok(clean(pads),'385-14：aimem 各块不再叠加 16rpx 横向内边距');
ok(!clean(pads+'\n.mg{ padding:16rpx 16rpx; }'),'反证：叠回 16rpx 必红');
const IX=R('index.wxss');
const c3=t=>/\.cells \.cc\{[^}]*flex:0 0 33\.333%/.test(t);
ok(c3(IX),'385-08：aimem 数格每格固定三分之一宽，两格行与三格行列对齐');
ok(!c3(IX.replace('flex:0 0 33.333%','flex:1')),'反证：改回 flex:1 必红');
console.log(`d5411 ${bad?'有失败':'全过'} ${n} 项`);process.exit(bad?1:0);
