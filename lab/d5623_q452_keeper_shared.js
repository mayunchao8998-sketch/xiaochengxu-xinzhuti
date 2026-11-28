'use strict';
// -*- coding: utf-8 -*-
// d5623 · 问452 漏洞6：库管共用一个库房——自营（贸易分公司）库管照现状看库房全部三家的货；集采、本部库管只看本单位
//   依据：用户 11-02 原话「1，修，2，库管用的一个」（派活-问452-三家隔离漏洞部署前修-1102.md）；现有例外 api ownerReadOk 库管放行（约 1352 行）、1226 行同
//   判据：三家库管交叉调 qLedger、qOrderDoc（逐张三家入库、出库单）——自营库管三家都见；两家库管只见本家、别家单拒
//   反证：D5623_MUT=0 去掉 ledOwnerQ 的库管分支（自营库管被当成自营人员只见自营），自营库管必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5623_q452_keeper_shared.js
const F = require('./q452_fixture');
const { L, H, J, FAM, NAME, TOK, reset, leak, hasOwn, ok, finish, call } = F;
const MUTS = [
  ['M0 台账库管改回看三家合计', "function ledOwnerQ(me) { const c = consignUnitOf(me); if (c) return { stockOwner: c }; return _.or(", "function ledOwnerQ(me) { const c = consignUnitOf(me); if (c) return { stockOwner: c }; if (me && me.role === 'keeper') return { voided: _.neq(true) }; return _.or("]
];
const MI = process.env.D5623_MUT ? Number(process.env.D5623_MUT) : -1;
const api = L.load('cloudfunctions/api/index.js', { replace: MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [] });
(async () => {
  console.log('\n【d5623】问452 漏洞6 库管用的一个' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  const ev = { action: 'qLedger', start: '2026-10-01', end: '2026-10-31' };
  // 自营库管：三家都见
  { const r = await call(api, 'o-kb', ev);
    const miss = [''].filter(o => !hasOwn(r && r.data, o)).map(o => NAME[o]), extra = [J, H].filter(o => hasOwn(r && r.data, o)).map(o => NAME[o]);
    ok(r && r.ok === true && !miss.length && !extra.length, '自营库管 台账只算自营一本（问1004-59，三本不相加）' + (extra.length ? '　混入→' + extra.join('、') : '')); }
  for (const pre of ['i', 'o']) for (const ow of FAM) {
    const r = await call(api, 'o-kb', { action: 'qOrderDoc', id: pre + TOK[ow] });
    const want = ow !== J;   // 问1004-52：注册贸易的库管读自营、本部，不读集采
    ok(!!(r && r.ok) === want, '自营库管 凭单号看' + NAME[ow] + (pre === 'i' ? '入库' : '出库') + '单 ' + (want ? '能看' : '看不到') + (r && r.ok ? '' : '　' + (r && r.msg)));
  }
  // 两家库管：只见本家
  for (const [who, own] of [['o-kj', J], ['o-kh', H]]) {
    const nm = NAME[own] + '库管';
    const r = await call(api, who, ev);
    const l = leak(r && r.data, own);
    ok(r && r.ok === true && hasOwn(r.data, own) && !l.length, nm + ' 台账只见本家' + (l.length ? '　漏→' + l.join('、') : ''));
    for (const pre of ['i', 'o']) for (const ow of FAM) {
      const d = await call(api, who, { action: 'qOrderDoc', id: pre + TOK[ow] });
      const kind = (pre === 'i' ? '入库' : '出库') + '单';
      if (ow === own) ok(d && d.ok === true, nm + ' 凭单号看本家' + kind + ' 能看');
      else ok(d && d.ok === false && !leak(d, own).length, nm + ' 凭单号看' + NAME[ow] + kind + ' 拒' + (d && d.ok ? '　放行了' : ''));
    }
  }
  finish('d5623 问452 漏洞6 库管用的一个');
})();
