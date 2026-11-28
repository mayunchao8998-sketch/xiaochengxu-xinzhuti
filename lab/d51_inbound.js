// 演练五十一 · 2026-09-06 入库流程核实：谁能建、库存是否即时增、合计对不对、核实/采购结算归谁、作废回退。
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const stockOf = async (spec) => {
  as('o-g'); const r = await api.main({ action: 'qGuestStock' });
  const s = (r.data && r.data.specs || []).find(x => x.spec === spec);
  return s ? Number(s.left) : 0;
};

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-p', _openid: 'o-p', name: '物采员', role: 'purchase', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active' }
  ];
  S.orders = []; S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = [];
}
const inOrder = (truck, w, pcs) => ({ mode: 'in', stockOwner: '', date: '2026-08-28', party: '山西建龙实业', truck: truck,
  grade: 'HRB400E', items: [{ spec: 'Φ14×9000', grade: 'HRB400E', weight: w, pieces: pcs }] });

(async function () {
  console.log('\n======== 入库流程 ========');
  seed();

  // ① 谁能建入库单：只库管
  let r = await call('o-s', { action: 'addOrder', order: inOrder('晋A00001', 36.442, 14) });
  ok(r.ok === false && /库管/.test(r.msg || ''), '业务经理建入库单被拒：' + (r.msg || ''));
  r = await call('o-p', { action: 'addOrder', order: inOrder('晋A00001', 36.442, 14) });
  ok(r.ok === false, '物采建入库单被拒（入库单由库管登记，物采管对建龙那段）');
  r = await call('o-g', { action: 'addOrder', order: inOrder('晋A00001', 36.442, 14) });
  ok(r.ok === false, '客户建入库单被拒');

  // ② 库管建入库单 → 成、给 RK 号
  ok(await stockOf('Φ14×9000') === 0, '入库前 Φ14×9000 库存 0');
  r = await call('o-k', { action: 'addOrder', order: inOrder('晋A00001', 36.442, 14) });
  ok(r.ok === true && /^RK/.test(r.data.code || ''), '库管建入库单：成，单号 ' + (r.data && r.data.code));
  const inId = S.orders.find(o => o.mode === 'in')._id;
  const o1 = S.orders.find(o => o._id === inId);

  // ③ 库存即时增 + 合计
  ok(Math.abs(await stockOf('Φ14×9000') - 36.442) < 0.001, '入库即时增：库存 = 36.442（不用刷新，读即算）');
  ok(Math.abs(o1.totalWeight - 36.442) < 0.001, '入库单合计吨数 = 36.442');

  // ④ 核实到货：库管带凭证才行；物采不能核实；空手核实被拒
  r = await call('o-p', { action: 'verifyOrder', id: inId, photo: 'cloud://x/a.jpg' });
  ok(r.ok === false && /库管/.test(r.msg || ''), '物采核实到货被拒（核实是库管的实物活）');
  r = await call('o-k', { action: 'verifyOrder', id: inId, photo: 'x' });
  ok(r.ok === false && /凭证/.test(r.msg || ''), '库管空手核实（无云存储凭证）被拒');
  r = await call('o-k', { action: 'verifyOrder', id: inId, photo: 'cloud://env/receipt.jpg' });
  ok(r.ok === true, '库管带凭证核实到货：成');

  // ⑤ 采购结算价：物采录，库管不能录
  r = await call('o-k', { action: 'settleItem', id: inId, idx: 0, price: 3022 });
  ok(r.ok === false && /物采/.test(r.msg || ''), '库管回填采购结算价被拒（采购结算由物采录）');
  r = await call('o-p', { action: 'settleItem', id: inId, idx: 0, price: 3022 });
  ok(r.ok === true, '物采回填采购结算价：成');
  const o1b = S.orders.find(o => o._id === inId);
  ok(o1b.settleStatus === 'settled', '单行结算后整单置已结算：' + o1b.settleStatus);
  ok(Math.abs(o1b.totalCost - 36.442 * 3022) < 1, '采购成本合计 = 36.442×3022：' + o1b.totalCost);

  // ⑥ 再入一车 → 库存累加
  r = await call('o-k', { action: 'addOrder', order: inOrder('晋A00002', 20.000, 8) });
  ok(r.ok === true, '再入一车 20 吨');
  ok(Math.abs(await stockOf('Φ14×9000') - 56.442) < 0.001, '库存累加到 56.442');

  // ⑦ 作废一张入库 → 库存回落。入库单作废走「改单/作废申请→会签审批」那条流（d47 已覆盖会签），
  //    这里只验最终效果：单据一旦 voided，库存即时把它剔除（stockLeftBySpec 只算 voided≠true）。
  S.orders.find(o => o._id === inId).voided = true;
  ok(Math.abs(await stockOf('Φ14×9000') - 20.000) < 0.001, '作废后库存回落到 20.000（作废单即时剔除）');

  console.log(bad === 0 ? '\n✅ 入库流程全部通过' : ('\n❌ ' + bad + ' 处未过'));
  process.exit(bad === 0 ? 0 : 1);
})();
