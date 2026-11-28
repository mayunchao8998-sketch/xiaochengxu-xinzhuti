// d276 · 2026-09-24 F11 唯一权威完成点 + 60 秒后三分法 + F12 抢先类不带所见版本（设计草稿，审核派）
// 依据：Codex 第七八轮正式回复（09-24）第 1 部分 F11 第一处、第二处，F12 一段；规格-F11F12 §3 / F12 §1 同日改
// ① 一个动作写两个集合（markPlanExported：orders、plans），第一处完成标记 doneReqId 写上、第二处失败 → 同一 reqId 再查必须「结果未明」，不能回成功
// ② 60 秒后：完整完成点已落 → 回首次成功（护栏）；部分痕迹 / 查询出错 → 结果未明；无痕迹但原执行未证明失效 → 仍结果未明（不回「没有受理」）
// ③ F12：抢先类（审批、导出、撤单、改单）不带 seenRev → 回「请更新小程序后再试」，库不动，不放行
// 2026-09-24 云会话代码抄进 lab：③ 四个事件显式写 seenRev: undefined（lab/load.js 约定：没写 seenRev 按新前端补当时版本；要模拟旧前端就显式写）。
// 造数和桩照 lab/d212_f11_reqid.js、lab/d248_d8_f12.js。桩只在本文件里包一层 update（第二处完成标记写不上），不改 lab/stubs
// 现在的代码跑会红（reqBizLookup 找到任意一个 doneReqId 就报 done；pending 超时无痕迹回「没有受理」；revGate 过渡期放行）——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, stub, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const hasDone = (d, k) => !!d && ((Array.isArray(d.doneReqs) && d.doneReqs.indexOf(k) >= 0) || d.doneReqId === k);   // 2026-09-25 审核 5bb 58：完成标记改成 doneReqs 数组（老单 doneReqId 照认）
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; else good++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const A = '山西测试甲钢铁有限公司';
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const isOkReply = r => !!(r && r.ok);
const isUnknown = r => !!(r && !r.ok && (r.unknown || r.pending) && !r.notAccepted);
const say = r => r ? (r.ok ? '回成功' : (r.notAccepted ? '回没有受理' : r.unknown ? '回结果未明' : r.pending ? '回处理中' : '') + '（' + (r.msg || '') + '）') : '无返回';

// 第二处完成标记写不上：包 Query.update，只拦「写 doneReqId 且集合是 failCol」的那一次
const Q = Object.getPrototypeOf(stub.database().collection('x'));
const updRaw = Q.update;
let failCol = null;
Q.update = async function (o) {
  if (failCol && this.name === failCol && o && o.data && (o.data.doneReqId || o.data.doneReqs)) {   /* 2026-09-25 5bb 58：完成标记改成 doneReqs */ const e = new Error('database request timeout (d276 桩：第二处完成标记)'); e.errCode = -501001; throw e; }
  return updRaw.call(this, o);
};

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.orders = [{ _id: 'O1', code: 'CK-T-1', planId: 'PA', status: 'pending_export', direction: 'out', rows: [], logs: [], rev: 1 }];
  S.plans = [{ _id: 'PA', schemeCode: 'JH-T-A', _openid: 'o-g', companyKey: A, customerName: A, status: 'approved', exported: false, orderId: 'O1',
    rows: [{ spec: 'Φ16', weight: 10 }], logs: [], rev: 5 }];
  S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.customer_stock_jobs = []; S.customer_stock_ledger = [];
}
const EXP = (k) => ({ action: 'markPlanExported', id: 'PA', seenRev: 5, reqId: k, rows: [{ truck: '晋A1', driver: '王师傅', driverPhone: '13800000000' }] });
const REC = k => (S.reqResults || []).find(x => x._id === k) || {};
const ago = (k, code) => Object.assign(REC(k), { code: code, at: new Date(Date.now() - 61000), atMs: Date.now() - 61000 });

(async () => {
  console.log('\n【d276】F11 唯一权威完成点 / 60 秒后三分法 / F12 抢先类必带所见版本');

  console.log('\n① 第一处完成标记成功、第二处失败');
  seed();
  const K1 = rid();
  failCol = 'plans';   // markPlanExported 先写 orders 的完成标记，再写 plans 的——plans 这一处写不上
  as('o-k'); let r = await api.main(EXP(K1));
  failCol = null;
  const o1 = S.orders[0], p1 = S.plans[0];
  ok(hasDone(o1, K1) && !hasDone(p1, K1) && p1.lastReqId === K1, '造数到位：orders 有 doneReqId、plans 只有 lastReqId（' + (hasDone(o1, K1)) + ' / ' + (hasDone(p1, K1)) + '）');
  ok(!isOkReply(r), '　当次不回成功（' + say(r) + '）');
  as('o-k'); r = await api.main(EXP(K1));
  ok(isUnknown(r), '★ 同一 reqId 再交（记的是 error）：回「结果未明」，不能回成功（' + say(r) + '）');
  ago(K1, 'pending');   // 当作云函数被杀、连 error 都没落：占位还是 pending，已过 60 秒
  as('o-k'); r = await api.main(EXP(K1));
  ok(isUnknown(r), '★ 同一 reqId 再交（pending 超 60 秒）：回「结果未明」，不能回成功（' + say(r) + '）');
  as('o-k'); const q1 = await api.main({ action: 'qReqResult', id: K1 });
  ok(q1.ok && q1.data && q1.data.code !== 'ok' && q1.data.status !== 'done', '★ qReqResult 不把半截流程报成已完成（code ' + (q1.data && q1.data.code) + ' / ' + (q1.data && q1.data.status) + '）');
  ok(REC(K1).code !== 'ok', '　reqResults 没被改写成 ok（' + REC(K1).code + '）');

  console.log('\n② 60 秒后三分法');
  seed();
  const K2 = rid();
  as('o-k'); r = await api.main(EXP(K2));
  const firstOk = r.ok;
  ago(K2, 'pending'); delete REC(K2).data;
  as('o-k'); r = await api.main(EXP(K2));
  ok(firstOk && r.ok && r.again && hasDone(S.plans[0], K2) && hasDone(S.orders[0], K2), '护栏：完整完成点已落 → 回首次成功（' + say(r) + '）');

  seed();
  const K3b = rid();
  // 占位用真请求拿（摘要照真算）：首次执行读 plans 时抛错，业务单没动；再在 plans 上补一个 lastReqId 当「写了一半」
  S.__throwOn = { plans: 'database request timeout' };
  as('o-k'); await api.main(EXP(K3b));
  S.__throwOn = null;
  S.plans[0].lastReqId = K3b;
  ago(K3b, 'pending');
  as('o-k'); r = await api.main(EXP(K3b));
  ok(isUnknown(r), '部分痕迹（业务单只有 lastReqId）→ 结果未明、待人工核（' + say(r) + '）');
  ago(K3b, 'pending');
  S.__throwOn = { orders: 'database request timeout' };
  as('o-k'); r = await api.main(EXP(K3b));
  S.__throwOn = null;
  ok(isUnknown(r), '查业务单出错 → 结果未明（' + say(r) + '）');

  seed();
  const K4 = rid();
  S.__throwOn = { plans: 'database request timeout' };   // 让首次执行半路停、业务单上什么都没留
  as('o-k'); await api.main(EXP(K4));
  S.__throwOn = null;
  ok(!S.plans[0].lastReqId && !S.orders[0].lastReqId && !S.plans[0].doneReqId, '造数到位：业务单上没有这个 reqId 的任何痕迹');
  ago(K4, 'pending');
  as('o-k'); r = await api.main(EXP(K4));
  ok(isUnknown(r) && !r.notAccepted, '★ pending 超 60 秒、无业务痕迹、原执行未证明失效 → 仍结果未明，不回「没有受理」（' + say(r) + '）');
  ok(REC(K4).code !== 'void', '　reqResults 不记 void（' + REC(K4).code + '）');
  seed();
  const K5 = rid();
  S.__throwOn = { plans: 'database request timeout' };
  as('o-k'); await api.main(EXP(K5));
  S.__throwOn = null;
  ago(K5, 'error');
  as('o-k'); r = await api.main(EXP(K5));
  ok(isUnknown(r) && !r.notAccepted, '★ 记 error、无业务痕迹，但 markPlanExported 没有逐动作证明（锁、通知等副作用无痕迹）→ 仍结果未明（' + say(r) + '）');

  console.log('\n③ F12 抢先类不带 seenRev');
  delete process.env.REV_SEEN_FROM;   // 没设上线日 = 现在代码按「过渡期」放行
  const F12 = [
    ['导出 markPlanExported', 'o-k', () => ({ seenRev: undefined, action: 'markPlanExported', id: 'PA', rows: [{ truck: '晋A1', driver: '王师傅', driverPhone: '13800000000' }] }), () => S.plans.find(p => p._id === 'PA').status === 'approved' && !S.plans.find(p => p._id === 'PA').exported],
    ['审批 reviewPlan', 'o-bt', () => ({ seenRev: undefined, action: 'reviewPlan', id: 'PB', pass: false, note: '不行' }), () => S.plans.find(p => p._id === 'PB').status === 'pending'],
    ['撤单 cancelMyPlan', 'o-g', () => ({ seenRev: undefined, action: 'cancelMyPlan', planId: 'PG' }), () => S.plans.find(p => p._id === 'PG').status === 'customer_submitted'],
    ['改单 fixCustZone', 'o-k', () => ({ seenRev: undefined, action: 'fixCustZone', id: 'cs1', zone: 'B2' }), () => S.customer_stock_jobs[0].zone === 'A1'],
  ];
  for (const [name, who, ev, still] of F12) {
    seed();
    S.plans.push({ _id: 'PB', schemeCode: 'JH-T-B', _openid: 'o-g', byRole: 'sales', status: 'pending', rows: [], logs: [], rev: 5 },
      { _id: 'PG', schemeCode: 'JH-T-G', _openid: 'o-g', companyKey: A, status: 'customer_submitted', rows: [], logs: [], rev: 2 });
    S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', zone: 'A1', ledgered: true,
      truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], wenxiBills: [], logs: [], rev: 3 }];
    as(who); r = await api.main(ev());
    ok(!r.ok && r.msg === '请更新小程序后再试' && still(), '★ ' + name + ' 不带 seenRev：回「请更新小程序后再试」，库不动（' + (r.ok ? '放行了' : r.msg) + '）');
  }

  // 2026-09-24 云会话代码补（草稿 TODO「30 天清理后第 31 天迟到重试不重办」）
  console.log('\n⑨ reqResults 30 天后留墓碑：第 31 天迟到重试不重办');
  seed();
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', zone: 'A1', ledgered: true,
    truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], wenxiBills: [], logs: [], rev: 3 }];
  const K9 = rid(), J9 = () => S.customer_stock_jobs[0];
  as('o-k'); r = await api.main({ action: 'fixCustZone', id: 'cs1', zone: 'B2', seenRev: 3, reqId: K9 });
  const z1 = J9().zone;
  Object.assign(REC(K9), { at: new Date(Date.now() - 31 * 86400000), atMs: Date.now() - 31 * 86400000 });
  as(''); await api.main({ Type: 'Timer', nowMs: Date.now() });
  Object.assign(J9(), { zone: 'A1', rev: 3 });   // 最坏情况：库区后来被改回、版本号也对得上——迟到的同键请求要是重跑，就会再改成 B2
  as('o-k'); const r9 = await api.main({ action: 'fixCustZone', id: 'cs1', zone: 'B2', seenRev: 3, reqId: K9 });
  ok(r.ok && z1 === 'B2' && REC(K9).tomb === true && J9().zone === 'A1' && r9.ok && r9.again, '★ 第 31 天同键迟到重试：墓碑还在，回原结果、不重办（库区 ' + z1 + ' → 改回 A1 → ' + J9().zone + '，' + say(r9) + '）');

  console.log('\n合计 ' + good + ' ✅ / ' + bad + ' ❌');
  // 2026-09-24 返修 19（审核 5d-19）：注释和代码对齐——完成点写不上真抛（不能报完成）；REQ_VOID_OK / REPLAY_OK 各挂各的注释
  { const SRC = require('fs').readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8') + require('fs').readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/api/reqcore.js'), 'utf8');   // 2026-09-27 74：reqEnd 挪进 reqcore.js
    ok(/if \(!\(dn && dn\.stats && dn\.stats\.updated\)\) throw new Error\(/.test(SRC), '返修 19：完成点写不上就抛（总 catch 回结果未明）');
    ok(/const REQ_VOID_OK = \[\];\n/.test(SRC) && /const REPLAY_OK = \['submitCustStock'\];   \/\/ F2：同 reqId 查重/.test(SRC), '返修 19：F2 那句注释挂回 REPLAY_OK，REQ_VOID_OK 头上只剩它自己的「逐动作证明」注释'); }

  console.log(bad ? '❌ d276 有 ' + bad + ' 处不对' : '✅ d276 全部通过');
  process.exit(bad ? 1 : 0);
})();
