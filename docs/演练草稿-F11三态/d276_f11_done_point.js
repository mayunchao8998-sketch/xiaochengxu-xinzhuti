// d276 · 2026-09-24 F11 唯一权威完成点 + 60 秒后三分法 + F12 抢先类不带所见版本（设计草稿，审核派）
// 依据：Codex 第七八轮正式回复（09-24）第 1 部分 F11 第一处、第二处，F12 一段；规格-F11F12 §3 / F12 §1 同日改
// ① 一个动作写两个集合（markPlanExported：orders、plans），第一处完成标记 doneReqId 写上、第二处失败 → 同一 reqId 再查必须「结果未明」，不能回成功
// ② 60 秒后：完整完成点已落 → 回首次成功（护栏）；部分痕迹 / 查询出错 → 结果未明；无痕迹但原执行未证明失效 → 仍结果未明（不回「没有受理」）
// ③ F12：抢先类（审批、导出、撤单、改单）不带 seenRev → 回「请更新小程序后再试」，库不动，不放行
// 造数和桩照 lab/d212_f11_reqid.js、lab/d248_d8_f12.js。桩只在本文件里包一层 update（第二处完成标记写不上），不改 lab/stubs
// 现在的代码跑会红（reqBizLookup 找到任意一个 doneReqId 就报 done；pending 超时无痕迹回「没有受理」；revGate 过渡期放行）——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, stub, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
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
  if (failCol && this.name === failCol && o && o.data && o.data.doneReqId) { const e = new Error('database request timeout (d276 桩：第二处完成标记)'); e.errCode = -501001; throw e; }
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
  ok(o1.doneReqId === K1 && p1.doneReqId !== K1 && p1.lastReqId === K1, '造数到位：orders 有 doneReqId、plans 只有 lastReqId（' + (o1.doneReqId === K1) + ' / ' + (p1.doneReqId === K1) + '）');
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
  ok(firstOk && r.ok && r.again && S.plans[0].doneReqId === K2 && S.orders[0].doneReqId === K2, '护栏：完整完成点已落 → 回首次成功（' + say(r) + '）');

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
    ['导出 markPlanExported', 'o-k', () => ({ action: 'markPlanExported', id: 'PA', rows: [{ truck: '晋A1', driver: '王师傅', driverPhone: '13800000000' }] }), () => S.plans.find(p => p._id === 'PA').status === 'approved' && !S.plans.find(p => p._id === 'PA').exported],
    ['审批 reviewPlan', 'o-bt', () => ({ action: 'reviewPlan', id: 'PB', pass: false, note: '不行' }), () => S.plans.find(p => p._id === 'PB').status === 'pending'],
    ['撤单 cancelMyPlan', 'o-g', () => ({ action: 'cancelMyPlan', planId: 'PG' }), () => S.plans.find(p => p._id === 'PG').status === 'customer_submitted'],
    ['改单 fixCustZone', 'o-k', () => ({ action: 'fixCustZone', id: 'cs1', zone: 'B2' }), () => S.customer_stock_jobs[0].zone === 'A1'],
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

  // ════ ④ 云会话设计 09-24 补（规格-F11F12 :63、:143「演练待补」；Codex 第七八轮正式回复（09-24）第 1 部分）════
  // reqResults 30 天清理以后，涉及钱和库存的动作要有永久业务去重键或墓碑：第 31 天同一 reqId 迟到重试不能重办
  // 判法只看行为：清理跑过、同一 reqId 同一内容再交 → 客户存货单不多一张、库存台账不多一笔；回话可以是「首次成功」或拒，不能是新办一次
  console.log('\n④ reqResults 清理后第 31 天迟到重试');
  seed();
  const K6 = rid();
  const CS = { action: 'submitCustStock', reqId: K6, direction: 'in', truck: '晋A12345', driver: '老王', driverPhone: '13811112222', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }] };
  as('o-g'); r = await api.main(CS);
  const n6 = S.customer_stock_jobs.length, led6 = (S.customer_stock_ledger || []).length, firstNo = JSON.stringify((r && r.data) || {});
  ok(r && r.ok && n6 === 1, '造数到位：首次提交成功，客户存货单 1 张（' + say(r) + '）');
  const D31 = 31 * 86400000;
  Object.assign(REC(K6), { at: new Date(Date.now() - D31), atMs: Date.now() - D31 });
  as(''); const sw = await api.main({ Type: 'Timer', nowMs: Date.now() });
  const rec6 = REC(K6);
  ok(sw && sw.ok, '　定时清理跑过（' + JSON.stringify((sw && sw.data) || {}) + '）');
  ok(!rec6._id || rec6.code !== 'pending', '　造数到位：reqResults 那条已清掉或换成墓碑（' + (rec6._id ? '留了 ' + rec6.code : '已清掉') + '）');
  as('o-g'); r = await api.main(Object.assign({}, CS));
  ok(S.customer_stock_jobs.length === n6, '★ 第 31 天同一 reqId 迟到重试：客户存货单不多一张（现在 ' + n6 + ' → ' + S.customer_stock_jobs.length + '）');
  ok((S.customer_stock_ledger || []).length === led6, '★ 　库存台账不多一笔（现在 ' + led6 + ' → ' + (S.customer_stock_ledger || []).length + '）');
  ok(!(r && r.ok) || r.again || (r.data && r.data.again && r.data.code === JSON.parse(firstNo).code), '　回话不是「新办了一次」：回首次成功（again）或拒（' + say(r) + '）');
  ok(!(r && r.notAccepted), '　不回「没有受理，请重新提交」——那会叫人再交一次（' + say(r) + '）');
  // 导出（库存 + 锁货）同样：清理后迟到重试，计划不被再导一次、出库单不多一张
  seed();
  const K7 = rid();
  as('o-k'); r = await api.main(EXP(K7));
  const ord7 = S.orders.length, plan7 = JSON.stringify(S.plans[0]);
  ok(r && r.ok, '造数到位：导出首次成功（' + say(r) + '）');
  Object.assign(REC(K7), { at: new Date(Date.now() - D31), atMs: Date.now() - D31 });
  as(''); await api.main({ Type: 'Timer', nowMs: Date.now() });
  as('o-k'); r = await api.main(EXP(K7));
  ok(S.orders.length === ord7 && JSON.stringify(S.plans[0]) === plan7, '★ 导出第 31 天迟到重试：出库单不多、计划原样（' + say(r) + '）');
  ok(!(r && r.notAccepted), '　不回「没有受理，请重新提交」（' + say(r) + '）');

  // 钱：记预付额度（addFundBatch 没有自带 reqId 查重，不在 REPLAY_OK）——清理后迟到重试不许再记一笔
  // （submitCustStock 自带 F2 同 reqId 查重，上面那例拿掉 reqBizLookup 也照样绿，代表不了一般动作；这一例才是真判据）
  seed();
  S.users.push(U('boss', 'boss', { orgUnit: '公司领导' }));
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: 'x', at: new Date() }] }];
  const K8 = rid(), FB = { action: 'addFundBatch', reqId: K8, date: '2026-09-24', amount: 500000 };
  const nb = () => (S.millstock[0].fundBatches || []).length;
  as('o-boss'); r = await api.main(FB);
  const nb8 = nb();
  ok(r && r.ok && nb8 === 2, '造数到位：记预付 500,000 首次成功（' + say(r) + '，' + nb8 + ' 笔）');
  Object.assign(REC(K8), { at: new Date(Date.now() - D31), atMs: Date.now() - D31 });
  as(''); await api.main({ Type: 'Timer', nowMs: Date.now() });
  as('o-boss'); r = await api.main(Object.assign({}, FB));
  ok(nb() === nb8, '★ 预付第 31 天同一 reqId 迟到重试：不再记一笔 500,000（现在 ' + nb8 + ' → ' + nb() + ' 笔；' + say(r) + '）');
  ok(!(r && r.notAccepted), '　不回「没有受理，请重新提交」（' + say(r) + '）');

  console.log('\n合计 ' + good + ' ✅ / ' + bad + ' ❌');
  console.log(bad ? '❌ d276 有 ' + bad + ' 处不对' : '✅ d276 全部通过');
  process.exit(bad ? 1 : 0);
})();
