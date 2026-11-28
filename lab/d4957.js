// -*- coding: utf-8 -*-
// d4957 · 真调 ea2e36e1 分诊 D207（问197，11-01）：按客户查出库是空的，模型回「如需查其他时间段，请说明起止日期。」，
//   程序事后补写（judgex）把「说明」当判断信号，又用全公司口径挂上别家客户的占比，首句不是结论。
// 判什么：① 查空了不补研判；② 「请说明／请告知…」这类向用户要东西的话不当判断信号，真判断句（偏少、建议）照认；
//   ③ 有数时研判照补由 d3886 钉。
// 反证：D4957_MUT=old_empty 撤掉查空不补、old_ask 撤掉请求剔除，各自必须有断言变红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const { ai, S, as, d, seed, fake } = require('./d2050_common');
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const MUT = process.env.D4957_MUT || '';
let N = 0, M = 0;
const ok = (c, m) => { N++; if (c) M++; console.log((c ? '通过 ' : '失败 ') + m); };
if (MUT) {
  const f = path.join(AI, 'judgex.js'), org = fs.readFileSync(f, 'utf8');
  const to = MUT === 'old_empty' ? org.replace(/  if \(cx\.outs\.some[^\n]*\n/, '') : org.replace(".replace(REQ_ASK, ' ')", '');
  if (to === org) { console.log('反证没改动'); process.exit(3); }
  fs.writeFileSync(f, to);
  process.on('exit', () => fs.writeFileSync(f, org));
}
const JX = require('../cloudfunctions/ai/judgex.js');
function mkSeed() {
  seed(S2 => {
    S2.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true });
    for (let i = 1; i <= 5; i++) S2.orders.push({ _id: 'ou' + i, code: 'SJTH-' + (10 + i), mode: 'out', voided: false, date: d(i), party: '甲客户有限公司', truck: '晋A' + (10000 + i), totalWeight: 20, totalSale: 66000,
      items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, salePrice: 3300, saleAmount: 66000 }] });
  });
}
const mk = (args, say) => { const call = { call: 'getOutbound', args: args };
  const again = { fn: p => { const t = p.messages.filter(m => m.role === 'tool').pop(); return t && /重新调用/.test(String(t.content)) ? call : { say: say }; } };
  return [call, again, again, { say: say }]; };
(async () => {
  ok(!JX.wanted('查数', '如需查其他时间段，请说明起止日期。'), '② 请说明起止日期不算判断信号');
  ok(!JX.wanted('查数', '没查到。请告知起止日期。'), '② 请告知不算判断信号');
  ok(JX.wanted('查数', '出库偏慢，建议关注。'), '② 真判断句仍认');
  ok(JX.wanted('查数', '库存偏紧。请说明原因。'), '② 请求之外还有判断词照认');
  // ① 直接打 judgex.build：带客户筛选且查空 → 不补研判（撤掉 judgex 里「查空不补」那行，这条必须变红）；不带筛选的空结果照补，防一刀切
  const emp = a => ({ tool: 'getOutbound', args: a, result: { text: '没有出库记录', table: [], data: {} } });
  const OS = []; for (let i = 1; i <= 5; i++) OS.push({ _id: 'ou' + i, code: 'SJTH-' + (10 + i), mode: 'out', voided: false, date: d(i), party: '甲客户有限公司', totalWeight: 20, totalSale: 66000, items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, salePrice: 3300, saleAmount: 66000 }] });
  const bcx = a => ({ me: { role: 'admin' }, outs: [emp(a)], q: '出库', mode: 'x', env: { orders: async () => OS, ownOrders: async () => OS, prices: async () => [] }, today: d(0) });
  const b0 = await JX.build(bcx({ from: d(5), to: d(0) }));      // 对照：不带筛选的空结果照补（证明这条路径走得通，不是别处返回 null）
  const b1 = await JX.build(bcx({ party: '天津独有建材有限公司', from: d(5), to: d(0) }));
  ok(b0 !== null && b1 === null, '① build：带客户筛选且查空 → 不补研判；不带筛选照补（对照 ' + (b0 ? '补' : 'null') + '／筛选 ' + (b1 ? '补了' : 'null') + '）');
  mkSeed(); as('o-ad');
  fake(mk({ party: '天津独有建材有限公司', from: d(5), to: d(0) }, '没查到这家客户的出库，建议核对客户全称。'), {});
  let r = await ai.main({ action: 'assistant', question: '天津独有建材有限公司的出库' });
  ok(r.ok && !/风险[:：]|甲客户/.test(String((r.data || {}).text)), '① 查空了不挂别家客户的研判（' + String((r.data || {}).text).replace(/\n/g, '／').slice(0, 60) + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + (N - M));
  process.exit(N === M ? 0 : 1);
})();
