// d1451 · 2026-10-10 F2 A2：看板规格行「已锁 X 吨」按规格键合并（同一堆货别名写法的锁挂到结存行的显示串上，合计不重复）。
// 样本：库存写「Φ12×9米」20 吨，另有「Φ12×9000」1 吨（显示串取入库吨大的「×9米」）；锁货计划写「Φ12×9000」8 吨、「Φ12×9m」2 吨 → 看板按结存行显示串查：「Φ12×9米」已锁 10，「Φ12×9000」不重复；
//   无结存行的规格（Φ25）锁仍按原串留。页面 pages/stock 一字未动（页面按 _bootLocked[r._id] 查）。
// 用法：node lab/d1451_f2_a2_board_locked_key.js
const SA = require('../cloudfunctions/api/stockagg.js'), SA2 = require('../cloudfunctions/ai/stockagg.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rv = (specs) => { const m = {}; specs.forEach(([s, w, p]) => { const k = SA.key(s); if (!m[k]) m[k] = { w: 0, p: 0, spec: s, variants: [], raw: {} }; m[k].raw[s] = { w, p }; m[k].w += w; m[k].p += p; m[k].variants.push(s); }); return m; };
const reserved = rv([['Φ12×9000', 8, 3], ['Φ12×9m', 2, 1], ['Φ25×9000', 4, 2]]);
const specAgg = [{ _id: 'Φ12×9米', inW: 20, outW: 0 }, { _id: 'Φ12×9000', inW: 1, outW: 0 }, { _id: 'Φ16×9000', inW: 5, outW: 0 }];
ok(typeof SA.boardShape === 'function', 'stockagg.boardShape 存在');
const b = typeof SA.boardShape === 'function' ? SA.boardShape(reserved, specAgg) : SA.rawShape(reserved);
ok(b['Φ12×9米'] && b['Φ12×9米'].w === 10 && b['Φ12×9米'].p === 4, '「Φ12×9米」行已锁 10 吨 4 件（得 ' + JSON.stringify(b['Φ12×9米']) + '）');
ok(!b['Φ12×9000'], '「Φ12×9000」行不重复挂锁（得 ' + JSON.stringify(b['Φ12×9000']) + '）');
ok(b['Φ25×9000'] && b['Φ25×9000'].w === 4, '无结存行的 Φ25 锁照原串留 4 吨');
const tot = Object.keys(b).reduce((a, k) => a + b[k].w, 0);
ok(Math.abs(tot - 14) < 1e-9, '各行已锁合计 14 吨＝锁货计划合计（得 ' + tot + '）');
ok(require('fs').readFileSync(__dirname + '/../cloudfunctions/api/stockagg.js', 'utf8') === require('fs').readFileSync(__dirname + '/../cloudfunctions/ai/stockagg.js', 'utf8'), 'api / ai 两份 stockagg.js 逐字一致');
const api = require('fs').readFileSync(__dirname + '/../cloudfunctions/api/index.js', 'utf8');
// 问584-④：1c411f937（问499 修补四）在前面加了空单位领导拦截，原锚「= SA.boardShape(」对不上；改钉整句：空单位领导给空、其余走 boardShape(livePlanReservedBySpec(…))
const LK = s => /const locked = emptyUnitBoss\(me\) \? \{\} : SA\.boardShape\(await livePlanReservedBySpec\(/.test(s) && !/const locked = [^\n]*SA\.rawShape\(/.test(s);
ok(LK(api), 'actQBoot 的 locked 走 boardShape（空单位领导给空）');
// 反证：换回 rawShape、去掉空单位领导拦截，各自必红
ok(!LK(api.replace('SA.boardShape(await livePlanReservedBySpec(', 'SA.rawShape(await livePlanReservedBySpec(')), '反证：locked 换回 rawShape → 红');
ok(!LK(api.replace('const locked = emptyUnitBoss(me) ? {} : SA.boardShape(', 'const locked = SA.boardShape(')), '反证：去掉空单位领导拦截 → 红');
console.log(bad ? '❌ d1451 ' + bad + ' 项不过' : '✅ d1451 全过');
process.exit(bad ? 1 : 0);
