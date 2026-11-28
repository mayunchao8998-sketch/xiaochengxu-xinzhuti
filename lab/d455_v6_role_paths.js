// d455 · 2026-09-28 代码：V6 七类岗位路径表（第十二轮；Codex 上线前未闭环清单 二-2）——路径表里本地能模拟、原来没有专项演练的三段
// ① 业务经理代录计划：直接进「待审批」、处理人领导（客户提的才先到业务经理）
// ② 确认后撤回：客户申请撤回 → 领导批准 → 计划「已取消」、出库单作废；同一申请再批、再申请一次都拒（重复提交）
// ③ 2026-09-28 0929 定版候选 5（P1，用户 09-28 定）：结算页「补录登记」入口本版撤掉——结算页（含生成的 logic.js、pg-settle 模块）没有 createOne、没有这个按钮；结算弹层 settle-sheet（发票弹层转结算打开）同样撤掉；
//    服务端规则不变：物采直调建直发单仍被拒、提示原话、库里不多一张；业务经理照常能建
const path = require('path');
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ST = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'state12.js'));
let bad = 0;
const mk = x => String(x || '').replace(/[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{4,6}/g, '〔车牌〕');   // 服务端原话里的车牌不打印
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const plan = id => S.plans.find(p => p._id === id);
const CO = '甲客户公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'active', company: CO, companyKey: CO, orgUnit: '贸易分公司' },
    { _id: 'u-s', _openid: 'o-s', name: '经理甲', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-b', _openid: 'o-b', name: '领导甲', role: 'boss', status: 'active' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK20260913-01', mode: 'in', date: '2026-09-13', voided: false, settleStatus: 'none',
    items: [{ spec: 'Φ14×9000', pieces: 100, weight: 260.30 }], totalWeight: 260.30, logs: [] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
}
const truck = () => ({ truckNo: '晋A00001', driver: '司机甲', driverPhone: '13850000002', driverIdNo: '142522199001011234', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] });
const base = extra => Object.assign({ action: 'submitPlan', salesManager: '经理甲', projectName: '项目', address: '山西省运城市闻喜县', trucks: [truck()] }, extra || {});

(async function () {
  console.log('\n【d455】V6 路径表补测');

  console.log('\n① 业务经理代录');
  seed();
  let r = await call('o-s', base({ customerName: CO }));
  const sp = plan(r.data && r.data.id);
  const st1 = sp && ST.of('plan', sp);
  ok(r.ok && sp && sp.status === 'pending', '业务经理录的计划：直接「待审批」' + (r.ok ? '' : '：' + mk(r.msg)));
  ok(st1 && st1.role === 'boss' && st1.code === 'pending_approval', '状态表：处理人领导（' + (st1 && st1.code + '/' + st1.role) + '）');
  r = await call('o-g', base());
  const gp = plan(r.data && r.data.id);
  const st2 = gp && ST.of('plan', gp);
  ok(r.ok && st2 && st2.role === 'sales' && gp.status === 'customer_submitted', '反证：客户提的先到业务经理（' + (st2 && st2.code + '/' + st2.role) + '）');

  console.log('\n② 确认后撤回');
  seed();
  r = await call('o-g', base());
  const pid = r.data && r.data.id;
  r = await call('o-s', { action: 'confirmPlan', planId: pid, projectName: '项目', address: '山西省运城市闻喜县', salesManager: '经理甲', trucks: [truck()] });
  ok(r.ok && plan(pid).status === 'pending', '业务经理确认 → 待审批' + (r.ok ? '' : '：' + mk(r.msg)));
  r = await call('o-g', { action: 'cancelMyPlan', planId: pid });
  ok(!r.ok, '确认后客户不能直接撤（要走申请）' + (r.ok ? '' : '：' + mk(r.msg)));
  r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  const oid = r.data && (r.data.orderId || (r.data.orderIds || [])[0]);
  ok(r.ok && plan(pid).status === 'approved' && !!oid, '领导批准、建出库单' + (r.ok ? '' : '：' + mk(r.msg)));
  r = await call('o-g', { action: 'applyPlanWithdraw', planId: pid, reason: '项目推迟' });
  ok(r.ok, '客户申请撤回' + (r.ok ? '' : '：' + mk(r.msg)));
  const r2 = await call('o-g', { action: 'applyPlanWithdraw', planId: pid, reason: '项目推迟' });
  ok(!r2.ok && S.requests.filter(q => q.planId === pid && q.type === 'withdraw').length === 1, '再申请一次：拒，申请只有一条' + (r2.ok ? '' : '（' + mk(r2.msg) + '）'));
  const req = S.requests.find(q => q.planId === pid && q.type === 'withdraw');
  const stq = req && ST.of('request', req);
  ok(stq && stq.role === 'boss', '撤回申请：处理人领导（' + (stq && stq.code + '/' + stq.role) + '）');
  r = await call('o-b', { action: 'reviewRequest', id: req && req._id, pass: true, note: '同意' });
  const p2 = plan(pid), o2 = S.orders.find(o => o._id === oid);
  const st3 = p2 && ST.of('plan', p2);
  ok(r.ok && p2.status === 'canceled' && p2.withdrawn === true && st3.code === 'canceled' && st3.done, '领导批准撤回：计划「已取消」、标撤回、状态表算办结' + (r.ok ? '' : '：' + mk(r.msg)));
  ok(o2 && o2.voided === true, '随计划的出库单作废');
  const r3 = await call('o-b', { action: 'reviewRequest', id: req && req._id, pass: true, note: '同意' });
  ok(!r3.ok, '同一申请再批一次：拒' + (r3.ok ? '' : '（' + mk(r3.msg) + '）'));

  console.log('\n③ 结算页和结算弹层撤掉「补录登记」入口');
  const fs = require('fs'), MP = path.join(__dirname, '..', 'miniprogram');
  ['pages/settle/index.wxml', 'pages/settle/index.js', 'pages/add-tool/logic-settle.js', 'pages/add-tool/pg-settle/index.wxml', 'pages/add-tool/sheets/settle-sheet/index.wxml', 'pages/add-tool/sheets/settle-sheet/index.js'].forEach(f => {
    const t = fs.readFileSync(path.join(MP, f), 'utf8');
    ok(!/createOne|补录登记/.test(t), f + '：没有 createOne、没有「补录登记」');
  });
  seed();
  const pre = { mode: 'direct', truck: '晋A00002', date: '2026-09-20', party: '乙项目', amount: 30000, items: [{ spec: 'Φ14×9000', weight: 9.5, salePrice: 3200 }], address: '山西省运城市闻喜县' };
  const n0 = S.orders.length;
  r = await call('o-p', { action: 'addOrder', order: pre });
  ok(!r.ok && r.msg === '出库单与直发单由业务经理登记' && S.orders.length === n0, '物采直调建直发单：拒、提示原话、库里不多一张（' + (r.ok ? '没拒' : mk(r.msg)) + '）');
  r = await call('o-s', { action: 'addOrder', order: pre });
  ok(r.ok && S.orders.length === n0 + 1, '反证：业务经理用同一份单能建' + (r.ok ? '' : '（没建成）'));   // 服务端原话可能带车牌，不打印

  console.log('\n' + (bad ? '❌ d455 失败 ' + bad + ' 项' : '✅ d455 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
