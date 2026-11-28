// d3022 · 问088-L039 审批风险宁多报不漏：AI 合成的一句漏了程序算出的某条命中，就改用命中原句的并集。
// 反证 D3022_MUT=1：撤掉 index.js 里的覆盖检查，漏报那项必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
const { ai: _ai, llm, S, seed } = require('./d2050_common');
const MUT = process.env.D3022_MUT || '';
let ai = _ai;
if (MUT) { const { load } = require('./load'); ai = load('cloudfunctions/ai/index.js', { replace: [{ from: "aiText: false, day: today()", to: "aiText: true, day: today()" }] }); }   // 问1196 H14：反证＝程序句冒充模型句
const SC = require('../cloudfunctions/ai/selfcheck.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
(async () => {
  seed();
  const F = require('./g56_fixture');
  S.orders = F.orders(); S.plans = F.plans(); S.prices = F.prices();
  const plan = S.plans.find(p => p.status === 'pending') || S.plans[0];
  const envR = { os: S.orders, stock: {}, fundLimit: 1000, fundUsed: 5000000 };
  const rk = async texts => { llm._setModel(async () => ({ text: texts.shift() || '', usage: { total_tokens: 1 } })); return ai._t.riskFor(plan, envR, { calls: [] }); };
  const probe = await rk(['x']);
  const ht = probe.hits.map(h => h.text);
  ok(ht.length >= 2, '造出至少两条命中（实际 ' + ht.length + ' 条）');
  const union = ht.join('；').slice(0, 200);
  // 问1196 H14：审批风险不再用模型句，恒为命中原句并集（宁多报不漏由程序保证）；coversHits 函数本身仍保留判分
  const only1 = await rk([ht[0]]);
  ok(only1.aiText === false && only1.text === union, 'AI 只写了第一条、漏了其余：用命中原句并集（aiText=false）');
  const all = await rk([ht.join('，').slice(0, 190)]);
  ok(all.aiText === false && all.text === union, '模型覆盖了每条命中：也不采用模型稿，仍是命中原句并集');
  ok(SC.coversHits('库存不够，额度超了', ['库存不够']) && !SC.coversHits('库存不够', ['库存不够', '额度已超限']) && SC.coversHits('任何', []), 'coversHits：全覆盖真、漏一条假、空命中真');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
