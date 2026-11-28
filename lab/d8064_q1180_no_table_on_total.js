// -*- coding: utf-8 -*-
// d8064 · 问1180：文稿卡只给正文本身就长的回答；总数问只答一句、不附表；明细表只在问到明细时才下发。
// 判：① 问总数（无 view）：table 为空、正文 ≤360 字且行数少，isLong 为假（前端判法复刻）；② 问明细（view=detail）：逐车表下发；
//   ③ viewOf：总数问句＝''、问明细句＝detail；④ 成交 sales 同：总数无表，明细才给逐笔表；⑤ 总数一句话不丢：吨、车数仍在正文。
// 反证：isLong 又把表格行数算长内容 → ⑥红；outbound 不看 view 一律下发逐车表 → ①红；viewOf 把总数问也判 detail → ③红。
const path = require('path');
const { load } = require('./load');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const T = '2026-11-21';
const specs = ['Φ16×9000', 'Φ20×9000', 'Φ25×9000'], custs = ['甲客户', '乙客户', '丙客户'];
const orders = [];
for (let i = 0; i < 12; i++) orders.push({ _id: 'o' + i, mode: 'out', code: 'CK-' + i, date: '2026-11-' + String(10 + (i % 9)).padStart(2, '0'), party: custs[i % 3], customerName: custs[i % 3], salesOpenid: 'o-s' + (i % 2), truck: '晋A' + (10000 + i), payStatus: 'paid', totalSale: 4000 * 10, totalWeight: 10, items: [{ spec: specs[i % 3], weight: 10, salePrice: 4000, saleAmount: 40000 }] });
const boss = { role: 'boss', _openid: 'u1', name: '总经理', orgUnit: '公司领导' };
const mkEnv = () => ({ orders: async () => orders, ownOrders: async () => orders, prices: async () => [], plans: async () => [], asOf: () => undefined });
const AT = (mut) => load('miniprogram/pages/aiask/aiText.js', mut === 'tablerule' ? { replace: [{ from: 'function isLong(text) {', to: 'function isLong(text, tableRows) {' }, { from: 'lines > 12 ;', to: "lines > 12 || (tableRows || 0) > 8;" }] } : undefined);   // 用真 aiText.isLong（前端判长内容），不复刻
const ov = require('../cloudfunctions/ai/outview.js');

async function suite(mut) {
  const isLong = AT(mut).isLong;
  const TG = load('cloudfunctions/ai/tblgate.js', mut === 'always' ? { replace: [{ from: 'return !(qs || [])', to: 'return false && !(qs || [])' }] } : undefined);
  const T2 = load('cloudfunctions/ai/tools2.js');
  const vo = mut === 'view' ? (() => 'detail') : ov.viewOf;
  // 与 index.js 同一条线：问句 → groupBy／detail；工具回表后由 tblgate.drop 决定下发不下发（和线上同一个闸）
  const argsOf = (q, extra) => { const a = Object.assign({}, extra), v = vo(q); if (v === 'spec' || v === 'party') a.groupBy = v; else if (v === 'detail' || TG.DETAIL_RE.test(q)) a.detail = true; return a; };
  const shown = (tool, q, r, a) => (TG.drop({ tool, args: a, result: r }, [q], false) ? [] : (r.table || []));
  const q1 = '本月出库多少吨', a1 = argsOf(q1, { from: '2026-11-01', to: '2026-11-30' });
  const r = await T2.ANSWER.outbound(boss, a1, T, mkEnv());
  const t1 = shown('getOutbound', q1, r, a1);
  ok(t1.length === 0 && !isLong(r.text, t1.length), '①总数问：下发表 ' + t1.length + ' 行，正文 ' + r.text.length + ' 字，不触发文稿卡');
  ok(/12 车/.test(r.text) && /120\.000 吨/.test(r.text), '⑤合计一句话仍在：「' + r.text.slice(0, 60) + '」');
  const q2 = '本月出库逐车明细', a2 = argsOf(q2, { from: '2026-11-01', to: '2026-11-30' });
  const d = await T2.ANSWER.outbound(boss, a2, T, mkEnv());
  const t2 = shown('getOutbound', q2, d, a2);
  ok(t2.length === 12, '②问明细：逐车表下发 ' + t2.length + ' 行');
  const q = ['本月出库多少吨', '这个月发了多少', '本周发货几车'];
  ok(q.every(s => ov.viewOf(s) === ''), '③总数问句都判空');
  ok(['本月出库明细', '逐车列一下', '哪天发的', '导出清单'].every(s => ov.viewOf(s) === 'detail'), '③问明细句判 detail');
  const s0 = await T2.ANSWER.sales(boss, { from: '2026-11-01', to: '2026-11-30', view: vo('本月成交多少') }, T, mkEnv());
  ok((s0.table || []).length === 0 && !isLong(s0.text, (s0.table || []).length), '④成交总数问：无表，不触发文稿卡');
  const s1 = await T2.ANSWER.sales(boss, { from: '2026-11-01', to: '2026-11-30', view: vo('本月成交明细') }, T, mkEnv());
  ok(s1.table.length > 0 && s1.table.length <= 20, '④成交问明细：逐笔表 ' + s1.table.length + ' 行');
  ok(!isLong('本月发货 12 车、300.000 吨。', 20) && !isLong('本月发货 12 车、300.000 吨。', 100), '⑥一句话答案带 20／100 行表也不触发文稿卡（表格行数不算长内容）');
  ok(isLong('字'.repeat(361), 0) && isLong(Array(13).fill('行').join('\n'), 0), '⑦正文本身长（>360 字或 >12 行）仍进文稿卡');
}
(async () => {
  console.log('\n【d8064】问1180 总数问不附表，问明细才下发');
  await suite('');
  console.log('\n── 撤修反证（每组都应当出现失败）──');
  for (const m of ['always', 'view', 'tablerule']) {
    const k0 = K, n0 = N, m0 = M; const o = console.log; console.log = () => {};
    try { await suite(m); } finally { console.log = o; }
    const red = K - k0; N = n0; M = m0; K = k0;
    ok(red > 0, '反证 ' + m + '：改坏后红 ' + red + ' 项');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
