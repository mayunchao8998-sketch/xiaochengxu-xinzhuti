// -*- coding: utf-8 -*-
// d4962 · 续合并4-9：经营报告「待核吨」行——夹具带 pendHide 为真（待核吨为 0）的分支，真渲染证明这一行消失；pendHide 为假时在。
// 反证：把 wxml 的 wx:if="{{!v.pendHide}}" 撤掉后，真渲染里 pendHide 为真时行仍在，本演练必红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
const fix = require('./d2860_fix.js');
let FAIL = 0; const ok = (c, m) => { if (!c) FAIL++; console.log((c ? '  ✔ ' : '  ❌ ') + m); };
const route = 'pages/report/index';
const base = fix('report/index', false);
const n = (h, s) => (h.split(s).length - 1);
const cnt = (hide, kind) => {
  const d = JSON.parse(JSON.stringify(base)); d.kind = kind; d.v = Object.assign({}, d.v, { pending: '0.000', pendHide: hide });
  return n(pageHtml(route, d, true).replace(/<style[\s\S]*?<\/style>/g, ''), '待核量（吨）');
};
for (const kind of ['week', 'month']) {
  const shown = cnt(false, kind), hidden = cnt(true, kind);
  ok(shown >= 1, kind + '：pendHide 为假 → 待核吨行在（' + shown + ' 处）');
  ok(hidden === 0, kind + '：pendHide 为真（待核吨为 0）→ 行消失（' + hidden + ' 处）');
}
// 反证：撤掉 wx:if 后 pendHide 为真仍有行
const X = path.join(__dirname, '..', 'miniprogram/pages/report/index.wxml');
const orig = fs.readFileSync(X, 'utf8');
try {
  fs.writeFileSync(X, orig.replace(/wx:if="\{\{!v\.pendHide\}\}" hover-class="press" data-k="pend"/g, 'hover-class="press" data-k="pend"'));
  delete require.cache[require.resolve('./e5b_expand.js')];
  const { pageHtml: p2 } = require('./e5b_expand.js');
  const d = JSON.parse(JSON.stringify(base)); d.v = Object.assign({}, d.v, { pending: '0.000', pendHide: true });
  ok(n(p2(route, d, true).replace(/<style[\s\S]*?<\/style>/g, ''), '待核量（吨）') >= 1, '反证：撤 wx:if 后 pendHide 为真行仍在（演练会红）');
} finally { fs.writeFileSync(X, orig); }
console.log(FAIL ? '\n❌ d4962 失败 ' + FAIL + ' 项' : '\n✅ d4962 全部通过');
process.exit(FAIL ? 1 : 0);
