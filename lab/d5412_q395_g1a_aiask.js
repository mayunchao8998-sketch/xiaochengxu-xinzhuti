// d5412 · 问395 G1a：aiask 页边32、发送↑、停止钮深灰白方块、重试琥珀、压缩分隔灰细线居中（每项带反证）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/pages/aiask/'+p),'utf8');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const W=R('index.wxss'),X=R('index.wxml');
const last=(t,re)=>{const a=[...t.matchAll(re)];return a.length?a[a.length-1][0]:'';};
const pad32=t=>/\.page\.v8\.seg-ask\{ padding-left:32rpx; padding-right:32rpx; \}/.test(t)&&/\.page\.v8\.seg-ask \.foot\{ left:32rpx; right:32rpx; \}/.test(t);
ok(pad32(W),'385-14：aiask 页边与底部条 32rpx');
ok(!pad32(W.split('padding-left:32rpx; padding-right:32rpx;').join('padding-left:48rpx; padding-right:48rpx;')),'反证：改回 48 必红');
const chip0=t=>/\.welcome \.chips \.chip\{[^}]*padding:0;/.test(t);
ok(chip0(W),'欢迎区快捷行左缘与页边齐，无 48 缩进');
ok(!chip0(W.replace(/(\.welcome \.chips \.chip\{[^}]*)padding:0;/,'$1padding:0 0 0 48rpx;')),'反证：加回缩进必红');
const up=t=>{const m=t.match(/\.arr\{[^}]*base64,([^")']+)/);return !!m&&/M12 19V5/.test(Buffer.from(m[1],'base64').toString())&&!/border-top:4rpx/.test(t.match(/\.arr\{[^}]*\}/)[0]);};
ok(up(W),'107：发送钮是 ↑ 箭头而非 ^ 折线');
ok(!up(W.replace(/\.arr\{[^}]*\}/,'.arr{ border-top:4rpx solid #000; }')),'反证：改回折线必红');
const stop=t=>/\.sendb\.stop[^{]*\{[^}]*background:#3C4552/.test(t)&&/\.sendb\.stop \.stp\{[^}]*base64/.test(t);
ok(stop(W)&&/'stop'/.test(X),'108/119：停止态深灰圆＋白方块，去青瓷方块');
ok(!stop(W.replace('#3C4552','#CDE5E4')),'反证：停止钮回青瓷必红');
ok(/\.rt\{[^}]*color:#AB6400/.test(W),'109：重试字琥珀');
ok(!/\.rt\{[^}]*color:#AB6400/.test(W.replace('#AB6400','var(--kink)')),'反证：回青瓷必红');
const dv=t=>/\.qb-dvc\{ justify-content:center; \}/.test(t)&&/\.qb-dvc \.qb-dvl\{ background:rgba\(60,60,67,\.18\); height:1px;/.test(t);
ok(dv(W)&&(X.match(/qb-dvl/g)||[]).length===2,'125/136：压缩分隔居中、两侧灰细线');
ok(!dv(W.replace('.qb-dvc{ justify-content:center; }','.qb-dvc{ justify-content:flex-start; }')),'反证：靠左必红');
ok(/placeholder=""|placeholder='' /.test(X)||!/placeholder="发消息/.test(X),'问337：输入条仍无占位字');
// 问583：问554（11-04 用户原话「不要这个横线，间距看 Claude 规则去」，台账问554；提交 a0b55da52 B 版）推翻问395 的建议行间细线。
//   断言照口径反向重钉：欢迎区建议行之间不许有任何 1px/0.5px 横线（::before/::after/border-top/border-bottom 都算），行间改 8rpx 间距（问183 贴 8）。
const noLine=t=>{const c=t.split('\n').filter(l=>/\.welcome \.chips \.chip/.test(l)).join('\n');return !/\.chip(?: \+ \.chip)?::(?:before|after)\{[^}]*content:[^}]*height:(?:1px|0\.5px|1rpx|2rpx)/.test(c)&&!/\.chip(?: \+ \.chip)?\{[^}]*border-(?:top|bottom)\s*:\s*(?:0\.5px|1px|1rpx|2rpx)/.test(c)&&/\.welcome \.chips \.chip \+ \.chip\{ margin-top:8rpx; \}/.test(c);};
ok(noLine(W),'98-100/116/117 → 问554：建议行间不画细线，靠 8rpx 间距分开');
ok(!noLine(W+"\n.welcome .chips .chip + .chip::before{ content:''; position:absolute; left:0; right:0; top:0; height:1px; background:rgba(60,60,67,.18); }"),'反证：加回细线必红');
ok(!noLine(W+"\n.welcome .chips .chip + .chip{ border-top:0.5px solid rgba(60,60,67,.18); }"),'反证：改用上边框画线必红');
ok(!noLine(W.replace('.welcome .chips .chip + .chip{ margin-top:8rpx; }','.welcome .chips .chip + .chip{ margin-top:0; }')),'反证：去掉 8rpx 间距必红');
// 问586（11-05 用户原话「554A」）曾定：去横线、建议行右侧箭头加回。2026-11-16 问1104-33 重钉：问735（cf2ed00bb）把空白首屏建议改成「试着问问」胶囊列，同一提交在 .page.v8 .welcome .chips .chip 上写 ::after{content:none} 去掉箭头（胶囊自带宽度、不再右对齐箭头），.chip::after 也已改成 --zf 遮罩箭头；A 版「›」字符已无落点。
//   现行判据：①无横线仍成立；②.chip::after 基样式仍是 --zf 遮罩箭头（别处的 .chip 照有）；③欢迎区胶囊 ::after 明确 content:none（问735 现行）；④欢迎区除这一条外没有别的规则把它又画回来。反证：去掉 ③ 那条、基样式箭头清空、欢迎区又画回箭头、横线塞回，各自必红。
const arrow=t=>/^\.chip::after\{ content:'';display:inline-block;width:1em;height:1em;background:currentColor;-webkit-mask:var\(--zf\); margin-left:auto;/m.test(t)&&/^\.page\.v8 \.welcome \.chips \.chip::after\{ content:none; \}/m.test(t)&&!t.split('\n').some(l=>/\.welcome \.chips \.chip::after\s*\{[^}]*content:\s*(?:'›'|"›"|url|var)/.test(l));
ok(arrow(W),'问735：空白首屏胶囊无右侧箭头（.page.v8 .welcome .chips .chip::after content:none），别处 .chip 的 --zf 箭头基样式仍在');
ok(noLine(W)&&arrow(W),'问735：无横线、箭头只按现行规则取舍');
ok(!arrow(W.replace('.page.v8 .welcome .chips .chip::after{ content:none; }','')),'反证：去掉欢迎区「箭头不画」那条必红');
ok(!arrow(W.replace(".chip::after{ content:'';display:inline-block;",".chip::after{ content:none;display:inline-block;")),'反证：.chip 箭头基样式清空必红');
ok(!arrow(W+"\n.page.v8 .welcome .chips .chip::after{ content:'›'; }"),'反证：欢迎区又把箭头画回来必红');
ok(!(noLine(W+"\n.welcome .chips .chip + .chip::before{ content:''; position:absolute; left:0; right:0; top:0; height:1px; background:rgba(60,60,67,.18); }")&&arrow(W)),'反证：横线塞回（箭头仍在）必红');
console.log(`d5412 ${bad?'有失败':'全过'} ${n} 项`);process.exit(bad?1:0);
