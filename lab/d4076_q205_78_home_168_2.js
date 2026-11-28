// -*- coding: utf-8 -*-
// 2026-11-16 问1104-33 重钉：问942 起首屏推荐行改 tkList 循环滚动、问554／问586 去细线后左内距 48rpx 已无，改钉现行行高 88rpx（热区）；判据只换到现行。
// d4076 · 问205-78 问184/问186 对 168-2 定稿：顶栏瘦身、快捷入口只在空首页（问207 后为四行 chips）；回答后底部无快捷。只加严，带反证。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const P=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/'+p),'utf8');
const wxml=P('index.wxml'),wxss=P('index.wxss'),js=P('index.js');
let bad=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  红  ')+m);if(!c)bad++;};
const chk=(w,s)=>[
 ['chips 行只在空首页 welcome 内',/class="welcome[\s\S]*?wx:for="\{\{tkList\}\}"/.test(w)],
 ['dockq 只留 aigen',/class="dockq"[\s\S]*?class="aigen"/.test(w)&&!/dockq[^>]*>[\s\S]{0,200}scroll-view/.test(w)],
 ['.welcome .chips .chip 行高 88rpx 且无左内距（问554／问586 现行：去细线、热区 88）',/\.welcome \.chips \.chip\{[^}]*height:88rpx;[^}]*min-height:88rpx;[^}]*padding:0;/.test(s)],
 ['顶栏 segs 仍在',/segs/.test(w)]];
chk(wxml,wxss).forEach(([m,c])=>ok(c,m));
ok(!chk(wxml,wxss.replace('.welcome .chips .chip{ box-sizing:border-box; width:100%; height:88rpx; min-height:88rpx;','.welcome .chips .chip{ box-sizing:border-box; width:100%; height:60rpx; min-height:60rpx;'))[2][1],'反证：行高改矮 → 转红');
ok(!chk(wxml.replace(/<view class="aigen">/,'<scroll-view class="quick"></scroll-view><view class="aigen">'),wxss)[1][1],'反证：dock 加回 quick → 转红');
if(bad){console.log('✗ d4076 有 '+bad+' 项红。');process.exit(1);}console.log('✓ d4076 全过。');
