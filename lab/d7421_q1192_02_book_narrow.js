// -*- coding: utf-8 -*-
// d7421 · 问1192-02：页顶账本分段条的读接口全按所选账收窄（补 qSearch、qVehicle；贸易两账岗位选自营；qLastIn 空货主按自营）
//   带数据的收窄用例：qVehicle／qSearch（按车牌、单号、规格）选集采／本部／自营只出该账；qTrace 按账；qLeadStrip／qQuoteStock 集采本部账拒；qPrices／qArTerms 不漏别家账数据
//   反证：D7421_MUT=1 撤 qSearch／qVehicle 的 bookRowOk → 别家账的行出现（红）
'use strict';
const fs = require('fs'), path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const FA = path.join(__dirname, '../cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
const MUT = process.env.D7421_MUT === '1';
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT) {
  const A = "if (!ownedByCsu(me, o) || !bookRowOk(me, o)) return;", B = "if (!bookRowOk(me, o) || !canSeeOrder(me, o) || !(await ownerDocOk(me, o))) continue;";
  if (BAK.indexOf(A) < 0 || BAK.indexOf(B) < 0) { console.log('锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(A, "if (!ownedByCsu(me, o)) return;").replace(B, "if (!canSeeOrder(me, o) || !(await ownerDocOk(me, o))) continue;"));
}
const Q = require('./q452_fixture');
const { L, S, H, J, FAM, NAME, TOK, TRUCK, reset, hasOwn, ok, finish, call } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
const owns = (r, own) => hasOwn(r, own) && FAM.every(o => o === own || !hasOwn(r, o));
(async () => {
  console.log('\n【d7421】问1192-02 账本分段条读接口收窄' + (MUT ? '（反证）' : ''));
  reset();
  // 车牌搜索（三本账各一辆车）
  for (const [who, nm] of [['o-a', '运维']]) {
    for (const bk of [J, H]) {
      const r = await call(api, who, { action: 'qVehicle', truck: TRUCK[bk], book: bk });
      ok(r && r.ok && owns(r, bk), nm + ' qVehicle book=' + NAME[bk] + ' 只出本账的趟');
      const r2 = await call(api, who, { action: 'qVehicle', truck: TRUCK[bk === J ? H : J], book: bk });
      ok(r2 && r2.ok && FAM.every(o => !hasOwn(r2, o)), nm + ' qVehicle book=' + NAME[bk] + ' 搜别家账的车牌：空');
    }
    const rs = await call(api, who, { action: 'qVehicle', truck: TRUCK[''], book: 'self' });
    ok(rs && rs.ok && owns(rs, ''), nm + ' qVehicle book=自营 只出自营的趟');
    const rsj = await call(api, who, { action: 'qVehicle', truck: TRUCK[J], book: 'self' });
    ok(rsj && rsj.ok && !hasOwn(rsj, J), nm + ' qVehicle book=自营 不出集采的趟');
    const rn = await call(api, who, { action: 'qVehicle', truck: TRUCK[J] });
    ok(rn && rn.ok && !hasOwn(rn, J), nm + ' qVehicle 不带 book 只给自营、不再当「全部」（2026-11-22 问1293-02：随问1300-11 NOBOOK_SELF，旧「看得到集采的趟」作废，改成看不到）');
    for (const kind of ['no', 'spec']) for (const bk of [J, H, 'self']) {
      const own = bk === 'self' ? '' : bk;
      const q = kind === 'no' ? 'CKZZ' : 'HRB';
      const r = await call(api, who, { action: 'qSearch', kind, q, book: bk });
      ok(r && r.ok && hasOwn(r, own) && FAM.every(o => o === own || !hasOwn(r, o)), nm + ' qSearch ' + kind + ' book=' + (bk === 'self' ? '自营' : NAME[bk]) + ' 只出本账');
    }
  }
  // 贸易分公司业务经理／物采 传 book=自营：不出集采／本部的行
  for (const who of ['o-sb', 'o-pb']) {
    const r = await call(api, who, { action: 'qSearch', kind: 'no', q: 'CKZZ', book: 'self' });
    ok(r && r.ok && FAM.every(o => o === '' || !hasOwn(r, o)), who + ' qSearch book=自营 不出别家账的行');
  }
  // 集采领导点名本部账拒
  { const r = await call(api, 'o-bj', { action: 'qSearch', kind: 'no', q: 'CKZZ', book: H }); ok(r && !r.ok, '集采领导 qSearch 点名本部账：拒'); }
  { const r = await call(api, 'o-bj', { action: 'qVehicle', truck: TRUCK[H], book: H }); ok(r && !r.ok, '集采领导 qVehicle 点名本部账：拒'); }
  // 问1184-03 改钉新口径（三家各一本账带钱）：qLeadStrip 是运维系统口径读（问1193 ADMIN_NOBOOK，不分账），
  //   不论选哪本账都只回自营口径、不带集采／本部的数；qQuoteStock 按所选账只回该账的规格（不串别家）
  // 2026-11-22 问1293-02：问1300-FOLLOW 把 qLeadStrip 从运维不分账名单撤出、改为不带账只给自营；点名集采／本部账一律拒（页内条只有自营口径），自营照回
  for (const bk of [J, H]) { const r = await call(api, 'o-a', { action: 'qLeadStrip', book: bk }); ok(r && !r.ok && !JSON.stringify(r).includes('strips'), 'qLeadStrip book=' + NAME[bk] + ' 拒、不回任何条'); }
  { const r = await call(api, 'o-a', { action: 'qLeadStrip', book: 'self' }); ok(r && r.ok && r.data && Array.isArray(r.data.strips), 'qLeadStrip book=自营 照回自营条'); }
  for (const bk of [J, H, '']) { const r = await call(api, 'o-a', { action: 'qQuoteStock', book: bk === '' ? 'self' : bk }); ok(r && r.ok && owns(r, bk), 'qQuoteStock book=' + (NAME[bk] || '自营') + ' 只出本账的规格、不带别家账的数'); }
  // qTrace／qPrices／qArTerms：选集采账不漏别家账
  for (const act of ['qTrace', 'qPrices', 'qArTerms']) {
    const r = await call(api, 'o-a', { action: act, book: J, start: '2026-10-01', end: '2026-10-31' });
    ok(!r || !r.ok || FAM.every(o => o === J || !hasOwn(r, o)), act + ' book=集采 不带别家账的数');
  }
  finish('d7421');
})().catch(e => { console.log('❌ 崩', e && e.stack || e); process.exit(1); });
