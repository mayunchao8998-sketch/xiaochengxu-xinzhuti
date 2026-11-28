// d1094 待审卡毛利行带「暂估」胶囊（预览 01），页面与 pg-approve 模块同步
const fs=require('fs');let bad=0;
function ok(c,m){if(!c){bad++;console.log('✗ '+m)}else console.log('✓ '+m)}
// 问1009／1010：pages/planapprove 退为 slothost 薄壳（模板与样式归 pg-approve），暂估胶囊现址只在 pg-approve；薄壳须确实指向 pg-approve
ok(/<pg-approve /.test(fs.readFileSync(require('path').join(__dirname,'..','miniprogram/pages/planapprove/index.wxml'),'utf8')),'pages/planapprove 薄壳挂 pg-approve');
for(const d of ['miniprogram/components/pg-approve']){
  const w=fs.readFileSync(require('path').join(__dirname,'..',d,'index.wxml'),'utf8'),s=fs.readFileSync(require('path').join(__dirname,'..',d,'index.wxss'),'utf8');
  ok(/class="gk-l">口径<\/view><view class="gk-e"><text (?:wx:if="\{\{!p\.pl\.fifo\}\}" )?class="c1g-est">暂估<\/text>(?:<text wx:else class="gk-f">FIFO<\/text>)?<\/view>/.test(w),d+' wxml 毛利行有暂估');
  ok(/\.v2 \.c1g-est\{[^}]*background:var\(--v2-chip\)/.test(s),d+' wxss v2 胶囊');
}
console.log(bad?'✗ d1094 有 '+bad+' 处':'✓ d1094 通过');process.exit(bad?1:0)
