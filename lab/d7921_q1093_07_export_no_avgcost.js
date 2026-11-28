// -*- coding: utf-8 -*-
// d7921 · 问1093-07（导出半边）：export/oprreport.js 表4（按规格）不出「平均成本」列，表头、行、合计行、列宽同为 5 列。
//   反证：换回旧写法（表头加回平均成本）→ 变红。
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'cloudfunctions', 'export', 'oprreport.js');
const s = fs.readFileSync(SRC, 'utf8');
const check = src => {
  const m = src.match(/head: \['规格'[^\]]*\], rows: r4[^}]*widths: \[([^\]]*)\]/);
  if (!m) return false;
  const head = m[0].match(/head: \[([^\]]*)\]/)[1].split(',').length;
  const widths = m[1].split(',').length;
  return !/平均成本（元\/吨）/.test(m[0]) && head === 5 && widths === 5 && !/perTon\(s\.cogsFen/.test(src.split("const r4 =")[1].split('\n')[0]) && !/perTon\(cogs, tons\)/.test(src.split("r4.push(")[1].split('\n')[0]);
};
const green = check(s);
const back = s.replace("'销量（吨）', '吨钢毛利（元/吨）', '毛利（元）', '毛利率'], rows: r4", "'销量（吨）', '平均成本（元/吨）', '吨钢毛利（元/吨）', '毛利（元）', '毛利率'], rows: r4");
const red = back !== s && !check(back);
console.log((green ? '  ✓ ' : '  ✗ ') + 'oprreport 表4 没有「平均成本」列且列数一致');
console.log((red ? '  ✅ ' : '  ❌ ') + '反证：表头加回「平均成本」→ 变红');
console.log(green && red ? '✅ 全部通过（含反证）' : '❌ 失败');
process.exit(green && red ? 0 : 1);
