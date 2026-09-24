// d183 · 返修 I1～I7（隔离审查员 2026-09-23 用桩真调查出）：每条按复现调用写断言。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const aic = async (who, ev) => { as(who); return ai.main(ev); };
const deep = (v, bad2) => { const s = JSON.stringify(v || {}); return bad2.filter(k => s.indexOf(k) >= 0); };

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' },
    { _id: 'u-g1', _openid: 'o-g1', name: '李员工', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'staff' }
  ];
  S.plans = [
    { _id: 'p1', _openid: 'o-g', status: 'approved', exported: true, schemeCode: 'JH-1', customerName: '山西立昂钢铁有限公司', orgUnit: '天津分公司', salesOpenid: 'o-s', salesManager: '杨晓锋',
      reviewBy: '马超', reviewNote: '内部：账期紧盯着点', confirmBy: '杨晓锋', stBy: '马超', stCode: 'approved', stHist: [{ from: 'pending_approval', to: 'approved', by: '马超', role: 'boss', reason: '内部：先放' }],
      orderIds: ['oT'], rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }], totalWeight: 23.427, createTime: new Date(), logs: [{ by: '马超', act: '批准' }] },
    { _id: 'p2', _openid: 'o-g', status: 'pending', schemeCode: 'JH-2', customerName: '山西立昂钢铁有限公司', orgUnit: '天津分公司', salesOpenid: 'o-s', rows: [], totalWeight: 1, createTime: new Date(), logs: [] }
  ];
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  S.orders = [
    { _id: 'oT', code: 'SJTH-T', mode: 'out', date: today, truck: '晋LA0446', planId: 'p1', party: '天津大客户', customerName: '天津大客户', orgUnit: '天津分公司', salesOpenid: 'o-s', voided: false,
      exported: true, wbConfirmed: true, wxStatus: 'done', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', settleStatus: 'settled', editCount: 1, lastEdit: { at: new Date() },
      totalSale: 99999, items: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9, salePrice: 4268, truck: '晋LA0446' }], unsealed: true, unsealAt: new Date(0),
      actualAlerts: [{ spec: 'Φ14' }], actualAlertAt: new Date(), logs: [] },
    { _id: 'oD', code: 'ZF-T', mode: 'direct', date: today, party: '天津直发客户', orgUnit: '天津分公司', salesOpenid: 'o-s', voided: false, settleStatus: 'settled', saleSettleStatus: 'none',
      items: [{ spec: 'Φ16', weight: 5, salePrice: 4111, costPrice: 3000 }], logs: [] },
    { _id: 'oI', code: 'RK-1', mode: 'in', date: today, truck: '晋LA0446', party: '山西建龙实业', voided: false, items: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9, truck: '晋LA0446' }], logs: [] }
  ];
  S.requests = []; S.oplogs = []; S.counters = []; S.customer_stock_jobs = [];
  ['ailogs', 'aipredicts', 'aidocs', 'aidaily', 'prices'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }];
  S.aichecks = [{ _id: 'risk_p2', type: 'risk', planId: 'p2', hits: [{ text: '低于保本价' }], text: '低于保本价 3050' }, { _id: 'pl1', type: 'plate', orderId: 'oT', truck: '晋LA0446', status: 'match' }];
  console.log('\n【d183】隔离返修 I1～I7');
  const INNER = ['马超', '内部：', 'reviewBy', 'confirmBy', 'stBy', 'stHist', 'orderIds', 'orgUnit', 'salesOpenid', '天津分公司'];

  console.log('\nI1 / I2 客户的计划');
  let r = await call('o-g1', { action: 'myPlans' });
  ok(r.ok && r.data.length === 2, '（员工看到公司两张计划）');
  ok(deep(r.data, INNER).length === 0, 'I1 myPlans 客户分支白名单：查不到内部人名 / 批注 / 变更史 / 出库单 id / 单位 / 归属（漏：' + deep(r.data, INNER).join('、') + '）');
  ok(r.data[0].salesName === '杨晓锋' && r.data[0].st && r.data[0].st.code, '对接业务经理照给、统一状态照给（st 客户口径）');
  r = await call('o-g', { action: 'qPlanDoc', id: 'p1' });
  ok(r.ok && r.data.plan.reviewNote === '', 'I2 qPlanDoc 批准时的批注不给客户（只在驳回时给）');

  console.log('\nI3 分公司领导的钱类列表');
  for (const a of ['qSaleUninvoiced', 'qSaleUnsettled', 'qEditedSince']) {
    r = await call('o-bE', { action: a });
    ok(r.ok && deep(r.data, ['天津大客户', '天津直发客户', '99999', '4268']).length === 0, 'I3 ' + a + '：别单位的客户和金额拿不到');
  }
  r = await call('o-b', { action: 'qSaleUnsettled' });
  ok(r.ok && JSON.stringify(r.data).includes('天津直发客户'), '（公司领导照看全部）');
  r = await call('o-bE', { action: 'qSettled' });
  const dD = (r.data || []).find(o => o._id === 'oD') || {};
  ok(r.ok && !dD.party && !dD.salesOpenid && !JSON.stringify(dD).includes('4111'), 'I3 qSettled：别单位的直发单只留实物字段（没有客户、售价、归属）');

  console.log('\nI4 工作量');
  r = await call('o-bE', { action: 'qTrace', start: today, end: today });
  ok(!r.ok, 'I4 分公司领导看不了全公司工作量（' + (r.msg || '') + '）');
  r = await call('o-b', { action: 'qTrace', start: today, end: today });
  ok(r.ok, '公司领导照看');

  console.log('\nI5 / I7 车辆');
  r = await call('o-p', { action: 'qVehicle', truck: '晋LA0446' });
  ok(r.ok && r.data.trips.every(t => t.dir === 'in') && !JSON.stringify(r.data).includes('天津大客户'), 'I5 物采在车辆页只看入库趟');
  r = await call('o-p', { action: 'qTruckHint', truck: '晋LA0446' });
  ok(r.ok && !JSON.stringify(r.data || {}).includes('天津'), 'I5 物采的输车号带出也只取入库趟');
  r = await call('o-g', { action: 'qVehicle', truck: '晋LA0446' });
  ok(r.ok && r.data.trips.length === 1 && !('code' in r.data.trips[0]), 'I7 客户的趟不给单号');

  console.log('\nI7 待办按本单位');
  r = await call('o-bE', { action: 'qTodo' });
  ok(r.ok && !r.data.mine.some(x => /解封后还没改|实发和计划对不上/.test(x.label)), 'I7 分公司领导：别单位的「解封没改」「实发对不上」不算进来');
  r = await call('o-b', { action: 'qTodo' });
  ok(r.ok && r.data.mine.some(x => /解封后还没改/.test(x.label)) && r.data.mine.some(x => /实发和计划对不上/.test(x.label)), '公司领导照算');

  console.log('\nI6 / I7 AI');
  r = await aic('o-bE', { action: 'qRisk', planIds: ['p2'] });
  ok(r.ok && r.data.length === 0, 'I6 qRisk：别单位计划的风险（保本价）不给分公司领导');
  r = await aic('o-bE', { action: 'approveRisk', planId: 'p2' });
  ok(!r.ok, 'I6 approveRisk：别单位的计划拒');
  { const rN = await aic('o-bE', { action: 'approveRisk', planId: 'NO-SUCH-PLAN' });   // 2026-09-24 C7 批 E4：别单位的和不存在的同一句，试不出存在
    ok(!r.ok && !rN.ok && r.msg === '无权限或不存在' && rN.msg === r.msg, 'E4 approveRisk：别单位的「' + r.msg + '」、不存在的「' + rN.msg + '」同一句'); }
  r = await aic('o-b', { action: 'qRisk', planIds: ['p2'] });
  ok(r.ok && r.data.length === 1, '公司领导照看');
  r = await aic('o-bE', { action: 'qChecks', orderIds: ['oT'] });
  ok(r.ok && r.data.length === 0, 'I7 qChecks：别单位单子的车牌核对不给分公司领导');
  r = await aic('o-bE', { action: 'aiStats' });
  ok(!r.ok, 'I7 aiStats 只给公司领导和运维');
  r = await aic('o-g1', { action: 'approveRisk', planId: 'p2' });
  ok(r.ok && r.data.queued, 'I7 approveRisk 客户按公司：员工也能给本公司的计划排风险（只回已排队）');

  console.log(bad ? ('\n❌ d183 有 ' + bad + ' 处不对') : '\n✅ d183 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
