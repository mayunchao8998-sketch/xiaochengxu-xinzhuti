// d129 · 追加式订正（2026-09-20，用户「改东西也要像退款一样简单」；skill §0.265）
// 已封账的单**原始记录一个字不能动**，但数不对要有活路：另记一笔反向的，原单留着。
// 这是 climit「冲减额度」和大厂退款的同一个形状——**因为不改原记录，所以不怕改坏，所以才敢做得简单。**
// 这条演练守三件事：① 门锁着（不走审批落不了库）；② 批了才落，且原单不动；③ 账认得出它是订正。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ord = id => S.orders.find(o => o._id === id);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  // 一张**已结算并封账**的出库单：settled=true 且日志里没有结算动作 → settleFrozen 认它封账
  S.orders = [{
    _id: 'O1', mode: 'out', voided: false, date: '2026-09-10', code: 'SJTH-202609-010',
    party: '山西立昂钢铁有限公司', salesOpenid: 'o-s', salesManager: '李杰',
    truck: '晋M·A3721', channel: 'external', payStatus: 'paid',
    totalWeight: 38.42, totalPieces: 16, totalSale: 126786,
    items: [{ spec: 'Φ16×9000', weight: 38.42, pieces: 16, salePrice: 3300, saleAmount: 126786, settled: true }],
    logs: []
  }];
}

(async () => {
  console.log('\n【d129】追加式订正');

  console.log('\n══ ① 直通那扇门必须是锁着的 ══');
  seed();
  let r = await call('o-s', { action: 'addOrder', order: {
    mode: 'out', truck: '晋M·A3721', date: '2026-09-10', party: '山西立昂钢铁有限公司',
    correctsOrderId: 'O1', items: [{ spec: 'Φ16×9000', weight: -2, pieces: 0, salePrice: 3300 }] } });
  ok(!r.ok && /订正要从那张单上发起/.test(r.msg || ''), 'addOrder 拒绝带 correctsOrderId 的单（那条路不走审批）');
  ok(S.orders.length === 1, '库里没有多出任何记录');

  console.log('\n══ ② 负吨数只有订正这条路能走 ══');
  r = await call('o-s', { action: 'addOrder', order: {
    mode: 'out', truck: '晋M·B0001', date: '2026-09-10', party: '山西立昂钢铁有限公司',
    items: [{ spec: 'Φ16×9000', weight: -2, pieces: 0, salePrice: 3300 }] } });
  ok(!r.ok, '普通建单仍然拦死负吨数（其余路径一条都没放宽）');

  console.log('\n══ ③ 提订正 = 提一条待审申请，不是直接落库 ══');
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '过磅少记 2 吨',
    correct: { items: [{ spec: 'Φ16×9000', weight: -2, pieces: 0, salePrice: 3300 }] } });
  ok(r.ok, '封账单可以提订正申请（这是它唯一的活路）');
  const req = S.requests[0] || {};
  ok(req.status === 'pending', '落成 pending，不是直接生效');
  ok((req.signers || []).length > 0, '带会签名单——动账的事照样领导批、强留痕');
  ok(S.orders.length === 1, '批准之前，库里一条订正记录都没有');
  ok(/订正 Φ16×9000/.test(((req.diffs || [])[0] || {}).label || ''), '领导看得到订正哪一项');
  ok(/−2\.000 吨/.test(((req.diffs || [])[0] || {}).to || ''), '看得到订正多少（带正负号和单位）');

  console.log('\n══ ④ 冲减不许超过原单（多冲出来的是无中生有的货）══');
  S.requests = [];
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '试试超额',
    correct: { items: [{ spec: 'Φ16×9000', weight: -99, pieces: 0, salePrice: 3300 }] } });
  ok(!r.ok && /冲减不能超过/.test(r.msg || ''), '冲减超过原单吨数 → 拒');
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '规格不在原单上',
    correct: { items: [{ spec: 'Φ20×12000', weight: -1, pieces: 0, salePrice: 3300 }] } });
  ok(!r.ok && /原单里没有/.test(r.msg || ''), '订正只能针对原单上有的规格');

  console.log('\n══ ⑤ 批了才落，而且原单一个字不动 ══');
  seed();
  await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '过磅少记 2 吨',
    correct: { items: [{ spec: 'Φ16×9000', weight: -2, pieces: 0, salePrice: 3300 }] } });
  const before = JSON.stringify(ord('O1').items);
  const rid = S.requests[0]._id;
  r = await call('o-b', { action: 'reviewRequest', id: rid, pass: true });
  ok(r.ok, '领导批准');
  ok(S.orders.length === 2, '落了一条新记录（不是改原来那条）');
  const nw = S.orders.find(o => o._id !== 'O1');
  ok(JSON.stringify(ord('O1').items) === before, '★ 原单 items 逐字未变 —— 这就是追加式订正的全部意义');
  ok(nw.correctsOrderId === 'O1' && nw.correctsCode === 'SJTH-202609-010', '新记录指回原单（机器认 id、人看 code）');
  ok(nw.items[0].weight === -2, '新记录是负吨数');
  ok(nw.mode === 'out' && nw.party === ord('O1').party, '同类型、同客户，账才对得上');
  ok(/订正 SJTH-202609-010/.test(nw.remark || ''), '备注里写清它是什么（导出那列要印）');
  ok((ord('O1').logs || []).some(l => /已追加订正/.test(l.act || '')), '原单留一行日志：谁批的、订正单是哪张');
  ok(ord('O1').correctedBy === nw.code, '原单标出被哪张订正了');

  console.log('\n══ ⑥ 一张单只挂一笔生效的订正，但**不许死在那儿** ══');
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '再来一笔',
    correct: { items: [{ spec: 'Φ16×9000', weight: -1, pieces: 0, salePrice: 3300 }] } });
  ok(!r.ok, '同一张单第二次订正被拦（否则"现在到底多少吨"要把一串记录加起来）');
  ok(/先撤销它，再重新订正/.test(r.msg || ''), '★ 拒绝的同时给出路 —— 不是「不能再订正」，是「先撤销、再重来」');
  ok(ord('O1').correctedWeight === -2 && ord('O1').correctedId, '原单记下订正了多少吨、是哪一笔（界面要说「订正过一笔（−2.000 吨）」）');

  console.log('\n══ ⑦ 撤销订正：走审批、留痕、撤完能重来 ══');
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'uncorrect', reason: '订正填错了，撤销重来' });
  ok(r.ok, '能提「撤销订正」');
  const uid = (S.requests.find(x => x.type === 'uncorrect') || {})._id;
  ok(!!uid && S.requests.find(x => x._id === uid).status === 'pending', '同样落 pending，不是说撤就撤');
  const corrId = ord('O1').correctedId;
  r = await call('o-b', { action: 'reviewRequest', id: uid, pass: true });
  ok(r.ok, '领导批准撤销');
  ok(S.orders.find(o => o._id === corrId).voided === true, '那笔订正被**作废**，不是删掉——两笔都留着，谁订正谁撤的全在日志里');
  ok(!ord('O1').correctedBy, '原单回到「可订正」');
  ok((ord('O1').logs || []).some(l => /已撤销订正/.test(l.act || '')), '原单留一行「已撤销订正」');
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '这次填对了',
    correct: { items: [{ spec: 'Φ16×9000', weight: -3, pieces: 0, salePrice: 3300 }] } });
  ok(r.ok, '★ 撤完能重新订正 —— 他想怎么犯怎么犯，随时奉陪');

  console.log('\n══ ⑧ 没订正过的单不给撤销（别造一个点了必被拒的按钮）══');
  seed();
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'uncorrect', reason: '试试' });
  ok(!r.ok && /没有生效的订正/.test(r.msg || ''), '没有订正时提撤销 → 拒');

  console.log('\n══ ⑨ 未封账的单不走这条路（那边有更短的路）══');
  seed();
  ord('O1').items[0].settled = false;
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'correct', reason: '未封账试一下',
    correct: { items: [{ spec: 'Φ16×9000', weight: -2, pieces: 0, salePrice: 3300 }] } });
  ok(!r.ok && /直接提交修改申请/.test(r.msg || ''), '未封账 → 指回更短的那条路，不给他两条都能走');

  console.log(bad ? `\n❌ d129 有 ${bad} 处不对` : '\n✅ d129 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
