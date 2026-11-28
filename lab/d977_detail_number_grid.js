// Detail finance rows use explicit, aligned cells without changing calculation fields.
const fs = require('fs');
const w = fs.readFileSync(require('path').join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }
ck(/class="nmg g01g"/.test(w) && /plan\.review\.g01\.grossT/.test(w) && /plan\.review\.g01\.afterT/.test(w), '2026-10-15 G01：盈亏对照并排数格（毛利、利息、扣后、保本价）');
ck(/plan\.review\.g01\.fundT/.test(w) && !/g01\.beText/.test(w) && !/g01\.beOk/.test(w) && /g01na2"[^>]*>暂不可算/.test(w), '数格取服务端 g01 字段，不可算时走「暂不可算」；保本价问770 起不再显示（beText、beOk 不得回到界面）');
ck(!/毛利率 \{\{plan\.review\.pl\.rateText\}\} · 每吨/.test(w), '盈亏不再把三项数字点号串写');
ck(/class="cost-pair"/.test(w), '采购成本总额与单位成本拆为独立数值区');
if (bad) process.exit(1);
