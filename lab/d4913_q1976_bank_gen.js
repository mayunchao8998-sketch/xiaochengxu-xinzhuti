// -*- coding: utf-8 -*-
// d4913 问197-6：题库由程序批量生成（规格×时间词×岗位×说法），标准答案由程序算，不靠人估，也不靠模型。
//   甲 选工具：每句按本岗位工具表过 toolsel，期望工具必须展开（只判该岗位有此工具的组合）。
//   乙 标准答案：固定种子单据，在库吨数按进出流水程序算，工具层回答里必须出现同一个三位小数的吨数；多规格各算各的。
//   考卷只当体温计：红了是报给上层的信号，不据此按题特判。反证：改动期望（把标准吨数 +0.001）必红。
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js');
const SEL = require('../cloudfunctions/ai/toolsel.js');
let bad = 0, total = 0; const fails = [];
const ok = (c, m) => { total++; if (!c) { bad++; if (fails.length < 25) fails.push(m); } };
const SPECS = ['Φ16×9000', 'Φ18×9000', 'Φ20×9000', 'Φ22×9000', 'Φ25×9000', 'Φ28×9000', 'Φ12×12000', 'Φ14×12000', 'Φ32×9000', 'Φ16×12000'];
const WHEN = ['', '今天', '本周', '上周', '本月', '上月'];
const FAM = [
  { name: '库存', tool: 'getStock', say: s => [s + '还有多少', s + '库存多少吨', s + '在库多少', '看下' + s + '的库存', s + '还剩多少'] },
  { name: '出库', tool: 'getOutbound', say: (s, w) => [w + s + '出库多少', w + s + '发了多少货', w + '发了多少' + s, w + s + '出了多少吨', w + s + '出库明细'] },
  { name: '指导价', tool: 'getPrices', say: (s, w) => [s + '指导价多少', s + '今天挂牌价', '看下' + s + '的指导价', s + '采购价多少', s + '价格'] }
];
const ROLES = ['boss', 'admin', 'sales', 'keeper', 'purchase'];
console.log('\n【d4913】程序批量生成题库 × 程序算标准答案');
// 甲：选工具
let nQ = 0; const gaps = {};
FAM.forEach(f => ROLES.forEach(role => {
  const tl = asst.toolsFor(role), have = new Set(tl.map(t => t.name));
  if (!have.has(f.tool)) return;
  SPECS.forEach(s => WHEN.forEach(w => f.say(s, w).forEach(q => {
    nQ++;
    const vis = SEL.create(role, tl, q, []).vis;
    const hit = vis.has(f.tool);
    ok(hit, '选工具 ' + f.name + '/' + role + '「' + q + '」缺 ' + f.tool);
    if (!hit) gaps[f.name + '/' + role] = (gaps[f.name + '/' + role] || 0) + 1;
  })));
}));
// 对照：闲聊不该展开出库工具（getStock 是默认常驻，不拿它判区分度）
ROLES.forEach(role => { const tl = asst.toolsFor(role); if (!tl.some(t => t.name === 'getOutbound')) return; ['你好', '帮我写一段请假条', '今天天气怎么样'].forEach(q => ok(!SEL.create(role, tl, q, []).vis.has('getOutbound'), '对照 ' + role + '「' + q + '」不该展开 getOutbound')); });
ok(nQ >= 1500, '生成题数 ≥1500（现 ' + nQ + '）');
// 乙：标准答案
const fixture = (() => {
  let seed = 20261031; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const orders = [], expect = {};
  SPECS.forEach((s, i) => {
    const inT = Math.round((50 + rnd() * 200) * 1000) / 1000, outT = Math.round(rnd() * inT * 0.6 * 1000) / 1000;
    orders.push({ code: 'RK-G' + i, date: '2026-10-05', mode: 'in', items: [{ spec: s, weight: inT, pieces: Math.round(inT) }], price: 3697 });
    orders.push({ code: 'CK-G' + i, date: '2026-10-12', mode: 'out', items: [{ spec: s, weight: outT, pieces: Math.round(outT) }], price: 3800, wxStatus: 'done' });
    expect[s] = Math.round((inT - outT) * 1000) / 1000;
  });
  return { orders, expect };
})();
const env = { orders: async () => fixture.orders, plans: async () => [], plansStrict: async () => [], prices: async () => [] };
const bump = process.env.D4913_BUMP ? 0.001 : 0;   // 反证用：标准答案故意错 0.001
(async () => {
  for (const role of ['boss', 'admin', 'keeper']) for (const s of SPECS) {
    // 2026-11-03 问499 全量新红：没填单位的领导已是空范围，本题意在公司领导看全库存，领导夹具补公司领导单位
    let r; try { r = await asst.answer(role === 'boss' ? { role, name: '测', orgUnit: '公司领导' } : { role, name: '测' }, 'stock', { spec: s }, '2026-10-31', env); } catch (e) { r = { text: '' }; }
    const want = (fixture.expect[s] + bump).toFixed(3);
    ok(String(r.text || '').indexOf(want) >= 0 || JSON.stringify(r.table || []).indexOf(want) >= 0, '标准答案 ' + role + ' ' + s + ' 应含 ' + want + '（实：' + String(r.text || '').slice(0, 40) + '）');
  }
  console.log('生成 ' + nQ + ' 句选工具题；缺口分布：' + JSON.stringify(gaps));
  fails.forEach(f => console.log('  ✗ ' + f));
  console.log('共 ' + total + ' 项，通过 ' + (total - bad) + '，失败 ' + bad);
  process.exit(bad ? 1 : 0);
})();
