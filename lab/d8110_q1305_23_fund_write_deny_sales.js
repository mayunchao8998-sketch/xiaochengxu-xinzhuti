'use strict';
// -*- coding: utf-8 -*-
// d8110 · 问1305-23 额度写口（setFundLimit／addFundBatch／delFundBatch）业务经理等非领导非运维一律拒
//   背景：fundEditOk 写成恒真，d7999zz、d6077 仍绿（它们只验"看"）。本演练验"改"：拒绝文案必须是「只有公司领导或运维可以…」，
//   且不落任何额度／批次变化；领导、运维不被这句拒（反向，防写死全拒）。
//   反证：M0 fundEditOk 恒真；M1 fundEditOk 只挡 guest；M2 fundEditOk 对业务经理放行。撤即红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8110_q1305_23_fund_write_deny_sales.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { ok, as, seed } = C;
const L = require('./load');
const FROM = 'function fundEditOk(me) { return fundSeeOk(me); }';
const MUTS = [
  ['M0 fundEditOk 恒真', 'function fundEditOk(me) { return true; }'],
  ['M1 fundEditOk 只挡客户', "function fundEditOk(me) { return !!me && me.role !== 'guest'; }"],
  ['M2 fundEditOk 对业务经理放行', "function fundEditOk(me) { return fundSeeOk(me) || (!!me && me.role === 'sales'); }"],
];
const MI = process.env.D8110_MUT === undefined || process.env.D8110_MUT === '' ? -1 : Number(process.env.D8110_MUT);
const rep = MI >= 0 ? [{ from: FROM, to: MUTS[MI][1] }] : [];
const api = L.load('cloudfunctions/api/index.js', { replace: rep });
const DENY = /只有公司领导或运维可以(修改|调整)预付额度/;
const EARLY = ['FAKE_guest', 'FAKE_wenxi'];   // 这两类在更前一道闸就被拒（客户／闻喜库账号），文案不同，只要求拒
const CALLS = [
  ['setFundLimit', { action: 'setFundLimit', fundLimit: 123456 }],
  ['addFundBatch', { action: 'addFundBatch', amount: 1000, date: '2026-11-01' }],
  ['delFundBatch', { action: 'delFundBatch', id: 'FAKE_no_such_batch' }],
];
(async () => {
  console.log('\n【d8110】问1305-23 额度写口拒业务经理等' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  seed();
  const snap = () => JSON.stringify([C.S.fund_batches || [], C.S.settings || [], C.S.users.map(u => u.fundLimit)]);
  for (const who of ['FAKE_sales', 'FAKE_keeper', 'FAKE_purchase', 'FAKE_guest', 'FAKE_wenxi']) {
    for (const [nm, arg] of CALLS) {
      const s0 = snap();
      as(who); const r = await api.main(Object.assign({}, arg));
      ok(r && r.ok === false && (EARLY.includes(who) || DENY.test(String(r.msg || ''))), who + ' 调 ' + nm + '：被「只有公司领导或运维」拒（实际 ' + (r && (r.ok ? '放行' : r.msg)) + '）');
      ok(snap() === s0, who + ' 调 ' + nm + '：数据没变');
    }
  }
  for (const who of ['FAKE_boss', 'FAKE_admin']) for (const [nm, arg] of CALLS) {
    as(who); const r = await api.main(Object.assign({}, arg));
    ok(!(r && r.ok === false && DENY.test(String(r.msg || ''))), who + ' 调 ' + nm + '：不被岗位闸拒（反向，实际 ' + (r && (r.ok ? '放行' : r.msg)) + '）');
  }
  C.finish ? C.finish('d8110') : (() => {})();
})().catch(e => { console.error(e); process.exit(2); });
