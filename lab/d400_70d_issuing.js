// d400 · 2026-09-27 代码：第 70d 条（审核 5di 必须改 ①②③、5dl 并入）
// ① 出单中的闸收窄到「issuing 且没单号」：已出成单、只是标记没清的，撤回、改司机照常；没出成单的照旧拦
// ② 停住前已在等批的改数申请，批准时拦、rows 不变（5db ② 原文那条绕过）
// ③ 兜底：清掉有单号的旧标记；「已批准 + 出单中 + 没单号」也放回已锁、恢复原批准人；部分有单不放回、记一次审计；
//    出单开始时间为 0 的按首次扫到起算 10 分钟
// ④ 客户问 AI「我的计划」读失败答「现在查不到」；⑤ 客户走到总 catch 只回统一话术，内部岗照旧给诊断原话
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = (who, ev) => { as(who); return api.main(ev); };
const say = r => !r ? 'undefined' : r.ok ? 'ok' : '拒：' + r.msg;
const SPEC = 'Φ16×9000';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null;
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('s', 'sales', { orgUnit: '公司领导' }), U('k', 'keeper'), U('a', 'admin'), U('g', 'guest', { company: '山西测试甲钢铁有限公司' })];
  S.orders = [{ _id: 'IN1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: 100, pieces: 50 }], totalWeight: 100 }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.prices = [];
}
const plan = id => S.plans.find(p => String(p._id) === String(id));
const lockPlan = (id, x) => Object.assign({ _id: id, _openid: 'o-s', byRole: 'sales', salesOpenid: 'o-s', salesManager: '人s', orgUnit: '公司领导', customerName: '甲', schemeCode: 'JH-' + id,
  status: 'locked', lockMode: true, rows: [{ cat: '螺纹钢', spec: SPEC, weight: 10, quotePrice: 3300 }], totalWeight: 10, planDate: '2026-09-20', rev: 3,
  reviewBy: '原领导', reviewByOpenid: 'o-b', reviewNote: '准', reviewTime: new Date('2026-09-20'), trucks: [{ truckNo: '晋A11111', driver: '司机', driverPhone: '13000000001', driverIdNo: '000000000000000001', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 10, quotePrice: 3300 }] }],
  logs: [], createTime: new Date() }, x || {});
(async () => {
  console.log('\n【d400】70d 出单中收窄、兜底、AI 与客户话术');
  // ① 已出成单、标记没清：撤回照常
  seed();
  S.plans = [lockPlan('P1')];
  let r = await call('o-s', { action: 'issuePickup', id: 'P1' });
  ok(r.ok && plan('P1').orderId && plan('P1').issuing === false, '（前提）锁价单出提货单成功');
  plan('P1').issuing = true;   // 模拟清标记那一步吞错
  const PT = require('../cloudfunctions/api/permtable.js');
  const meS = S.users.find(u => u._openid === 'o-s');
  ok(PT.can(meS, 'plan', plan('P1'), 'applyPlanWithdraw'), '70d-2 权限表：有单号的出单中标记不挡「申请撤回」按钮');
  r = await call('o-s', { action: 'applyPlanWithdraw', planId: 'P1', reason: '客户不要了' });
  ok(r.ok, '★ 70d-1 已有单号、只是出单中标记没清：撤回申请照常受理（' + say(r) + '）');
  r = await call('o-s', { action: 'savePlanTrucks', id: 'P1', truck: '晋A22222', driver: '换司机', driverPhone: '13000000002', driverIdNo: '000000000000000002' });
  ok(r.ok, '★ 70d-3 有单号：改司机照常（' + say(r) + '）');
  // 没出成单的照旧拦
  seed();
  S.plans = [lockPlan('P2', { status: 'pending', lockMode: false, issuing: true, issuingAt: Date.now() })];
  r = await call('o-s', { action: 'applyPlanWithdraw', planId: 'P2', reason: '不要了' });
  ok(!r.ok && /正在出提货单/.test(r.msg || '') && !PT.can(meS, 'plan', plan('P2'), 'applyPlanWithdraw'), '70d-4 没出成单（没单号）的出单中：撤回照旧拦、按钮不出（' + say(r) + '）');
  // ② 停住前已在等批的改数申请：批准时拦、rows 不变
  seed();
  S.plans = [lockPlan('P3', { status: 'pending', lockMode: false })];
  S.plans[0].status = 'pending';
  r = await call('o-s', { action: 'applyPlanChange', planId: 'P3', type: 'edit', reason: '改吨', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, weight: 12, quotePrice: 3300 }] } });
  const q3 = r.ok ? String(r.data.id) : '';
  ok(!!q3, '（前提）待审批时提了改数申请（' + say(r) + '）');
  Object.assign(plan('P3'), { issuing: true, issuingAt: Date.now() });   // 之后这张进了出单中、停住
  const rows0 = JSON.stringify(plan('P3').rows);
  r = await call('o-b', { action: 'reviewRequest', id: q3, pass: true, seenRev: Number((S.requests.find(x => x._id === q3) || {}).rev || 0) });
  ok(!r.ok && /正在出提货单/.test(r.msg || '') && JSON.stringify(plan('P3').rows) === rows0, '★ 70d-5 出单中停住前已在等批的改数申请：批准时拦、rows 不变（' + say(r) + '）');
  // ③ 兜底
  seed();
  const now = Date.now(), old = now - 11 * 60000;
  S.plans = [
    lockPlan('S1', { status: 'approved', lockMode: false, issuing: true, issuingAt: old, orderId: 'OX', code: 'CK-X' }),   // 有单号的旧标记
    lockPlan('S2', { status: 'approved', lockMode: false, issuing: true, issuingAt: old, lockPlanDate: '2026-09-20', planDate: '2026-09-27', reviewBy: '客户自助（甲）', reviewByOpenid: 'o-g',
      issuingPrev: { reviewBy: '原领导', reviewByOpenid: 'o-b', reviewNote: '准', reviewTime: new Date('2026-09-20') } }),   // 已批准 + 出单中 + 没单号
    lockPlan('S3', { status: 'pending', lockMode: false, issuing: true, issuingAt: old }),   // 部分有单
    lockPlan('S4', { status: 'pending', lockMode: false, issuing: true, issuingAt: 0 })   // 老数据没有开始时间
  ];
  S.orders.push({ _id: 'OS3', code: 'CK-S3', planId: 'S3', mode: 'out', voided: false, items: [{ spec: SPEC, weight: 5 }], totalWeight: 5 });
  let res = await api._t ? null : null;
  as(''); r = await api.main({ Type: 'Timer', nowMs: now });
  ok(plan('S1').issuing === false && plan('S1').status === 'approved' && plan('S1').orderId === 'OX', '★ 70d-6 兜底清掉有单号的旧出单中标记，别的不动');
  const s2 = plan('S2');
  ok(s2.status === 'locked' && s2.issuing === false && s2.reviewBy === '原领导' && s2.reviewByOpenid === 'o-b' && s2.planDate === '2026-09-20', '★ 70d-7 「已批准 + 出单中 + 没单号」卡死的：放回已锁、原批准人留痕恢复、锁价那天放回（' + s2.status + ' / ' + s2.reviewBy + '）');
  const s3 = plan('S3'), a3 = S.oplogs.filter(x => /部分提货单/.test(JSON.stringify(x))).length;
  ok(s3.status === 'pending' && s3.issuing === true && a3 === 1, '★ 70d-8 部分有单：不自动放回，记一条审计交运维（' + a3 + ' 条）');
  ok(plan('S4').status === 'pending' && plan('S4').issuing === true && Number(plan('S4').issuingSeenAt) === now, '70d-9 出单开始时间为 0：第一次扫到只记时间、不放回');
  as(''); r = await api.main({ Type: 'Timer', nowMs: now + 5 * 60000 });
  ok(plan('S4').status === 'pending' && S.oplogs.filter(x => /部分提货单/.test(JSON.stringify(x))).length === 1, '70d-10 五分钟后再扫：老数据还不放回；部分有单那条不重复记审计');
  as(''); r = await api.main({ Type: 'Timer', nowMs: now + 11 * 60000 });
  ok(plan('S4').status === 'locked' && plan('S4').issuing === false && plan('S4').reviewBy === '原领导', '★ 70d-11 首次扫到后满 10 分钟：放回已锁，没存过 issuingPrev 的批准人照原样');
  // 出单时存下原批准人
  seed();
  S.plans = [lockPlan('P5')];
  const PQ = Object.getPrototypeOf(require('wx-server-sdk').database().collection('x'));
  const add0 = PQ.add;
  PQ.add = async function (o) { if (this.name === 'orders' && o && o.data && o.data.planId === 'P5') { const e = new Error('timeout (d400)'); e.errCode = -501001; throw e; } return add0.call(this, o); };
  r = await call('o-s', { action: 'issuePickup', id: 'P5' });
  PQ.add = add0;
  ok(!!plan('P5').issuingPrev && plan('P5').issuingPrev.reviewBy === '原领导' && plan('P5').issuingPrev.reviewByOpenid === 'o-b' && plan('P5').status === 'locked', '70d-12 出提货单时存下原批准人（issuingPrev），建单失败放回已锁（' + plan('P5').status + '）');
  ok(plan('P5').reviewBy === '原领导', '70d-13 建单失败放回已锁：批准人还是原领导');
  // ④ AI 我的计划读失败
  const asst = require('../cloudfunctions/ai/assistant.js');
  const a1 = await asst.answer({ role: 'guest', _openid: 'o-g', status: 'active' }, 'myPlans', {}, '2026-09-27', { plans: async () => [], plansStrict: async () => { throw new Error('timeout'); } });
  ok(/现在查不到/.test(a1.text) && !/还没有提交过计划/.test(a1.text), '★ 70d-14 客户问 AI「我的计划」读失败：答「现在查不到」，不说「还没有提交过计划」（' + a1.text + '）');
  const a2 = await asst.answer({ role: 'guest', _openid: 'o-g', status: 'active' }, 'myPlans', {}, '2026-09-27', { plans: async () => [], plansStrict: async () => [] });
  ok(/还没有提交过计划/.test(a2.text), '70d-15 读得到、确实没有：照旧「您还没有提交过计划」');
  // ⑤ 客户走到总 catch
  seed();
  S.__throwOn = { prices: 'database collection prices timeout errCode -501001 (d400)' };
  const rg = await call('o-g', { action: 'qGuestQuotes' });
  const rk = await call('o-k', { action: 'qGuestQuotes' });
  S.__throwOn = null;
  ok(!rg.ok && rg.msg === '暂时办不了，请稍后再试' && !/prices|errCode|timeout/.test(JSON.stringify(rg)), '★ 70d-16 客户读失败：只回统一话术，不带集合名、错误码（' + say(rg) + '）');
  ok(!rk.ok && /截图发管理员/.test(rk.msg || ''), '70d-17 内部岗照旧给诊断原话（截图报运维）');
  console.log(bad ? '❌ d400 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d400 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
