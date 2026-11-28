// Sales plan cards: number groups must be separately labeled and aligned.
const fs = require('fs');
const w = fs.readFileSync(require('path').join(__dirname, '../miniprogram/pages/salesplan/index.wxml'), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }
ck(/class="pool-metrics"/.test(w), '待认领卡吨数和行数拆为并列数格');
ck(/class="mine-metrics"/.test(w), '我的计划卡吨数与单据号分开呈现');
ck(!/合计 \{\{item\.w\}\} 吨 · \{\{item\.rows\.length\}\} 项/.test(w), '待认领卡不再串写吨数与行数');
ck(!/\{\{item\.code\}\} · \{\{item\.w\}\} 吨/.test(w), '我的计划卡不再串写编号与吨数');
if (bad) process.exit(1);
