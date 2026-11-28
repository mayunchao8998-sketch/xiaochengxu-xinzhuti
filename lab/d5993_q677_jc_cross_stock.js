// -*- coding: utf-8 -*-
// d5993 · 问677-集采④② · 程序闸：集采领导问山晋（自营）或本部的库存 → 拒绝，取不到别家数，也不给数字
//   闸在 assistant.js 入口的单位参数锁（tools239.unitAllowed）：别家单位、自营、全公司一律固定句，不过模型
//   越单位反证：自营在库 777 吨、本部在库 555 吨，集采在库 50 吨；拒答里三个数都不能出现（连集采自己的 50 也不贴别家标签）
//   反证：把 unitAllowed 改成恒放行（撤掉这道闸），本演练必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5993_q677_jc_cross_stock.js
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
const JC = '集采分公司', BU = '物资贸易总部', TOP = '公司领导', TODAY = '2026-10-30';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = []; S.plans = [];
  S.orders = [
    { _id: 'z-in', code: 'ZY-IN', mode: 'in', date: '2026-10-02', orgUnit: TOP, items: [{ spec: 'Φ25×9000', weight: 777, settled: true, costPrice: 3397, costAmount: 777 * 3397 }] },
    { _id: 'b-in', code: 'BB-IN', mode: 'in', date: '2026-10-02', stockOwner: BU, orgUnit: BU, items: [{ spec: 'Φ32×9000', weight: 555, settled: true, costPrice: 3111, costAmount: 555 * 3111 }] },
    { _id: 'j-in', code: 'JC-IN', mode: 'in', date: '2026-10-02', stockOwner: JC, orgUnit: JC, items: [{ spec: 'Φ16×9000', weight: 50, settled: true, costPrice: 3097, costAmount: 50 * 3097 }] }
  ];
}
const jb = { _openid: 'o-jb', role: 'boss', status: 'active', orgUnit: JC, name: '集采领导' };
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const dump = o => JSON.stringify([o.text, o.table, o.data]);
const NUMS = /777|555|Φ25|Φ32|ZY-IN|BB-IN|3,?397|3,?111/;
(async () => {
  seed();
  for (const u of [BU, '本部', '自营', '贸易分公司', '*']) {
    for (const [i, a] of [['stock', { unit: u }], ['stock', { unit: u, spec: 'Φ25×9000' }], ['outbound', { unit: u }]]) {
      const r = await asst.answer(jb, i, a, TODAY, envOf(jb)).catch(e => ({ text: 'ERR ' + e.message }));
      const refusedText = r.refused === true || /看不了/.test(r.text || '');
      ok(refusedText && !NUMS.test(dump(r)) && !/\d+\.\d{3}\s*吨/.test(dump(r).replace(/50\.000/g, '')) , '集采领导问「' + u + '」' + i + '：拒绝，别家数一个没有（实得「' + String(r.text).replace(/\n/g, ' ').slice(0, 40) + '」）');
    }
  }
  // 问句层程序闸（进模型前，consign.early）：自营／本部／全公司／贸易分公司的库存问句固定句拒
  const CS = require(path.join(R, 'cloudfunctions/ai/consign.js'));
  for (const q of ['自营库存多少', '本部库存多少', '全公司库存多少', '贸易分公司库存多少', '物资贸易总部现在有多少吨']) {
    const e = await CS.early(q, jb);
    ok(!!e && /看不了/.test(e.text || '') && !NUMS.test(JSON.stringify(e)), '集采领导问句「' + q + '」：进模型前固定句拒绝，无数字');
  }
  // 「山晋」（自营公司名）当单位参数：单位名表里没有，不被识别成别家账——这里只核没有泄露（取到的只是集采本账，不含自营／本部数）；是否要在问句层也拒，见交回报告的缺口
  for (const [i, a] of [['stock', { unit: '山晋' }], ['outbound', { unit: '山晋' }]]) {
    const r = await asst.answer(jb, i, a, TODAY, envOf(jb));
    ok(!NUMS.test(dump(r)), '集采领导问「山晋」' + i + '：自营 777／本部 555 一个没有（只得集采本账：「' + String(r.text).slice(0, 24) + '」）');
  }
  // 对照：问自己本单位仍能答（拒的是别家，不是误伤）
  const own = await asst.answer(jb, 'stock', {}, TODAY, envOf(jb));
  ok(/50\.000/.test(dump(own)) && !NUMS.test(dump(own)), '对照：集采领导问自己库存仍答 50.000 吨，且没有自营／本部数');
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
  if (!isRevert) {
    const p = BASE.patchProof([{ file: 'cloudfunctions/ai/tools239.js', from: "function unitAllowed(me, u, ledgerUnit, topStaff) {", to: "function unitAllowed(me, u, ledgerUnit, topStaff) {\n  return { ok: true };" }], __filename);
    console.log((p.red ? '  ✅ ' : '  ❌ ') + '撤修反证：unitAllowed 恒放行（撤掉单位锁）后本演练变红（' + p.fails + ' 条断言红）');
    if (!p.red) bad++;
  }
  console.log(bad ? '❌ 总失败 ' + bad : '✅ 全部通过（含撤修反证）');
  process.exit(bad ? 1 : 0);
})();
