const fs = require('fs'), path = require('path');
const wxml = fs.readFileSync(path.join(__dirname,'../miniprogram/pages/profit/index.wxml'),'utf8');
const wxss = fs.readFileSync(path.join(__dirname,'../miniprogram/pages/profit/index.wxss'),'utf8');
const checks = [
  ['配送报价/运费/实收分别有数格和标签', /<view class="delivery-metrics">[\s\S]*?客户报价[\s\S]*?one\.price[\s\S]*?地区运费[\s\S]*?one\.fr[\s\S]*?实收[\s\S]*?one\.net[\s\S]*?<\/view>/.test(wxml)],
  ['配送说明不再把三个金额用逗号写成一句', !/客户报价 \{\{one\.price\}\}，扣地区运费 \{\{one\.fr\}\}，实收 \{\{one\.net\}\}/.test(wxml)],
  ['配送数格使用等宽数字', /\.delivery-value\s*\{[^}]*font-variant-numeric\s*:\s*tabular-nums/.test(wxss)]
];
let bad = 0;
for (const [name, ok] of checks) { console.log(`  ${ok ? 'ok' : 'FAIL'} ${name}`); if (!ok) bad++; }
if (bad) process.exit(1);
