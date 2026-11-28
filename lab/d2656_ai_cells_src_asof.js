// d2656 · 2026-10-18 清单 1、2：价格／毛利／出库明细／欠款的数格带出处；普通价格查询带「数据截至」
//   1 出库明细：data.cells「发货（吨）」带逐单吨数，吨相加＝格里的数；cellSources 挂上，单号都在提问人范围
//   2 毛利：data.cells「销售（吨）」；分公司领导（按单位）不给单号层
//   3 欠款：单客户 data.cells「未回款（单）」，个数＝挂账单数；只有逐单对得上才出
//   4 隔离：别人的单号塞进 src＝整格不挂；业务经理只看到名下单；格里的数对不上＝不挂
//   5 价格：普通价格查询的文字和 data 带「数据截至」；没有取数时刻就不写
// 撤修反证：去掉出库格、去掉毛利格、去掉欠款格、去掉截至、去掉范围过滤
const { load, S } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const T = '2026-10-18';
const mkOrders = () => [
  { _id: 'i1', mode: 'in', code: 'RK-1', date: '2026-10-01', items: [{ spec: 'Φ20×9000', weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] },
  { _id: 'o1', mode: 'out', wxStatus: 'done', code: 'CK-1', date: '2026-10-05', party: '甲', customerName: '甲', salesOpenid: 'o-sA', payStatus: 'unpaid', totalSale: 40000, totalWeight: 10, items: [{ spec: 'Φ20×9000', weight: 10, saleAmount: 40000 }] },
  { _id: 'o2', mode: 'out', wxStatus: 'done', code: 'CK-2', date: '2026-10-06', party: '甲', customerName: '甲', salesOpenid: 'o-sB', payStatus: 'unpaid', totalSale: 60000, totalWeight: 15, items: [{ spec: 'Φ20×9000', weight: 15, saleAmount: 60000 }] },
  { _id: 'o3', mode: 'out', wxStatus: 'done', code: 'CK-3', date: '2026-10-07', party: '甲', customerName: '甲', salesOpenid: 'o-sA', payStatus: 'paid', totalSale: 8000, totalWeight: 2, items: [{ spec: 'Φ20×9000', weight: 2, saleAmount: 8000 }] }];
const asstOf = rep => load('cloudfunctions/ai/assistant.js', rep ? { replace: rep } : undefined);
const t2Of = rep => load('cloudfunctions/ai/tools2.js', rep ? { replace: rep } : undefined);
async function suite(r2) {
  r2 = r2 || {};
  const T2 = t2Of(r2.t2), A = asstOf(r2.a);
  const orders = mkOrders();
  const mkEnv = (own, asOf) => ({ orders: async () => orders, ownOrders: async () => own, prices: async () => [], plans: async () => [], asOf: asOf === undefined ? undefined : () => asOf });
  const boss = { role: 'admin', _openid: 'o-a' }, sA = { role: 'sales', _openid: 'o-sA' };
  const visOf = own => ({ order: new Set(own.map(o => String(o._id))), plan: new Set() });
  const ownA = orders.filter(o => o.salesOpenid === 'o-sA' || o.mode === 'in' && false);
  // 1 出库
  let r = await T2.ANSWER.outbound(boss, { from: '2026-10-01', to: '2026-10-31' }, T, mkEnv(orders));
  let c = (r.data && r.data.cells || [])[0] || {};
  ok(c.k === '发货（吨）' && c.v === '27.000' && c.src && c.src.length === 3 && Math.abs(c.src.reduce((n, x) => n + x.t, 0) - 27) < 0.0015, '1a 出库格「' + c.k + ' ' + c.v + '」带 ' + (c.src || []).length + ' 张单');
  let g = A.cellSources(r.table, [{ tool: 'getOutbound', result: r }], visOf(orders));
  ok(g['发货（吨）'] && g['发货（吨）'].length === 3, '1b 领导看全部：出库格挂上 3 张单');
  // 4 业务经理只看名下
  r = await T2.ANSWER.outbound(sA, { from: '2026-10-01', to: '2026-10-31' }, T, mkEnv(orders.filter(o => o.salesOpenid === 'o-sA')));
  c = (r.data && r.data.cells || [])[0] || {};
  g = A.cellSources(r.table, [{ tool: 'getOutbound', result: r }], visOf(orders.filter(o => o.salesOpenid === 'o-sA')));
  ok(c.v === '12.000' && !JSON.stringify(r.data.cells).includes('o2') && g['发货（吨）'] && g['发货（吨）'].every(x => x.id !== 'o2'), '4a 业务经理 A：出库格只含名下 2 张单，没有 B 的 o2');
  const stuffed = JSON.parse(JSON.stringify(r)); stuffed.data.cells[0].src.push({ kind: 'order', code: 'CK-2', id: 'o2', t: 0 });
  g = A.cellSources(stuffed.table, [{ tool: 'getOutbound', result: stuffed }], visOf(orders.filter(o => o.salesOpenid === 'o-sA')));
  ok(!('发货（吨）' in g) && !JSON.stringify(g).includes('o2'), '4b 把 B 的单号塞进 src：整格不挂、塞的 id 不出');
  const wrong = JSON.parse(JSON.stringify(r)); wrong.data.cells[0].src[0].t += 0.5;
  g = A.cellSources(wrong.table, [{ tool: 'getOutbound', result: wrong }], visOf(orders));
  ok(!('发货（吨）' in g), '4c 单号吨数相加差 0.5 吨：不挂');
  // 2 毛利
  r = await T2.ANSWER.margin(boss, { start: '2026-10-01', end: '2026-10-31', groupBy: 'spec' }, T, mkEnv(orders));
  c = (r.data && r.data.cells || [])[0] || {};
  g = A.cellSources(r.table, [{ tool: 'getMargin', result: r }], visOf(orders));
  ok(c.k === '销售（吨）' && c.v === '27.000' && g['销售（吨）'] && g['销售（吨）'].length === 3, '2a 毛利格「' + c.k + ' ' + c.v + '」挂上 ' + ((g['销售（吨）'] || []).length) + ' 张单');
  const unitBoss = { role: 'boss', _openid: 'o-u', orgUnit: '电商分公司' };
  const data = load('cloudfunctions/ai/data.js');
  if (data.unitScope && data.unitScope(unitBoss)) {
    r = await T2.ANSWER.margin(unitBoss, { start: '2026-10-01', end: '2026-10-31', groupBy: 'spec' }, T, mkEnv(orders));
    ok(!(r.data && r.data.cells), '2b 分公司领导的毛利不带单号层');
  } else ok(true, '2b（本桩没有单位领导画像，跳过；库存同口径已由 d1972 5a 覆盖）');
  // 3 欠款
  r = await A.answer(boss, 'receivables', { party: '甲' }, T, mkEnv(orders));
  c = (r.data && r.data.cells || [])[0] || {};
  g = A.cellSources(r.table, [{ tool: 'getReceivables', result: r }], visOf(orders));
  ok(c.k === '未回款（单）' && c.v === '2' && g['未回款（单）'] && g['未回款（单）'].length === 2, '3a 未回款格「' + c.k + ' ' + c.v + '」挂上 ' + ((g['未回款（单）'] || []).length) + ' 张挂账单');
  g = A.cellSources(r.table, [{ tool: 'getReceivables', result: r }], visOf(orders.filter(o => o.salesOpenid === 'o-sA')));
  ok(!('未回款（单）' in g), '3b 提问人范围里少一张挂账单：整格不挂（不给残缺来源）');
  // 5 价格
  r = await A.answer(boss, 'guidePrice', {}, T, mkEnv(orders, '10-18 09:30'));
  ok(/数据截至 10-18 09:30/.test(r.text) && r.data && r.data.asOf === '10-18 09:30', '5a 价格文字和 data 带「数据截至 10-18 09:30」');
  r = await A.answer(boss, 'guidePrice', {}, T, mkEnv(orders, ''));
  ok(!/数据截至/.test(r.text) && !(r.data && r.data.asOf), '5b 没有取数时刻就不写');
}
(async () => {
  console.log('\n【d2656】数格出处与数据截至');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, rep) => {
    const b0 = bad, log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await suite(rep); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; bad = b0;
    const red = lines.filter(l => /❌/.test(l));
    ok(red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条｜' + String(red[red.length - 1] || '').replace(/^\s*❌\s*/, '').slice(0, 60));
  };
  await rev('去掉出库格', { t2: [{ from: 'data: { cells: cellsO, cars:', to: 'data: { cars:' }] });
  await rev('去掉毛利格', { t2: [{ from: 'data: { cells: cellsM, tons:', to: 'data: { tons:' }] });
  await rev('去掉欠款格', { a: [{ from: "data: exp.unpaid.n > 0 && upd.length", to: "data: false && upd.length" }] });
  await rev('去掉数据截至', { a: [{ from: "(asOfP ? '，数据截至 ' + asOfP : '')", to: "''" }] });
  await rev('去掉范围过滤', { a: [{ from: "(x.kind === 'plan' ? visible.plan : visible.order).has(String(x.id))", to: 'true' }] });
  console.log(bad ? 'd2656 ❌ ' + bad + ' 项不过' : 'd2656 ✅ 全过');
  process.exit(bad ? 1 : 0);
})();
