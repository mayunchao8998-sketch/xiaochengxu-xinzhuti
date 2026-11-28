'use strict';
// -*- coding: utf-8 -*-
// d5651 · 问487（问485 隔离复查）：本部领导调 qUnitCost／qUnitWeek 不许拿到自营各规格的在库吨数（rem／bal）；口径同 qStock 按人选账——本部只算本单位寄存账
//   判据：本部领导 o-bh：回包里不得出现自营规格 HRB400E-12、集采规格 HRB400E-25；qUnitWeek 的 bal 应有本单位规格 HRB400E-28；
//         封进 uc_week_snap 的本部那份同口径（不含自营、集采规格）；集采领导 o-bj 两个接口同本部按本单位账进（问1184-03 起集采带钱，不再拒）；自营领导（贸易分公司）照旧只见自营账，不含寄存规格
//   反证（必须变红）：M0 把 unitCostCalc 的账本过滤撤回「只算自营」（.filter(selfOwned)）→ 本部领导见自营规格
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5651_q487_unitcost_book.js
const F = require('./q452_fixture');
const { L, S, H, J, SPEC, reset, ok, finish, call } = F;
const NEWF = ".filter(function (x) { const c = consignUnitOf(me); return c ? String(x.stockOwner || '') === c : selfOwned(x); });";
const MUTS = [['M0 账本过滤撤回只算自营', NEWF, '.filter(selfOwned);'],
  ['M1 在库层不去货主标记（问1004-40）', "return consignUnitOf(me) ? list.map(function (x) { return x && x.stockOwner ? Object.assign({}, x, { stockOwner: '' }) : x; }) : list; };", 'return list; };']];
const MI = process.env.D5651_MUT ? Number(process.env.D5651_MUT) : -1;
const api = L.load('cloudfunctions/api/index.js', MI >= 0 ? { replace: [{ from: MUTS[MI][1], to: MUTS[MI][2] }] } : {});
const has = (r, s) => JSON.stringify(r === undefined ? null : r).indexOf(s) >= 0;
let seq = 0;
const ev = a => ({ action: a, reqId: 'rq-uc-' + String(1000000 + (++seq)), _fv: 2 });
(async () => {
  console.log('\n【d5651】问487 qUnitCost／qUnitWeek 按人选账' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  // 问1004-40：夹具订单日期落进「上一完整自然周」（相对今天），不随日历漂移出封存周
  {
    const bj = new Date(Date.now() + 8 * 3600 * 1000), dow = (bj.getUTCDay() + 6) % 7;
    const d = new Date(Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), bj.getUTCDate() - dow - 5));   // 上周三
    const ymd = d.toISOString().slice(0, 10);
    // 入库行要是已结算带价的（未结算、无价表的行在库成本里算「未计价」，bal 本来就不含）
    S.orders.forEach(o => { o.date = ymd; o.createTime = new Date(d.getTime() + 3600 * 1000); if (o.mode === 'in') o.items.forEach(it => { it.settled = true; it.costAmount = it.costPrice * it.weight; }); });
    S.plans.forEach(o => { o.date = ymd; o.createTime = new Date(d.getTime() + 3600 * 1000); });
  }
  S.__env = 'cloud-test';
  S.uc_week_snap = [];
  const SELF = SPEC[''], SJ = SPEC[J], SH = SPEC[H];
  for (const a of ['qUnitCost', 'qUnitWeek']) {
    const r = await call(api, 'o-bh', ev(a));
    ok(r && r.ok === true, '本部领导 ' + a + ' 能进（' + ((r && (r.msg || r.thrown)) || 'ok') + '）');
    ok(!has(r && r.data, SELF), '本部领导 ' + a + ' 回包没有自营规格 ' + SELF);
    ok(!has(r && r.data, SJ), '本部领导 ' + a + ' 回包没有集采规格 ' + SJ);
    if (a === 'qUnitWeek') ok(has(r && r.data && r.data.bal, SH), '本部领导 qUnitWeek 的 bal 有本单位规格 ' + SH + '（本部账，不是空的）');
    const rj = await call(api, 'o-bj', ev(a));
    // 问1184-03：集采不再按单位去钱，集采领导同本部一样按本单位寄存账进（不再拒）；只见本单位账，不含自营、本部规格
    ok(rj && rj.ok === true, '集采领导 ' + a + ' 能进，按本单位寄存账（' + ((rj && (rj.msg || rj.thrown)) || 'ok') + '）');
    ok(!has(rj && rj.data, SELF) && !has(rj && rj.data, SH), '集采领导 ' + a + ' 回包没有自营规格 ' + SELF + '、本部规格 ' + SH);
    if (a === 'qUnitWeek') ok(has(rj && rj.data && rj.data.bal, SJ), '集采领导 qUnitWeek 的 bal 有本单位规格 ' + SJ + '（集采账，不是空的）');
  }
  const snaps = (S.uc_week_snap || []).filter(d => d.unit === H);
  ok(snaps.length >= 1, '本部那份周快照已封（' + snaps.length + ' 份）');
  ok(snaps.every(d => !has(d, SELF) && !has(d, SJ)), '本部周快照里没有自营、集采规格');
  const rb = await call(api, 'o-bb', ev('qUnitCost'));
  if (rb && rb.ok === true) ok(!has(rb.data, SH) && !has(rb.data, SJ), '贸易分公司领导 qUnitCost 仍只见自营账，不含寄存规格');
  else ok(true, '贸易分公司领导 qUnitCost 本就不放行（' + ((rb && rb.msg) || '') + '），无自营口径可漏');
  finish('d5651');
})().catch(e => { console.error(e); process.exit(2); });
