// -*- coding: utf-8 -*-
// d6180（问779）：提计划页头部「放弃」只留一个（3b05a7a53 误写两遍）。plan 与 add-tool/pg-plan 两处都查；放弃按钮仍绑 cancelEdit。
// 反证：把「放弃」复制回两遍，断言必须变红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const G = '<text class="pgive" bindtap="cancelEdit">　放弃</text>';
const count = s => s.split('放弃').length - 1;
const good = s => count(s) === 1 && s.includes(G);
for (const f of ['pages/plan/index.wxml', 'pages/add-tool/pg-plan/index.wxml']) {
  const s = fs.readFileSync(path.join(R, f), 'utf8');
  ok(good(s), f + '：「放弃」恰好一个且绑 cancelEdit，实得 ' + count(s));
  ok(!good(s.replace(G, G + G)), f + '：反证——复制成两遍，断言变红');
  ok(/openDrafts/.test(s), f + '：草稿入口仍在');
}
console.log(fail ? '❌ d6180 失败 ' + fail + ' 项（通过 ' + pass + '）' : '✅ d6180 全部通过（共 ' + pass + ' 条）');
process.exit(fail ? 1 : 0);
