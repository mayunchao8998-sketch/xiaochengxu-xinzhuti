// -*- coding: utf-8 -*-
// d5992 · 问677-集采④① · 程序闸：集采业务员／物采／库管问额度 → 拒绝（不靠模型自觉）
//   闸在 assistant.js credit 意图：fundgate.fundSeeOk（运维，或非寄存账单位的领导）；拒答不带任何额度、已用、可用数
//   越单位反证：config 里放了额度 480 万、自营已用单，集采各岗位的回答里不能有这些数
//   反证：把 fundSeeOk 改成恒真（模拟撤掉这道闸），本演练必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5992_q677_jc_credit_gate.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', TOP = '公司领导', TODAY = '2026-10-30';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-10-02', spread: 103, items: [{ diameter: 25, category: '螺纹钢', mill: 3500 }] }];
  S.plans = [];
  S.orders = [{ _id: 'z-in', code: 'ZY-IN', mode: 'in', date: '2026-10-02', orgUnit: TOP, items: [{ spec: 'Φ25×9000', weight: 777, settled: true, costPrice: 3397, costAmount: 777 * 3397 }] }];
  S.config = [{ _id: 'cfg', fundLimit: 4800000 }];
}
const me = (role, u, e) => Object.assign({ _openid: 'o-' + role + u, role, status: 'active', orgUnit: u, name: 't' }, e || {});
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const dump = o => JSON.stringify([o.text, o.table, o.data, o.cash]);
(async () => {
  seed();
  for (const [n, role] of [['业务员', 'sales'], ['物采', 'purchase'], ['库管', 'keeper']]) {
    for (const a of [{}, { amountWan: 50 }]) {
      const w = me(role, JC, { _openid: 'o-' + role });
      const r = await asst.answer(w, 'credit', a, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message }));
      if (role === 'sales') {   // 问737：业务经理所有金额放开——集采业务经理照集采本账答实话：账里没有记录就说「没有」，不拒答、不带自营数
        ok(!r.refused && !/无权限|看不了/.test(r.text || '') && /集采预付额度 0\.000 万元/.test(r.text || ''), '集采业务员（问737／问1297）问额度 ' + JSON.stringify(a) + '：不拒答，本账没记录就照实报集采预付额度 0（问1305-149：现按数格报 0.000 而非「没有」）（实得「' + String(r.text).slice(0, 36) + '」）');
        ok(!/480|4,?800,?000|777|3,?397/.test(dump(r)) && (!r.cash || (r.cash.limit === 0 && r.cash.used === 0 && /预付额度/.test(r.cash.src || ''))), '集采业务员问额度：回答里没有自营额度 480、自营已用、自营库存数');
        continue;
      }
      ok(r.refused === true && /看不了|无权限/.test(r.text || ''), '集采' + n + ' 问额度 ' + JSON.stringify(a) + '：程序拒绝（实得「' + String(r.text).slice(0, 30) + '」）');
      ok(!/480|4,?800,?000|万元/.test(dump(r)) && !(r.table && r.table.length) && !r.cash, '集采' + n + ' 问额度：拒答里没有额度、已用、可用数，没有表和数格');
    }
  }
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
  if (!isRevert) {
    const p = BASE.patchProof([{ file: 'cloudfunctions/ai/fundgate.js', from: "if (!me) return false;", to: "return true; if (!me) return false;" }], __filename);
    console.log((p.red ? '  ✅ ' : '  ❌ ') + '撤修反证：fundSeeOk 恒真（撤掉额度闸）后本演练变红（' + p.fails + ' 条断言红）');
    if (!p.red) bad++;
  }
  console.log(bad ? '❌ 总失败 ' + bad : '✅ 全部通过（含撤修反证）');
  process.exit(bad ? 1 : 0);
})();
