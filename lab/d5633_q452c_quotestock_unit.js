'use strict';
// -*- coding: utf-8 -*-
// d5633 · 问452 补漏三（Fable 复查必修）→ 问753 改严：报价清单 qQuoteStock 各家只算各家的账（规格、在库吨数、指导价）
//   用户 11-02 原话：「集采，山晋，本部自营，必须有各自的库存各自的账，以人员为基础进行数据隔离」
//   问753（问524／526／449 本部同集采）：原「集采、本部业务经理一律拒」作废——两家业务经理都有清单，但只含本家寄存账的规格，不含自营和另一家的规格；
//   判据：自营业务经理照旧只拿自营账（防拦多、防串）；集采、本部业务经理各拿各家账（不含自营和另一家的规格）；
//         运维放行（问959／问353）、只回 spec／tons／guide 三样；其余岗位（物采、库管、领导，含集采、本部）维持原状拒（只给业务经理的老口径不变）
//   反证（必须变红）：D5633_MUT=0 集采、本部业务经理改读自营账
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5633_q452c_quotestock_unit.js
const F = require('./q452_fixture');
const { L, S, NAME, WHO, reset, ok, finish, call } = F;
const MUTS = [
  ['M0 qQuoteStock 集采、本部读自营账', "SA.stockBySpec(db, undefined, qsOwner || undefined)", "SA.stockBySpec(db)"]
];
const MI = process.env.D5633_MUT ? Number(process.env.D5633_MUT) : -1;
const api = L.load('cloudfunctions/api/index.js', { replace: MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [] });
const ROLE_CN = { sales: '业务经理', purchase: '物采', keeper: '库管', boss: '领导', admin: '运维' };
(async () => {
  console.log('\n【d5633】问452 补漏三 qQuoteStock 只给自营业务经理' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  for (const u of S.users) {
    const who = u._openid, own = WHO[who];
    const r = await call(api, who, { action: 'qQuoteStock' });
    const nm = u.role === 'admin' ? '运维' : NAME[own] + ROLE_CN[u.role];
    if (u.role === 'sales' && own === '') {
      const sp = ((r && r.data && r.data.rows) || []).map(x => x.spec);
      ok(r && r.ok === true && sp.length > 0 && sp.indexOf(F.SPEC['']) >= 0 && sp.indexOf(F.SPEC[F.J]) < 0 && sp.indexOf(F.SPEC[F.H]) < 0, nm + ' 照旧拿到自营报价清单、不含集采与本部的规格（防拦多、防串）　' + sp.join(','));
    } else if (u.role === 'sales') {
      const sp = ((r && r.data && r.data.rows) || []).map(x => x.spec);
      ok(r && r.ok === true && sp.indexOf(F.SPEC[own]) >= 0 && sp.length === 1, nm + ' 拿到本家报价清单、只含本家寄存账规格　' + sp.join(','));
    } else if (u.role === 'admin') {
      // 问959（审核裁，问353 运维全部功能）：运维放行；只回 spec／tons／guide 三样，不含成本利润（只加严：逐行逐键核）
      const rows = (r && r.data && r.data.rows) || [], keys = [];
      rows.forEach(x => Object.keys(x).forEach(k => { if (keys.indexOf(k) < 0) keys.push(k); }));
      console.log('  [运维 rows ' + rows.length + ' 行；键＝' + keys.join(',') + '；规格＝' + rows.map(x => x.spec).join(',') + ']');
      ok(r && r.ok === true && rows.length > 0 && keys.every(k => ['spec', 'tons', 'guide'].indexOf(k) >= 0) && !/cost|profit|price|成本|利润|进价/i.test(JSON.stringify(r.data)), nm + ' 放行、只回 spec／tons／guide 三样、不含成本利润');
    } else {
      ok(r && r.ok === false && !(r.data && r.data.rows), nm + ' 维持原状拒　' + (r && r.msg));
    }
  }
  finish('d5633 问452 补漏三 qQuoteStock 各家只算各家账');
})();
