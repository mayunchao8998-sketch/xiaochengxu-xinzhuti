// 变异点：退回旧串数字合计、取消 stale 类、恢复非胶囊导出键都会变红。
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'../miniprogram/pages');
for(const p of ['planexport','pickup-tool']){
 const w=fs.readFileSync(path.join(root,p,'index.wxml'),'utf8');
 const c=fs.readFileSync(path.join(root,p,'index.wxss'),'utf8');
 assert(/class="ptally"[\s\S]*?class="pt-k">合计<\/view>[\s\S]*?class="pt-n nb">\{\{p.w\}\}/.test(w),p+'锁货合计用标签/数/单位分层');
 assert(/class="saletot"[\s\S]*?class="pt-k">合计<\/view>[\s\S]*?class="pt-k">金额<\/view>/.test(w),p+'销售吨和金额是两个数格');
 assert(w.includes("error ? 'stale' : ''"),p+'读取失败旧列表明确弱化');
 assert(/\.fbtn\s*\{[^}]*border-radius:44rpx/.test(c),p+'四个格式是胶囊');
 assert(/\.saleh[^}]*\.sc-w/.test(c)||/\.saleh \.sc-w/.test(c),p+'表头不能继承正文数格底');
}
console.log('提货工具：两组合计数格、旧数据弱化、导出胶囊、输入格表头隔离通过（非真机）');
