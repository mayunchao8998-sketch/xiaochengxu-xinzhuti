'use strict';
// -*- coding: utf-8 -*-
// d5622 · 问452 漏洞5：物采按单位隔开——自营物采凭单号、流水、待办、车辆、搜索都拿不到集采、本部的寄存单（回包原带 unitPrice、costPrice、supplier）
//   用户 11-02 原话：「集采，山晋，本部自营，必须有各自的库存各自的账，以人员为基础进行数据隔离」
//   判据：三家物采交叉调 qOrderDoc（逐张别家入库单）、qFlow、qTodo、qVehicle（别家车牌）、qSearch（按别家单号）——只见本家；本家自己的照常能看（防拦多）
//   反证（各自必须变红）：D5622_MUT=0 canSeeOrder 物采分支去掉货主判据；=1 qFlow 去掉物采货主下推；=2 qVehicle 物采去掉货主判据；=3 qTodo 去掉物采货主过滤
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5622_q452_purchase_by_unit.js
const F = require('./q452_fixture');
const { L, S, H, J, FAM, NAME, TOK, TRUCK, reset, leak, hasOwn, ok, finish, call } = F;
const MUTS = [
  ['M0 canSeeOrder 物采不核货主', "if (role === 'purchase') return o.mode === 'in' && purchaseOwnerOk(me, o);", "if (role === 'purchase') return o.mode === 'in';"],
  ['M1 qFlow 物采不下推货主', "if (blP && blP.length) { const k2 = keep;", "if (false) { const k2 = keep;"],
  ['M2 qVehicle 物采不核货主', "if (role === 'purchase') see = o.mode === 'in' && purchaseOwnerOk(me, o);", "if (role === 'purchase') see = o.mode === 'in';"],
  ['M3 qTodo 物采不滤货主', "if (purchaseBlockedOwners(me)) { orders = orders.filter(", "if (false) { orders = orders.filter("]
];
const MI = process.env.D5622_MUT ? Number(process.env.D5622_MUT) : -1;
const api = L.load('cloudfunctions/api/index.js', { replace: MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [] });
const PUR = [['o-pb', ''], ['o-pj', J], ['o-ph', H]];
// 2026-11-15 问1081-45-02：按授权提交 b8ac85948（问1025／问1026，审核裁 11-13，twobooks.js「贸易分公司运营自营＋本部两本账、集采一律不给」）
//   重钉——贸易分公司物采（o-pb）在本部账上拿到自营账同岗权限，是唯一新放行的账本；集采不给、集采与本部的物采不因此放行。
//   放行格子按「角色＋接口＋账本」逐条点名，实测放行集合须与之恰好相等（多放少放都红）。
const OPEN_ALLOWED = ['o-pb|qOrderDoc|本部', 'o-pb|qFlow|本部', 'o-pb|qVehicle|本部', 'o-pb|qSearch|本部', 'o-pb|qTodo|本部'];
const openSeen = [];
const BOOKS = { 'o-pb': ['', H], 'o-pj': [J], 'o-ph': [H] };
function leakB(r, who) { return FAM.filter(o => BOOKS[who].indexOf(o) < 0 && hasOwn(r, o)).map(o => NAME[o]); }   // 不在本人账本名单里却出现的货主（含集采）
(async () => {
  console.log('\n【d5622】问452 漏洞5 物采按单位隔开' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  // qTodo 要有物采那一环的待办：自营入库待采购结算；为让 M3 能显形，两家寄存入库也挂成同一状态的老单（问358 前的老寄存单，待办里本不该进自营物采）
  S.orders.forEach(o => { if (o.mode === 'in') { o.items.forEach(it => { it.settled = false; }); } });
  for (const [who, own] of PUR) {
    const nm = NAME[own] + '物采';
    // ① qOrderDoc 逐张
    for (const ow of FAM) {
      const r = await call(api, who, { action: 'qOrderDoc', id: 'i' + TOK[ow] });
      if (BOOKS[who].indexOf(ow) >= 0) { ok(r && r.ok === true && hasOwn(r.data, ow), nm + ' 凭单号看' + NAME[ow] + '入库单 能看'); if (ow !== own) openSeen.push(who + '|qOrderDoc|' + NAME[ow]); }
      else ok(r && r.ok === false && !leak(r, own).length, nm + ' 凭单号看' + NAME[ow] + '入库单 拒　' + (r && (r.msg || (r.ok ? '放行了' : ''))));
    }
    // ② qFlow
    const fl = await call(api, who, { action: 'qFlow', start: '2026-10-01', end: '2026-10-31', cur: null });
    const lf = leakB(fl && fl.data, who);
    if (own === '' ) { if (fl && hasOwn(fl.data, H)) openSeen.push(who + '|qFlow|' + NAME[H]); }
    ok(fl && fl.ok === true && hasOwn(fl.data, own) && !lf.length, nm + ' 流水只见本家' + (lf.length ? '　漏→' + lf.join('、') : ''));
    // ③ qVehicle 别家车牌
    for (const ow of FAM) {
      const r = await call(api, who, { action: 'qVehicle', truck: TRUCK[ow], days: 3650 });
      const lv = leakB(r && r.data, who);
      if (BOOKS[who].indexOf(ow) >= 0) { ok(r && r.ok === true && hasOwn(r.data, ow), nm + ' 查' + NAME[ow] + '车 ' + TRUCK[ow] + ' 能看'); if (ow !== own) openSeen.push(who + '|qVehicle|' + NAME[ow]); }
      else ok(r && r.ok === true && !lv.length, nm + ' 查' + NAME[ow] + '车 ' + TRUCK[ow] + ' 无趟' + (lv.length ? '　漏→' + lv.join('、') : ''));
    }
    // ④ qSearch 按别家单号
    for (const ow of FAM) {
      if (ow === own) continue;
      const r = await call(api, who, { action: 'qSearch', kind: 'no', q: 'RK' + TOK[ow] });
      const ls = leakB(r && r.data, who);
      if (BOOKS[who].indexOf(ow) >= 0) { ok(r && hasOwn(r.data, ow) && !ls.length, nm + ' 搜' + NAME[ow] + '单号 能搜到（问1025 两本账）'); openSeen.push(who + '|qSearch|' + NAME[ow]); continue; }
      ok(r && !ls.length, nm + ' 搜' + NAME[ow] + '单号 不出' + (ls.length ? '　漏→' + ls.join('、') : ''));
    }
    // ⑤ qTodo
    const td = await call(api, who, { action: 'qTodo' });
    const lt = leakB(td && td.data, who);
    if (own === '' && td && hasOwn(td.data, H)) openSeen.push(who + '|qTodo|' + NAME[H]);
    ok(td && td.ok === true && !lt.length, nm + ' 待办不带别家' + (lt.length ? '　漏→' + lt.join('、') : ''));
  }
  // 防拦多：自营业务经理、库管看自营入库照常（本修只动物采）
  { const r = await call(api, 'o-kb', { action: 'qOrderDoc', id: 'iZZS' }); ok(r && r.ok === true, '自营库管 看自营入库单 照常'); }
  { const r = await call(api, 'o-sb', { action: 'qOrderDoc', id: 'iZZS' }); ok(r && r.ok === true, '自营业务经理 看自营入库单 照常（进价给业务经理口径不变）'); }
  // 放行集合恰好等于授权点名（问1025／问1026）：多一格少一格都红；集采一律不给已由 leakB 对集采零泄露逐格断言
  { const a = openSeen.slice().sort().join(','), b = OPEN_ALLOWED.slice().sort().join(',');
    ok(a === b, '新放行格子 ＝ 授权点名（问1025／1026：仅贸易分公司物采×本部账 5 格）　实得 ' + a); }
  finish('d5622 问452 漏洞5 物采按单位隔开');
})();
