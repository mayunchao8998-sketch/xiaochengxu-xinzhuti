// d235 · 2026-09-24 审核插件（F10 前先加闸）：removeUser / 运维批量退役——名下有在途单一律拒「名下还有进行中的单子，先交接再操作」，不改 removed
// 在途 = 计划没走完、出库 / 直发单没作废也没开销售结算、客户存货单在办、本人提的申请待批。完整交接在 F10 批
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MSG = '名下还有进行中的单子，先交接再操作';
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const Uo = id => S.users.find(u => u._id === 'u-' + id);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('sA', 'sales', { orgUnit: '公司领导' }), U('sB', 'sales', { orgUnit: '公司领导' }), U('sC', 'sales', { orgUnit: '公司领导' }), U('sD', 'sales', { orgUnit: '公司领导' }),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('k', 'keeper'), U('k2', 'keeper')];
  S.plans = [{ _id: 'P1', _openid: 'o-sA', salesOpenid: 'o-sA', byRole: 'sales', status: 'approved', exported: false, rows: [], trucks: [], logs: [] },
    { _id: 'P2', _openid: 'o-sB', salesOpenid: 'o-sB', byRole: 'sales', status: 'approved', exported: true, rows: [], trucks: [], logs: [] }];
  S.orders = [{ _id: 'O2', mode: 'out', salesOpenid: 'o-sB', voided: false, saleSettleStatus: 'settled', items: [], logs: [] },
    { _id: 'O3', mode: 'out', salesOpenid: 'o-sC', voided: false, saleSettleStatus: 'none', items: [], logs: [] }];
  S.customer_stock_jobs = [{ _id: 'cs1', customerOpenid: 'o-g', companyKey: A, status: 'wenxi_pending', rows: [], logs: [] }];
  S.requests = [{ _id: 'R1', _openid: 'o-k2', status: 'pending', kind: 'order', orderId: 'O2' }];
  S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
(async () => {
  console.log('\n【d235】有在途单不许删人 / 退役');
  seed();
  for (const [id, why] of [['sA', '计划已批准还没导出'], ['sC', '出库单还没开销售结算'], ['g', '客户存货单在办'], ['k2', '本人提的申请待批']]) {
    as('o-a'); const r = await api.main({ action: 'removeUser', id: 'u-' + id });
    ok(!r.ok && r.msg === MSG && Uo(id) && Uo(id).status === 'active', '★ ' + why + '：拒「' + r.msg + '」，状态没改（' + (Uo(id) || {}).status + '）');
  }
  as('o-a'); let r = await api.main({ action: 'removeUser', id: 'u-sB' });
  ok(r.ok && (!Uo('sB') || Uo('sB').status === 'removed'), '计划已导出、单已结算（没在途）：照删（' + (r.data && r.data.softRemoved ? '名下有单，改停用' : '删了') + '）');
  as('o-a'); r = await api.main({ action: 'removeUser', id: 'u-sD' });
  ok(r.ok && !Uo('sD'), '什么单都没有：照删');

  console.log('\n§3.0 补');
  seed();
  // 0-2 在途记在老微信名下
  Object.assign(Uo('sD'), { oldOpenid: 'o-old-sD' });
  S.plans.push({ _id: 'P9', _openid: 'o-old-sD', salesOpenid: 'o-old-sD', byRole: 'sales', status: 'pending', rows: [], trucks: [], logs: [] });
  as('o-a'); r = await api.main({ action: 'removeUser', id: 'u-sD' });
  ok(!r.ok && r.msg === MSG && Uo('sD').status === 'active', '★ 0-2 在途记在 oldOpenid 名下：同样拒');
  // 0-8 已驳回 / 已取消 / 已作废 不算在途
  S.plans = [{ _id: 'P8', _openid: 'o-sD', salesOpenid: 'o-sD', status: 'rejected', rows: [], trucks: [], logs: [] }, { _id: 'P7', _openid: 'o-sD', salesOpenid: 'o-sD', status: 'canceled', rows: [], trucks: [], logs: [] }];
  S.orders.push({ _id: 'O8', mode: 'out', salesOpenid: 'o-sD', voided: true, saleSettleStatus: 'none', items: [], logs: [] });
  as('o-a'); r = await api.main({ action: 'removeUser', id: 'u-sD' });
  ok(r.ok && (!Uo('sD') || Uo('sD').status === 'removed'), '0-8 名下只有已驳回 / 已取消 / 已作废的：照删（' + (r.msg || 'ok') + '）');
  // 0-5 客户主账号移除有在途存货单的员工
  S.users.push(U('gs', 'guest', { company: A, companyKey: A, companyRole: 'staff' }));
  S.customer_stock_jobs.push({ _id: 'cs2', customerOpenid: 'o-gs', companyKey: A, status: 'pending_approval', rows: [], logs: [] });
  as('o-g'); r = await api.main({ action: 'removeCompanyStaff', id: 'u-gs' });
  ok(!r.ok && r.msg === MSG && Uo('gs').status === 'active', '★ 0-5 主账号移除名下有在途存货单的员工：拒');
  // 0-d 分公司领导照原权限拒
  S.users.push(U('bb', 'boss', { orgUnit: '电商分公司' }));
  as('o-bb'); r = await api.main({ action: 'removeUser', id: 'u-k' });
  ok(!r.ok && r.msg !== MSG, '0-d 分公司领导删人：照原权限拒（' + r.msg + '）');

  console.log('\n设计 d251：换岗位 / 批准改单位也查在途');
  seed();
  S.users.push(U('B', 'boss', { orgUnit: '公司领导' }));
  as('o-a'); r = await api.main({ action: 'setUserRole', id: 'u-sA', role: 'keeper', orgUnit: '电商分公司' });
  ok(!r.ok && r.msg === MSG && Uo('sA').role === 'sales', '★ 换岗位、名下有在途计划：拒，岗位没改');
  as('o-a'); r = await api.main({ action: 'setUserRole', id: 'u-sD', role: 'keeper', orgUnit: '电商分公司' });
  ok(r.ok && Uo('sD').role === 'keeper', '　没在途：照换');
  const u0 = Uo('k2').orgUnit;
  as('o-k2'); r = await api.main({ action: 'applyOrgProfile', orgUnit: u0 === '电商分公司' ? '物资贸易总部' : '电商分公司' });
  const rq = S.requests.find(q => q.kind === 'profile' && q._openid === 'o-k2');
  ok(r.ok && rq, '　库管乙提改单位申请（' + (r.msg || '已提交') + '）');
  as('o-B'); r = await api.main({ action: 'reviewRequest', id: rq && rq._id, pass: true });
  ok(!r.ok && r.msg === MSG && Uo('k2').orgUnit === u0, '★ 批准时改单位、名下还有待批的改单申请：拒，单位没改（正在批的这条资料申请本身不算在途）');
  S.requests = S.requests.filter(q => q._id !== 'R1');
  as('o-B'); r = await api.main({ action: 'reviewRequest', id: rq && rq._id, pass: true });
  ok(r.ok && Uo('k2').orgUnit !== u0, '　在途清掉以后：照批（' + (r.msg || 'ok') + '）');

  console.log('\n批量退役');
  seed();
  as('o-a'); r = await api.main({ action: 'retireUsers' });
  ok(r.ok && r.data.dryRun && ['公司领导 · 人sA', '公司领导 · 人sC', A + ' · 人g'].every(n => r.data.blocked.indexOf(n) >= 0) && r.data.blocked.some(n => / · 人k2$/.test(n)) && !r.data.blocked.some(n => /人sD/.test(n)), '体检：列出名下有在途单的人（' + (r.data && r.data.blocked.join('、')) + '）');
  as('o-a'); r = await api.main({ action: 'retireUsers', key: 'RETIRE-GO' });
  ok(!r.ok && r.msg.indexOf(MSG) === 0 && /公司领导 · 人sA/.test(r.msg) && S.users.every(u => u.status === 'active'), '★ 0-6 批量里有人在途：整批拒并列出名字（D13「单位 · 姓名」），一个都没退（' + r.msg + '）');
  const au = S.oplogs.filter(x => x.result === 'denied' && x.kind === 'inFlightDenied').pop() || {};
  ok(au.why === MSG && (au.targets || []).length >= 4 && JSON.stringify(au).indexOf('1381') < 0, '0-9 被拒记审计（谁、对谁、为什么），不带号码');
  S.plans = []; S.orders = []; S.customer_stock_jobs = []; S.requests = [];
  as('o-a'); r = await api.main({ action: 'retireUsers', key: 'RETIRE-GO' });
  ok(r.ok && r.data.retired > 0 && Uo('sA').status === 'retired', '都没在途：照退（' + (r.data && r.data.retired) + ' 人）');

  console.log(bad ? ('\n❌ d235 有 ' + bad + ' 处不对') : '\n✅ d235 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
