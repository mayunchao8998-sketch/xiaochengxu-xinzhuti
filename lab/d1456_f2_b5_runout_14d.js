// d1456 · 2026-10-10 F2 B5：AI「能撑几天」近 14 天窗口＝今天往前数 14 个自然日（含今天），原来含端点实为 15 天。
// 样本（今天 10-14）：在库 100 吨；09-30 出 14 吨（落在旧窗口第 15 天，新窗口外）；10-10 出 4 吨（窗内）。
// 手算：窗口 10-01～10-14；近 14 天出库 4 吨，日均 4÷14＝0.286（旧窗口 18÷14＝1.286；10-24 起吨 3 位不先取两位）；窗内出库次数 1。
// 用法：node lab/d1456_f2_b5_runout_14d.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const asst = require(path.join(AI, 'assistant.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const S = 'Φ16×9000';
const orders = [
  { _id: 'I1', code: 'I1', mode: 'in', date: '2026-09-01', items: [{ spec: S, weight: 100, costAmount: 300000, costPrice: 3000, settled: true }] },
  { _id: 'O1', code: 'O1', mode: 'out', date: '2026-09-30', items: [{ spec: S, weight: 14, saleAmount: 42000, salePrice: 3000 }] },
  { _id: 'O2', code: 'O2', mode: 'out', date: '2026-10-10', items: [{ spec: S, weight: 4, saleAmount: 12000, salePrice: 3000 }] }];
const env = { orders: async () => orders, prices: async () => [], plans: async () => [], priceDocs: async () => [] };
(async () => {
  // 问584-④：问499 修补四起没填单位的领导不给自营库存（assistant.js 空单位拦截），样本领导补成贸易分公司；空单位那条另钉为必拒
  const r = await asst.answer({ role: 'boss', status: 'active', _openid: 'o-b', orgUnit: '贸易分公司' }, 'runout', { spec: S }, '2026-10-14', env);
  const r0 = await asst.answer({ role: 'boss', status: 'active', _openid: 'o-b0', orgUnit: '' }, 'runout', { spec: S }, '2026-10-14', env);
  ok(r0.refused === true && !(r0.table || []).length && !/0\.286|1\.286/.test(r0.text || ''), '没填单位的领导：拒答、不带表、不漏日均数（问499 修补四）');
  const t = r.table && r.table[0] || {};
  ok(t.近14天日均出库吨 === '0.286', '日均出库 ' + t.近14天日均出库吨 + ' 吨（手算 4÷14＝0.286，吨 3 位；旧窗口 1.286）');
  ok(t.近14天出库次数 === 1, '窗内出库次数 ' + t.近14天出库次数 + '（手算 1）');
  ok(/近 14 天/.test(r.text), '文案仍是「近 14 天」');
  console.log(bad ? '❌ d1456 ' + bad + ' 项不过' : '✅ d1456 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
