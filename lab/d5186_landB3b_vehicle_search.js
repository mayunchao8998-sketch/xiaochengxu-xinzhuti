// -*- coding: utf-8 -*-
// d5186 · 落地B3b：行284 vehicle、行273 search 去卡去胶囊。每条带撤修必红
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/', f), 'utf8');
const S = { vC: rd('vehicle/index.wxss'), sC: rd('search/index.wxss') };
const T = [
  ['1 vehicle 去外卡与规格白块', S => /落地B3b 行284/.test(S.vC) && /\.page \.grp[^{]*\{[^}]*background:transparent/.test(S.vC) && /\.page \.tr[^{]*\{[^}]*background:transparent/.test(S.vC)],
  ['2 vehicle 客户存货／状态不做胶囊', S => /\.page \.tk[^{]*\{[^}]*background:transparent/.test(S.vC)],
  ['3 search 结果外卡去掉', S => /落地B3b 行273/.test(S.sC) && /\.glass\.rs[^{]*\{[^}]*background:transparent/.test(S.sC)],
  ['4 search 状态与类型只留字', S => /\.pill\.r\{padding:0;border-radius:0;background:transparent/.test(S.sC) && /\.tp\{padding:0;border-radius:0;background:transparent/.test(S.sC)],
];
const M = { '反1': ['vC', '落地B3b 行284', 'x', 1], '反2': ['vC', '.page .tk,.page .tst', '.zz', 2], '反3': ['sC', '.glass.rs,.lite .glass.rs{background:transparent', '.glass.rs,.lite .glass.rs{background:#fff', 3], '反4': ['sC', '.tp{padding:0;border-radius:0;background:transparent', '.tp{padding:8rpx', 4] };
const run = S => T.map(([n, f]) => [n, !!f(S)]);
let fail = 0;
run(S).forEach(([n, o]) => { console.log((o ? '  ✅ ' : '  ❌ ') + n); if (!o) fail++; });
for (const k in M) {
  const [key, a, b, id] = M[k], c = Object.assign({}, S); c[key] = S[key].split(a).join(b);
  const r = run(c)[id - 1]; console.log((r[1] ? '  ❌ ' : '  ✅ ') + k + (r[1] ? '：撤修仍绿' : '：撤修变红')); if (r[1]) fail++;
}
console.log(fail ? 'd5186 FAIL ' + fail : 'd5186 ALL PASS');
process.exit(fail ? 1 : 0);
