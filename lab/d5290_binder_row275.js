// -*- coding: utf-8 -*-
// d5290 · 行275 binder：去外卡、已装订章去胶囊底、撤销装订钮中性描边红字。每条带撤修必红
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/binder/', f), 'utf8');
const S = { w: rd('index.wxss'), m: rd('index.wxml') };
const T = [
  ['1 外卡去底去影', S => /\.v9\.v9 \.card\.arch[^{]*\{[^}]*background:transparent[^}]*box-shadow:none[^}]*padding:0/.test(S.w)],
  ['2 章去胶囊底', S => /\.v9\.v9 \.estamp[^{]*\{[^}]*background:none[^}]*box-shadow:none/.test(S.w)],
  ['3 撤销装订中性描边红字', S => /\.save\.mini\.dg[^{]*\{[^}]*background:transparent[^}]*color:var\(--red\)[^}]*var\(--sh-ring\)/.test(S.w) && /\.save\.mini\.dg::after\{display:none/.test(S.w)],
  ['4 撤销钮与已装订章仍在 wxml', S => /撤销装订/.test(S.m) && /已装订/.test(S.m)],
];
const M = { '反1': ['w', 'background:transparent;border:none;border-radius:0;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;padding:0;margin-bottom:48rpx', 'background:#fff; padding:0', 1], '反2': ['w', '.v9.v9 .estamp,.lite.v9.v9 .estamp{padding:0;background:none', '.v9.v9 .estamp,.lite.v9.v9 .estamp{padding:0;background:#fff', 2], '反3': ['w', 'background:transparent;color:var(--red)', 'background:var(--red);color:var(--red)', 3] };
const run = S => T.map(([n, f]) => [n, !!f(S)]);
let fail = 0;
run(S).forEach(([n, o]) => { console.log((o ? '  ✅ ' : '  ❌ ') + n); if (!o) fail++; });
for (const k in M) {
  const [key, a, b, id] = M[k], c = Object.assign({}, S); c[key] = S[key].split(a).join(b);
  const r = run(c)[id - 1]; console.log((r[1] ? '  ❌ ' : '  ✅ ') + k + (r[1] ? '：撤修仍绿' : '：撤修变红')); if (r[1]) fail++;
}
console.log(fail ? 'd5290 FAIL ' + fail : 'd5290 ALL PASS');
process.exit(fail ? 1 : 0);
