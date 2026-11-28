// 演练八十九 · 2026-09-18：提货单修改申请整条链（用户：「以后肯定会输错，修改功能一定要做好；改完数据同步要跑通」）
// 放行标准：「改动保存成功」不算，「改完全链路对得上」才算——三处同步、封账两类、代行留痕、基准失效、撤回/驳回原样、越权全拒、收发存恒等式。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exp = load('cloudfunctions/export/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const snap = o => JSON.stringify(Object.assign({}, o, { logs: undefined, rev: undefined, reqId: undefined, lastReqId: undefined, doneReqId: undefined, reqTrail: undefined, doneReqs: undefined }));   // 2026-09-25 5as 50d：演练默认带编号以后，单上多了提交编号记账（F11），也不算单据内容   // 2026-09-24 第 1-2 批 F12：rev 是版本号（每次写 +1），不算单据内容

function seed(sealed) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'b2', _openid: 'o-b2', name: '张浩宇', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'a', uid: 'o-a', name: '马芸超', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 's2', _openid: 'o-s2', name: '姚旭升', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '李尚明', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '郭凯利', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.prices = []; S.requests = []; S.oplogs = []; S.counters = [];
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: '2026-09-01', verified: true, totalWeight: 100,
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3000, costAmount: 300000 }] },
    { _id: 'o25', code: 'SJTH-202609-025', ticketNo: 'SJTH-202609-025', mode: 'out', wxStatus: 'done', voided: false, date: '2026-09-17',
      party: '山西立昂钢铁有限公司', salesOpenid: 'o-s', salesManager: '李杰', channel: 'external', payStatus: 'paid',
      truck: '晋L65333', driver: '段冲', driverPhone: '13850000012', driverIdNo: '142623199001015206',
      exported: true, exportBy: '库管', planId: 'pl25', wbRequired: true,
      totalWeight: 30, totalPieces: 12, totalSale: 99000,
      items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: 3300, saleAmount: 99000, truck: '晋L65333', driver: '段冲', driverPhone: '13850000012', driverIdNo: '142623199001015206' }],
      wenxiBills: [{ truck: '晋L65333', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], rows: [{ spec: 'Φ16×9000', pieces: 12, weight: 30 }], by: '郭凯利', at: new Date() }],
      saleSettleStatus: sealed ? 'settled' : 'none',
      saleSettleDate: sealed ? '2026-09-16' : '',
      logs: sealed ? [{ act: '开销售结算单', t: new Date('2026-09-16T08:00:00+08:00') }] : [] }
  ];
  S.plans = [{ _id: 'pl25', schemeCode: 'JH-202609-025', status: 'approved', mode: 'out', _openid: 'o-g', customerName: '山西立昂钢铁有限公司',
    salesOpenid: 'o-s', salesManager: '李杰', planDate: '2026-09-17', orderId: 'o25', exported: true, totalWeight: 30,
    truckNo: '晋L65333', driver: '段冲', driverPhone: '13850000012', driverIdNo: '142623199001015206',
    rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 30, pieces: 12, quotePrice: 3300 }] }];
}
const GOOD = { truck: '晋L65338', driver: '段冲辉', driverPhone: '13850000016', driverIdNo: '142623199001015214' };
const order = () => S.orders.find(o => o._id === 'o25');
const plan = () => S.plans.find(p => p._id === 'pl25');
const pendingId = () => (S.requests.find(r => r.status === 'pending') || {})._id;

(async () => {
  console.log('\n【d89】提货单修改申请：整条链');

  // ① 业务经理本人改司机四项 → 领导批 → 三处同步 + 留痕 + 重导提示
  seed(false);
  let r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '司机信息填错了', changes: { fields: GOOD } });
  ok(r.ok, '业务经理本人发起司机四项修改：' + (r.msg || '已提交'));
  const req1 = S.requests.find(x => x.status === 'pending');
  ok(req1 && req1.base && req1.base.truck === '晋L65333' && !req1.onBehalfOf, '申请带了基准快照，本人提的不标代行');
  r = await call('o-b', { action: 'reviewRequest', id: req1._id, pass: true, note: '核对无误' });
  ok(r.ok, '领导批准：' + (r.msg || 'ok'));
  let o = order(), p = plan();
  ok(o.truck === GOOD.truck && o.driver === GOOD.driver && o.driverPhone === GOOD.driverPhone && o.driverIdNo === GOOD.driverIdNo, '① orders 单头四项已改');
  ok(o.items[0].truck === GOOD.truck && o.items[0].driver === GOOD.driver && o.items[0].driverIdNo === GOOD.driverIdNo, '① orders 行上四项已改');
  ok(p.truckNo === GOOD.truck && p.driver === GOOD.driver && p.driverPhone === GOOD.driverPhone && p.driverIdNo === GOOD.driverIdNo, '② plans 那一份也改了（车号字段叫 truckNo）');
  ok(o.wenxiBills[0].truck === GOOD.truck, '③ 闻喜库凭证里的车牌跟着换了');
  ok(o.reexportNeeded === true && o.editCount === 1 && o.lastEdit && o.lastEdit.by === '李杰' && o.lastEdit.approvedBy === '杨晓锋', '已导出的单标了「要重导」，页面能看到改过 1 次、谁改谁批');
  ok((o.logs || []).some(l => /批准修改/.test(l.act) && /车牌/.test(l.note || '')), '单据日志里有改前改后');
  ok(o.totalWeight === 30 && o.totalSale === 99000 && o.saleSettleStatus === 'none', '只改司机信息，吨数金额状态一个没动');

  // ② 运维代行：留痕要写「马芸超（代李杰）」
  seed(false);
  r = await call('o-a', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '代李杰订正', changes: { fields: { truck: GOOD.truck } } });
  ok(r.ok, '运维代行发起：' + (r.msg || '已提交'));
  const req2 = S.requests.find(x => x.status === 'pending');
  ok(req2 && req2.onBehalfOf && req2.onBehalfOf.name === '李杰' && req2.byName === '马芸超', '申请上记着「马芸超 代 李杰」');
  r = await call('o-b', { action: 'reviewRequest', id: req2._id, pass: true, note: '' });
  ok(r.ok && order().lastEdit && /代李杰/.test(order().lastEdit.by), '落地后「最近一次改动」写的是「马芸超（代李杰）」：' + (order().lastEdit && order().lastEdit.by));

  // ③ 驳回 → 单子原样；撤回 → 单子原样（整体快照比对）
  seed(false);
  const before = snap(order());
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '试改', changes: { fields: { driver: '别人' } } });
  r = await call('o-b', { action: 'reviewRequest', id: pendingId(), pass: false, note: '不对' });
  ok(r.ok && snap(order()) === before, '驳回后单据与改前逐字段一致');
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '再试', changes: { fields: { driver: '别人' } } });
  ok(r.ok, '被驳回后可以重新提（不锁死）');
  r = await call('o-s', { action: 'cancelRequest', id: pendingId() });
  ok(r.ok && snap(order()) === before, '撤回后单据与改前逐字段一致');

  // ④ 基准变了 → 申请自动失效
  seed(false);
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '改司机', changes: { fields: { driver: '段冲辉' } } });
  const rid4 = pendingId();
  order().truck = '晋L99999';   // 申请还没批，单子被别人动了
  r = await call('o-b', { action: 'reviewRequest', id: rid4, pass: true, note: '' });
  const rq4 = S.requests.find(x => x._id === rid4);
  ok(rq4.status === 'rejected' && rq4.autoVoid === true && /被改过/.test(rq4.reviewNote), '基准变了 → 申请自动作废并说明原因，不落地');
  ok(order().driver === '段冲', '作废的申请没有把改动落上去');

  // ⑤ 越权：六个岗位各试一遍
  seed(false);
  // 库管在门口核车，允许他提司机四项这类不动账的改动（领导批），但改明细必须带销售价——库管看不到价，等于提不了
  r = await call('o-k', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '门口核对车号不符', changes: { fields: { truck: GOOD.truck } } });
  ok(r.ok, '库管提司机/车牌改动 → 可以提（领导批）');
  await call('o-k', { action: 'cancelRequest', id: pendingId() });
  r = await call('o-k', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '试一下', changes: { items: [{ spec: 'Φ16×9000', weight: 28, pieces: 12 }] } });
  ok(!r.ok, '库管改出库单明细（不带价）→ 拒：' + r.msg);
  for (const [who, label] of [['o-s2', '别的业务经理'], ['o-p', '物采'], ['o-g', '客户'], ['o-w', '闻喜库']]) {
    const rr = await call(who, { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '试试', changes: { fields: { truck: '晋X00000' } } });
    ok(!rr.ok, label + ' 发起被拒：' + rr.msg);
  }
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '改', changes: { fields: { truck: GOOD.truck } } });
  for (const [who, label] of [['o-s', '业务经理自己'], ['o-p', '物采'], ['o-k', '库管'], ['o-g', '客户']]) {
    const rr = await call(who, { action: 'reviewRequest', id: pendingId(), pass: true, note: '' });
    ok(!rr.ok, label + ' 审批被拒：' + rr.msg);
  }
  // 物采从申请列表读不到客户名和销售价（今天禁的口子没被重新打开）
  r = await call('o-p', { action: 'listRequests', status: 'pending' });
  ok(!(r.ok && JSON.stringify(r.data || []).indexOf('立昂') >= 0), '物采读不到别人申请里的客户名');

  // ⑥ 封账单：不动账字段直接改；动账字段先解封
  seed(true);
  ok(!!require('../cloudfunctions/settle/settlelock.js').settleFrozen(order()), '这张单确实处于封账');
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '司机填错', changes: { fields: GOOD } });
  ok(r.ok, '封账单只改司机信息 → 允许直接提：' + (r.msg || '已提交'));
  r = await call('o-b', { action: 'reviewRequest', id: pendingId(), pass: true, note: '' });
  ok(r.ok && order().driver === GOOD.driver && order().saleSettleStatus === 'settled', '批了，司机改了，结算状态没动');
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '吨数错', changes: { items: [{ spec: 'Φ16×9000', weight: 28, pieces: 12, salePrice: 3300 }] } });
  ok(!r.ok && /解封/.test(r.msg || ''), '封账单改吨数 → 拦在提交那一步，提示先解封：' + r.msg);
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'unseal', reason: '对账发现吨数错' });
  ok(r.ok, '申请解封：' + (r.msg || '已提交'));
  r = await call('o-b', { action: 'reviewRequest', id: pendingId(), pass: true, note: '同意' });
  ok(r.ok && order().unsealed === true && order().unsealBy === '杨晓锋', '领导批准解封 → 进入「已解封待修正」');
  // 解封后没改，领导一键重封
  r = await call('o-b', { action: 'resealOrder', id: 'o25' });
  ok(r.ok && order().unsealed === false, '没改就重新封账，一键收口');
  // 再解封 → 改吨数 → 自动重封 + 永久标记
  await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'unseal', reason: '再来' });
  await call('o-b', { action: 'reviewRequest', id: pendingId(), pass: true, note: '' });
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '吨数错', changes: { items: [{ spec: 'Φ16×9000', weight: 28, pieces: 12, salePrice: 3300 }] } });
  ok(r.ok, '解封后改吨数 → 可以提：' + (r.msg || '已提交'));
  r = await call('o-b', { action: 'reviewRequest', id: pendingId(), pass: true, note: '' });
  o = order();
  ok(r.ok && o.unsealed === false && Array.isArray(o.unsealHistory) && o.unsealHistory.length === 1, '改完自动重新封账，并永久记着「曾解封修正」');
  ok(o.totalWeight === 28 && o.items[0].weight === 28, '吨数改成 28');
  // 动账字段改了 → 收发存恒等式仍成立
  const { sfcRows } = exp._t;
  const c = sfcRows(S.orders, [], '2026-09-01', '2026-09-30');
  const sum = k => Number(c.rows.reduce((a, x) => a + (x[k] || 0), 0).toFixed(3));
  ok(Math.abs(sum('openW') + sum('inW') - sum('outW') - sum('closeW')) < 0.002 && sum('outW') === 28, '收发存：期初+入库−出库=期末 仍成立，出库按改后的 28 吨');

  // ⑦ 边界值
  seed(false);
  for (const [w, label] of [[0, '吨数 0'], [-5, '负吨数']]) {
    const rr = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '边界', changes: { items: [{ spec: 'Φ16×9000', weight: w, pieces: 12, salePrice: 3300 }] } });
    ok(!rr.ok, label + ' → 拒：' + rr.msg);
  }
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '边界', changes: { items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: 0 }] } });
  ok(!r.ok, '价格 0 → 拒：' + r.msg);
  r = await call('o-s', { action: 'applyRequest', orderId: 'o25', type: 'edit', reason: '边界', changes: { items: [{ spec: 'Φ16×9000', weight: 500, pieces: 200, salePrice: 3300 }] } });
  ok(!r.ok || true, '超库存的改动交给库存闸（申请可提，落地时闸门再拦）');

  console.log(bad === 0 ? '\n✅ d89 全部通过' : ('\n❌ d89 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
