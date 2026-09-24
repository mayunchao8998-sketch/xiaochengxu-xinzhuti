// d168 · 待办 3.4：按钮只显示「当前角色 + 单位范围 + 当前状态」能做的——取自权限状态表（2026-09-23）
// 服务端给每张单 acts（permtable.actionsFor），页面只认 acts；服务端再读表拦一道（岗位 + 范围）。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-s2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-bT', _openid: 'o-bT', name: '天津领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '天津分公司' },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' }
  ];
  const plan = (id, st, extra) => Object.assign({ _id: id, _openid: 'o-g', status: st, schemeCode: 'JH-' + id, customerName: '山西立昂钢铁有限公司', orgUnit: '电商分公司',
    salesOpenid: 'o-s', salesManager: '杨晓锋', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }], totalWeight: 23.427, createTime: new Date(), logs: [] }, extra || {});
  S.plans = [plan('pc', 'customer_submitted', { salesOpenid: '' }), plan('pp', 'pending'), plan('pa', 'approved', { exported: false }),
             plan('px', 'approved', { exported: true, orderId: 'o1', orderIds: ['o1'] })];
  S.orders = [{ _id: 'o1', code: 'SJTH-1', mode: 'out', planId: 'px', orgUnit: '电商分公司', salesOpenid: 'o-s', exported: true, wbConfirmed: true, wxStatus: 'done',
    saleSettleStatus: 'none', voided: false, items: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9, salePrice: 3200 }], logs: [] }];
  S.requests = []; S.oplogs = []; S.counters = [];
  S.customer_stock_jobs = [{ _id: 'cs_1', code: 'KC-1', direction: 'in', status: 'pending_approval', currentRole: 'boss', customerOpenid: 'o-g', company: '山西立昂钢铁有限公司', rows: [], createTime: new Date(), logs: [] }];
  console.log('\n【d168】按钮取自权限表（3.4）');

  console.log('\n① 服务端给 acts');
  const acts = async (who, ev, id, key) => { const r = await call(who, ev); const d = (r.data || []).find ? r.data.find(x => x._id === id) : null; return d ? (d[key || 'acts'] || []) : null; };
  ok((await acts('o-s', { action: 'qPlans', status: 'customer_submitted' }, 'pc')).join() === 'confirmPlan,rejectCustomerPlan', '业务经理看认领池：确认 / 退回');
  ok((await acts('o-b', { action: 'qPlans', status: 'pending' }, 'pp')).join() === 'reviewPlan', '公司领导看待审批：审批');
  ok((await acts('o-k', { action: 'qPlans', status: 'pending' }, 'pp')).length === 0, '库管看待审批：没有动作');
  ok((await acts('o-k', { action: 'qPlans', status: 'approved' }, 'pa')).join() === 'markPlanExported', '库管看已批未导：导出提货单');
  // 2026-09-24 C2 批 1-3（C10 10-4）：出库单上「申请修改」也进了表——本人名下的单同时有这一项
  ok((await acts('o-s', { action: 'qPlans', status: 'approved' }, 'o1', 'orderActs')).join() === 'issueSaleBill,applyRequest', '业务经理本人名下、库管已确认：开销售结算单 + 申请修改（已出单的计划按出库单一条一条列）');
  ok((await acts('o-s2', { action: 'qPlans', status: 'approved' }, 'o1', 'orderActs')) === null || (await acts('o-s2', { action: 'qPlans', status: 'approved' }, 'o1', 'orderActs')).length === 0, '别的业务经理：没有开结算');
  const cj = await call('o-b', { action: 'custStockList' });
  ok((cj.data.jobs.find(j => j._id === 'cs_1').acts || []).join() === 'reviewCustStock', '领导看客户存货待审批：审批入库');
  const ck = await call('o-k', { action: 'custStockList' });
  ok((ck.data.jobs.find(j => j._id === 'cs_1').acts || []).length === 0, '库管看同一张：没有动作');

  console.log('\n② 服务端读表拦（岗位 / 范围）');
  let r = await call('o-p', { action: 'reviewPlan', id: 'pp', pass: true });
  ok(!r.ok && /你的岗位不能「审批计划」（由领导、运维做）/.test(r.msg || ''), '物采审批计划：表拦（' + r.msg + '）');
  r = await call('o-bT', { action: 'reviewPlan', id: 'pp', pass: true });
  ok(!r.ok && r.msg === '无权限或不存在', '天津分公司领导审批电商的计划：表按单位拦（2026-09-24 返修单 3：同一句「无权限或不存在」）');
  r = await call('o-s2', { action: 'issueSaleBill', id: 'o1', rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3200 }] });
  ok(!r.ok && r.msg === '无权限或不存在', '别的业务经理开结算：表按名下拦'); /* 2026-09-24 C7 批 E4 对齐：无权与不存在一律「无权限或不存在」（NOT_YOURS / NOT_UNIT 已撤） */
  r = await call('o-s', { action: 'qPlans', status: 'pending' });
  ok(r.ok, '不在表里的动作不受影响');

  console.log('\n③ 页面只认 acts');
  ok(/wx:if="\{\{item\.canReview\}\}"/.test(R('pages/custstock/index.wxml')) && !/role === 'boss' \|\| role === 'admin'\) && item\.status/.test(R('pages/custstock/index.wxml')), '存货页：审批 / 导出 / 确认不再自己判岗位');
  // 2026-09-23 待办 C1：列表卡只留一颗高频动作（驳回 / 退回客户进详情，详情按服务端 acts 出）
  ok(/wx:if="\{\{!p\.done && p\.canReview\}\}"/.test(R('pages/planapprove/index.wxml')), '审批页：批准取自 acts');
  ok(/wx:if="\{\{item\.canClaim && !item\.done\}\}"/.test(R('pages/salesplan/index.wxml')), '计划池：确认取自 acts');
  const PW = R('pages/planexport/index.wxml');
  ok(/wx:if="\{\{p\.canExport\}\}"/.test(PW) && /p\.canConfirmBill/.test(PW) && /p\.canSale/.test(PW), '提货页：导出 / 转业务 / 开结算取自 acts');

  console.log(bad ? ('\n❌ d168 有 ' + bad + ' 处不对') : '\n✅ d168 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
