'use strict';
// d754 · 部分出库：计划侧按实发扣结存；单位寄存货按实发放在途、余量关闭时放回（wkc 2026-10-05）
// 身份、车、司机全是人工 fixture；盖章单「已传齐」用 fixture 直接挂在出库单上，不经上传动作
const MUT = require('./d750_mut').arm({
  confirmNoItems: [['cloudfunctions/api/index.js', "    data.items = folded.items;\n    data.totalWeight = folded.totalWeight;", "    data.totalWeight = folded.totalWeight;"]],   // 库管改定实发不落明细
  partialAll: [['cloudfunctions/api/unitstock.js', "move(b,'inTransit',-p,-w);", "move(b,'inTransit',-rem.pieces,-rem.milli);"]],   // 部分发把整单在途都放了
  closeNoRelease: [['cloudfunctions/api/unitstock-contract.js', "        move(b,'inTransit',-a.pieces,-a.milli);\n        residual.pieces -= a.pieces;", "        residual.pieces -= a.pieces;"]]   // 关闭不放余量在途
});
const C = require('./lk70/lk_common');
const { S, ok, call, reset, sub, probe } = C;
(async () => {
  // a 计划 12 吨已批（结存 20→8），库房只发了 9.5 吨，库管改定实发后结存 10.5
  { reset(20); const a = await sub(12); const A = a.data.id; await call('o-b', { action: 'reviewPlan', id: A, pass: true }); const o1 = await probe();
    const O = S.orders.find(o => o.mode === 'out' && o.planId === A && !o.voided);
    const tk = O && (O.truck || (O.items && O.items[0] && O.items[0].truck) || '');
    if (O) O.warehouseBills = [{ truck: tk, at: new Date(), files: ['cloud://fixture/bill'], rows: [{ spec: C.SPEC, weight: 12, pieces: 0 }] }];
    const r = await call('o-k', { action: 'keeperConfirmBill', id: O && O._id, rows: [{ spec: C.SPEC, weight: 9.5 }] }); const o2 = await probe();
    console.log('  【a 计划少发】确认 ' + (r.ok ? 'ok' : r.msg) + '｜结存 ' + o1.physical + '→' + o2.physical + ' 可用 ' + o1.guest + '→' + o2.guest);
    ok(r.ok && o1.physical === 8 && C.near(o2.physical, 10.5) && C.allAvail(o2, 10.5), 'a 少发 2.5 吨：结存按实发 8→10.5、各口可用一致'); }
  // b 单位寄存货：批 10 件 5 吨、导出、实发 4 件 2 吨 → 只放 2 吨在途，余 3 吨在途到关闭才放（复用 d670 全流程断言）
  try { await require('./d670-unitstock-partial').run(); ok(true, 'b 寄存货部分发只放实发、余量关闭才放（d670 断言全过）'); }
  catch (e) { console.log('  【b】' + String(e && e.message).slice(0, 160)); ok(false, 'b 寄存货部分发只放实发、余量关闭才放'); }
  console.log(C.bad ? '\nd754 有 ' + C.bad + ' 处不对' + (MUT ? '（变异 ' + MUT + '）' : '') : '\nd754 全过' + (MUT ? '（变异 ' + MUT + '）' : ''));
  process.exit(C.bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
