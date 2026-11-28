// -*- coding: utf-8 -*-
// d6024 · 问628 选工具词：记不清单号的各种说法（哪张／那张／最近／最早／我提的／尾号／后几位／记不清）展开 findDoc；
//   带完整单号的问句仍走 getDocStatus、不被 findDoc 抢；不相干问句（库存、价格、毛利、欠款）不展开 findDoc；客户、库管、闻喜库岗位没有该工具。
// 撤修反证：m1 撤 findDoc 词表 → 正向有红；m2 把词表放宽成「单」字 → 反向有红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./load'), Q = require('./q628_fixture'), { ok } = Q;
const SEL_F = 'cloudfunctions/ai/toolsel.js';
const POS = ['上周给甲家发的那张单是哪张', '我最近提的那张计划到哪了', '最早的一张出库单是哪个', '尾号 031 的单到哪一步', '单号后三位是 012 的那张', '我提的甲家那笔单号多少', '单号忘了，就记得是乙家 12 吨', '记不清单号，帮我找一下甲家 30 吨的单', '找一下甲家上个月那张单', '哪张单是 30 吨的 Φ18', '最近一笔出库是哪张单', '那张单批了没有', '我提的最近一个计划'];
const NEG = ['今天库存还有多少', '本月毛利多少', '甲家客户现在欠多少款', '今天的挂牌价', 'Φ18 还能撑几天', '昨天提了多少吨'];
const FULL = ['SJTH-202609-031 到哪一步', '查一下 SJTH-202609-011 这张单'];
function suite(mods) {
  const SEL = L.load(SEL_F, mods && mods[SEL_F]);
  const asst = require('path').join(L.ROOT, 'cloudfunctions/ai/assistant.js');
  const A = require.cache[asst] ? require.cache[asst].exports : require(asst);
  POS.forEach(q => ok(SEL.KW.findDoc.test(q), '词表命中：「' + q + '」'));
  NEG.forEach(q => ok(!SEL.KW.findDoc.test(q), '词表不乱开：「' + q + '」'));
  FULL.forEach(q => ok(SEL.KW.getDocStatus.test(q), '完整单号仍命中 getDocStatus：「' + q + '」'));
  ['sales', 'boss', 'admin'].forEach(r => { const tl = A.toolsFor(r); POS.slice(0, 5).forEach(q => ok(SEL.create(r, tl, q, []).vis.has('findDoc'), r + ' 展开 findDoc：「' + q + '」')); NEG.slice(0, 3).forEach(q => ok(!SEL.create(r, tl, q, []).vis.has('findDoc'), r + ' 不展开：「' + q + '」')); });
  ['guest', 'keeper', 'wenxi', 'purchase'].forEach(r => ok(!A.toolsFor(r).some(t => t.name === 'findDoc'), r + ' 没有 findDoc 工具'));
}
Q.seed();
suite();
(async () => {
  console.log('\n══ 撤修反证 ══');
  await Q.proof('m1 撤 findDoc 词表', () => suite({ [SEL_F]: { replace: [{ from: "尾号|[后末]", to: "ZZ尾ZZ|ZZ" }, { from: "|我提的|", to: "|ZZ提ZZ|" }] } }));
  await Q.proof('m2 词表放宽成「单」', () => suite({ [SEL_F]: { replace: [{ from: "  findDoc: R('哪[一两]?张单|", to: "  findDoc: R('库存|毛利|欠|挂牌|撑|提了|哪[一两]?张单|" }] } }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6024 有 ' + bad + ' 处不对' : '\n✅ d6024 全过');
  process.exit(bad ? 1 : 0);
})();
