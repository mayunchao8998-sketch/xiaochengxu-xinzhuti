// Credit/advance balances are separate measures, not dot-separated prose.
const fs = require('fs'), p = require('path');
const w = fs.readFileSync(p.join(__dirname, '../miniprogram/pages/climit/index.wxml'), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }
// 10-09 合并C：wfl 21 号定稿图（709f4800「去 hmeta 点号串/副字」）整行删去 hmeta，可用额度为首屏大数、已预付｜已用｜使用率为数格；故不再要求 credit-metrics，改为断言 hmeta 点号串已不存在
ck(!/class="hmeta"/.test(w) && /class="hstats"/.test(w), '可用额度大数＋已预付｜已用｜使用率数格，无 hmeta 点号串');
ck(/class="turn-meta"/.test(w), '用完日期和周转天数分开对齐');
ck(!/¥\{\{availText\}\} 可用[^]*共 \{\{batchCount\}\} 批/.test(w), '额度与批次数不再点号串写');
if (bad) process.exit(1);
