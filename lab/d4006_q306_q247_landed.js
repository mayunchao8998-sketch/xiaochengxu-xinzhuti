// -*- coding: utf-8 -*-
// d4006 · 漏落地补：问306 库存页去「出处 ›」灰字与 .lite 深色胶囊；问247⑥ 经营报告待核吨为 0 不出行。反证：还原即红。
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let FAIL = 0; const ok = (c, m) => { if (!c) FAIL++; console.log((c ? '  ✔ ' : '  ❌ ') + m); };
function check(inv, invCss, rep, repJs) {
  return {
    srcGone: !/出处 ›/.test(inv),
    darkGone: !/\.lite \.n23ai\{[^}]*#43464A/.test(invCss),
    rows: (rep.match(/data-k="pend"/g) || []).length === (rep.match(/wx:if="\{\{!v\.pendHide\}\}" hover-class="press" data-k="pend"/g) || []).length && /data-k="pend"/.test(rep),
    flag: /pendHide: !!S && !\(Number\(tonsOf\(S\.pendingMilli\)\) > 0\)/.test(repJs)
  };
}
const A = ['miniprogram/pages/inventory/index.wxml', 'miniprogram/pages/inventory/index.wxss', 'miniprogram/pages/report/index.wxml', 'miniprogram/pages/report/index.js'].map(R);
const c = check(...A);
ok(c.srcGone, '问306 库存页没有「出处 ›」灰字');
ok(c.darkGone, '问306 .lite 深色胶囊已删');
ok(c.rows, '问247⑥ 待核吨行（共 2 处）都带 !v.pendHide');
ok(c.flag, '问247⑥ 仅在有数据且为 0 时隐藏（取不到数 ‘—’ 照出）');
// 问205 行173：按显示的三位小数判——极小正数（0.4 毫吨）显示成 0.000 也隐藏；真有待核量照出
{
  const src = A[3], pick = re => (src.match(re) || [''])[0];
  const defs = ['const num', 'const neg', 'const grp', 'const fixed', 'const tonsOf'].map(h => pick(new RegExp('^' + h + '.*$', 'm'))).join('\n');
  const f = new Function(defs + '\nreturn m => !!{} && !(Number(tonsOf(m)) > 0);')();
  ok(f(0.4) === true && f(0) === true && f(499) === false && f(1500) === false, '问205-173 极小正数显示 0.000 → 隐藏；0.5 吨以上照出');
}
const bad = check(A[0] + '<view>出处 › {{c.src}}</view>', A[1] + '\n.lite .n23ai{ background:#43464A; }', A[2].replace(/wx:if="\{\{!v\.pendHide\}\}" /g, ''), A[3].replace('pendHide', 'x'));
ok(!bad.srcGone && !bad.darkGone && !bad.rows && !bad.flag, '反证：四处各还原一次都会红');
console.log(FAIL ? '❌ d4006 失败 ' + FAIL : '✅ d4006 全过'); process.exit(FAIL ? 1 : 0);
