// d748 · 2026-10-04 审核补核：任务书乙节「C 尾项」C2 reviewPlan 严判断
// 重复批、跨单位批、已撤 / 已驳 / 已批的单再批、出单中、等运维核实、岗位、伪造事件字段、字符串和布尔混用。
// 修前红：pass 传字符串 'false'（或 'true'、1、'1'）时，服务端按真假值走——'false' 被当成批准，计划被锁 / 批掉。
// 修法（cloudfunctions/api/index.js actReviewPlan）：pass 只认布尔，不是布尔一律拒、不动单。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const E = '电商分公司', TJ = '天津分公司';

const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '岗' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const plan = (id, st, x) => Object.assign({ _id: id, _openid: 'o-g', status: st, schemeCode: 'JH-' + id, customerName: '甲公司', companyKey: '甲公司', orgUnit: E,
  salesOpenid: 'o-s', salesManager: '岗s', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }], totalWeight: 23.427, rev: 3, createTime: new Date(), logs: [] }, x || {});
function seed(plans) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: E }), U('bJ', 'boss', { orgUnit: TJ }), U('a', 'admin'),
    U('s', 'sales', { orgUnit: E }), U('k', 'keeper'), U('p', 'purchase'), U('w', 'wenxi'),
    U('g', 'guest', { company: '甲公司', companyKey: '甲公司' }), U('pd', 'boss', { orgUnit: '公司领导', status: 'pending' })];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: '2026-09-01', items: [{ spec: 'Φ14×9000', weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }];
  S.plans = plans; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = [];
}
const P = id => S.plans.find(x => x._id === id);
const same = (id, st) => P(id).status === st && !P(id).orderId && !(P(id).orderIds || []).length;

(async () => {
  console.log('\n【d748】C 尾项 C2：reviewPlan 严判断');

  console.log('\n① 字符串和布尔混用（修前红）');
  for (const [pv, lbl] of [['false', "字符串 'false'"], ['true', "字符串 'true'"], [1, '数字 1'], ['1', "字符串 '1'"], [0, '数字 0'], [null, 'null']]) {
    seed([plan('pp', 'pending')]);
    const r = await call('o-b', { action: 'reviewPlan', id: 'pp', pass: pv, note: '按原因驳回', seenRev: 3 });
    ok(!r.ok && same('pp', 'pending') && P('pp').rev === 3, '★ 748-1 pass 传' + lbl + '：拒、计划原样待审（' + (r.ok ? 'ok→' + P('pp').status : r.msg) + '）');
  }
  seed([plan('pp', 'pending')]);
  let r = await call('o-b', { action: 'reviewPlan', id: 'pp', pass: false, returnShort: 'true', note: '', seenRev: 3 });
  ok(!r.ok && same('pp', 'pending'), "748-2 returnShort 传字符串 'true' 不算一键退回，没写原因照拒（" + r.msg + '）');
  // 对照：真布尔照常
  seed([plan('pp', 'pending'), plan('pr', 'pending')]);
  r = await call('o-b', { action: 'reviewPlan', id: 'pr', pass: false, note: '不行', seenRev: 3 });
  ok(r.ok && P('pr').status === 'rejected', '748-3 对照：pass:false＋原因 → 驳回（' + P('pr').status + '）');
  r = await call('o-b', { action: 'reviewPlan', id: 'pp', pass: true, seenRev: 3 });
  ok(r.ok && P('pp').status !== 'pending', '748-4 对照：pass:true → 批准（' + (r.ok ? P('pp').status : r.msg) + '）');

  console.log('\n② 重复批 / 已处理再批');
  const before = JSON.stringify(P('pp'));
  r = await call('o-b', { action: 'reviewPlan', id: 'pp', pass: true, seenRev: P('pp').rev });
  ok(!r.ok && r.msg === '该计划已处理' && JSON.stringify(P('pp')) === before, '★ 748-5 同一张再批一次：「该计划已处理」、单不动');
  r = await call('o-b', { action: 'reviewPlan', id: 'pr', pass: false, note: '再驳', seenRev: P('pr').rev });
  ok(!r.ok && r.msg === '该计划已处理', '748-6 已驳回的再驳：拒（' + r.msg + '）');
  for (const st of ['withdrawn', 'cancelled', 'customer_submitted', 'rejected', 'approved', 'locked', 'draft']) {
    seed([plan('px', st)]);
    const r1 = await call('o-b', { action: 'reviewPlan', id: 'px', pass: true, seenRev: 3 });
    const r2 = await call('o-b', { action: 'reviewPlan', id: 'px', pass: false, note: 'x', seenRev: 3 });
    ok(!r1.ok && !r2.ok && same('px', st), '★ 748-7 状态 ' + st + '：批、驳都拒，单不动（' + r1.msg + ' / ' + r2.msg + '）');
  }
  seed([plan('po', 'pending', { orderId: 'o9', code: 'SJTH-9' })]);
  r = await call('o-b', { action: 'reviewPlan', id: 'po', pass: true, seenRev: 3 });
  ok(!r.ok && P('po').status === 'pending' && !S.orders.some(o => o.planId === 'po'), '748-8 已生成提货单的半截单（还挂 pending）：不再建第二张（' + r.msg + '）');
  seed([plan('pi', 'pending', { issuing: true })]);
  r = await call('o-b', { action: 'reviewPlan', id: 'pi', pass: true, seenRev: 3 });
  ok(!r.ok && same('pi', 'pending'), '748-9 出单中（issuing）的锁价单：领导批拒（' + r.msg + '）');
  seed([plan('ph', 'pending', { ovHold: true })]);
  r = await call('o-b', { action: 'reviewPlan', id: 'ph', pass: true, seenRev: 3 });
  ok(!r.ok && same('ph', 'pending'), '748-10 等运维核实（ovHold）的：领导批拒（' + r.msg + '）');
  seed([plan('pv', 'pending')]);
  r = await call('o-b', { action: 'reviewPlan', id: 'pv', pass: true, seenRev: 2 });
  ok(!r.ok && same('pv', 'pending'), '748-11 看的是旧版本（seenRev 2，现 3）：拒（' + r.msg + '）');

  console.log('\n③ 跨单位 / 岗位 / 伪造');
  seed([plan('pE', 'pending'), plan('pJ', 'pending', { orgUnit: TJ })]);
  r = await call('o-bJ', { action: 'reviewPlan', id: 'pE', pass: true, seenRev: 3 });
  const r2 = await call('o-bJ', { action: 'reviewPlan', id: 'pE', pass: false, note: '越权', seenRev: 3 });
  ok(!r.ok && r.msg === '无权限或不存在' && !r2.ok && r2.msg === '无权限或不存在' && same('pE', 'pending'), '★ 748-12 天津领导批 / 驳电商的计划：「无权限或不存在」、单不动');
  r = await call('o-bJ', { action: 'reviewPlan', id: 'nope', pass: true, seenRev: 3 });
  ok(!r.ok && r.msg === '无权限或不存在', '748-13 不存在的单：同一句「无权限或不存在」（' + r.msg + '）');
  for (const who of ['o-s', 'o-k', 'o-p', 'o-w', 'o-g', 'o-pd', 'o-nobody']) {
    seed([plan('pE', 'pending')]);
    const a = await call(who, { action: 'reviewPlan', id: 'pE', pass: true, seenRev: 3, role: 'boss', internal: true, OPENID: 'o-b', userInfo: { role: 'boss' } });
    ok(!a.ok && same('pE', 'pending'), '★ 748-14 ' + who.slice(2) + ' 塞 role/internal/OPENID 批：拒、单不动（' + a.msg + '）');
  }
  seed([plan('pE', 'pending')]);
  r = await call('o-bJ', { action: 'reviewPlan', id: 'pE', pass: true, seenRev: 3, internal: true, orgUnit: E });
  ok(!r.ok && same('pE', 'pending'), '748-15 天津领导事件里塞 internal / orgUnit：仍拒（' + r.msg + '）');
  seed([plan('pE', 'pending')]);
  r = await call('o-bE', { action: 'reviewPlan', id: 'pE', pass: true, seenRev: 3 });
  ok(r.ok && P('pE').status !== 'pending', '748-16 对照：本单位领导批得了（' + (r.ok ? P('pE').status : r.msg) + '）');
  seed([plan('pJ', 'pending', { orgUnit: TJ })]);
  r = await call('o-a', { action: 'reviewPlan', id: 'pJ', pass: false, note: '运维驳', seenRev: 3 });
  ok(r.ok && P('pJ').status === 'rejected', '748-17 对照：运维任何单位都能处理（' + (r.ok ? P('pJ').status : r.msg) + '）');
  // id 传对象 / 数组：不当查询条件用
  seed([plan('pE', 'pending')]);
  r = await call('o-b', { action: 'reviewPlan', id: { $ne: '' }, pass: true, seenRev: 3 });
  ok(!r.ok && same('pE', 'pending'), '748-18 id 传对象：拒、不命中任何单（' + r.msg + '）');

  console.log('\n' + (bad ? '❌ d748 有 ' + bad + ' 条没过（共 ' + n + ' 条）' : '✅ d748 全部通过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ d748 跑崩', e); process.exit(1); });
