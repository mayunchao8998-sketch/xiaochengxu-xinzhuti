// -*- coding: utf-8 -*-
// d6029 · 问628 回归：新增找单没动原有查单——完整单号照旧一步到位，不带单号照旧是我的待办，别人的整号照旧查不到，预路由仍把整号直送 docStatus。
// 撤修反证：m1 把整号对得上的分支也走模糊 → 变红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q628_fixture'), { ok } = Q;
const A = 'cloudfunctions/ai/assistant.js';
async function suite(mods) {
  Q.seed();
  const run = Q.runner(mods), sb = Q.meOf('sb');
  let r = await run(sb, { docNo: 'CK-202610-021' }, 'docStatus');
  ok(r.table.length === 1 && r.table[0].单号 === 'CK-202610-021' && !r.docKind && !/认的是|是哪张/.test(r.text), '完整单号：照旧只答那一张');
  r = await run(sb, {}, 'docStatus');
  ok(!r.docKind && /待/.test(JSON.stringify(r)), '不带单号：照旧是我的待办');
  r = await run(sb, { docNo: 'ck-202610-021' }, 'docStatus');
  ok(r.table.length === 1 && r.table[0].单号 === 'CK-202610-021', '小写整号：照旧认得');
  r = await run(sb, { docNo: 'CK-202610-031' }, 'docStatus');
  ok(!(r.table || []).some(x => x.单号 === 'CK-202610-031'), '别人名下的整号：照旧查不到');
}
(async () => {
  await suite();
  console.log('\n══ 撤修反证 ══');
  await Q.proof('m1 查不到时把别人的单也放进候选', () => suite({ [A]: { replace: [{ from: "FD.closestByCode(dn, await docsForFind(me, os, pls))", to: "FD.closestByCode(dn, await docsForFind({ role: 'admin', _openid: 'x' }, await env.orders(), await env.plans()))" }] } }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6029 有 ' + bad + ' 处不对' : '\n✅ d6029 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6029 异常'); process.exit(1); });
