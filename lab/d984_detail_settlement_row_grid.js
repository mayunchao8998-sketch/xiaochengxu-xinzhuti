const fs = require('fs'), path = require('path');
const wxml=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/detail/index.wxml'),'utf8');
const wxss=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/detail/index.wxss'),'utf8');
const ok=/class="carhd-metrics"[\s\S]*?结算金额[\s\S]*?item\.sale[\s\S]*?较报价[\s\S]*?item\.diff/.test(wxml)
  && !/\{\{item\.sale\}\}\{\{item\.diff \?/.test(wxml)
  && /\.carhd-metric-value\s*\{[^}]*font-variant-numeric\s*:\s*tabular-nums/.test(wxss);
console.log(`  ${ok?'ok':'FAIL'} 逐单结算金额与差额使用独立标签数格`);
if(!ok) process.exit(1);
