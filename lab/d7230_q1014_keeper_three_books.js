// -*- coding: utf-8 -*-
// d7230 · 问1014 撤 keeperBookDenied 的整套新口径（审核裁 11-13）
//   ① 库管三家通行（读口＋写口），回包不带金额；② 非库管越账照旧拦（集采/本部业务经理、领导、物采读别账同「不存在」句）
//   ③ 账本只取单据上的 stockOwner：老数据缺字段＝自营（钉死口径）；货主写错的单位名、源单据找不到，库管与运维一律拒；
//   ④ 新建入库不带 stockOwner 一律拒，不从操作人单位或默认值补
//   反证：D7230_MUT=n —— 1 去掉 qOrderDoc 的注册库管按账本拦；2 去掉写口的合法账本判；3 去掉新建入库显式账本判。各应变红（原 M4「放开 canSeeOrder 非库管收窄」实测不变红：非库管越账另有 inUnit/ownsSales 兜底，收窄是冗余防线，不作反证）
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7230_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT) {
  const M = {
    1: ["!canSeeOrder(me, r.data) || keeperBookDenied(me, r.data)", "!canSeeOrder(me, r.data)"],
    2: ["function bookLegalDoc(d) { if (!d) return false;", "function bookLegalDoc(d) { return !!d; if (!d) return false;"],
    3: ["if (mode === 'in' && !hold && (o.stockOwner === undefined || o.stockOwner === null)) return fail(", "if (false) return fail("],
  }[MUT];
  if (BAK.indexOf(M[0]) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(M[0], M[1]));
}
const C = require('./d7124_q1004_w3_common.js');
const { L, S, FAM, NAME, TOK, reset, ok, finish, call } = C;
const api = L.load('cloudfunctions/api/index.js', {});
// 问1018 补：共用库管（没填单位）三本账都能办；注册到某家的库管只办那一家，贸易分公司库管办贸易＋本部、不办集采
const rs = () => { reset(); S.users.push(C.U('ks', 'keeper', { orgUnit: '' })); };
const ALLOW = { 'o-ks': ['', C.J, C.H], 'o-kb': ['', C.H], 'o-kj': [C.J], 'o-kh': [C.H] };
const SAL = { [C.J]: 'o-sj', [C.H]: 'o-sh' }, BOSS = { [C.J]: 'o-bj', [C.H]: 'o-bh' };
const quiet = async (who, ev) => { const lg = console.log; console.log = () => {}; try { return await call(api, who, ev); } finally { console.log = lg; } };
const NOPE = r => r && r.ok === false && /无权|不存在/.test(String(r.msg));
(async () => {
  console.log('\n【d7230】问1014 库管三家通行＋账本只认单据' + (MUT ? '（反证 M' + MUT + '）' : ''));
  // ① 库管读口、写口：共用库管三账通行；注册库管按单位（正反各判，写口单据账本一字不变、不带成本价）
  for (const who of Object.keys(ALLOW)) for (const f of FAM) {
    const pass = ALLOW[who].indexOf(f) >= 0;
    rs(); const r = await quiet(who, { action: 'qOrderDoc', id: 'o' + TOK[f] });
    ok(pass ? (r && r.ok === true && !/costPrice|"unitPrice"/.test(JSON.stringify(r))) : NOPE(r), who + ' qOrderDoc → ' + NAME[f] + '账：应' + (pass ? '放行、不带成本价' : '同无权/不存在句') + '（实得 ' + JSON.stringify(r).slice(0, 70) + '）');
    rs(); const w = await quiet(who, { action: 'markPlanExported', id: 'o' + TOK[f] });
    ok(pass ? (w && w.ok === true && (S.orders.find(x => x._id === 'o' + TOK[f]).stockOwner || '') === f) : NOPE(w), who + ' markPlanExported → ' + NAME[f] + '账：应' + (pass ? '办成、账本不变' : '拒') + '（实得 ' + JSON.stringify(w).slice(0, 70) + '）');
  }
  // ② 非库管越账仍拦（集采、本部业务经理／领导看别账单；单号：自营与另一家寄存）
  for (const own of [C.J, C.H]) for (const f of FAM) {
    if (f === own) continue;
    for (const [lab, who] of [['业务经理', SAL[own]], ['领导', BOSS[own]]]) {
      rs(); const r = await quiet(who, { action: 'qOrderDoc', id: 'o' + TOK[f] });
      ok(NOPE(r), NAME[own] + lab + ' qOrderDoc → ' + NAME[f] + '账出库单：应同「无权/不存在」句（实得 ' + JSON.stringify(r).slice(0, 70) + '）');
    }
  }
  // ②b 运维不许拦（问1016 补：运维可以办所有事）：三本账各办一笔，读口、写口全部走通；运维只守「账本取单据上的」
  for (const f of FAM) for (const [act, ev] of [['qOrderDoc', { id: 'o' + TOK[f] }], ['markPlanExported', { id: 'o' + TOK[f] }], ['reviewRetake', { id: 'o' + TOK[f], agree: true }]]) {
    rs(); const r = await quiet('o-a', Object.assign({ action: act }, ev));
    ok(r && r.ok === true, '运维 ' + act + ' → ' + NAME[f] + '账：应走通（实得 ' + JSON.stringify(r).slice(0, 70) + '）');
  }
  // ③ 老数据缺 stockOwner 字段＝自营：自营库管、运维写口放行（钉死口径）
  rs(); { const o = S.orders.find(x => x._id === 'oZZS'); delete o.stockOwner; }
  for (const who of ['o-ks', 'o-kb', 'o-a']) { rs(); delete S.orders.find(x => x._id === 'oZZS').stockOwner; const r = await quiet(who, { action: 'markPlanExported', id: 'oZZS' }); ok(r && r.ok === true, who + ' 缺 stockOwner 的老单按自营放行（实得 ' + JSON.stringify(r).slice(0, 70) + '）'); }
  // ③b 货主写错的单位名：库管、运维都拒；单据一字不变
  for (const who of ['o-ks', 'o-kb', 'o-kj', 'o-a']) for (const act of ['markPlanExported', 'reviewRetake', 'keeperConfirmBill']) {
    rs(); const o = S.orders.find(x => x._id === 'oZZS'); o.stockOwner = '山晋国贸错名公司'; const before = JSON.stringify(o);
    const r = await quiet(who, Object.assign({ action: act, id: 'oZZS' }, act === 'reviewRetake' ? { agree: true } : {}));
    ok(NOPE(r) && before === JSON.stringify(S.orders.find(x => x._id === 'oZZS')), who + ' ' + act + ' 货主写错单位名：应拒且单据不变（实得 ' + JSON.stringify(r).slice(0, 70) + '）');
  }
  // ③c 源单据找不到：拒
  for (const who of ['o-ks', 'o-kb', 'o-a']) { rs(); const r = await quiet(who, { action: 'markPlanExported', id: 'oNOPE' }); ok(NOPE(r), who + ' 源单据找不到：应拒（实得 ' + JSON.stringify(r).slice(0, 70) + '）'); }
  // ④ 新建入库：不带 stockOwner 拒；传 '' 不再被「请先选货主账本」挡
  const base = { mode: 'in', date: '2026-11-13', items: [{ spec: 'Φ14×9000', weight: 5, unitPrice: 3300 }], truck: '晋A00001', party: '演练客户', address: '演练地点' };
  for (const who of ['o-a', 'o-ks', 'o-kb', 'o-kj']) {
    rs(); const r = await quiet(who, { action: 'addOrder', order: Object.assign({}, base) });
    ok(r && r.ok === false && /货主账本|更新/.test(String(r.msg)), who + ' 新建入库不带账本：应拒且说明要先选账本，不从单位补（实得 ' + JSON.stringify(r).slice(0, 70) + '）');
  }
  rs(); { const r = await quiet('o-a', { action: 'addOrder', order: Object.assign({ stockOwner: '' }, base) }); ok(!(r && /货主账本/.test(String(r.msg))), '显式传 "" 不被「请先选货主账本」挡（实得 ' + JSON.stringify(r).slice(0, 70) + '）'); }
  finish('d7230');
})();
