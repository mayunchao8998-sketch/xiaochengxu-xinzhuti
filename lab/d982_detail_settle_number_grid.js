const fs = require('fs'), path = require('path');
const wxml = fs.readFileSync(path.join(__dirname,'../miniprogram/pages/detail/index.wxml'),'utf8');
const wxss = fs.readFileSync(path.join(__dirname,'../miniprogram/pages/detail/index.wxss'),'utf8');
const checks = [
  ['结算单号与单数、吨数分开展示', /class="settle-metrics"[\s\S]*?settle\.n[\s\S]*?settle\.weight/.test(wxml)],
  ['结算单数与吨数各有独立标签', /settle-n-label[\s\S]*?张单[\s\S]*?settle-weight-label[\s\S]*?吨/.test(wxml)],
  ['结算头部不再把单数与吨数连成一句', !/\{\{settle\.no\}\} · \{\{settle\.n\}\} 张单 · \{\{settle\.weight\}\} 吨/.test(wxml)],
  ['两个数字都使用等宽数字', /\.settle-metric-value\s*\{[^}]*font-variant-numeric\s*:\s*tabular-nums/.test(wxss)]
];
let bad=0;
for (const [name,ok] of checks) { console.log(`  ${ok?'ok':'FAIL'} ${name}`); if(!ok) bad++; }
if(bad) process.exit(1);
