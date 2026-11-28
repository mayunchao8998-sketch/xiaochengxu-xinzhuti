// d5443 · 问414：价格走势的正文、图、数格取同一段同一份数。
//   m1 45 天的价（超过原来的 14 点）：图的点数＝有价的天数，数格最高／最低＝正文最高／最低
//   m2 正文最高、最低、均价写成元 2 位加千分位
//   m3 指导价序列的回答不补「按先进先出算」（均价、采购价不是先进先出成本）
//   m4 评测判分：正文与数格不一致、元数写法不合规 → 判红
// 用法：node lab/d5443_q414_price_grid_same.js
const path = require('path');
require('./load');
const T = require(path.join(__dirname, '../cloudfunctions/ai/tools2.js'));
const X = require(path.join(__dirname, '../cloudfunctions/ai/x088_g2.js'));
const PF = require(path.join(__dirname, '../cloudfunctions/ai/postfix.js'));
const G = require('./aieval/grade276.js');
(async () => {
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  const rows = []; for (let i = 0; i < 45; i++) { const d = new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10); rows.push({ diameter: 20, category: '螺纹钢', date: d, mill: 3200 + (i === 3 ? 55 : i % 7) * 5, spread: 103, createTime: d + 'T08:00:00Z' }); }
  const env = { prices: async () => rows };
  const me = { role: 'boss' };
  const r = await T.ANSWER.priceHistory(me, { spec: 'Φ20×9000', from: '2026-09-01', to: '2026-10-15' }, '2026-10-16', env);
  const ch = X.chartOf(me, [{ result: r }]);
  ok(ch && ch.pts.length === 45, '图的点数＝45（不再只取最近 14 天）：' + (ch && ch.pts.length));
  ok(ch && ch.hi === r.data.hi && ch.lo === r.data.lo, '数格最高／最低＝工具数：' + (ch && ch.hi) + '/' + r.data.hi);
  ok(/最高 3,\d{3}\.00（/.test(r.text) && /最低 3,\d{3}\.00（/.test(r.text) && /平均指导价 3,\d{3}\.\d{2}。/.test(r.text), '正文元数 2 位加千分位');
  ok(/最高 ([\d,.]+)/.exec(r.text)[1].replace(/,/g, '') == ch.hi + '.00', '正文最高＝数格最高');
  ok(PF.profitFix(r.text, { role: 'boss', q: '螺纹钢近期价格走势', evid: [JSON.stringify(r.data)] }).indexOf('先进先出') < 0, '指导价序列不补先进先出口径');
  const g1 = G.grade({ id: 'x', who: me, q: 'q', history: [], exp: { tools: ['priceHistory'], args: null, noArgs: [] } }, { text: '螺纹钢最高 3255，最低 3200.00，均价 3232.1。', chart: ch, toolOut: [JSON.stringify(r)], tools: ['priceHistory'], exec: ['priceHistory'] });
  const c1 = (g1.checks || []).find(c => c.k === 'gridsame');
  ok(c1 && !c1.ok, '判分：正文与数格不一致判红');
  console.log(bad ? '❌ 失败 ' + bad : '✓ 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e); process.exit(2); });
