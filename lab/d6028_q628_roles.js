// -*- coding: utf-8 -*-
// d6028 · 问628 找单只给业务经理、业务领导、运维；库管、采购、客户、闻喜库没有该工具，硬调也拒绝；闻喜库无 AI 入口。
// 撤修反证：m1 把岗位表放开给库管 → 变红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q628_fixture'), { ok } = Q;
const A = 'cloudfunctions/ai/assistant.js';
async function suite(mods) {
  Q.seed();
  const run = Q.runner(mods), asst = require('path').join(require('./load').ROOT, A), a = require.cache[asst].exports;
  ['sales', 'boss', 'admin'].forEach(r => ok(a.toolsFor(r).some(t => t.name === 'findDoc'), r + ' 有 findDoc'));
  ['keeper', 'purchase', 'guest', 'wenxi'].forEach(r => ok(!a.toolsFor(r).some(t => t.name === 'findDoc'), r + ' 没有 findDoc'));
  for (const id of ['kb', 'pb']) {
    const r = await run(Q.meOf(id), { party: '甲家' });
    ok(!(r.table || []).length && !/CK-2026/.test(JSON.stringify(r)), id + ' 硬调 findDoc：不出单（' + String(r.text || '').slice(0, 24) + '）');
  }
  const r = await run(Q.meOf('a'), { party: '甲家' });
  ok((r.table || []).length > 0, '运维能找到单');
}
(async () => {
  await suite();
  console.log('\n══ 撤修反证 ══');
  await Q.proof('m1 岗位表放开给库管', () => suite({ [A]: { replace: [{ from: "findDoc: { roles: ['sales','boss','admin'] }", to: "findDoc: { roles: ['sales','boss','admin','keeper','purchase'] }" }] } }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6028 有 ' + bad + ' 处不对' : '\n✅ d6028 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6028 异常'); process.exit(1); });
