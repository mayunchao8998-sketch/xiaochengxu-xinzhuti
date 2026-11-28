// -*- coding: utf-8 -*-
// d4900 行情句不套本公司金额写法（审核退回 22ed5421；问308：priceFix 已删，只剩 moneyText 的跳过）：外部行情区间原样不动，本公司带单位的元仍统一 2 位加千分位。
// 反证：D4900_MUT=mt 撤掉 moneyText 跳过行情句 → 红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const Module = require('module');
const MUT = process.env.D4900_MUT;
if (MUT) {
  const orig = Module.prototype._compile;
  Module.prototype._compile = function (c, f) {
    if (/outfmt1031\.js$/.test(f)) {
      const B = '(isMarketSent(x) ? x : moneyText1(x))';
      if (c.indexOf(B) < 0) throw new Error('反证没打上'); c = c.replace(B, 'moneyText1(x)');
    }
    return orig.call(this, c, f);
  };
}
const O = require('../cloudfunctions/ai/outfmt1031.js');
let N = 0, K = 0;
const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
const last = { result: { text: '', table: [{ 规格: 'Φ25×9000', 售价: 3300 }] } };
const t1 = '25×9 在库 51.235 吨。太原螺纹最近大概在 3300 到 3500 元一吨，这是我的了解，不是实时数据。';
ok(O.sweep({ text: t1 }, last).text.indexOf('3300 到 3500') >= 0, '出口 sweep 后行情区间仍是原样');
ok(O.sweep({ text: '本公司螺纹售价 3300 元/吨。' }, last).text.indexOf('3,300.00 元/吨') >= 0, '本公司带单位的元仍统一写法');
process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + (N - K) + '，失败 ' + K));
