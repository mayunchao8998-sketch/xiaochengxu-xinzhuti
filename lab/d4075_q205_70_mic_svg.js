// -*- coding: utf-8 -*-
// d4075 · 问205-70 话筒＝base64 SVG 背景裸图标，热区 88，无底色块。只加严，带反证。
const fs=require('fs'),path=require('path');
const P=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/'+p),'utf8');
const wxml=P('index.wxml'),wxss=P('index.wxss'),js=P('index.js');
let bad=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  红  ')+m);if(!c)bad++;};
const mic=(s)=>{const m=s.match(/\.mic, [^{]*\{[^}]*\}/);return m?m[0]:'';};
const mici=(s)=>{const m=s.match(/\.mici\{[^}]*\}/);return m?m[0]:'';};
const chk=(s)=>[['.mici 用 base64 SVG 背景',/background:url\("data:image\/svg\+xml;base64,/.test(mici(s))],
 ['.mici 40rpx 图标',/width:40rpx/.test(mici(s))&&/height:40rpx/.test(mici(s))],
 ['.mic 热区 88',/min-width:88rpx/.test(mic(s))&&/height:88rpx/.test(mic(s))],
 ['.mic 无实色底',!/background:#|background-color:#/.test(mic(s))]];
chk(wxss).forEach(([m,c])=>ok(c,m));
ok(/class="mic/.test(wxml),'wxml 有 .mic');
ok(!chk(wxss.split('data:image/svg+xml;base64,').join('x:'))[0][1],'反证：去掉 base64 背景 → 转红');
ok(!chk(wxss.split('min-width:88rpx; height:88rpx').join('min-width:64rpx; height:64rpx'))[2][1],'反证：热区缩到 64 → 转红');
if(bad){console.log('✗ d4075 有 '+bad+' 项红。');process.exit(1);}console.log('✓ d4075 全过。');
