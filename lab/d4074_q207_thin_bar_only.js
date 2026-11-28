// -*- coding: utf-8 -*-
// d4074 · 问207 只留细输入条：无 ↺、无粗条快捷钮、无图标快捷钮；空首页只留问184 定稿四行。只加严，带反证。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const P=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/'+p),'utf8');
const wxml=P('index.wxml'),wxss=P('index.wxss'),js=P('index.js');
let bad=0;const ok=(c,m)=>{console.log((c?'  ok  ':'  红  ')+m);if(!c)bad++;};
const chk=(w,s,j)=>[
 ['无 prevb 节点',!/prevb/.test(w)],['无 prevTap',!/prevTap|\\bprevN\\b/.test(j)],
 ['无 scroll-view.quick',!/class="quick/.test(w)],['无 hasq',!/hasq/.test(w+s)],
 ['wxss 无 .quick .qp/.qk-',!/\.quick\b|\.qk-/.test(s)],['wxss 无 .cic-',!/\.cic-/.test(s)],
 ['.chip 内无图标节点',!/class="ci cic/.test(w)],['js 无 chipIc',!/chipIc|CHIP_IC/.test(j)],
 ['空首页循环滚动待问问题（问942：chips tk＋tkList，无「换一组」、无 chips slice(0,4) 回头路）',/class="chips tk"/.test(w)&&/wx:for="\{\{tkList\}\}"/.test(w)&&!/换一组/.test(w)&&/tkList:/.test(j)&&!/chips: *[a-z.]*slice\(0, ?4\)/.test(j)],
 ['细条 .bar 存在',/\.bar\{[^}]*min-height:96rpx/.test(s)]];
chk(wxml,wxss,js).forEach(([m,c])=>ok(c,m));
// 反证：把被删物加回，对应项必红
const K='空首页循环滚动待问问题（问942：chips tk＋tkList，无「换一组」、无 chips slice(0,4) 回头路）';
if(wxml.replace('class="chips tk"','class="chips"')===wxml)throw new Error('反证锚点失配：replace 前后文本相同');
const mut=[['加回 prevb',wxml+'<view class="prevb"></view>',wxss,js,'无 prevb 节点'],
 ['加回 quick',wxml+'<scroll-view class="quick"></scroll-view>',wxss,js,'无 scroll-view.quick'],
 ['加回 hasq',wxml+'<view class="page hasq"></view>',wxss,js,'无 hasq'],
 ['加回 cic',wxml+'<view class="ci cic-x"></view>',wxss,js,'.chip 内无图标节点'],
 ['加回 chipIc',wxml,wxss,js+'\nfunction chipIc(){}',' js 无 chipIc'.trim()],
 ['加回「换一组」',wxml+'<text>换一组</text>',wxss,js,K],
 ['撤 chips tk',wxml.replace('class="chips tk"','class="chips"'),wxss,js,K],
 ['加回 chips slice(0,4)',wxml,wxss,js+'\nthis.setData({ chips: d.chips.slice(0, 4) })',K]];
mut.forEach(([n,w,s,j,item])=>{const r=chk(w,s,j).find(x=>x[0]===item);ok(r&&!r[1],'反证：'+n+' → 「'+item+'」转红');});
if(bad){console.log('✗ d4074 有 '+bad+' 项红。');process.exit(1);}console.log('✓ d4074 全过。');
