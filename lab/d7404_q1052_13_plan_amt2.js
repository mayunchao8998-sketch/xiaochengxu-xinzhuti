// -*- coding: utf-8 -*-
// d7404 问1052-13：计划页车合计、总合计元数两位千分位（照 09-20 定稿预览 256,700.00 元）；审批页 amtText 不动
const fs = require('fs');
let bad = 0;
function ok(c, m) { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; }
const PLPL = require('../miniprogram/utils/planpl.js');
const files = ['miniprogram/pages/plan/index.js', 'miniprogram/pages/add-tool/logic-plan.js'];
files.forEach(function (f) {
  const s = fs.readFileSync(f, 'utf8');
  const m = s.match(/const amt2 = c => [^\n]*;/);
  ok(!!m, f + ' 有 amt2');
  if (m) {
    const amt2 = new Function('PLPL', m[0] + '; return amt2;')(PLPL);
    ok(amt2(25670000) === '256,700.00', f + ' 25670000 分 → 256,700.00（出[' + amt2(25670000) + ']）');
    ok(amt2(15291160) === '152,911.60', f + ' 15291160 分 → 152,911.60');
    ok(amt2(5) === '0.05', f + ' 5 分 → 0.05');
    ok(amt2(NaN) === '', f + ' 非整数分 → 空');
  }
  ok(!/PLPL\.amtText\(/.test(s), f + ' 不再用整元 amtText');
  ok((s.match(/amt2\((?:c?amtC)\)/g) || []).length === 2, f + ' 车合计、总合计两处都走 amt2');
});
ok(PLPL.amtText(25670000) === '256,700', '审批页共用的 amtText 不动（整元）');
console.log(bad ? 'd7404 未通过：' + bad + ' 项' : '结果：✅ 全部通过');
process.exit(bad ? 1 : 0);
