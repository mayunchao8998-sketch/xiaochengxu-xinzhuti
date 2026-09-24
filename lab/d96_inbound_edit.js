// 演练九六 · 2026-09-18：入库单同链——改单增删行（③B 后半）
// 出库单能增删货物行，入库单走的是同一条改单审批路，也该能——而且改完库存、采购金额要跟着对。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const inn = () => S.orders.find(o => o._id === 'IN1');
const pend = () => (S.requests.find(r => r.status === 'pending') || {})._id;
const stockOf = async sp => {
  as('o-b'); const r = await api.main({ action: 'qStock', start: '2026-09-01', end: '2026-09-30' });
  const row = ((r.data && r.data.specAgg) || []).filter(x => x._id === sp)[0];
  return row ? Number(((row.inW || 0) - (row.outW || 0)).toFixed(3)) : 0;
};

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 'p', _openid: 'o-p', name: '李尚明', role: 'purchase', status: 'active' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active' }
  ];
  S.requests = []; S.plans = []; S.counters = [];
  S.orders = [{
    _id: 'IN1', mode: 'in', voided: false, verified: true, date: '2026-09-05', code: 'RK-1',
    supplier: '山西建龙实业有限公司', truck: '晋M1', totalWeight: 50,
    items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12 }, { spec: 'Φ12×9000', weight: 20, pieces: 10 }]
  }];
}

(async () => {
  console.log('\n【d96】入库单改单：增删行同链');

  console.log('\n══ ① 物采改入库单：加一行、改一行吨数 ══');
  seed();
  let r = await call('o-p', { action: 'applyRequest', orderId: 'IN1', type: 'edit', reason: '漏登了一个规格',
    changes: { items: [
      { spec: 'Φ16×9000', weight: 30, pieces: 12 },
      { spec: 'Φ12×9000', weight: 25, pieces: 12 },   // 改吨数
      { spec: 'Φ20×9000', weight: 15, pieces: 6 }      // 新增一行
    ] } });
  ok(r.ok, '物采能提入库单改单：' + (r.msg || '已提交'));
  // 入库单的改单归物采不归业务经理
  r = await call('o-b', { action: 'reviewRequest', id: pend(), pass: true, note: '核实过' });
  let o = inn();
  ok(r.ok, '领导批准：' + (r.msg || 'ok'));
  ok(o.items.length === 3, '货物变成 3 行');
  ok(Math.abs(o.totalWeight - 70) < 0.001, '总重跟着重算成 70 吨，得 ' + o.totalWeight);
  ok(Math.abs(await stockOf('Φ20×9000') - 15) < 0.001, '新增规格进了库存：Φ20×9000 有 15 吨');
  ok(Math.abs(await stockOf('Φ12×9000') - 25) < 0.001, 'Φ12×9000 改成 25 吨');

  console.log('\n══ ② 删一行 ══');
  seed();
  r = await call('o-p', { action: 'applyRequest', orderId: 'IN1', type: 'edit', reason: '这行是错登的',
    changes: { items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12 }] } });
  r = await call('o-b', { action: 'reviewRequest', id: pend(), pass: true, note: '' });
  o = inn();
  ok(o.items.length === 1 && Math.abs(o.totalWeight - 30) < 0.001, '删到 1 行，总重 30 吨');
  ok(Math.abs(await stockOf('Φ12×9000')) < 0.001, '删掉那行的库存也没了');

  console.log('\n══ ③ 标签：入库单改单页显示「供货单位/到货日期」，不是「客户名称」 ══');
  const fs = require('fs'), path = require('path');
  const doclabel = require('../miniprogram/utils/doclabel.js');
  ok(doclabel.labelsOf('in').party === '供货单位', '入库 party 叫「供货单位」');
  ok(doclabel.labelsOf('in').ticketLabel === '建龙发货单号', '入库单号叫「建龙发货单号」');
  ok(doclabel.labelsOf('out').party === '客户名称', '出库 party 叫「客户名称」');
  const rjW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'request', 'index.wxml'), 'utf8');
  ok(/\{\{m\.party\}\}/.test(rjW) && /\{\{m\.ticketLabel\}\}/.test(rjW), '改单页标签按类型取，不写死');

  console.log('\n══ ④ 增删行的服务端 diff 标签也按类型（不能冒出「客户名称」）══');
  seed();
  r = await call('o-p', { action: 'applyRequest', orderId: 'IN1', type: 'edit', reason: '改供货单位',
    changes: { fields: { party: '别的钢厂' } } });
  const req = S.requests.find(x => x.status === 'pending');
  ok((req.diffs || []).some(d => d.label === '供货单位'), '入库单改单 diff 用「供货单位」：'
    + (req.diffs || []).map(d => d.label).join('、'));

  console.log(bad === 0 ? '\n✅ d96 全部通过' : ('\n❌ d96 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
