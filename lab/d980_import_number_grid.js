// Import/reconciliation reports: paired count, tonnage and piece data stay distinct.
const fs = require('fs'), path = require('path');
const w = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/import/index.wxml'), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }
ck(/class="sall-metrics"/.test(w), '导入清单车辆数和总吨数拆为独立数格');
ck(/class="kd-metrics"/.test(w), '对账明细的吨数与件数拆为独立数格');
ck(/class="rxk-metrics"[\s\S]*?台账吨数[\s\S]*?item\.ledgerText[\s\S]*?系统吨数[\s\S]*?item\.systemText/.test(w), '台账吨数与系统吨数分别标记，避免差额核对数字混读');
ck(!/台账 \{\{item\.ledgerText\}\} 吨 \/ 系统 \{\{item\.systemText\}\} 吨/.test(w), '台账/系统吨数不再同句用斜线分隔');
ck(/class="price-count"/.test(w), '报价识别日期与条数分别对齐');
ck(!/表内共 \{\{stat\.total\}\} 车 \/ \{\{stat\.allWeight\}\} 吨/.test(w), '不再把车辆和吨数串成一句');
if (bad) process.exit(1);
