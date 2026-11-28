// -*- coding: utf-8 -*-
// d5189 · 落地B3b：行274 settle 去卡与数格标签在上、行269 pickup-tool 去卡并删按吨重排。每条带撤修必红
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/', f), 'utf8');
const S = { sX: rd('settle/index.wxml'), sC: rd('settle/index.wxss'), kX: rd('pickup-tool/index.wxml'), kC: rd('pickup-tool/index.wxss') };
const T = [
  ['1 settle 去卡', S => /落地B3b 行274/.test(S.sC) && /\.v31 \.card[^{]*\{[^}]*background:transparent/.test(S.sC)],
  ['2 settle 四数格标签在上、数字在下', S => /<view class="sk">已匹配（行）<\/view><view class="sv ok">/.test(S.sX) && /<view class="sk">我方多出（行）<\/view><view class="sv gray">/.test(S.sX)],
  ['3 pickup-tool 表单外层卡去掉', S => /落地B3b 行269/.test(S.kC) && /\.card,\.lite \.card\{background:transparent/.test(S.kC)],
  ['4 pickup-tool 删按吨重排入口', S => !/按吨重排/.test(S.kX) && !/bindtap="reflowCars"/.test(S.kX)],
];
const M = { '反1': ['sC', '.v31 .card,.v31.v2 .card,.v2 .card,.lite .card,.lite .card.pre,.lite .pre,.lite .card.g{background:transparent', '.q{ background:#fff', 1], '反2': ['sX', '<view class="sk">已匹配（行）</view><view class="sv ok">', '<view class="sv ok">', 2], '反3': ['kC', '.card,.lite .card{background:transparent', '.q{ background:#fff', 3], '反4': ['kX', '</view>\n\n    <block wx:for="{{p.cars}}"', '</view>\n    <text>按吨重排</text><block wx:for="{{p.cars}}"', 4] };
const run = S => T.map(([n, f]) => [n, !!f(S)]);
let fail = 0;
run(S).forEach(([n, o]) => { console.log((o ? '  ✅ ' : '  ❌ ') + n); if (!o) fail++; });
for (const k in M) {
  const [key, a, b, id] = M[k], c = Object.assign({}, S); c[key] = S[key].split(a).join(b);
  const r = run(c)[id - 1]; console.log((r[1] ? '  ❌ ' : '  ✅ ') + k + (r[1] ? '：撤修仍绿' : '：撤修变红')); if (r[1]) fail++;
}
console.log(fail ? 'd5189 FAIL ' + fail : 'd5189 ALL PASS');
process.exit(fail ? 1 : 0);
