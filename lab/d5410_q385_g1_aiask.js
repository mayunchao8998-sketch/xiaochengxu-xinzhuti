// d5410 · 问385 返修 G1：114/120 在途半屏、119 等待态、385-22 复制符、385-19 半屏让位、385-03 中性玻璃、385-20 淡出、N2 限流一行（反证：旧写法必红）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','miniprogram/'+p),'utf8');
const A=R('pages/aiask/aiText.js'),W=R('pages/aiask/index.wxml'),S=R('pages/aiask/index.wxss'),J=R('pages/aiask/index.js'),X=R('pages/aiask/x088_cd.js');
let bad=0,n=0;const ok=(c,m)=>{n++;console.log((c?'  ✅ ':'  ❌ ')+m);if(!c)bad++;};
const mut=(name,pred,src,from,to)=>{ if(!src.includes(from)){ok(false,'反证锚点缺失：'+name);return;} ok(!pred(src.replace(from,to)),'反证：'+name+' 必红'); };
// 114/120
const tr=t=>/function transitView\(/.test(t)&&/在途（吨）/.test(t)&&/计划（张）/.test(t)&&/module\.exports[^;]*transitView|transitView[,\s]/.test(t);
ok(tr(A),'114/120：transitView 出两数格「在途（吨）」「计划（张）」');
mut('去掉在途（吨）标签',tr,A,'在途（吨）','在途');
ok(/panel\.tr \? |panel\.tr && !panel\.full/.test(W)&&/class="trc"/.test(W)&&/class="trl"/.test(W),'114/120：wxml 有数格 .trc 与单行列表 .trl');
ok(/'panel\.title': '在途计划'/.test(J),'114/120：半屏标题「在途计划」');
mut('标题改回',t=>/'panel\.title': '在途计划'/.test(t),J,"'panel.title': '在途计划'","'panel.title': '表格'");
// 119
const wt=t=>/'正在查' \+ hit\.slice\(0, 3\)\.join\('和'\) \+ '数据…'/.test(t);
ok(wt(J),'119：等待态「正在查X和Y数据…」');
mut('等待文案改回',wt,J,"'正在查' + hit.slice(0, 3)","'正在' + hit.slice(0, 3)");
// 22
const cp=t=>/\.qb-cp::before/.test(t)&&/\.qb-cp::after\{ left:8rpx/.test(t);
ok(cp(S),'385-22：复制符为叠方块');
mut('去掉 ::after',cp,S,'.qb-cp::after{ left:8rpx','.qb-cp::after{ left:0');
// 19
const un=t=>/\.panel\.under\s*\{\s*visibility:hidden/.test(t);
ok(un(S)&&/exportOpen \? 'under'/.test(W),'385-19：导出单打开时文稿半屏让位');
mut('去掉让位样式',un,S,'.panel.under{','.panel.underx{');
// 03
const pb=t=>/\.pbn\{[^}]*rgba\(255,255,255,\.62\)/.test(t);
ok(pb(S),'385-03：.pbn 中性玻璃');
mut('.pbn 改回染色',pb,S,'background:rgba(255,255,255,.62); box-shadow:inset 0 0 0 1rpx rgba(60,66,72,.16); }   /* 问385-03','background:rgba(214,232,228,.62); box-shadow:inset 0 0 0 1rpx rgba(60,66,72,.16); }   /* 问385-03');
// 20
const fd=t=>/\.acard \.tbc:first-child::after\s*\{[^}]*linear-gradient/.test(t);
ok(fd(S),'385-20：首列右缘淡出');
mut('去掉淡出',fd,S,'.acard .tbc:first-child::after','.acard .tbc:first-child::afterx');
// N2
const rv0=t=>{const a=t.indexOf('function rateView');return t.slice(a,t.indexOf('\n}',a));};
const rv=t=>/line: '请求太多，30 秒后可重试'/.test(t)&&!/混元服务限流|本次扣减（次）|今日剩余（次）/.test(rv0(t));
ok(rv(X),'N2：限流一行文案，无标题无数格');
mut('旧标题回来',rv,X,"line: '请求太多，30 秒后可重试'","tt: '混元服务限流', line: '请求太多，30 秒后可重试'");
mut('旧数格回来',rv,X,"line: '请求太多，30 秒后可重试'","cells: [{ k: '本次扣减（次）', v: '0' }], line: '请求太多，30 秒后可重试'");
const wl=t=>/class="ratel"[^>]*>\{\{item\.rate\.line\}\}/.test(t)&&!/camg|item\.rate\.cells/.test(t.split('\n').filter(l=>/item\.rate/.test(l)).join('\n'));
ok(wl(W),'N2：wxml 限流行与编号、重试同在 errln，无数格');
mut('wxml 旧数格回来',wl,W,'<text class="ratel"','<view class="camg" wx:for="{{item.rate.cells}}"></view><text class="ratel"');
const rp=t=>/\(X88\.rateView\(r\) \? '' : text\)/.test(t);
ok(rp(J),'N2：限流时气泡正文置空，不再出「混元服务限流」标题');
mut('限流标题文字回来',rp,J,"(X88.rateView(r) ? '' : text)","text");
console.log(`d5410 ${bad?'有失败':'全过'} ${n} 项`);process.exit(bad?1:0);
