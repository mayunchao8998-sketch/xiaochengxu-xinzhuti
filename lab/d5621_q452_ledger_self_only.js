'use strict';
// -*- coding: utf-8 -*-
// d5621 · 问452 漏洞4：自营人员的库存台账（qLedger）不许混进集采、本部的寄存货
//   用户 11-02 原话：「集采，山晋，本部自营，必须有各自的库存各自的账，以人员为基础进行数据隔离」
//   判据：三家各岗交叉调 qLedger——自营（贸易分公司）业务经理、物采、领导只见自营规格；集采、本部各岗只见本单位；
//         问454（11-02 用户「运维需要要看到全部的」）：运维改钉三家都见（原钉「运维只见自营」按新口径改）；
//         库管照问452 第 6 条另由 d5623 管（自营库管看库房全部）。
//   反证：D5621_MUT=0 把 ledOwnerQ 改回修前（非两家的人不加货主条件），自营各岗必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5621_q452_ledger_self_only.js
const F = require('./q452_fixture');
const { L, H, J, NAME, reset, leak, hasOwn, ok, finish, call } = F;
const MUTS = [
  ['M0 台账货主条件改回修前', "function ledOwnerQ(me) { const c = consignUnitOf(me); if (c) return { stockOwner: c }; return _.or([{ stockOwner: _.exists(false) }, { stockOwner: _.in(['', null]) }]); }", "function ledOwnerQ(me) { const c = consignUnitOf(me); return c ? { stockOwner: c } : { voided: _.neq(true) }; }"]
];
const MI = process.env.D5621_MUT ? Number(process.env.D5621_MUT) : -1;
const api = L.load('cloudfunctions/api/index.js', { replace: MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [] });
(async () => {
  console.log('\n【d5621】问452 漏洞4 自营台账只算自营' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  const ev = { action: 'qLedger', start: '2026-10-01', end: '2026-10-31' };
  const cases = [['o-sb', '', '自营业务经理'], ['o-pb', '', '自营物采'], ['o-bb', '', '贸易分公司领导'],
    ['o-sj', J, '集采业务经理'], ['o-pj', J, '集采物采'], ['o-kj', J, '集采库管'], ['o-bj', J, '集采领导'],
    ['o-sh', H, '本部业务经理'], ['o-ph', H, '本部物采'], ['o-kh', H, '本部库管'], ['o-bh', H, '本部领导']];
  for (const [who, own, label] of cases) {
    const r = await call(api, who, ev);
    const l = leak(r && r.data, own);
    ok(r && r.ok === true && hasOwn(r.data, own) && !l.length, label + ' 台账只见' + NAME[own] + (l.length ? '　漏→' + l.join('、') : '') + (r && r.ok ? '' : '　' + JSON.stringify(r).slice(0, 80)));
  }
  // 问1004-59（-42 裁为缺陷，取代问454 的三家合计）：运维不传 book 台账只算自营一本，三本不相加
  { const r = await call(api, 'o-a', ev); ok(r && r.ok === true && hasOwn(r.data, '') && leak(r.data, '').length === 0, '运维 台账只算自营一本，不加集采、本部（问1004-59）'); }
  finish('d5621 问452 漏洞4 台账三家分账');
})();
