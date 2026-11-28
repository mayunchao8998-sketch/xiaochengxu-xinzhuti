// d1690 wp4：P011 计划池标题、P012 员工行、P108 补资料卡 .dsc 样式与缺项文字
const fs=require('fs');const r=p=>fs.readFileSync(__dirname+'/../miniprogram/pages/'+p,'utf8');
let f=0;const ck=(c,m)=>{if(!c){f++;console.log('FAIL '+m)}else console.log('ok '+m)};
const sp=r('salesplan/index.wxml'),mp=r('myplan/index.wxml'),mn=r('mine/index.wxml'),dw=r('detail/index.wxss');
ck(/sec-hd">计划池<text class="live-n"> \{\{pool\.length\}\}/.test(sp)&&!/客户提交的计划 · 待你确认/.test(sp),'P011 计划池标题＋计数');
ck(/员工管理/.test(mp)&&!/ 人\{\{co\.pendingCount \? ' · '/.test(mp)&&/class="u2-row"/.test(mp),'P012 员工管理行');
ck(/\.dsc-g\{/.test(dw)&&/\.dsc-n\.dsc-pl\{/.test(dw)&&/\.dsc-p\.wait\{/.test(dw),'P108① .dsc 样式在');
ck(/slice\(0, -2\)/.test(mn),'P108③ 缺项显示字段');
process.exit(f?1:0);
