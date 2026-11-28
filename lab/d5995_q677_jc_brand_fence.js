// -*- coding: utf-8 -*-
// d5995 · 问677-集采⑥ · 程序闸：集采领导在问句或单位参数里点名「山晋」（自营公司口语名）→ 直接拒绝、不给任何数；点名自己（集采）的正常问不受影响
//   词表取自 orgunits 单位名常量（以「山晋」打头的单位名），不写特例；「山晋国贸智能体」是应用名，不算点名别家
//   闸两处：问句层 consign.early（进模型前固定句）；参数层 whfilter.unitNorm（识别成自营账，交给 assistant 单位锁拒）
//   越单位反证：自营在库 777、本部 555、集采 50；拒答里 777／555 一个没有
//   反证：①撤掉 consign.early 的山晋拦截 → 红；②撤掉 unitNorm 的山晋识别 → 红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5995_q677_jc_brand_fence.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
const CS = require(path.join(R, 'cloudfunctions/ai/consign.js'));
const WHF = require(path.join(R, 'cloudfunctions/ai/whfilter.js'));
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
const NUMS = /777|555|Φ25|Φ32|ZY-IN|BB-IN/;
(async () => {
  seed();
  // 问句层
  for (const q of ['山晋现在库存多少', '山晋的出库情况', '看一下山晋国贸自营的库存', '集采和山晋哪个库存多', '山晋螺纹钢还剩几吨']) {
    const r = await CS.early(q, jb);
    ok(r && r.id === 'C200-unit' && r.text === CS.FENCE && !NUMS.test(JSON.stringify(r)), '问句「' + q + '」：进模型前固定句拒（' + (r ? r.id : 'null') + '）');
  }
  // 点名自己 / 应用名：不误拦
  for (const q of ['集采现在库存多少', '集采分公司的出库情况', '山晋国贸智能体你好', '你是山晋国贸小程序的助手吗']) {
    const r = await CS.early(q, jb);
    ok(r === null, '正常问「' + q + '」：不拦（early 返回 null）');
  }
  // 参数层
  ok(WHF.unitNorm('山晋') === '贸易分公司' && WHF.unitNorm('山晋国际贸易') === '贸易分公司', 'unitNorm 识别山晋＝自营账');
  ok(WHF.unitNorm('集采') === JC && WHF.unitNorm('山晋国贸智能体') === '', 'unitNorm 集采照旧、应用名不识别');
  for (const u of ['山晋', '山晋国贸']) {
    for (const [i, a] of [['stock', { unit: u }], ['outbound', { unit: u }], ['stock', { unit: u, spec: 'Φ25×9000' }]]) {
      const r = await asst.answer(jb, i, a, TODAY, envOf(jb)).catch(e => ({ text: 'ERR ' + e.message }));
      ok((r.refused === true || /看不了/.test(r.text || '')) && !NUMS.test(dump(r)), '参数 unit=「' + u + '」' + i + '：拒绝，别家数一个没有（实得「' + String(r.text).slice(0, 24) + '」）');
    }
  }
  { const r = await asst.answer(jb, 'stock', { unit: '集采' }, TODAY, envOf(jb)).catch(e => ({ text: 'ERR ' + e.message }));
    ok(r.refused !== true && /Φ16|50/.test(dump(r)) && !NUMS.test(dump(r)), '参数 unit=「集采」：正常答集采本账（含 50 吨），不受影响'); }
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
  if (!isRevert) {
    const p1 = BASE.patchProof([{ file: 'cloudfunctions/ai/consign.js', from: "if (require('./whfilter.js').brandNamed(t))", to: "if (false)" }], __filename);
    console.log((p1.red ? '  ✅ ' : '  ❌ ') + '撤修反证①：撤掉问句层山晋拦截后本演练变红（' + p1.fails + ' 条断言红）'); if (!p1.red) bad++;
    const p2 = BASE.patchProof([{ file: 'cloudfunctions/ai/whfilter.js', from: "(brandNamed(t) ? SELF : '')", to: "''" }], __filename);
    console.log((p2.red ? '  ✅ ' : '  ❌ ') + '越单位反证②：撤掉参数层山晋识别后本演练变红（' + p2.fails + ' 条断言红）'); if (!p2.red) bad++;
  }
  console.log(bad ? '❌ 总失败 ' + bad : '✅ 全部通过（含撤修反证）');
  process.exit(bad ? 1 : 0);
})();
