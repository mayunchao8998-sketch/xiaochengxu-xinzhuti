// -*- coding: utf-8 -*-
'use strict';
// d7969 · 问1130-01／02：
//   01 ai/bookgate.js keeperBookDenied 与 api keeperBookDenied 同一条运维授权放行（unitStockSubmitUnits 放读写、unitStockReadUnits 只放读）；两版对拍：同一组「库管×账本」的结果一致
//   02 qBinder 读口与 markBinder／unmarkBinder 同口径（读口靠入口分发的 bookMe，不是 actQBinder 自己）：运维切到集采账，标的、读的是同一本（读口标记数、单数与写口一致），不切账读全账、看不到别账的标记
// 反证（撤修必红）：不带 MUT 跑时，本文件自己用 MUT=1..4 各起一个子进程，每个必须以 1 退出（红），退出 2（原文没命中）也算失败
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = String(process.env.MUT || '');
const BG = path.join(__dirname, '..', 'cloudfunctions/ai/bookgate.js');
// 问1130-02 核实：读口的切账其实在入口分发处已做（读动作带 book 时 me = bookMe(me, event)），审查里「读口没走 bookMe」不成立；这里把真机制钉成回归，反证拆掉入口那一行
const API_MUTS = { '1': ['if (!adminNoBook && isReadAction(action) && event && typeof event.book === \'string\' && event.book) me = bookMe(me, event);'  /* 问1193 起此行带 !adminNoBook，锚点随现行重钉 */, 'if (false) me = bookMe(me, event);'], '5': [['  if (keeperBookDenied(me, o)) return false;', '  if (false) return false;'], ['  if (!ownedByCsu(me, o)) return false;', '  if (false) return false;']] }  /* 反证 5（问1300-21）：单据行账本闸两道（keeperBookDenied、ownedByCsu）同撤，库管读口自营／别账单必须漏出来 */;
const GATE_MUTS = {
  '2': ['(me.unitStockSubmitUnits || []).indexOf(so) >= 0 ||', 'false ||'],
  '3': ['(!write && (me.unitStockReadUnits || []).indexOf(so) >= 0)', 'false'],
  '4': ['(!write && (me.unitStockReadUnits', '(true && (me.unitStockReadUnits']
};
const NMUT = 5;
if (MUT && !API_MUTS[MUT] && !GATE_MUTS[MUT]) { console.log('没有这个反证：' + MUT); process.exit(2); }
const K = require('./d7190_q1014_common.js');
const { JC, HQ, TR, FAM, NAME, TAG, SPEC, ok } = K;
// 按需带反证改动地编译 bookgate.js（路径不变，require('./orgunits.js') 照常解析）
function gate() {
  let src = fs.readFileSync(BG, 'utf8');
  if (GATE_MUTS[MUT]) { const m = GATE_MUTS[MUT]; if (src.indexOf(m[0]) < 0) { console.log('反证原文没命中：' + m[0]); process.exit(2); } src = src.replace(m[0], m[1]); }
  const Mod = require('module'), mod = new Mod(BG, module); mod.filename = BG; mod.paths = Mod._nodeModulePaths(path.dirname(BG)); mod._compile(src, BG);
  return mod.exports;
}
const rep = API_MUTS[MUT] ? (Array.isArray(API_MUTS[MUT][0]) ? API_MUTS[MUT].map(m => ({ from: m[0], to: m[1] })) : [{ from: API_MUTS[MUT][0], to: API_MUTS[MUT][1] }]) : [];
let api;
try { api = K.load(rep); } catch (e) { console.log('反证原文没命中：' + String(e.message).slice(0, 140)); process.exit(2); }
const call = api.call;
const noPe = r => !!r && r.ok === false && /无权限或不存在/.test(String(r.msg || ''));
const SOWN = { [JC]: 'oX' + TAG[JC] + '0', [HQ]: 'oX' + TAG[HQ] + '0' };
function seed(more) {
  K.seedBase((X, U) => {
    U('o-kr', 'keeper', TR, { unitStockReadUnits: [JC] });   // 只有「读」授权的贸易库管
    FAM.forEach(b => {
      const t = TAG[b], n = b === JC ? 2 : b === HQ ? 3 : 1;
      for (let i = 0; i < n; i++) X.orders.push(Object.assign({ _id: 'oX' + t + i, code: 'CKX' + t + i, mode: 'out', date: '2026-09-15', createTime: new Date('2026-09-15T08:0' + i + ':00+08:00'), orgUnit: b || TR, truck: 'FAKE_车' + t, party: 'FAKE_客户' + t,
        wxStatus: 'pending', exported: true, salesOpenid: 'o-s' + t, _openid: 'o-s' + t, items: [{ spec: SPEC, weight: 2.5, pieces: 0, price: 3400, costPrice: 3050 }], totalWeight: 2.5 }, b ? { stockOwner: b } : {}));
    });
    X.binder_marks = X.binder_marks || [];
    if (more) more(X, U);
  });
}
const W = ['', JC, HQ];
(async () => {
  if (!MUT) console.log('— 01 两版 keeperBookDenied 对拍 —');
  const G = gate();
  const UK = { 'o-k0': { orgUnit: '' }, 'o-kt': { orgUnit: TR }, 'o-kh': { orgUnit: HQ }, 'o-kj': { orgUnit: JC }, 'o-kg': { orgUnit: TR, unitStockSubmitUnits: [JC, HQ], unitStockReadUnits: [JC, HQ] }, 'o-kr': { orgUnit: TR, unitStockReadUnits: [JC] } };
  const hasRead = id => { const m = Object.assign({ role: 'keeper' }, UK[id]); return G.keeperBookDenied(m, JC, false); };
  for (const id of Object.keys(UK)) {
    for (const b of [JC, HQ]) {
      seed();
      const me = Object.assign({ role: 'keeper' }, UK[id]);
      const wr = await call(id, { action: 'uploadWarehouseBill', id: SOWN[b], files: ['cloud://x/a.jpg'], rows: [{ spec: SPEC, weight: 2.5 }] });
      ok(G.keeperBookDenied(me, b, true) === noPe(wr), id + ' → ' + NAME[b] + ' 写口：ai 闸＝' + G.keeperBookDenied(me, b, true) + '，api 实际' + (noPe(wr) ? '拒' : '不拒') + '（' + K.msg(wr) + '）');
      const ti = await call(id, { action: 'qTaskIndex', book: b });   // 问1300-21：读口不带 book＝只给自营，读哪本就带哪本
      const seen = JSON.stringify(ti === undefined ? null : ti).indexOf('CKX' + TAG[b]) >= 0;
      const sel = !(UK[id].orgUnit === TR && b === JC);   // 问1300-11／问1004-52：贸易分公司岗位读口选账只有自营＋本部，集采账选不到（寄存授权只管寄存读，不开看板账）
      ok(!seen || !G.keeperBookDenied(me, b, false), id + ' → ' + NAME[b] + ' 读口：看得到则 ai 闸必放（不越闸）');
      ok((!G.keeperBookDenied(me, b, false) && sel) === seen, id + ' → ' + NAME[b] + ' 读口：ai 闸＝' + G.keeperBookDenied(me, b, false) + '，api 读口' + (seen ? '看得到' : '看不到'));
    }
  }
  for (const id of ['o-kh', 'o-kj']) {   // 问1300-21：集采、本部库管选自营账读（book:'self'）一律看不到自营单；ai 闸同拒（反证 5 撤账本闸即红）
    seed();
    const ti = await call(id, { action: 'qTaskIndex', book: 'self' });
    const seen = JSON.stringify(ti === undefined ? null : ti).indexOf('CKX' + TAG['']) >= 0;
    ok(!seen, id + ' → 自营 读口：看不到自营单（api）');
    ok(G.keeperBookDenied(Object.assign({ role: 'keeper' }, UK[id]), '', false) === true, id + ' → 自营 读口：ai 闸拒');
  }
  { seed();   // 问1300-21：共用库管（三本都碰）选集采账读，只出集采单，不串本部、自营（反证 1 撤 bookMe 即红）
    const ti = JSON.stringify(await call('o-k0', { action: 'qTaskIndex', book: JC }));
    ok(ti.indexOf('CKX' + TAG[JC]) >= 0, '共用库管选集采账读：集采单在（防全拒假绿）');
    ok(ti.indexOf('CKX' + TAG[HQ]) < 0 && ti.indexOf('CKX' + TAG['']) < 0, '共用库管选集采账读：不串本部、自营单'); }
  { const kg = Object.assign({ role: 'keeper' }, UK['o-kg']), kr = Object.assign({ role: 'keeper' }, UK['o-kr']), kt = Object.assign({ role: 'keeper' }, UK['o-kt']);
    ok(G.keeperBookDenied(kg, JC) === false && G.keeperBookDenied(kg, JC, true) === false, '01 提授权：读写都放');
    ok(G.keeperBookDenied(kr, JC) === false && G.keeperBookDenied(kr, JC, true) === true, '01 只有读授权：读放、写仍拒');
    ok(G.keeperBookDenied(kt, JC) === true && G.keeperBookDenied(kt, JC, true) === true, '01 没授权的贸易库管：读写都拒（只放严不放宽）');
    ok(hasRead('o-kj') === false && G.keeperBookDenied(Object.assign({ role: 'keeper' }, UK['o-kj']), HQ) === true, '01 集采库管：本账放、别账拒'); }

  console.log('— 02 装订读写同口径（运维切账）—');
  const ADM = 'FAKE_admin', YM = '2026-09';
  seed();
  const m1 = await call(ADM, { action: 'markBinder', ym: YM, type: 'out', book: JC });
  ok(m1 && m1.ok, '运维切到集采账标九月出库单装订：成功（' + K.msg(m1) + '）');
  const q1 = await call(ADM, { action: 'qBinder', ym: YM, book: JC });
  ok(q1 && q1.ok && q1.data.n === 2, '运维切集采读：单数＝集采账 2 张（实得 ' + (q1 && q1.data && q1.data.n) + '）');
  ok(q1 && q1.ok && q1.data.out.marked === true && q1.data.out.markedCount === 2, '运维切集采读：看得到自己刚标的（marked＝' + (q1 && q1.data && q1.data.out.marked) + '，标时 ' + (q1 && q1.data && q1.data.out.markedCount) + '）');
  const q2 = await call(ADM, { action: 'qBinder', ym: YM, book: HQ });
  ok(q2 && q2.ok && q2.data.n === 3 && q2.data.out.marked === false, '运维切本部读：本部 3 张、没标（集采那本的标记不串过来）');
  const q3 = await call(ADM, { action: 'qBinder', ym: YM });
  ok(q3 && q3.ok && q3.data.n === 1 && q3.data.out.marked === false, '问1300-18：运维不切账＝自营账，只数自营 1 张、没标（标记各归各账，不再读全账 6 张）');
  const u1 = await call(ADM, { action: 'unmarkBinder', ym: YM, type: 'out', book: JC });
  ok(u1 && u1.ok, '运维切集采撤销：成功（' + K.msg(u1) + '）');
  const q4 = await call(ADM, { action: 'qBinder', ym: YM, book: JC });
  ok(q4 && q4.ok && q4.data.out.marked === false, '撤销后集采账读：已撤');

  if (MUT) K.finish('d7969（反证 ' + MUT + '）');
  console.log('— 反证：撤修必红 —');
  for (let i = 1; i <= NMUT; i++) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: String(i) }), encoding: 'utf8', timeout: 240000 });
    ok(r.status === 1, '反证 MUT=' + i + ' → 转红（退出码 ' + r.status + '）');
  }
  K.finish('d7969');
})();
