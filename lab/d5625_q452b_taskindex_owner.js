'use strict';
// -*- coding: utf-8 -*-
// d5625 · 问452 补漏一：任务索引 qTaskIndex 的出入库单要核货主——自营业务经理（salesSeesInbound 能看入库）不许在待办里见到集采、本部的寄存入库单（供应商、规格、吨数）
//   用户 11-02 原话：「集采，山晋，本部自营，必须有各自的库存各自的账，以人员为基础进行数据隔离」
//   判据：三家各岗（业务经理、物采、库管、领导）＋运维交叉调 qTaskIndex——两家各岗、自营业务经理、自营物采只见本家；
//         自营库管（库房全部）、贸易分公司领导（全看全批）、运维照旧能见三家（防拦多）；自营业务经理仍能见自营入库单 RKZZS
//   反证（必须变红）：D5625_MUT=0 去掉 qTaskIndex 出入库单的 ownerDocOk
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5625_q452b_taskindex_owner.js
const F = require('./q452_fixture');
const { L, S, H, J, NAME, SPEC, WHO, reset, leak, hasOwn, ok, finish, call } = F;
const MUTS = [
  ['M0 qTaskIndex 出入库单不核货主', "add(ORDERS, async o => {\n    if (!canSeeOrder(me, o) || !(await ownerDocOk(me, o)) || !bookRowOk(me, o)) return null;", "add(ORDERS, async o => {\n    if (!canSeeOrder(me, o)) return null;"]
];
const MI = process.env.D5625_MUT ? Number(process.env.D5625_MUT) : -1;
const api = L.load('cloudfunctions/api/index.js', { replace: MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [] });
const FULL = { 'o-kb': '自营库管（库房全部）', 'o-bb': '贸易分公司领导（全看全批）', 'o-a': '运维' };
const ROLE_CN = { sales: '业务经理', purchase: '物采', keeper: '库管', boss: '领导', admin: '运维' };
(async () => {
  console.log('\n【d5625】问452 补漏一 qTaskIndex 出入库单核货主' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  // 2026-11-03 问499 全量新红：本演练的贸易分公司领导是「全看全批」档，新口径须有 bookAll 才算全公司，夹具补上，断言不动
  S.users.filter(u => u._openid === 'o-bb').forEach(u => { u.bookAll = true; });
  for (const u of S.users) {
    const who = u._openid, own = WHO[who];
    // 问1300：不带 book＝自营，能切账的人（运维、贸易两账）三家要各切一次看；全看全批的领导是 bookAll，同样逐账
    const sw = who === 'o-a' || who === 'o-bb' || who === 'o-pb' || who === 'o-kb';   // 2026-11-22 问1293-02：贸易库管同贸易物采，自营＋本部两账可切、不带 book 只给自营
    let r = await call(api, who, { action: 'qTaskIndex' });
    if (sw) {
      const bks = (who === 'o-pb' || who === 'o-kb') ? ['self', H] : ['self', J, H], rs = [];
      for (const b of bks) rs.push(await call(api, who, { action: 'qTaskIndex', book: b }));
      const none = leak(r && r.data, own).length;
      r = { ok: rs.every(x => x && x.ok === true), data: rs.map(x => x && x.data) };
      ok(none === 0, (FULL[who] || NAME[own] + ROLE_CN[u.role]) + ' 不带 book 只见自营（不再当全部）');
    }
    const s = JSON.stringify(r && r.data);
    if (who === 'o-kb') {   // 2026-11-22 问1293-02：贸易库管（库房）＝自营＋本部、不见集采（问1123s-04 keeperBookDenied、问1300-11 不带账只给自营），取代旧「三家全见」；更严：集采单一个字都不许见
      const sk = JSON.stringify(r && r.data), lk = leak(r && r.data, own);
      ok(r && r.ok === true && lk.join() === NAME[H] && sk.indexOf('iZZJ') < 0 && sk.indexOf(SPEC[J]) < 0, FULL[who] + ' 任务索引＝自营＋本部、不含集采（iZZJ、集采规格）' + (lk.length ? '　另见→' + lk.join('、') : ''));
      continue;
    }
    if (FULL[who]) {
      ok(r && r.ok === true && leak(r.data, own).length === 2, FULL[who] + ' 任务索引照旧见三家（防拦多）');
      continue;
    }
    const nm = NAME[own] + ROLE_CN[u.role];
    const lk = leak(r && r.data, own);
    if (who === 'o-pb') {   // 问1025（b8ac85948）贸易两账：贸易分公司物采天然另见本部账的单（自营＋本部），集采的单一律不见
      ok(r && r.ok === true && lk.join() === NAME[H] && hasOwn(r.data, H) && hasOwn(r.data, ''), nm + ' 任务索引＝自营＋本部、不含集采' + (lk.length ? '　另见→' + lk.join('、') : ''));
      ok(r && r.ok === true && s.indexOf('iZZJ') < 0 && s.indexOf(SPEC[J]) < 0, nm + ' 任务索引不见集采单（iZZJ、集采规格）');
      continue;
    }
    ok(r && r.ok === true && !lk.length, nm + ' 任务索引不带别家' + (lk.length ? '　漏→' + lk.join('、') : ''));
  }
  // 防拦多：自营业务经理照旧在任务索引里见到自营入库单（进价给业务经理口径不变）
  { const r = await call(api, 'o-sb', { action: 'qTaskIndex' }); ok(r && r.ok === true && JSON.stringify(r.data).indexOf('iZZS') >= 0 && hasOwn(r.data, ''), '自营业务经理 任务索引仍见自营入库单 iZZS'); }
  // 漏洞原样复现点：自营业务经理不见 iZZH、iZZJ
  { const r = await call(api, 'o-sb', { action: 'qTaskIndex' }); const s = JSON.stringify(r && r.data); ok(s.indexOf('iZZH') < 0 && s.indexOf('iZZJ') < 0, '自营业务经理 任务索引不出 iZZH、iZZJ'); }
  finish('d5625 问452 补漏一 qTaskIndex 出入库单核货主');
})();
