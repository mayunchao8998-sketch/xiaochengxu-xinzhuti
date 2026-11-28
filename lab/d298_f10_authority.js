// d298 · 返修 20（审核 5e-20，隔离审查员复现）：F10 交接 / 停用越权
// 分公司领导能把同单位另一位领导交接给自己、停用他；公司领导能强停客户主账号——改成：
//   handoverUser / retireUser / forceRetire / setAway 登记进 permtable USER_ACTS，前后端同一判定；对象是领导或闻喜库只有运维；
//   forceRetire 不能对客户（客户主账号只由运维办）；接手人不能是发起人自己；分公司领导不能让任何人变 retired，只能对本单位非领导员工换岗交接、设代办
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const PT = require('../miniprogram/utils/permtable.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const Uo = id => S.users.find(u => u._id === 'u-' + id);
const T0 = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), T9 = new Date(Date.now() + 8 * 3600000 + 6 * 86400000).toISOString().slice(0, 10);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bTop', 'boss', { orgUnit: '公司领导' }), U('bBr', 'boss', { orgUnit: '集采分公司' }), U('bBr2', 'boss', { orgUnit: '集采分公司' }),
    U('w', 'wenxi'), U('w2', 'wenxi'), U('sA', 'sales', { orgUnit: '集采分公司' }), U('sB', 'sales', { orgUnit: '集采分公司' }),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  ['plans', 'orders', 'requests', 'customer_stock_jobs', 'counters', 'oplogs', 'customer_stock_ledger', 'reqResults', 'pendingReassign', 'diff_cases'].forEach(c => { S[c] = []; });
  S.__missing = [];
}
const NOPE = '无权限或不存在';
(async () => {
  console.log('\n【d298】F10 交接 / 停用越权（返修 20）');

  console.log('\n一 · 审查员原复现');
  seed();
  as('o-bBr'); let r = await api.main({ action: 'handoverUser', id: 'u-bBr2', kind: 'role', to: 'u-bBr', reason: '接过来我管' });
  ok(!r.ok && r.msg === NOPE, '20-1 分公司领导把同单位另一位领导交接给自己：拒（' + r.msg + '）');
  as('o-bBr'); r = await api.main({ action: 'handoverUser', id: 'u-bBr2', kind: 'leave', to: 'u-bBr', reason: '他走了' });
  ok(!r.ok && Uo('bBr2').status === 'active', '20-2 分公司领导让同单位领导离职：拒，人不停');
  as('o-bBr'); r = await api.main({ action: 'retireUser', id: 'u-bBr2' });
  ok(!r.ok && Uo('bBr2').status === 'active', '20-3 分公司领导停用同单位领导：拒');
  as('o-bTop'); r = await api.main({ action: 'forceRetire', id: 'u-g', reason: '客户不合作了' });
  ok(!r.ok && r.msg === NOPE && Uo('g').status === 'active', '★ 20-4 公司领导强停客户主账号：拒（客户主账号只由运维办）');
  as('o-a'); r = await api.main({ action: 'forceRetire', id: 'u-g', reason: '客户要求注销' });
  ok(r.ok && Uo('g').status === 'retired', '20-5 运维强停客户主账号：照办');

  console.log('\n二 · 对象是领导 / 闻喜库只有运维');
  seed();
  as('o-bTop'); r = await api.main({ action: 'handoverUser', id: 'u-bBr', kind: 'role', to: 'u-bBr2', reason: '调岗' });
  ok(!r.ok && r.msg === NOPE, '20-6 公司领导交接分公司领导：拒（领导只运维办）');
  as('o-bTop'); r = await api.main({ action: 'setAway', id: 'u-w', cover: 'u-w2', from: T0, to: T9, reason: '休假' });
  ok(!r.ok && r.msg === NOPE && !Uo('w').away, '20-7 公司领导给闻喜库设代办：拒');
  as('o-a'); r = await api.main({ action: 'handoverUser', id: 'u-bBr', kind: 'role', to: 'u-bBr2', reason: '调岗' });
  ok(r.ok, '20-8 运维交接领导：照办');

  console.log('\n三 · 分公司领导能做的只剩本单位非领导员工的换岗交接、设代办');
  seed();
  as('o-bBr'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sB', reason: '调去库管' });
  ok(r.ok && Uo('sA').status === 'active', '20-9 分公司领导给本单位业务经理换岗交接：照办、人不停');
  seed();
  as('o-bBr'); r = await api.main({ action: 'setAway', id: 'u-sA', cover: 'u-sB', from: T0, to: T9, reason: '休假' });
  ok(!r.ok && !Uo('sA').away, '20-10 分公司领导给本单位业务经理设代办：拒（问1004-61：只有运维能设）');
  as('o-a'); r = await api.main({ action: 'setAway', id: 'u-sA', cover: 'u-sB', from: T0, to: T9, reason: '休假' });
  ok(r.ok && Uo('sA').away && Uo('sA').away.cover === 'o-sB', '20-10 运维给业务经理设代办：照办');
  seed();
  as('o-bBr'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'leave', to: 'u-sB', reason: '离职' });
  ok(!r.ok && Uo('sA').status === 'active', '20-11 分公司领导办离职交接（会变 retired）：拒');
  as('o-bBr'); r = await api.main({ action: 'forceRetire', id: 'u-sA', reason: '失联' });
  ok(!r.ok && Uo('sA').status === 'active', '20-12 分公司领导强停：拒');

  console.log('\n四 · 接手人不能是自己；半屏按同一张表出');
  seed();
  S.users.push(U('bBr3', 'boss', { orgUnit: '集采分公司' }));
  as('o-a'); r = await api.main({ action: 'handoverUser', id: 'u-bBr2', kind: 'role', to: 'u-a', reason: '我接' });
  ok(!r.ok, '20-13 接手人不能是发起人自己（运维把领导交给自己：岗位不同照样拒）');
  as('o-bBr'); r = await api.main({ action: 'qHandoverInfo', id: 'u-sA' });
  ok(r.ok && r.data.canHand && !r.data.canAway && !r.data.canLeave && !r.data.canForce && !(r.data.cands || []).some(c => c._id === 'u-bBr'), '20-14 分公司领导打开交接半屏：只有换岗 / 换单位，没有休假（问1004-61，只运维能设）、离职、强停；候选里没有自己');
  as('o-bBr'); r = await api.main({ action: 'qHandoverInfo', id: 'u-bBr2' });
  ok(!r.ok && r.msg === NOPE, '20-15 分公司领导对同单位领导：交接半屏也打不开');
  const src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/permtable.js'), 'utf8');
  ok(['handoverUser', 'retireUser', 'forceRetire', 'setAway'].every(a => PT.USER_ACTS[a]) && src === fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/permtable.js'), 'utf8'),
    '20-16 四个动作都登记在 USER_ACTS，前后端同一份（镜像逐字一致）');
  const me = { _id: 'u-bBr', role: 'boss', orgUnit: '集采分公司' };
  ok(!PT.userActOk(me, 'retireUser', { role: 'sales' }) && PT.userActOk(me, 'handoverUser', { role: 'sales' }) && !PT.userActOk(me, 'handoverUser', { role: 'boss' }) && !PT.userActOk({ role: 'boss', orgUnit: '公司领导' }, 'forceRetire', { role: 'guest' }),
    '20-17 表上的判定：分公司领导不能停用、能换岗交接员工、不能动领导；公司领导不能强停客户');

  console.log('\n五 · 换岗交接后的在审申请按 decider 认人（返修 21）');
  seed();
  S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-T-1', salesOpenid: 'o-sA', orgUnit: '集采分公司', voided: false, saleSettleStatus: 'none', items: [], logs: [] }];
  S.requests = [{ _id: 'R1', _openid: 'o-sA', byRole: 'sales', orgUnit: '集采分公司', status: 'pending', kind: 'order', type: 'edit', orderId: 'O1', reason: '改吨数', createTime: new Date(), logs: [], rev: 1 }];
  as('o-bBr'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sB', reason: '调去库管' });
  ok(r.ok && S.requests[0].decider === 'o-sB', '21-0 换岗交接：在审的改单申请 decider = 接手人');
  as('o-sA'); r = await api.main({ action: 'listRequests', status: 'pending' });
  ok(r.ok && !(r.data || []).some(q => q._id === 'R1'), '21-1 原人列表里看不到已转走的申请');
  as('o-sA'); r = await api.main({ action: 'cancelRequest', id: 'R1' });
  ok(!r.ok && r.msg === NOPE && S.requests[0].status === 'pending', '21-2 原人撤不了（和不存在同一句）');
  as('o-sB'); r = await api.main({ action: 'listRequests', status: 'pending' });
  const got = (r.data || []).find(q => q._id === 'R1');
  ok(r.ok && got && !/o-sA|o-sB|fromIds/.test(JSON.stringify(got.handover || [])) && (got.handover || []).length === 1 && !got.decider, '21-3 接手人看得到；下发的交接记录只有称呼、时刻、原因，不带 openid');
  as('o-sB'); r = await api.main({ action: 'cancelRequest', id: 'R1' });
  ok(r.ok && S.requests[0].status === 'canceled', '21-4 接手人能撤');

  // 2026-09-25 返修 40（审核 5l）：第二次交接不抢 decider；链式交接落到最后接手的人
  console.log('\n五之一 · 两次交接 / 链式交接（返修 40）');
  const R40 = () => ({ _id: 'R1', _openid: 'o-sA', byRole: 'sales', orgUnit: '集采分公司', status: 'pending', kind: 'order', type: 'edit', orderId: 'O1', reason: '改吨数', createTime: new Date(), logs: [], rev: 1 });
  const O40 = () => ({ _id: 'O1', mode: 'out', code: 'SJTH-T-1', salesOpenid: 'o-sA', orgUnit: '集采分公司', voided: false, saleSettleStatus: 'none', items: [], logs: [] });
  seed(); S.users.push(U('sD', 'sales', { orgUnit: '集采分公司' })); S.orders = [O40()]; S.requests = [R40()];
  as('o-bBr'); await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sB', reason: '调岗' });
  as('o-bBr'); const h40 = await api.main({ action: 'qHandoverInfo', id: 'u-sA' });
  as('o-bBr'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sD', reason: '再调' });
  ok(S.requests[0].decider === 'o-sB' && h40.ok && h40.data.reqBiz === 0, '40-1 A→B 以后再办 A→D：申请 decider 还是 B，不被 D 抢；半屏计数同口径（申请 ' + (h40.data && h40.data.reqBiz) + '）');
  as('o-sD'); r = await api.main({ action: 'cancelRequest', id: 'R1' });
  const l40 = await api.main({ action: 'listRequests', status: 'pending' });
  ok(!r.ok && S.requests[0].status === 'pending' && !(l40.data || []).some(q => q._id === 'R1'), '40-2 D 看不到、撤不了');
  seed(); S.users.push(U('sD', 'sales', { orgUnit: '集采分公司' })); S.orders = [O40()]; S.requests = [R40()];
  as('o-bBr'); await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sB', reason: '调岗' });
  as('o-bTop'); const h40b = await api.main({ action: 'qHandoverInfo', id: 'u-sB' });
  as('o-bTop'); r = await api.main({ action: 'handoverUser', id: 'u-sB', kind: 'leave', to: 'u-sD', reason: '离职' });
  ok(r.ok && S.requests[0].decider === 'o-sD' && h40b.data.reqBiz === 1, '40-3 A→B 之后 B 离职交给 D：decider 跟到 D（半屏计数 1）（' + (r.msg || 'ok') + '）');
  as('o-sD'); const l40b = await api.main({ action: 'listRequests', status: 'pending' });
  r = await api.main({ action: 'cancelRequest', id: 'R1' });
  ok((l40b.data || []).some(q => q._id === 'R1') && r.ok && S.requests[0].status === 'canceled', '40-4 最后接手的 D 能看、能撤');

  // 2026-09-25 返修 37（审核 5k）：单据详情「撤回」入口按 reqOwnedBy
  console.log('\n五之一b · 详情页「撤回」入口（返修 37）');
  seed(); S.users.push(U('kA', 'keeper'), U('kB', 'keeper'));
  S.orders = [Object.assign(O40(), { mode: 'out' })];
  S.requests = [Object.assign(R40(), { _openid: 'o-kA', byRole: 'keeper' })];
  as('o-a'); r = await api.main({ action: 'handoverUser', id: 'u-kA', kind: 'role', to: 'u-kB', reason: '调岗' });
  as('o-kA'); const p37a = await api.main({ action: 'qPendingReq', id: 'O1' });
  as('o-kB'); const p37b = await api.main({ action: 'qPendingReq', id: 'O1' });
  ok(r.ok && p37a.ok && p37a.data.pendingReq && p37a.data.pendingReq.mine === false && p37b.data.pendingReq && p37b.data.pendingReq.mine === true, '37-1 库管换岗交接后：原人详情页没有「撤回」，接手人有（' + (r.msg || 'ok') + '）');

  console.log('\n五之二 · 计划跟着单子走（审核 5d 存疑 2）');
  seed();
  S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-T-1', salesOpenid: 'o-sA', orgUnit: '集采分公司', voided: false, saleSettleStatus: 'none', items: [], logs: [] },
    { _id: 'O2', mode: 'out', code: 'SJTH-T-2', salesOpenid: 'o-sA', orgUnit: '集采分公司', voided: false, saleSettleStatus: 'none', items: [], logs: [] }];
  S.plans = [{ _id: 'PX', schemeCode: 'JH-X', _openid: 'o-g', salesOpenid: 'o-sA', orgUnit: '集采分公司', status: 'approved', exported: true, orderId: 'O1', orderIds: ['O1', 'O2'], rows: [], trucks: [], logs: [] }];
  as('o-bBr'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sB', reason: '调岗' });
  ok(r.ok && S.orders.every(o => o.salesOpenid === 'o-sB') && S.plans[0].salesOpenid === 'o-sB', '存疑2-1 单子转给接手人，它背后已导出的计划一起转（' + (r.msg || 'ok') + '）');
  seed();
  S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-T-1', salesOpenid: 'o-sA', orgUnit: '集采分公司', voided: false, saleSettleStatus: 'none', items: [], logs: [] }];
  S.plans = [{ _id: 'PY', schemeCode: 'JH-Y', _openid: 'o-g', salesOpenid: 'o-sC', orgUnit: '集采分公司', status: 'approved', exported: true, orderId: 'O1', rows: [], trucks: [], logs: [] }];
  as('o-bBr'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sB', reason: '调岗' });
  ok(!r.ok && r.msg === '有关联单归属不一致' && S.orders[0].salesOpenid === 'o-sA' && S.plans[0].salesOpenid === 'o-sC' && !(S.orders[0].handover || []).length, '★ 存疑2-2 单子背后的计划不在原人名下：整批拒「有关联单归属不一致」，一张不写');

  console.log('\n六 · AI 也过 handedAway（返修 30）');
  { const asst = require('../cloudfunctions/ai/assistant.js'), tools2 = require('../cloudfunctions/ai/tools2.js');
    const recK = { fromIds: ['o-k'], from: 'o-k', to: 'o-k2', kind: '换岗' };
    const PL = [
      { _id: 'PK1', schemeCode: 'JH-K1', _openid: 'o-k', status: 'pending', totalWeight: 10, planDate: T0, handover: [recK] },
      { _id: 'PK2', schemeCode: 'JH-K2', _openid: 'o-k', status: 'pending', totalWeight: 5, planDate: T0 },
      { _id: 'PS1', schemeCode: 'JH-S1', _openid: 'o-g', salesOpenid: 'o-sB', status: 'customer_submitted', totalWeight: 8, planDate: T0, handover: [{ fromIds: ['o-sA'], from: 'o-sA', to: 'o-sB', kind: '换岗' }] }];
    const env = { plans: async () => PL, orders: async () => [], prices: async () => [], config: async () => ({}) };
    const kMe = { _id: 'u-k', _openid: 'o-k', role: 'keeper', status: 'active' };
    let a1 = await asst.answer(kMe, 'myPlans', {}, T0, env);
    const txt1 = JSON.stringify(a1);
    ok(!/JH-K1/.test(txt1) && /JH-K2/.test(txt1), '30-1 库管换岗交接后问 AI「我的计划」：已转走的 JH-K1 不列，自己的 JH-K2 照列');
    const sA = { _id: 'u-sA', _openid: 'o-sA', role: 'sales', status: 'active' };
    PL.push({ _id: 'PK3', schemeCode: 'JH-K3', _openid: 'o-k', status: 'approved', exported: false, totalWeight: 3, planDate: T0, handover: [recK] },
      { _id: 'PK4', schemeCode: 'JH-K4', _openid: 'o-k', status: 'approved', exported: false, totalWeight: 3, planDate: T0 });
    a1 = await asst.answer(kMe, 'docStatus', {}, T0, env);
    ok(/待导出提货单 1 单/.test(a1.text || ''), '30-2 原人问「我名下待办」：已转走的那张不算（只剩自己的 1 单）（' + (a1.text || '') + '）');
    const sB = { _id: 'u-sB', _openid: 'o-sB', role: 'sales', status: 'active' };
    a1 = await asst.answer(sB, 'docStatus', {}, T0, env);
    ok(/待确认客户计划 1/.test(JSON.stringify(a1)), '30-3 接手人问：算他的（' + (a1.text || '') + '）');
    const AJ = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/tools2.js'), 'utf8');
    ok((AJ.match(/data\.handedAway\(me, /g) || []).length >= 2, '30-5 tools2 按单号查、我该办的两处都过 handedAway（同 api myPlans 口径）'); }

  // 2026-09-25 审核 5f F10：代办人在「我的」待办、AI 里认得出替谁办
  console.log('\n七 · 代办人的「我的」待办、AI（审核 5f F10）');
  { seed(); Uo('sA').away = { from: T0, to: T9, cover: 'o-sB', coverName: '人sB', byRole: 'admin' };
    S.plans = [{ _id: 'PC1', schemeCode: 'JH-C1', _openid: 'o-g', salesOpenid: 'o-sA', status: 'customer_submitted', totalWeight: 8, planDate: T0, rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 8, pieces: 4, quotePrice: 3456 }], createTime: new Date() },
      { _id: 'PC2', schemeCode: 'JH-C2', _openid: 'o-g', salesOpenid: 'o-sA', status: 'pending', totalWeight: 5, planDate: T0, rows: [], createTime: new Date() },
      { _id: 'PC3', schemeCode: 'JH-C3', _openid: 'o-g', salesOpenid: 'o-sA', status: 'approved', exported: true, totalWeight: 5, planDate: T0, rows: [], createTime: new Date() }];
    S.orders = [{ _id: 'IN0', code: 'RK-0', mode: 'in', date: '2026-09-01', voided: false, verified: true, items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 500, pieces: 250 }], totalWeight: 500, logs: [] }];
    S.prices = [{ _id: 'PR', date: T0, spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
    as('o-sB'); let t = await api.main({ action: 'qTodo' });
    const cv = ((t.data && t.data.mine) || []).find(x => x.coverFor === '人sA');
    const cvx = ((t.data && t.data.mine) || []).find(x => x.go === 'coverplan');
    ok(t.ok && cvx && cvx.label === '代集采分公司 · 人sA办：客户提了计划' && cvx.hint === '' && cvx.n === 1 && cvx.items[0].code === 'JH-C1' && !/3456/.test(JSON.stringify(cvx)), 'F10-1 代办人「我的」待办：单列「代 单位 · 姓名 办」一行（只算客户提了等审核的 1 张，不带价格；提示语不照抄本人那行）');
    // 2026-09-25 返修 41（审核 5m）：这一行点进去（带 id 进计划详情）真能办——看得到、有「确认报领导」、报得上去
    as('o-sB'); const pd = await api.main({ action: 'qPlanDoc', id: cvx.items[0]._id });
    const TNJ = fs.readFileSync(path.join(__dirname, '../miniprogram/utils/todonav.js'), 'utf8');
    ok(pd.ok && pd.data.plan.coverFor && (pd.data.plan.acts || []).indexOf('confirmPlan') >= 0 && pd.data.plan.quoteReady === true && /coverplan:\s+'\/pages\/detail\/index'/.test(TNJ) && /PAGE_OF\.coverplan \+ '\?plan=' \+ it\._id/.test(TNJ),
      '★ 41-1 点进去：那张计划详情（?plan=），代办看得到、有「确认报领导」（报价齐）');
    as('o-sB'); const cf = await api.main({ action: 'confirmPlan', planId: 'PC1', projectName: '项目', address: '山西省运城市闻喜县', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 8, pieces: 4 }] });
    ok(cf.ok && S.plans.find(p => p._id === 'PC1').status === 'pending' && S.plans.find(p => p._id === 'PC1').salesOpenid === 'o-sA', '★ 41-2 代办报领导：成功，归属仍是原人（' + (cf.msg || 'ok') + '）');
    S.plans.find(p => p._id === 'PC1').status = 'customer_submitted';
    // 页面真开一次：代办从待办点进来，详情页照常出，主按钮「确认报领导」
    { const { mkPage } = require('./mpload');
      as('o-sB'); const me = (await api.main({ action: 'me' })).data.user;
      global.wx.setStorageSync('user_role', 'sales');
      const pg = mkPage('pages/detail/index.js', { me: me, modal() {}, alert() {}, call: async (a, d) => { as('o-sB'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
      pg.onLoad({ plan: 'PC1' }); pg.onShow(); for (let i = 0; i < 4; i++) await new Promise(r => setTimeout(r, 20));
      ok(!pg.data.error && pg.data.planPri && pg.data.planPri.key === 'confirm' && pg.data.planPri.label === '确认报领导', '★ 41-3 详情页（代办、?plan=）照常出，主按钮「确认报领导」（' + (pg.data.error || JSON.stringify(pg.data.planPri)) + '）'); }
    Uo('sA').away = { from: '2020-01-01', to: '2020-01-02', cover: 'o-sB', coverName: '人sB', byRole: 'admin' };
    as('o-sB'); t = await api.main({ action: 'qTodo' });
    ok(t.ok && !((t.data && t.data.mine) || []).some(x => x.coverFor), 'F10-2 休假期已过：不再列');
    Uo('sA').away = { from: T0, to: T9, cover: 'o-sB', coverName: '人sB', byRole: 'admin' };
    const asst = require('../cloudfunctions/ai/assistant.js');
    const env = { plans: async () => [], orders: async () => [], prices: async () => [], config: async () => ({}) };
    const sB = { _id: 'u-sB', _openid: 'o-sB', role: 'sales', status: 'active' };
    let a = await asst.answer(sB, 'myPlans', {}, T0, env);
    ok(/代集采分公司 · 人sA办 2 张在途/.test(a.text || '') && JSON.stringify(a.table).indexOf('JH-C1') >= 0 && JSON.stringify(a.table).indexOf('JH-C3') < 0 && !/3456/.test(JSON.stringify(a)), 'F10-3 AI「我的计划」：代办的在途计划另列、标「代人sA」，已导出的不算，不带价格（' + a.text + '）');
    a = await asst.answer(sB, 'docStatus', {}, T0, env);
    ok(/代集采分公司 · 人sA办：待确认客户计划 1 单/.test(a.text || ''), 'F10-4 AI「我名下待办」：认得出替谁办（' + a.text + '）');
    a = await asst.answer({ _id: 'u-w', _openid: 'o-w', role: 'wenxi', status: 'active' }, 'docStatus', {}, T0, env);
    ok(!/代/.test(a.text || ''), 'F10-5 别人问：没有代办那一句'); }

  // 2026-09-25 审核 5f F10：按单转派（reassignOne）的页面入口
  console.log('\n八 · 临时接管 → 按单转派的入口（审核 5f F10）');
  { seed(); Uo('sA').status = 'retired';
    const TG = { to: 'o-bBr', toName: '人bBr', scope: ['view', 'act', 'reassign'], from: 'o-sA', fromIds: ['o-sA'], at: new Date(), by: '人a', reason: '强制停用：x' };
    S.plans = [{ _id: 'PG1', schemeCode: 'JH-G1', _openid: 'o-g', salesOpenid: 'o-sA', orgUnit: '集采分公司', status: 'pending', totalWeight: 6, customerName: A, rows: [{ spec: 'Φ16×9000', quotePrice: 3456 }], tempGrant: TG, logs: [], rev: 1 }];
    S.orders = [{ _id: 'OG1', code: 'SJTH-G-1', mode: 'out', salesOpenid: 'o-sA', orgUnit: '集采分公司', voided: false, saleSettleStatus: 'none', items: [], tempGrant: TG, logs: [], rev: 1 }];
    as('o-bBr'); let g = await api.main({ action: 'qTempGrants' });
    ok(g.ok && g.data.items.length === 2 && g.data.items.some(x => x.kind === 'plan' && x.code === 'JH-G1' && /人sA/.test(x.from)) && !/3456|o-sA/.test(JSON.stringify(g.data)) && g.data.cands.some(c => /人sB/.test(c.who)) && g.data.cands.every(c => !/人g/.test(c.who)),
      'F10-6 临时接管的领导：列出这两张（原人称呼、不带价格和 openid），接手人只列同单位在职业务经理');
    as('o-bBr2'); g = await api.main({ action: 'qTempGrants' });
    ok(g.ok && g.data.items.length === 0, 'F10-7 同单位别的领导：看不到不是交给他的');
    as('o-bTop'); g = await api.main({ action: 'qTempGrants' });
    ok(g.ok && g.data.items.length === 2, 'F10-8 公司领导：看得到全部');
    as('o-sB'); g = await api.main({ action: 'qTempGrants' });
    ok(!g.ok, 'F10-9 业务经理调：拒');
    as('o-bBr'); let t = await api.main({ action: 'qTodo' });
    ok(t.ok && ((t.data && t.data.mine) || []).some(x => x.label === '临时接管的单，等你转派' && x.n === 2 && x.go === 'approve'), 'F10-10 领导「我的」待办：「临时接管的单，等你转派」2 张，点进待审批页');
    as('o-bBr'); let r2 = await api.main({ action: 'reassignOne', kind: 'plan', id: 'PG1', to: 'u-sB' });
    g = await api.main({ action: 'qTempGrants' });
    ok(r2.ok && S.plans[0].salesOpenid === 'o-sB' && !S.plans[0].tempGrant && g.data.items.length === 1, 'F10-11 转派以后：计划归接手人、临时接管撤掉，列表只剩出库单');
    const PJ = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/approve/index.js'), 'utf8'), PW = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/approve/index.wxml'), 'utf8');
    ok(/call\('qTempGrants'\)/.test(PJ) && /submitFlow\('reassignOne', \{ kind: it\.kind, id: it\.id, to: to\._id \}\)/.test(PJ) && /bindchange="rgPick"><view class="gcap"><view class="gcap-b pass"><text class="zf gi"><\/text>转派给…<\/view>/.test(PW), 'F10-12 待审批页「临时接管」一段：每张一个「转派给…」，走 reassignOne'); }

  console.log(bad ? '\n❌ d298 有 ' + bad + ' 处不对' : '\n✅ d298 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
