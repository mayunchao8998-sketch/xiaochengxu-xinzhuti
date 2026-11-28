// d251 · F10 人员交接（演练断言-第3-4批 第 3 批 3.1～3.5；设计 09-24 草稿，给代码抄进 lab/）
// 在途不许删 / 退役（§3.0）已由代码 lab/d235_remove_inflight.js 覆盖，这里不重复
// 动作名 handoverUser / setAway / forceRetire / reassignOne、字段 handover / away / tempGrant / pendingReassign 按规格写；代码定了别的名字就改这里
// 草稿：F10 还没做，现在跑会红——先红后绿
// 2026-09-24 云会话代码抄进 lab：① handover 按规格-F10 §三-3 存数组（一张单能交接几次），取最后一条；② 休假日期改成含今天的一段（草稿写 09-25 起，今天 09-24 还没生效）；
// ③ 离职后原人是 retired，进门就拦（账号未启用）——另补一个换岗场景（原人仍在职）验「无权限或不存在」
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NO_ACCESS = '无权限或不存在';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const Uo = id => S.users.find(u => u._id === 'u-' + id);
const P = id => S.plans.find(p => p._id === id);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bTop', 'boss', { orgUnit: '公司领导' }), U('bBr', 'boss', { orgUnit: '集采分公司' }),
    U('sA', 'sales', { orgUnit: '集采分公司', name: '王磊', oldOpenid: 'old-sA' }), U('sB', 'sales', { orgUnit: '集采分公司', name: '杨晓锋' }),
    U('sC', 'sales', { orgUnit: '运城分公司' }), U('g', 'guest', { company: '山西测试甲钢铁有限公司', companyKey: '山西测试甲钢铁有限公司', companyRole: 'owner' })];
  S.plans = [
    { _id: 'P1', schemeCode: 'JH-T-1', _openid: 'o-sA', salesOpenid: 'o-sA', orgUnit: '集采分公司', stockOwner: '集采分公司', status: 'pending', price: 3500, rows: [], trucks: [], logs: [] },
    { _id: 'P2', schemeCode: 'JH-T-2', _openid: 'o-g', salesOpenid: 'old-sA', orgUnit: '集采分公司', stockOwner: '集采分公司', status: 'approved', exported: false, price: 3500, rows: [], trucks: [], logs: [] },
    { _id: 'P3', schemeCode: 'JH-T-3', _openid: 'o-sA', salesOpenid: 'o-sA', orgUnit: '集采分公司', stockOwner: '集采分公司', status: 'customer_submitted', rows: [], trucks: [], logs: [] },
    { _id: 'PH', schemeCode: 'JH-T-H', _openid: 'o-sA', salesOpenid: 'o-sA', orgUnit: '集采分公司', stockOwner: '集采分公司', status: 'completed', rows: [], trucks: [], logs: [] }];
  S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-T-1', salesOpenid: 'o-sA', orgUnit: '集采分公司', stockOwner: '集采分公司', voided: false, saleSettleStatus: 'none', items: [], logs: [] }];
  S.requests = [{ _id: 'R1', _openid: 'o-sA', status: 'pending', kind: 'order', orderId: 'O1', logs: [] }];
  S.customer_stock_jobs = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
// 11-21 问1085／问1081-45-22：电商分公司已注销（ORG_CANCELLED，领导视野为空），本演练的分公司改用现存的集采分公司，集采账号只认本账（stockOwner＝集采分公司）的单，故种子单补账本字段；断言一字不松
const inFlight = ['P1', 'P2', 'P3'];
const real = r => r && (r.ok || !/未知操作/.test(r.msg || ''));   // 动作存在（没做的功能回「未知操作」，不许借它空过）
(async () => {
  console.log('\n【d251】F10 人员交接');

  console.log('\n3.1 离职交接');
  seed();
  // 2026-09-24 返修 20（审核 5e-20）：离职交接会让人变 retired，分公司领导不能办——先核它拒，再由公司领导办
  as('o-bBr'); let r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'leave', to: 'u-sB', reason: '9 月 30 日离职' });
  ok(!r.ok && r.msg === '无权限或不存在' && S.users.find(u => u._id === 'u-sA').status === 'active', '返修 20：分公司领导办离职交接：拒（人不停、单不转）');
  as('o-bTop'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'leave', to: 'u-sB', reason: '9 月 30 日离职' });
  ok(r.ok && inFlight.every(id => P(id).salesOpenid === 'o-sB') && S.orders[0].salesOpenid === 'o-sB', '离职：在途计划、出库单的 salesOpenid 都改给接手人 B（' + (r.msg || 'ok') + '）');
  const done = r.ok;
  ok(done && P('PH').salesOpenid === 'o-sA', '离职：历史已完成的单不转');
  const H = (P('P1').handover || []).slice(-1)[0] || {};
  ok(Array.isArray(H.fromIds) && H.fromIds.indexOf('o-sA') >= 0 && H.fromIds.indexOf('old-sA') >= 0, '离职：handover.fromIds 记原人的 _openid 和 oldOpenid');
  ok(Uo('sA').status === 'retired', '离职：原人 retired（不是删）');
  ok(done && S.requests[0].status === 'pending', '离职：改单申请「转交接手人决定」，不自动撤回');
  ok((S.oplogs || []).some(l => /交接/.test(JSON.stringify(l))), '3.5 交接记一条审计');

  console.log('\n3.2 原人全入口回归');
  for (const who of ['o-sA']) {   // oldOpenid 名下的老单已随交接转走（上面 P2），老微信没有账号，不单独登录
    as(who); r = await api.main({ action: 'qPlanDoc', id: 'P1' });
    ok(!r.ok, who + ' 离职后（retired）详情：进门就拒（' + r.msg + '）');
    as(who); r = await api.main({ action: 'applyPlanChange', planId: 'P1', type: 'edit', reason: '改' });
    ok(done && !r.ok, who + ' 动作已转走的单：拒');
  }

  // 换岗交接：原人仍在职（之后改岗），他提交过的、已转走的单一律「无权限或不存在」，列表里也没有
  seed();
  as('o-bBr'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sB', reason: '调去库管' });
  ok(r.ok && Uo('sA').status === 'active' && inFlight.every(id => P(id).salesOpenid === 'o-sB'), '换岗交接：原人仍在职，在途转给 B（' + (r.msg || 'ok') + '）');
  as('o-sA'); r = await api.main({ action: 'qPlanDoc', id: 'P1' });
  ok(!r.ok && r.msg === NO_ACCESS, '原人（在职）看已转走、本人提交的 P1：「无权限或不存在」（' + r.msg + '）');
  as('o-sA'); r = await api.main({ action: 'myPlans' });
  ok(r.ok && !(r.data || []).some(p => inFlight.indexOf(p._id) >= 0), '原人「我的计划」里没有已转走的单');
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'P1' });
  ok(r.ok, '接手人 B 看得到 P1');
  as('o-sA'); r = await api.main({ action: 'cancelMyPlan', planId: 'P3', seenRev: Number(P('P3').rev || 0) });
  ok(!r.ok && P('P3').status === 'customer_submitted', '原人撤回本人提交、已转走的 P3：拒，单不动（' + r.msg + '）');
  as('o-a'); r = await api.main({ action: 'setUserRole', id: 'u-sA', role: 'keeper', orgUnit: '集采分公司' });
  ok(r.ok && Uo('sA').role === 'keeper', '交接完再改岗：在途闸放行（' + (r.msg || 'ok') + '）');

  console.log('\n3.1 换岗 / 休假 / 强制停用');
  seed();
  as('o-a'); r = await api.main({ action: 'setUserRole', id: 'u-sA', role: 'keeper', orgUnit: '集采分公司' });
  ok(!r.ok && /先交接/.test(r.msg || '') && Uo('sA').role === 'sales', '换岗：业务经理名下有在途改库管 → 拒「…先交接」（现在：' + (r.msg || 'ok') + '）');
  const T0 = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), T9 = new Date(Date.now() + 8 * 3600000 + 6 * 86400000).toISOString().slice(0, 10);
  as('o-bBr'); r = await api.main({ action: 'setAway', id: 'u-sA', from: T0, to: T9, cover: 'u-sB' });
  ok(!r.ok && !Uo('sA').away, '问1004-61：分公司领导不能设休假代办（只有运维）');
  as('o-a'); r = await api.main({ action: 'setAway', id: 'u-sA', from: T0, to: T9, cover: 'u-sB' });
  ok(r.ok && Uo('sA').away && Uo('sA').away.cover === 'o-sB' && Uo('sA').status === 'active' && P('P1').salesOpenid === 'o-sA', '休假：记 away、原人仍 active、salesOpenid 不变');
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'P1' });
  ok(r.ok && r.data && JSON.stringify(r.data).indexOf('3500') < 0, '3.3 代办看得到在途单，价格类不下发');
  as('o-sA'); r = await api.main({ action: 'setAway', id: 'u-sA', from: T0, to: T9, cover: 'u-sB' });
  ok(real(r) && !r.ok, '3.3 本人不能自己设代办');
  seed();
  as('o-bTop'); r = await api.main({ action: 'forceRetire', id: 'u-sA', reason: '失联' });
  ok(r.ok && Uo('sA').status !== 'active' && inFlight.every(id => P(id).salesOpenid !== 'o-bBr' && P(id).tempGrant && P(id).tempGrant.to === 'o-bBr'),
    '强制停用：立刻停；在途写 tempGrant 给本单位领导，salesOpenid 不变');
  as('o-bBr'); r = await api.main({ action: 'forceRetire', id: 'u-sB', reason: 'x' });
  ok(real(r) && !r.ok, '3.4 越权：分公司领导不能强制停用');

  console.log('\n3.4 转派失败不沉没');
  seed();
  S.__throwOn = { plans: '写 tempGrant 失败' };
  as('o-bTop'); r = await api.main({ action: 'forceRetire', id: 'u-sA', reason: '失联' });
  S.__throwOn = null;
  ok(Uo('sA').status !== 'active' && (S.pendingReassign || []).length > 0, '写临时接管失败：人仍停用，在途进 pendingReassign 队列');

  console.log(bad ? '\n❌ d251 有 ' + bad + ' 处不对' : '\n✅ d251 全部通过');
  process.exit(bad ? 1 : 0);
})();
