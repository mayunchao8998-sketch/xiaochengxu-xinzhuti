// 19 全站数串规范：结算/结算模块不把多项数值串成句。
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }
const files = ['miniprogram/pages/settle/index.wxml','miniprogram/pages/add-tool/pg-settle/index.wxml','miniprogram/pages/add-tool/sheets/settle-sheet/index.wxml'];
for (const f of files) {
  const w = read(f);
  ck(!/\{\{item\.n\}\} 项 · \{\{item\.qty\}\} 吨 · \{\{item\.amount\}\} 元/.test(w), f + '：车辆汇总已拆数格');
  ck(/class="gsum-grid"/.test(w) && /class="gsum-cell"/g.test(w), f + '：项目数、吨数、金额都有独立标签和格');
  ck(!/\{\{r\.qty\}\} 吨 · \{\{r\.price\}\} 元\/吨/.test(w), f + '：匹配行数量与单价不再同行点号串写');
}
if (bad) process.exit(1);
