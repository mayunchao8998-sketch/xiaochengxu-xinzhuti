// d5416 · 问395 G1b：N3 复制对勾不压淡、行105 首句粗体、半屏结论句／无「要点」、全屏结论标签、面板页边 32rpx、表满宽（反证：旧写法必红）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/'+p),'utf8');
const W=R('pages/aiask/index.wxml'),S=R('pages/aiask/index.wxss');
let bad=0;const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const mut=(n,pred,src,f,t)=>{ if(!src.includes(f)){ok(false,'反证锚点缺失：'+n);return;} ok(!pred(src.replace(f,t)),'反证：'+n+' 必红'); };
const n3=t=>!/\.i-copy\.ok\{opacity:\.45\}/.test(t);
ok(n3(S),'N3：复制对勾不再压到 45% 透明');
ok(!n3(S+'\n.i-copy.ok{opacity:.45}'),'反证：旧规则回来必红');
const bd=t=>/\.nlw \.cb \.fs\{[^}]*font-weight:500/.test(t)&&!/\.nlw \.cb \.fs\{[^}]*font-weight:[67]00/.test(t)&&(m=>m&&+m[1]<=400)(/\.nlw \.cb\{[^}]*font-weight:(\d+)/.exec(t));   // 问338／问290：首句加重＝.fs；问469 字重 600 封 500，故 .fs 500、本体 ≤400（仍比本体重一档）
ok(bd(S),'105：回答首句加重（.nlw .cb .fs 500，.nlw .cb 本体 ≤400；问469 字重封 500）');
mut('首句 .fs 改回 400',bd,S,'.nlw .cb .fs{ font-weight:500; }','.nlw .cb .fs{ font-weight:400; }');
mut('本体改回整段 600',bd,S,'padding:0; font-size:32rpx; font-weight:400;','padding:0; font-size:32rpx; font-weight:600;');
mut('本体抬到 500（与首句同重）',bd,S,'padding:0; font-size:32rpx; font-weight:400;','padding:0; font-size:32rpx; font-weight:500;');
mut('首句 .fs 又写回 600',bd,S,'.nlw .cb .fs{ font-weight:500; }','.nlw .cb .fs{ font-weight:600; }');
const fsw=t=>/g\.fs \? 'fs'/.test(t);
ok(fsw(W),'首句分段带 fs 标记（模板）');
mut('模板去掉 fs 标记',fsw,W,"{{g.fs ? 'fs' : ''}}","");
const ld=t=>/class="plead" wx:if="\{\{!panel\.full && panel\.brief\.lead\}\}"/.test(t)&&/\.plead\{[^}]*font-weight:500/.test(t+S)&&!/\.plead\{[^}]*font-weight:[67]00/.test(t+S);
ok(ld(W),'N5：半屏结论句（加重 500，问469 字重封 500）');
mut('去掉结论句',ld,W,'class="plead"','class="plead2"');
const yd=t=>!/<view class="ah">要点<\/view>/.test(t);
ok(yd(W),'N5：去掉「要点」');
ok(!yd(W+'<view class="ah">要点</view>'),'反证：「要点」回来必红');
const ck=t=>/class="pck">结论</.test(t);
ok(ck(W),'68b：全屏结论卡带「结论」小标签');
mut('去标签',ck,W,'<view class="pck">结论</view>','');
const ord=t=>t.indexOf('class="psub')<t.indexOf('class="pcon"');
ok(ord(W),'68b：元信息在结论卡之上');
const pg=t=>/padding:24rpx 32rpx calc\(32rpx \+ env\(safe-area-inset-bottom\)\); border-radius:24rpx 24rpx 0 0;/.test(t);   // 问469 圆角分档：卡 24
ok(pg(S),'385-14：文稿面板页边 32rpx');
mut('改回 40rpx',pg,S,'padding:24rpx 32rpx calc(32rpx + env','padding:24rpx 40rpx calc(32rpx + env');
const tb=t=>/\.panel \.tb\.ptb\{ display:table; width:100%; \}/.test(t);
ok(tb(S),'表满宽、与页边对齐');
mut('表宽去掉',tb,S,'.panel .tb.ptb{ display:table; width:100%; }','.panel .tb.ptb{ }');
const seg=t=>!/seg-ask\{[^}]*padding-left:48rpx/.test(t)&&!/seg-ask \.foot\{[^}]*48rpx/.test(t)&&/\.page\.v8\.seg-mine\{ padding-left:48rpx/.test(t)&&/\.page\.v8\.seg-today, \.page\.v8\.seg-ask\{ padding-left:32rpx/.test(t);
ok(seg(S),'385-14：问AI、今天先办（问440 ⑤）页边 32rpx，我的数仍 48');
mut('问AI 再写 48',seg,S,'.page.v8.seg-today, .page.v8.seg-ask{ padding-left:32rpx','.page.v8.seg-today, .page.v8.seg-ask{ padding-left:48rpx');
mut('今天先办退回 48',seg,S,'.page.v8.seg-today, .page.v8.seg-ask{','.page.v8.seg-mine, .page.v8.seg-ask{');
console.log(bad?'d5416 失败 '+bad+' 项':'d5416 全过');process.exit(bad?1:0);
