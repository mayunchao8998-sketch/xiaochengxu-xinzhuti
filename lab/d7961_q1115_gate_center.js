// 问1115：门槛／失效块里的按钮行与标题同中轴居中（pages/detail 的 .gate-msg、pages/aitrade/detail 的 .gone）
// 按样式表规则断言；反证：MUT=1..4 撤掉任一修法必红
const fs=require('fs'),path=require('path');
const R=path.join(__dirname,'..','miniprogram');
const MUT=+process.env.MUT||0;
let d=fs.readFileSync(path.join(R,'pages/detail/index.wxss'),'utf8');
let a=fs.readFileSync(path.join(R,'pages/aitrade/detail.wxss'),'utf8');
function rep(s,from,to){ if(!s.includes(from)){console.log('MUT 未命中',from);process.exit(2);} return s.replace(from,to); }
if(MUT===1) d=rep(d,'.gate-msg .btns{justify-content:center;}','');
if(MUT===2) d=rep(d,'.gate-msg .btns .gcap{justify-content:center;}','');
if(MUT===3) d=rep(d,'.gate-msg{margin:120rpx 32rpx 0;','.gate-msg{margin:120rpx 40rpx 0;');
if(MUT===4) a=rep(a,'justify-content:center; flex-wrap:wrap; }','}');
if(MUT===5) a=rep(a,'.gb .pill:last-child{ margin-right:0; }','');
let bad=0; const ok=(c,m)=>{ if(!c){bad++;console.log('❌',m);} else console.log('✓',m); };
ok(/\.gate-msg\{[^}]*text-align:center/.test(d),'detail .gate-msg 标题居中');
ok(/\.gate-msg\{margin:120rpx 32rpx 0;/.test(d),'detail .gate-msg 左右外边距 32rpx（页边）');
ok(/\.gate-msg \.btns\{[^}]*justify-content:center/.test(d),'detail .gate-msg .btns 居中（单钮／双钮）');
ok(/\.gate-msg \.btns \.gcap\{[^}]*justify-content:center/.test(d),'detail .gate-msg .gcap 换行后也居中');
ok(/\.gone\{[^}]*align-items:center/.test(a),'aitrade .gone 列居中');
ok(/\.gb\{[^}]*justify-content:center[^}]*flex-wrap:wrap/.test(a),'aitrade .gb 按钮行居中且可换行');
ok(/\.gb \.pill:last-child\{[^}]*margin-right:0/.test(a),'aitrade 末钮去右外边距（视觉不偏左）');
// 全站：wxml 里「标题＋按钮行」的门槛块（goParent／toList）只这两处
const walk=(p,o=[])=>{for(const f of fs.readdirSync(p)){const q=path.join(p,f);const s=fs.statSync(q);if(s.isDirectory())walk(q,o);else if(q.endsWith('.wxml'))o.push(q);}return o;};
const hit=walk(R).filter(f=>/bindtap="(goParent|toList)"/.test(fs.readFileSync(f,'utf8'))).map(f=>path.relative(R,f)).sort();
ok(JSON.stringify(hit)===JSON.stringify(['pages/aitrade/detail.wxml','pages/detail/index.wxml']),'「去所属列表」门槛块只此两处：'+hit.join('、'));
console.log(bad?`❌ d7961 有 ${bad} 处不对`:'✅ d7961 全部通过');
process.exit(bad?1:0);
