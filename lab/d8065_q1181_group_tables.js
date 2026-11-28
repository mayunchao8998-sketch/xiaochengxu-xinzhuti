// -*- coding: utf-8 -*-
// d8065 · 问1181：「按规格看／按客户看」追问下发对应汇总表，不重复逐车明细；多个数的分组结果由工具侧排成表，不串进正文。
// 判：① 按规格：table 是规格汇总（列 规格、吨），行数＝规格数，无逐车列；② 按客户：客户汇总；③ 正文不再有「按规格：」「按客户：」串联；
//   ④ 追问胶囊文本（followups 的「出库按规格看／按客户看」）经 viewOf 判对；⑤ 寄存账按客户看退成按规格（没有客户公司）；
//   ⑥ 成交 sales：按规格／按客户／按业务经理给汇总表，正文无「按业务经理：」串联；业务经理岗没有按业务经理；⑦ 汇总吨数相加＝合计。
// 反证：outbound 汇总表换回逐车表 → ①红；正文串回「按规格：」→ ③红；viewOf 不认「按客户」→ ④红。
const { load } = require('./load');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const T = '2026-11-21';
const specs = ['Φ16×9000', 'Φ20×9000', 'Φ25×9000'], custs = ['甲客户', '乙客户', '丙客户'];
const orders = [];
for (let i = 0; i < 12; i++) orders.push({ _id: 'o' + i, mode: 'out', code: 'CK-' + i, date: '2026-11-' + String(10 + (i % 9)).padStart(2, '0'), party: custs[i % 3], customerName: custs[i % 3], salesOpenid: 'o-s' + (i % 2), salesManager: i % 2 ? '李经理' : '王经理', truck: '晋A' + (10000 + i), payStatus: 'paid', totalSale: 4000 * 10, totalWeight: 10, items: [{ spec: specs[i % 3], weight: 10, salePrice: 4000, saleAmount: 40000 }] });
const boss = { role: 'boss', _openid: 'u1', name: '总经理', orgUnit: '公司领导' };
const mkEnv = () => ({ orders: async () => orders, ownOrders: async () => orders, prices: async () => [], plans: async () => [], asOf: () => undefined });
const isLong = (text, rows) => String(text || '').length > 360 || String(text || '').split('\n').filter(x => x.trim()).length > 12 || (rows || 0) > 8;   // 照 miniprogram/pages/aiask/aiText.js isLong（冻结，不改，这里只复刻判法）
const ov = require('../cloudfunctions/ai/outview.js');

async function suite(mut) {
  const rep = mut === 'rows' ? [{ from: 'table: gRows || rows', to: 'table: rows' }]
    : mut === 'text' ? [{ from: "(gb ? '按' + (gb === 'party' ? '客户' : '规格') + '共 '", to: "(gb ? '按规格：甲 1 吨。' + '共 '" }] : undefined;
  const T2 = load('cloudfunctions/ai/tools2.js', rep ? { replace: rep } : undefined);
  const vf = mut === 'cust' ? (s => ov.viewOf(s.replace('按客户', ''))) : ov.viewOf;
  const A = { from: '2026-11-01', to: '2026-11-30' };
  const a = await T2.ANSWER.outbound(boss, Object.assign({ groupBy: vf('本月出库按规格看') }, A), T, mkEnv());
  ok(a.table.length === 3 && a.table.every(x => x.规格 && x.吨 && !x.车牌 && !x.单号), '①按规格：汇总表 ' + a.table.length + ' 行，无逐车列');
  ok(Math.abs(a.table.reduce((n, x) => n + Number(x.吨), 0) - 120) < 0.002, '⑦规格汇总吨数相加＝120');
  const b = await T2.ANSWER.outbound(boss, Object.assign({ groupBy: vf('本月出库按客户看') }, A), T, mkEnv());
  ok(b.table.length === 3 && b.table.every(x => x.客户 && x.吨 && !x.车牌), '②按客户：汇总表 ' + b.table.length + ' 行');
  ok(!/按规格：|按客户：|逐车：/.test(a.text + b.text), '③正文无「按规格：」「按客户：」「逐车：」串联');
  ok(['出库按规格看', '本月出库按客户看', '昨天出库按规格看'].map(ov.viewOf).join() === 'spec,party,spec' && vf('本月出库按客户看') === 'party', '④追问胶囊文本判对');
  const csO = orders.map(o => Object.assign({}, o, { stockOwner: '集采分公司' })), csE = { orders: async () => csO, ownOrders: async () => csO, ordersAll: async () => csO, prices: async () => [], plans: async () => [], asOf: () => undefined };
  const c = await T2.ANSWER.outbound({ role: 'boss', _openid: 'u2', orgUnit: '集采分公司' }, Object.assign({ groupBy: 'party' }, A), T, csE);
  ok(c.table.length > 0 && !c.table.some(x => x.客户), '⑤寄存账按客户看不出客户列、退成按规格（' + c.table.length + ' 行）');
  const s = await T2.ANSWER.sales(boss, Object.assign({ view: 'mgr' }, A), T, mkEnv());
  ok(s.table.length === 2 && s.table.every(x => x.业务经理) && !/按业务经理：/.test(s.text), '⑥成交按业务经理：汇总表 ' + s.table.length + ' 行，正文无串联');
  const s2 = await T2.ANSWER.sales({ role: 'sales', _openid: 'o-s0' }, Object.assign({ view: 'mgr' }, A), T, mkEnv());
  ok(!(s2.table || []).some(x => x.业务经理), '⑥业务经理岗没有按业务经理');
  const s3 = await T2.ANSWER.sales(boss, Object.assign({ view: 'party' }, A), T, mkEnv());
  ok(s3.table.length === 3 && s3.table.every(x => x.客户), '⑥成交按客户：汇总表 3 行');
}
(async () => {
  console.log('\n【d8065】问1181 按规格／按客户下发汇总表');
  await suite('');
  console.log('\n── 撤修反证（每组都应当出现失败）──');
  for (const m of ['rows', 'text', 'cust']) {
    const k0 = K, n0 = N, m0 = M; const o = console.log; console.log = () => {};
    try { await suite(m); } finally { console.log = o; }
    const red = K - k0; N = n0; M = m0; K = k0;
    ok(red > 0, '反证 ' + m + '：改坏后红 ' + red + ' 项');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
