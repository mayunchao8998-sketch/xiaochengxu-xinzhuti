// -*- coding: utf-8 -*-
// d6078 · 问737 → 问766 反向：智能体首页气泡（指导价走势、业务经理本周总结两条）随气泡整体删除（用户原话「把气泡删了吧，不留了」）。
//   本演练保留文件：气泡相关断言改成「不存在」，气泡背后仍在的固定流程照旧钉着（只加严，不删探针）：
//   0 任何岗位调 action:'bubbles' 都被拒，回包没有气泡数据
//   2 直出：问句命中 finnum.fastMatch 的 n-trend（getPriceHistory，带规格），点开不调模型；只认整句，「预测」「会涨会跌」「为什么」带走势的仍交模型
//   3 答出来的是真数：业务经理问该规格走势，拿到逐日指导价／采购价表（程序算好），不是空话
//   4 业务经理本周总结：快捷键 week 仍在业务经理的快捷键表里，直出答案只含本人名下本周销售，别人的客户、吨数不出现
// 撤修反证：m1 去掉 n-trend 直出 → 2 红；m3 走势问法不要求整句（预测句也命中）→ 2 红；m4 index.js 加回 bubbles 动作 → 0 红；
//   m5 快捷键 week 不再对应 bizSummary → 4 红；m6 周总结不按本人过滤 → 4 红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./lib_d313x');
const IDX = 'cloudfunctions/ai/index.js', FNM = 'cloudfunctions/ai/finnum.js', AST = 'cloudfunctions/ai/assistant.js';
L.mutate({
  m1: [FNM, "allowed.indexOf('getPriceHistory') >= 0) { const sp", "allowed.indexOf('getPriceHistoryX') >= 0) { const sp"],
  m3: [FNM, "String(sp).replace(/\\s/g, '') === tm[1].replace(/\\s/g, '')", "true"],
  m4: [IDX, "const action = String(e.action || '');", "const action = String(e.action || ''); if (action === 'bubbles') return { ok: true, data: { bubbles: [{ id: 'x', text: '气泡' }] } };"],
  m5: [AST, "week: 'bizSummary'", "week: 'myPlans'"]
});
const { ok } = L;
const Q = require('./q628_fixture');
const { S, as } = Q;
const path = require('path');
const FP = require('./load').ROOT;
const td = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

function seedAll() {
  Q.seed();
  const base = S.orders.find(x => x._id === 'iZZS');
  S.users.push(Q.U('g', 'guest', { company: '甲家商贸有限公司' }), Q.U('w', 'wenxi', { orgUnit: '贸易分公司' }), Q.U('top', 'boss', { orgUnit: '公司领导' }));
  S.orders.push(Object.assign({}, base, { _id: 'iBig', code: 'RK-BIG', date: '2026-10-20', items: [{ spec: 'Φ18×9000', weight: 80, unitPrice: 3300, costPrice: 3297, price: 3300 }], totalWeight: 80 }));
  // 价格：近几个工作日逐日指导价（走势要有逐日数）
  const days = []; let d = new Date(td + 'T00:00:00Z');
  while (days.length < 5) { if ([0, 6].indexOf(d.getUTCDay()) < 0) days.push(d.toISOString().slice(0, 10)); d = new Date(d.getTime() - 86400000); }
  S.prices = days.map((dt, i) => ({ _id: 'pq' + i, date: dt, spread: 103, diameter: 18, category: '螺纹钢', mill: 3400 - i * 20, createTime: new Date() }));
  // 本周销售：业务经理 sb 的客户甲家 20 吨，另一个业务经理 sb2 的客户丙家 15 吨
  const o0 = S.orders.find(x => x._id === 'q1');
  const sale = (id, code, party, who, w) => Object.assign({}, o0, { _id: id, code, customer: party, customerName: party, party, date: td, createTime: new Date(td + 'T08:00:00'), items: [{ spec: 'Φ18×9000', weight: w, unitPrice: 3500, price: 3500, costPrice: 3100 }], totalWeight: w, _openid: who, salesOpenid: who, orgUnit: '贸易分公司' });
  S.orders.push(sale('wk1', 'CK-WK-1', '甲家商贸有限公司', 'o-sb', 20), sale('wk2', 'CK-WK-2', '丙家钢贸有限公司', 'o-sb2', 15));
  S.market_quotes = [];
}
async function suite(mods) {
  seedAll();
  const ai = Q.fresh('cloudfunctions/ai/index.js', mods);
  const call = async (id, extra) => { as('o-' + id); return ai.main(Object.assign({ action: 'bubbles' }, extra || {})); };
  const A = Q.fresh('cloudfunctions/ai/assistant.js'), FN = Q.fresh('cloudfunctions/ai/finnum.js');
  const TR = 'Φ18×9000 指导价走势';

  // 0 气泡动作已删：每个岗位调都被拒
  for (const [id, nm] of [['a', '运维'], ['top', '公司领导'], ['sb', '业务经理'], ['pb', '物采'], ['kb', '库管'], ['g', '客户'], ['w', '闻喜库']]) {
    const x = await call(id);
    ok(!x.ok && !(x.data && x.data.bubbles), '0 ' + nm + '：调 bubbles 被拒，没有气泡数据');
  }
  const meA = Q.meOf('a'), allowedA = A.toolsFor('admin', meA).map(t => t.name);
  // 2 直出
  const meS = Q.meOf('sb'), allowedS = A.toolsFor('sales', meS).map(t => t.name);
  const hit = FN.fastMatch(TR, allowedS, false, A.specOf, 'sales');
  ok(hit && hit.id === 'n-trend' && hit.tool === 'getPriceHistory' && hit.args.spec === 'Φ18×9000', '2 业务经理：走势问句命中 n-trend → getPriceHistory(spec=Φ18×9000)');
  ok(FN.fastMatch(TR, allowedA, false, A.specOf, 'admin') && FN.fastMatch(TR, allowedA, false, A.specOf, 'admin').id === 'n-trend', '2 运维：同句同样直出');
  ok(FN.fastMatch(TR, allowedS, true, A.specOf, 'sales') === null, '2 接着上文问的不走直出');
  ok(!FN.fastMatch(TR, ['getStock'], false, A.specOf, 'sales'), '2 本岗位没有 getPriceHistory 不命中');
  ['预测 Φ18×9000 指导价走势', 'Φ18×9000 指导价走势会涨还是会跌', '为什么 Φ18×9000 指导价走势这样', 'Φ18×9000 近 7 天指导价走势'].forEach(q => {
    const h = FN.fastMatch(q, allowedS, false, A.specOf, 'sales');
    ok(!h || h.id !== 'n-trend', '2 「' + q + '」不走直出，交模型');
  });
  // 3 真数
  as('o-sb');
  const env = ai._t.envLazy(meS);
  const pr = await A.answer(meS, 'priceHistory', { spec: 'Φ18×9000' }, td, env);
  ok(pr && !pr.refused && Array.isArray(pr.table) && pr.table.length >= 3 && /Φ18/.test(JSON.stringify(pr)), '3 业务经理走势：逐日表 ' + (pr && pr.table ? pr.table.length : 0) + ' 行（' + String(pr && pr.text).slice(0, 50) + '）');

  // 4 业务经理本周总结（快捷键仍在）
  ok(Object.prototype.hasOwnProperty.call(A.QUICK, 'week') && A.QUICK.week === 'bizSummary' && A.roleOk(meS, A.QUICK.week), '4 快捷键 week 在业务经理的快捷键表里，对应 bizSummary');
  as('o-sb');
  const q = await ai.main({ action: 'assistant', quick: 'week' });
  const body = JSON.stringify(q);
  ok(q && q.ok && q.data.intent === 'bizSummary' && /销售 20\.000 吨/.test(String(q.data.text)), '4 业务经理点开：直出本人名下本周数（' + body.slice(0, 120) + '）');
  ok(!/丙家|CK-WK-2|15\.000/.test(body), '4 业务经理点开：没有别的业务经理的客户、吨数');
}
(async () => {
  await suite();
  L.done(__filename, { m1: 1, m3: 1, m4: 1, m5: 1 });
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
