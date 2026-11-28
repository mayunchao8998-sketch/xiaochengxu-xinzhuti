// -*- coding: utf-8 -*-
// d6025 · 问632 给了完整单号但整号对不上：不再是死路，给最接近的 2～3 张（客户＋规格＋吨数＋日期）；
//   只在调用人有权看的单里找（别人的单、别家账的单不进候选）；没有相近的就保持原句；整号对得上的行为不变。
// 撤修反证：m1 撤掉最接近（回到死路原句）；m2 候选不做隔离（用全量单据）→ 对应断言变红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q628_fixture'), { ok } = Q;
const A = 'cloudfunctions/ai/assistant.js';
async function suite(mods) {
  Q.seed();
  const run = Q.runner(mods), sb = Q.meOf('sb');
  let r = await run(sb, { docNo: 'CK-202610-022' }, 'docStatus');
  const cs = (r.table || []).map(x => x.单号);
  ok(r.docKind === 'closest' && /^没查到单号 CK-202610-022/.test(r.text) && cs.length >= 2 && cs.length <= 3 && cs.indexOf('CK-202610-021') >= 0, '敲错一位：不死路，给最接近的（' + cs.join('、') + '）');
  ok(r.table.every(x => x.客户 && x.规格 && x.吨 && x.日期), '候选带客户、规格、吨数、日期');
  ok(!cs.some(c => ['CK-202610-031', 'CK-202610-041', 'CK-202610-051'].indexOf(c) >= 0), '别人的单、别家账的单不进候选');
  r = await run(sb, { docNo: 'ZZ-999999' }, 'docStatus');
  ok(r.text === '没查到单号 ZZ-999999（只能查你有权看的单）。' && !(r.table || []).length, '一张相近的都没有：原句不变');
  r = await run(sb, { docNo: 'CK-202610-012' }, 'docStatus');
  ok(r.table.length === 1 && r.table[0].单号 === 'CK-202610-012' && !r.docKind, '整号对得上：行为不变');
  r = await run(sb, { docNo: 'CK-202610-031' }, 'docStatus');
  ok(!(r.table || []).some(x => x.单号 === 'CK-202610-031') && /没查到单号 CK-202610-031/.test(r.text), '别人名下的整号：仍然查不到');
}
(async () => {
  await suite();
  console.log('\n══ 撤修反证 ══');
  await Q.proof('m1 撤掉最接近（回死路）', () => suite({ [A]: { replace: [{ from: "return cb.table.length ? cb :", to: "return false ? cb :" }] } }));
  await Q.proof('m2 候选不做隔离', () => suite({ [A]: { replace: [{ from: "FD.closestByCode(dn, await docsForFind(me, os, pls))", to: "FD.closestByCode(dn, await docsForFind({ role: 'admin', _openid: 'x' }, await env.orders(), await env.plans()))" }] } }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6025 有 ' + bad + ' 处不对' : '\n✅ d6025 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6025 异常'); process.exit(1); });
