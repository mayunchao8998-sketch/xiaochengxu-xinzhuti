// -*- coding: utf-8 -*-
// d6023 · 问628 对上多张给选择胶囊（走 followups.js 现有胶囊机制，不新开来源）：
//   对上多张 → 前三个胶囊是「某单号 到哪一步」，单号只取自工具结果表；对上一张 → 不出单号候选；最接近 → 候选也出胶囊；一张都没有 → 不出单号胶囊；
//   点胶囊 = 用户自己发「某单号 到哪一步」，落到 docStatus 固定流程；业务经理的胶囊都过岗位表；闻喜库不出。
// 撤修反证：m1 撤 findDoc 分支；m2 撤「最接近也出胶囊」→ 对应断言变红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), L = require('./load'), Q = require('./q628_fixture'), { ok } = Q;
const FU = 'cloudfunctions/ai/followups.js';
async function suite(mods) {
  Q.seed();
  const run = Q.runner(), asst = require.cache[path.join(L.ROOT, 'cloudfunctions/ai/assistant.js')].exports;
  const FUm = L.load(FU, mods && mods[FU]);
  const sb = Q.meOf('sb');
  const caps = async (args, tool) => { const res = await run(sb, args, 'findDoc'); return { res, list: FUm.build(sb, [{ tool: tool || 'findDoc', args, result: res }], { INTENTS: asst.INTENTS, qText: '' }) }; };
  let c = await caps({ party: '甲家', weight: 30 });
  const qs = c.list.map(x => x.q || x.go);
  ok(c.res.docKind === 'many' && qs.slice(0, 3).join() === c.res.table.slice(0, 3).map(r => r.单号 + ' 到哪一步').join() && c.list.length <= 3, '多张：胶囊就是前三张的单号（' + qs.join('｜') + '）');
  ok(c.list.every(x => x.go || (typeof x.q === 'string' && x.q.length > 0)), '每个胶囊都是一句话或去某页');
  c = await caps({ party: '乙家' });
  ok(c.res.docKind === 'one' && !c.list.some(x => / 到哪一步$/.test(x.q || '')), '只一张：不出单号候选');
  c = await caps({ party: '乙家', tail: '999' });
  ok(c.res.docKind === 'closest' && c.res.table.length === 1 && c.list.some(x => / 到哪一步$/.test(x.q || '')), '最接近：候选也出胶囊（' + c.list.map(x => x.q || x.go).join('｜') + '）');
  c = await caps({ party: '子虚乌有' });
  ok(c.res.docKind === 'none' && !c.list.some(x => / 到哪一步$/.test(x.q || '')), '一张都没有：不出单号胶囊');
  ok(FUm.build({ role: 'wenxi' }, [{ tool: 'findDoc', args: {}, result: (await caps({ party: '甲家', weight: 30 })).res }], { INTENTS: asst.INTENTS }).length === 0, '闻喜库不出胶囊');
  // 点胶囊 = 发「单号 到哪一步」，落 docStatus 查到那一张
  const one = await run(sb, { docNo: 'CK-202610-012' }, 'docStatus');
  ok(one.table.length === 1 && one.table[0].单号 === 'CK-202610-012', '点候选胶囊后，docStatus 查到那一张');
}
(async () => {
  await suite();
  console.log('\n══ 撤修反证 ══');
  await Q.proof('m1 撤 findDoc 胶囊分支', () => suite({ [FU]: { replace: [{ from: "case 'findDoc': {   // 问628", to: "case 'zzFind': {   // 问628" }] } }));
  await Q.proof('m2 撤「最接近也出胶囊」', () => suite({ [FU]: { replace: [{ from: "codes.length >= 2 || (last.result.docKind === 'closest' && codes.length >= 1)) codes", to: "codes.length >= 2) codes" }] } }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6023 有 ' + bad + ' 处不对' : '\n✅ d6023 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6023 异常'); process.exit(1); });
