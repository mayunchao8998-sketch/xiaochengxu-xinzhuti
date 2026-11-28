// -*- coding: utf-8 -*-
// d7448 · 问1004 后续：货值、外网行情两条问法路由兜底（cover28 Z1c9171／main200 V592ca5）
// 模型没调对工具时，程序补调 getStockValue／getMarketRef。反证：已调对不重复补、混合问法不被抢、无权限不路由、撤路由必红。
const Module = require('module'), path = require('path');
const ROOT = path.join(__dirname, '..');
const stub = require('./stubs/wx-server-sdk.js'); const ol = Module._load;
Module._load = function (r, ...a) { return r === 'wx-server-sdk' ? stub : ol.call(this, r, ...a); };
const asst = require(ROOT + '/cloudfunctions/ai/assistant.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  红  ') + m); if (!c) bad++; };
const allowed = asst.toolsFor('boss', { role: 'boss' }, null).map(t => t.name);
const rt = (q, called, al) => asst.routeFor(q, al || allowed, called || [], { denied: false, today: '2026-11-14' });
// 一、货值
for (const q of ['Φ20×12000库存货直多少', 'Φ20×12000库存货值多少', '库存值多少', '压了多少钱']) {
  const r = rt(q, ['getStock']); ok(r && r.tool === 'getStockValue', '货值问法只调了 getStock → 补调 getStockValue：' + q);
}
ok(!rt('Φ20×12000库存货值多少', ['getStock', 'getStockValue']), '已调 getStockValue 不重复补');
ok(!rt('Φ20×12000库存货值多少', ['getStock', 'getBizSummary']), '已调货值同类工具不重复补');
ok(!rt('Φ20×12000库存还有多少', ['getStock']) || rt('Φ20×12000库存还有多少', ['getStock']).tool !== 'getStockValue', '反证：只问数量不抢成货值');
// 二、外网行情
for (const q of ['太原市场行清怎么样', '太原市场行情怎么样', '行情怎么样']) {
  const r = rt(q, []); ok(r && r.tool === 'getMarketRef', '行情问法零调用 → 补调 getMarketRef：' + q);
}
ok(!rt('太原市场行情怎么样', ['getMarketRef']), '已调 getMarketRef 不重复补');
for (const q of ['行情怎么样，我们库存还有多少', '建龙挂牌价比市场行情高多少', '咱们毛利行情如何']) {
  const r = rt(q, []); ok(!r || r.tool !== 'getMarketRef', '反证：混合了公司数据的问法不被行情路由抢走：' + q + ' → ' + (r ? r.tool : '无'));
}
const noMkt = allowed.filter(n => n !== 'getMarketRef');
ok(!rt('太原市场行情怎么样', [], noMkt) || rt('太原市场行情怎么样', [], noMkt).tool !== 'getMarketRef', '无该工具权限不路由（加路由不扩权）');
const noVal = allowed.filter(n => n !== 'getStockValue');
ok(!rt('库存货值多少', ['getStock'], noVal) || rt('库存货值多少', ['getStock'], noVal).tool !== 'getStockValue', '无货值工具权限不路由');
console.log(bad ? '❌ d7448 红 ' + bad : '✅ d7448 全绿');
process.exit(bad ? 1 : 0);
