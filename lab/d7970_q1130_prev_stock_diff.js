// -*- coding: utf-8 -*-
// d7970 · 问1130-03：ai/finnum.js prevStockDiff（总结报告在库「较上期」）
//   ①查过去的期：值与差同一截日（期末），差＝该期末在库 − 上期末在库，不是「今天 − 上期末」；
//   ②差为 0（含 0.0004 吨舍入出来的 −0）一律是 0，不出 −0；
//   ③当期（期末≥今天）照旧按今天。
//   反证：m1 截日改回今天 → ①红；m2 去掉 −0 归一 → ②红；m3 过去期值不跟截日 → ①红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7970_q1130_prev_stock_diff.js
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', TODAY = '2026-10-30';
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-10-02', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3200 }] }];
  S.plans = [];
  const inn = (id, d, w) => ({ _id: id, code: id, mode: 'in', date: d, stockOwner: JC, orgUnit: JC, items: [{ spec: 'Φ16×9000', weight: w, settled: true, costPrice: 3090, costAmount: w * 3090 }] });
  const out = (id, d, w) => ({ _id: id, code: id, mode: 'out', date: d, voided: false, wxStatus: 'done', salesOpenid: 'o-saleswx', stockOwner: JC, orgUnit: JC, party: '甲', logs: [], items: [{ spec: 'Φ16×9000', weight: w, price: 3500 }] });
  S.orders = [inn('a-in', '2026-08-15', 10), inn('b-in', '2026-09-20', 40), inn('c-in', '2026-10-02', 50), out('d-out', '2026-10-10', 20)];
  // −0 夹具：别的规格各自只有浮点尾数不同——对比期末 0.1＋0.2（＝0.30000000000000004），期末 0.3；总吨「实际没变」，原始差是 −5.5e-17，舍入出来就是 −0
  const spec = (id, mode, d, sp, w) => Object.assign(mode === 'in' ? inn(id, d, w) : out(id, d, w), { items: [{ spec: sp, weight: w, settled: true, costPrice: 3090, costAmount: w * 3090, price: 3500 }] });
  S.orders.push(spec('f-in', 'in', '2026-09-10', 'Φ12×9000', 0.1), spec('g-in', 'in', '2026-09-10', 'Φ14×9000', 0.2),
    spec('f-out', 'out', '2026-09-26', 'Φ12×9000', 0.1), spec('g-out', 'out', '2026-09-26', 'Φ14×9000', 0.2), spec('h-in', 'in', '2026-09-26', 'Φ18×9000', 0.3));
};
const me = (role, u) => ({ _openid: 'o-' + role + u, role, status: 'active', orgUnit: u, name: 't' });
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const rep = (w, per) => asst.answer(w, 'fnSumReport', per, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message, data: {} }));
const cellOf = r => ((r.data && r.data.汇报 && r.data.汇报.数格) || []).filter(x => x.标签 === '在库（吨）')[0];
const SRC = path.join(R, 'cloudfunctions/ai/finnum.js');
const P_SEP = { start: '2026-09-01', end: '2026-09-30' };
const P_FLAT = { start: '2026-09-25', end: '2026-09-30' };
const P_NOW = { start: '2026-10-01', end: '2026-10-30' };
(async () => {
  seed();
  const jb = me('sales', JC);   // 集采业务经理（同 d8008 1d：库存工具给在库吨）
  const s = x => JSON.stringify(x);
  const c1 = cellOf(await rep(jb, P_SEP)), c2 = cellOf(await rep(jb, P_FLAT)), c3 = cellOf(await rep(jb, P_NOW));
  ok(c1 && c1.值 === '50.300' && c1.较上期 && c1.较上期.差 === 40.3 && c1.较上期.率 === 403, '1 查九月：值 50.300（九月末：10＋40＋0.3）、较上期 +40.3（上期末 10）、率 403（实得 ' + s(c1) + '）');
  ok(c2 && c2.较上期 && Object.is(c2.较上期.差, 0) && Object.is(c2.较上期.率, 0), '2 期间里在库总吨没变（只是浮点尾数）：差、率都是 0 不是 −0（实得 ' + s(c2) + '；差 Object.is(0)）');
  ok(c3 && c3.值 === '80.300' && c3.较上期 && c3.较上期.差 === 30 && c3.较上期.率 === 59.6, '3 当期（10 月）：值 80.300、较上期 +30（上期末 50.3）、率 59.6（实得 ' + s(c3) + '）');
  const s0 = fs.readFileSync(SRC, 'utf8');
  const mut = (a, b) => { const t = s0.replace(a, b); return t !== s0 ? t : null; };
  const m1 = mut("const end = bd.to && String(bd.to) < String(today) ? String(bd.to) : String(today);", "const end = String(today);");
  const m2 = mut("const d = (Math.round((now - pv) * 1000) / 1000) || 0;", "const d = (Math.round((now - pv) * 1000) / 1000);");
  const m3 = mut("past = !!(bd && bd.to && String(bd.to) < String(today) && pd && pd.末 !== undefined)", "past = false");
  ok(m1 && m2 && m3, '反证三处改动都能落到源码上');
  const probe = async (t, fn) => { fs.writeFileSync(SRC, t); delete require.cache[SRC]; try { return await fn(); } finally { fs.writeFileSync(SRC, s0); delete require.cache[SRC]; } };
  if (m1) ok(await probe(m1, async () => { const x = cellOf(await rep(jb, P_SEP)); return !(x && x.较上期 && x.较上期.差 === 40.3); }), '反证 m1：截日改回今天 → ①红');
  if (m2) ok(await probe(m2, async () => { const x = cellOf(await rep(jb, P_FLAT)); return !(x && x.较上期 && Object.is(x.较上期.差, 0)); }), '反证 m2：不归一 → ②红');
  if (m3) ok(await probe(m3, async () => { const x = cellOf(await rep(jb, P_SEP)); return !(x && x.值 === '50.300'); }), '反证 m3：过去期值不跟截日 → ①红');
  ok(fs.readFileSync(SRC, 'utf8') === s0, '源码已还原');
  console.log(bad ? '❌ d7970 有 ' + bad + ' 处不对' : '✅ d7970 全部通过（含反证）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
