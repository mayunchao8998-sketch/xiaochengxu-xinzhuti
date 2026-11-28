'use strict';
// -*- coding: utf-8 -*-
// d7392 · 问1089-14 服务端：出库单（addOrder 非计划出库）所选单位进记账字段 stockOwner，越界拒
//   口径：业务员只能自己线（自营 ''、物资贸易总部，同入库问1014 闸 TB.bookOk）；集采人员只能集采（现网手工出库本就拒，见 3）；运维三家；直发、旧前端（不带）不受影响
//   反证（D7392_MUT）：1 货主不落库｜2 越界不拦（业务员可记集采）｜3 运维越界放开（可记任意字串）｜4 直发也放开选货主
//   跑法：perl -e 'alarm 300; exec @ARGV' node lab/d7392_q1089_14_out_owner_srv.js
const K = require('./d7190_q1014_common');
const { S, JC, HQ, TR, SPEC, SALES, ok, note, msg, rid } = K;
const MUT = String(process.env.D7392_MUT || '');
const A1 = "    outOwner = wantOwner;\n  } else if";
const rep = MUT === '1' ? [{ from: "if (outOwner) data.stockOwner = outOwner;", to: "if (false) data.stockOwner = outOwner;" }]
  : MUT === '2' ? [{ from: "if (!outOk) return fail(nopeFor(me, '没有这个单位出库的权限'));", to: "" }]
  : MUT === '3' ? [{ from: "(wantOwner === '' || BOOK_UNITS.indexOf(wantOwner) >= 0) : (wantOwner === ''", to: "true : (wantOwner === ''" }]
  : MUT === '4' ? [{ from: "if (mode === 'out' && !hold && o.stockOwner !== undefined", to: "if ((mode === 'out' || mode === 'direct') && !hold && o.stockOwner !== undefined" }] : [];
const { call, boards } = K.load(rep);
let n = 0;
const ordEv = x => ({ action: 'addOrder', reqId: rid('od'), order: Object.assign({ mode: 'out', date: '2026-09-20', truck: 'FAKE_车Q' + (++n), party: 'FAKE_客户Q' + n, items: [{ spec: SPEC, grade: 'HRB400E', weight: 1 + n / 1000, pieces: 1, salePrice: 3300 }] }, x || {}) });
const ordOf = r => r && r.ok && (S.orders || []).find(x => x._id === (r.data.id || r.data._id));
const so = o => String((o && o.stockOwner) || '');
(async () => {
  console.log('\n【d7392】问1089-14 出库单位服务端' + (MUT ? '（反证 M' + MUT + '）' : ''));
  K.seedBase();
  let r, o;
  console.log('\n一、贸易业务员（o-st，贸易分公司）');
  r = await call('o-st', ordEv({ stockOwner: '' })); o = ordOf(r);
  ok(!!o && so(o) === '' && o.mode === 'out', '选自营（传 ""）：放行，落自营（货主空）　' + msg(r));
  r = await call('o-st', ordEv({ stockOwner: HQ })); o = ordOf(r);
  ok(!!o && so(o) === HQ, '选物资贸易总部：放行，货主进记账字段 stockOwner＝本部　' + msg(r));
  ok(!!o && o.salesOpenid === 'o-st' && o.orgUnit === TR, '本部出库单仍记本人为业务经理、orgUnit 不被货主盖掉（归属照旧）');
  { const b0 = await boards(); const w = 2.345; const rr = await call('o-st', ordEv({ stockOwner: HQ, items: [{ spec: SPEC, grade: 'HRB400E', weight: w, pieces: 1, salePrice: 3300 }] })); const oo = ordOf(rr); if (oo) { oo.wxStatus = oo.wxStatus || 'done'; } const b1 = await boards(); note('本部账在途出库 ' + b0[HQ].fut + '→' + b1[HQ].fut + '，出库 ' + b0[HQ].outW + '→' + b1[HQ].outW + '；自营账在途 ' + b0[''].fut + '→' + b1[''].fut + '（库存按领导审批后核减，本单未审批只看在途归属）'); ok(b1[''].fut === b0[''].fut && b1[''].outW === b0[''].outW, '本部出库单不串进自营账（自营账在途、出库吨不变）'); }
  r = await call('o-st', ordEv({ stockOwner: JC })); ok(!(r && r.ok) && !S.orders.some(x => so(x) === JC && x.mode === 'out'), '贸易业务员选集采：拒、不落库　' + msg(r));
  r = await call('o-st', ordEv({ stockOwner: '某外部寄存方' })); ok(!(r && r.ok), '选名册外／外部寄存方：拒　' + msg(r));
  r = await call('o-st', ordEv({ stockOwner: '贸易分公司' })); ok(!(r && r.ok), '传「贸易分公司」字串（前端自营传空）：拒，不静默当自营　' + msg(r));
  r = await call('o-st', ordEv({})); o = ordOf(r); ok(!!o && so(o) === '', '旧前端／none 态不带 stockOwner：照旧放行，落自营　' + msg(r));
  r = await call('o-st', ordEv({ mode: 'direct', stockOwner: HQ, party: 'FAKE_直', address: '运城', projectName: 'FAKE_P' })); ok(!(r && r.ok) || so(ordOf(r)) === '', '直发不能选货主：拒或落自营，不落本部　' + msg(r));
  console.log('\n二、运维（FAKE_admin）代录：三家都可，越界拒');
  for (const b of K.FAM) {
    r = await call('FAKE_admin', ordEv({ stockOwner: b, salesUid: 'U' + SALES[b] })); o = ordOf(r);
    ok(!!o && so(o) === b, '运维选' + K.NAME[b] + '：放行，货主＝' + (b || '空（自营）') + '　' + msg(r));
  }
  r = await call('FAKE_admin', ordEv({ stockOwner: '乱写单位', salesUid: 'Uo-st' })); ok(!(r && r.ok), '运维传乱写单位名：拒　' + msg(r));
  console.log('\n三、集采业务员（o-sj）、本部业务员（o-sh）');
  let n0 = S.orders.length;
  r = await call('o-sj', ordEv({ stockOwner: JC })); note('集采业务员手工出库选集采：' + (r && r.ok ? '放行' : '拒「' + msg(r) + '」') + '（现网另有闸：集采、本部人员手工出库一律请走提计划，问199 乙，本次不松）');
  r = await call('o-sj', ordEv({ stockOwner: '' })); ok(!(r && r.ok) && S.orders.length === n0, '集采业务员出库不带集采（自营）：拒、不落库　' + msg(r));
  r = await call('o-sj', ordEv({ stockOwner: HQ })); ok(!(r && r.ok) && S.orders.length === n0, '集采业务员选本部：拒、不落库　' + msg(r));
  r = await call('o-sh', ordEv({ stockOwner: JC })); ok(!(r && r.ok) && S.orders.length === n0, '本部业务员选集采：拒、不落库　' + msg(r));
  K.finish('d7392', false);
})();
