// -*- coding: utf-8 -*-
// d6026 · 问635 三种情形在工具统一输出格式里定死（不靠守则）：
//   对上一张 → 开头一句说清认的是哪张再答状态；对上多张 → 「是哪张？」＋候选表；一张都没有 → 照实说没完全对上、给最接近（标差异）；
//   文字里出现的单号必须全在表里（不编单）；工具描述写明三种情形。
// 撤修反证：m1 去掉「认的是」开头；m2 去掉「是哪张？」；m3 一张都没有时不照实说 → 对应断言变红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q628_fixture'), { ok } = Q;
const FDF = 'cloudfunctions/ai/finddoc.js';
const codeRe = /[A-Z]{2,}-[A-Za-z0-9-]{3,}/g;
async function suite(mods) {
  Q.seed();
  const L = require('./load');
  const run = Q.runner(mods), FD = L.load(FDF, mods && mods[FDF]), sb = Q.meOf('sb');
  const out = async args => { const r = await run(sb, args, 'findDoc'); return r; };
  // 取同一份数据，经 finddoc 纯函数（可被撤修）再出一遍
  const via = async args => {
    const r = await out(args), docs = r.table.map(x => ({ code: x.单号, kind: x.类型, party: x.客户, date: x.日期, specs: [{ k: x.规格, n: x.规格 }], weight: Number(x.吨), status: x.状态, mine: true }));
    return { r, docs };
  };
  let { r } = await via({ party: '乙家' });
  let docs = [{ code: 'CK-1', kind: '出库单', party: '乙家物资有限公司', date: '2026-10-25', specs: [{ k: 'Φ25×9000', n: 'Φ25×9000' }], weight: 12.5, status: '已出库', mine: true }];
  let o = FD.find({ party: '乙家' }, docs);
  ok(/^认的是 CK-1（乙家物资有限公司，Φ25×9000，12.500 吨，2026-10-25）：已出库。$/.test(o.text) && o.table.length === 1, '一张：开头说清认的是哪张，再答状态');
  r = await out({ party: '甲家', weight: 30 });
  ok(r.docKind === 'many' && /，是哪张？$/.test(r.text) && r.table.length >= 2, '多张：问「是哪张？」并列候选');
  r = await out({ party: '甲家', weight: 12.5 });
  ok(r.docKind === 'closest' && /^没有完全对上/.test(r.text) && r.table.every(x => x.差异), '对不上：照实说，给最接近并标差异');
  for (const a of [{ party: '甲家' }, { party: '甲家', weight: 30 }, { party: '子虚乌有' }, { party: '乙家', tail: '999' }]) {
    const x = await out(a), inTable = (x.table || []).map(t => t.单号);
    ok((x.text.match(codeRe) || []).every(c => inTable.indexOf(c) >= 0), '文字里的单号都在表里，不编单：' + JSON.stringify(a));
  }
  r = await out({ party: '子虚乌有' });
  ok(r.docKind === 'none' && /没找到相近的单/.test(r.text) && /客户、日期、规格、吨数或单号尾号/.test(r.text) && !(r.table || []).length, '一张都没有：照实说，并说明能用什么找');
  const asst = require('path').join(L.ROOT, 'cloudfunctions/ai/assistant.js'), A = require.cache[asst].exports;
  const d = (A.toolsFor('sales').find(t => t.name === 'findDoc') || {}).description || '';
  // 问953-t7（09287a5b3）工具说明瘦身：描述改成「一张给状态，多张列候选，没有如实说，不编单」，「给最接近并标差异」只在输出侧（上面 docKind==='closest' 断言）把关。
  // 描述四个要点现必须全在（比原「一张|直接」二选一更严）
  ok(/一张/.test(d) && /多张/.test(d) && /候选/.test(d) && /没有.*如实/.test(d) && /不编/.test(d), '工具描述写明一张／多张／没有三种情形（一张、多张列候选、没有如实说、不编单）：' + d.slice(0, 80));
  // 选工具词表（toolsel）里 findDoc 的选用说明和路由规则仍在
  const tsel = require('fs').readFileSync(require('path').join(L.ROOT, 'cloudfunctions/ai/toolsel.js'), 'utf8');
  ok(/findDoc: '记不清单号：按客户日期规格吨数尾号找单'/.test(tsel) && /findDoc: R\('/.test(tsel), '选工具词表里 findDoc 的选用说明和路由规则仍在');
}
(async () => {
  await suite();
  console.log('\n══ 撤修反证 ══');
  await Q.proof('m1 去掉「认的是」开头', () => suite({ [FDF]: { replace: [{ from: "text: '认的是 '", to: "text: '查到 '" }] } }));
  await Q.proof('m2 去掉「是哪张？」', () => suite({ [FDF]: { replace: [{ from: "张，是哪张？'", to: "张。'" }] } }));
  await Q.proof('m3 一张都没有不照实说', () => suite({ [FDF]: { replace: [{ from: "没有完全对上「", to: "对上「" }] } }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6026 有 ' + bad + ' 处不对' : '\n✅ d6026 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6026 异常'); process.exit(1); });
