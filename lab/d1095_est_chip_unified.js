// d1095 2026-10-09 用户令「暂估统一做胶囊，那句话删掉」：详情暂估由印章改胶囊；批次明细删「账面成本层…」灰字
const fs=require('fs');let bad=0;const r=p=>fs.readFileSync(__dirname+'/../miniprogram/'+p,'utf8');
function ok(c,m){if(!c){bad++;console.log('✗ '+m)}else console.log('✓ '+m)}
const dw=r('pages/detail/index.wxml'),ds=r('pages/detail/index.wxss'),rw=r('pages/report/index.wxml'),rs=r('pages/report/index.wxss');
// 2026-10-16 红清零：G01（0c2395c6）把详情「本单盈亏」小票（当日指导价成本，才需标暂估）换成「盈亏对照 · 先进先出」卡（先进先出真成本），
//   小票连同 slest 胶囊一并下线，deadcss 清掉了无人用的 .slest 样式。判据意图不变——「详情里凡出现暂估，必须是胶囊（不是印章、不是裸文字）」；
//   原锚点（slk 里的 slest）已不存在，改为：详情 wxml 里每处「暂估」都落在胶囊类（slest／c1g-est／chip）的 text 里；用了 slest 就必须有圆角胶囊＋v2 玻璃样式。
const bareEst=t=>t.replace(/<!--[\s\S]*?-->/g,'').split('\n').filter(l=>/暂估/.test(l)&&!/<text class="(slest|c1g-est|[^"]*chip[^"]*)"[^>]*>暂估<\/text>/.test(l));
const estOk=(w,st)=>bareEst(w).length===0&&(!/class="slest"/.test(w)||(/\.slest\{[^}]*border-radius:999rpx/.test(st)&&/\.v2 \.slest\{[^}]*var\(--v2-chip\)/.test(st)));
ok(estOk(dw,ds),'详情里的暂估都是胶囊（无裸文字／印章；用 slest 则带圆角玻璃样式）');
// 反证：塞一句裸「暂估」文字、或用 slest 却没样式，必须红
ok(!estOk(dw.replace('</view>','</view><text>暂估</text>'),ds),'反证：详情出现裸「暂估」文字 → 红');
ok(!estOk(dw+'<text class="slest">暂估</text>',ds.replace(/\.slest\{/g,'.zz{')),'反证：用了 slest 却没有胶囊样式 → 红');
ok(!/estamp/.test(dw)&&!/\.estamp/.test(ds),'详情不再有暂估印章');

for(const p of ['components/pg-approve/index.wxml','components/pg-approve/index.wxml'])ok(/class="c1g-est">暂估</.test(r(p)),p+' 暂估也是胶囊');
ok(!/账面成本层/.test(rw)&&!/\.bsl\{/.test(rs),'批次明细无成本层说明灰字');
console.log(bad?'✗ d1095 有 '+bad+' 处':'✓ d1095 通过');process.exit(bad?1:0)
