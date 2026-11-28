// -*- coding: utf-8 -*-
// d7240 · 问1004-13 余下／-53：本部货值 worth 不发给库管（寄存货汇总 qOwnerStock、寄存余额 qUnitStockBal）；运维、公司领导照给（正对照，防断言空转）
'use strict';
const K = require('./d7190_q1014_common');
const { HQ, KEEPERS, BOSS, ok, FAM } = K;
const { call } = K.load();
const hasWorth = r => /"worth"\s*:/.test(JSON.stringify((r && r.data) || null));
(async () => {
  console.log('\n【d7240】库管不带货值');
  K.seedBase();
  const pos = [['FAKE_admin', '运维'], [BOSS[HQ], '本部领导']];
  let anyPos = false;
  for (const [w, n] of pos) {
    const a = await call(w, { action: 'qOwnerStock' }), b = await call(w, { action: 'qOwnerStock', owner: HQ });
    if (hasWorth(a) || hasWorth(b)) anyPos = true;
  }
  ok(anyPos, '正对照：运维或本部领导能拿到本部 worth（断言不空转）');
  for (const k of KEEPERS) {
    const a = await call(k[0], { action: 'qOwnerStock' }), b = await call(k[0], { action: 'qOwnerStock', owner: HQ });
    const c = await call(k[0], { action: 'qUnitStockBal' }), d = await call(k[0], { action: 'qUnitStockBal', unit: HQ });
    ok(!hasWorth(a) && !hasWorth(b), k[1] + '：qOwnerStock 不带 worth');
    ok(!hasWorth(c) && !hasWorth(d), k[1] + '：qUnitStockBal 不带 worth');
  }
  K.finish ? K.finish('d7240') : process.exit(0);
})();
