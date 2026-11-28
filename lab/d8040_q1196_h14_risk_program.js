// d8040 · 问1196-01 H14：审批风险提醒不再调混元，程序命中句按风险优先级拼。
// 反证：D8040_MUT=model 把混元调用加回（riskFor 里调一次 askChecked）必红；D8040_MUT=order 把优先级排序改成原序必红。末行「共 N 项，通过 M，失败 K」。
const { ai: _ai, llm, S, seed } = require('./d2050_common');
const MUT = process.env.D8040_MUT || '';
let ai = _ai;
if (MUT) {
  const { load } = require('./load');
  const rep = MUT === 'model' ? { from: "  if (ctx) ctx.noModel = true;", to: "  await askChecked(ctx, { system: 'x', user: 'y' });" } : { from: "const hits = core.riskOrder(hits0);", to: "const hits = hits0;" };
  ai = load('cloudfunctions/ai/index.js', { replace: [rep] });
}
const core = require('../cloudfunctions/ai/core.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
(async () => {
  seed();
  const F = require('./g56_fixture');
  S.orders = F.orders(); S.plans = F.plans(); S.prices = F.prices();
  const plan = S.plans.find(p => p.status === 'pending') || S.plans[0];
  let calls = 0;
  llm._setModel(async () => { calls++; return { text: '混元写的一句', usage: { total_tokens: 1 } }; });
  const envR = { os: S.orders, stock: {}, fundLimit: 1000, fundUsed: 5000000 };
  const ctx = { calls: [] };
  const rec = await ai._t.riskFor(plan, envR, ctx);
  const ht = rec.hits.map(h => h.text);
  ok(ht.length >= 2, '1 造出至少两条命中（实际 ' + ht.length + ' 条）');
  ok(calls === 0 && ctx.calls.length === 0, '2 没有调用模型（调用 ' + calls + ' 次）');
  ok(rec.aiText === false && rec.text === ht.join('；').slice(0, 200), '3 提醒文字就是命中原句按序拼，aiText=false');
  ok(!/混元写的一句/.test(rec.text) && ctx.noModel === true, '4 没有模型句，占位按 noModel 退还');
  const rank = { below_even: 0, short_stock: 1, fund_high: 2, unpaid: 3, uninvoiced: 4, fund_down: 5 };
  const ord = core.riskOrder([{ rule: 'fund_high', text: 'c' }, { rule: 'unpaid', text: 'd' }, { rule: 'below_even', text: 'a' }, { rule: 'short_stock', text: 'b' }, { rule: 'unpaid', text: 'e' }]);
  ok(ord.map(h => h.text).join('') === 'abcde', '5 按风险优先级排：亏本价＞缺货＞额度＞欠款，同级保原序');
  ok(rec.hits.every((h, i, a) => !i || rank[a[i - 1].rule] <= rank[h.rule]), '6 存下的命中也是优先级序');
  const only = core.riskOrder([]);
  ok(Array.isArray(only) && !only.length, '7 没有命中返回空');
  const saved = (S.aichecks || []).find(x => x._id === 'risk_' + plan._id);
  ok(saved && saved.type === 'risk' && saved.hits && saved.text === rec.text && saved.aiText === false, '8 存库字段 type／hits／text／aiText 照旧');
  // 额度命中只给领导：riskView 去掉后用剩下命中拼（口径不变）
  // 第一行缺货、第二行低于保本价：自然序是缺货在前，优先级要把「低于保本价」提到最前
  const K1 = require('../cloudfunctions/ai/price.js').specKey;
  const plan2 = Object.assign({}, plan, { _id: 'p-ord', rows: [{ spec: 'Φ20×9000', weight: 999, quotePrice: 3000 }, { spec: 'Φ16×9000', weight: 1, quotePrice: 100 }] });
  const envO = { os: [], stock: { [K1('Φ16×9000')]: { bal: 50, fifoEven: 3500 } }, fundLimit: 1000, fundUsed: 100 };
  const r2 = await ai._t.riskFor(plan2, envO, { calls: [] });
  ok(r2.hits.length >= 2 && r2.hits[0].rule === 'below_even' && /^Φ16×9000 报价/.test(r2.text), '9 自然序缺货在前时，低于保本价被提到最前（' + r2.hits.map(h => h.rule).join('>') + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
