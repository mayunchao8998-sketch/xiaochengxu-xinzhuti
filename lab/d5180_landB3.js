// -*- coding: utf-8 -*-
// d5180 · 落地B3：⑥ import 链去卡＋数格标签带单位、⑦ add 头部数格与图标去底、detail 各段去卡。每条带撤修必红
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/', f), 'utf8');
const S = { iX: rd('import/index.wxml'), iC: rd('import/index.wxss'), aX: rd('add/index.wxml'), aC: rd('add/index.wxss'), dC: rd('detail/index.wxss') };
const T = [
  ['1 import 数格单位进标签', S => /可入库（车）/.test(S.iX) && /重量（吨）/.test(S.iX) && /到货（车）/.test(S.iX)],
  ['2 import 去卡（pick/card/glist 透明）', S => /落地B3|\.pick[^{]*\{[^}]*background:transparent/.test(S.iC) && /\.glist/.test(S.iC)],
  ['3 add 头部数格标签带单位', S => /本月出货（吨）/.test(S.aX) && /车次（车）/.test(S.aX) && /客户（家）/.test(S.aX)],
  ['4 add 图标规则改到真实类 .page.v7.v7 .mic.g', S => /\.page\.v7\.v7 \.mic\.g/.test(S.aC) && !/\.menucard \.mic\.g/.test(S.aC)],
  ['5 detail 各段去卡', S => /落地B3 行265/.test(S.dC) && /\.v12\.v12 \.card[^{]*\{[^}]*background:transparent/.test(S.dC)],
];
const M = { '反1': ['iX', '到货（车）', '入账（车）', 1], '反3': ['aX', '本月出货（吨）', '本月出货', 3], '反4': ['aC', '.page.v7.v7 .mic.g', '.menucard .mic.g', 4], '反5': ['dC', '落地B3 行265', 'x', 5] };
const run = S => T.map(([n, f]) => [n, !!f(S)]);
let fail = 0;
run(S).forEach(([n, o]) => { console.log((o ? '  ✅ ' : '  ❌ ') + n); if (!o) fail++; });
for (const k in M) {
  const [key, a, b, id] = M[k], c = Object.assign({}, S); c[key] = S[key].split(a).join(b);
  const r = run(c)[id - 1]; console.log((r[1] ? '  ❌ ' : '  ✅ ') + k + (r[1] ? '：撤修仍绿' : '：撤修变红')); if (r[1]) fail++;
}
console.log(fail ? 'd5180 FAIL ' + fail : 'd5180 ALL PASS');
process.exit(fail ? 1 : 0);
