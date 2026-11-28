// d241（09-24 晚设计：以 lab 版为底，补 3 全动作通扫） · E4 越权统一句「无权限或不存在」（演练断言-C7E4E5批 §二；设计 09-24 草稿，给代码抄进 lab/）
// 方法：每个按 id 取 / 改的接口各调两次——①不存在的 id ②别人的 id——两次 msg 必须逐字一样，都等于 NO_ACCESS
// 草稿：照现在的代码跑会红（E4 还没落：「单据不存在」14 处、NOT_UNIT 7 处）——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NO_ACCESS = '无权限或不存在';
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '电商分公司' }), U('k', 'keeper'), U('p', 'purchase'),
    U('sA', 'sales', { orgUnit: '电商分公司' }), U('sB', 'sales', { orgUnit: '电商分公司' }), U('sC', 'sales', { orgUnit: '运城分公司' }),
    U('gA', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('gB', 'guest', { company: B, companyKey: B, companyRole: 'owner' }), U('w', 'wenxi')];
  S.plans = [{ _id: 'PA', schemeCode: 'JH-T-A', _openid: 'o-sA', salesOpenid: 'o-sA', byRole: 'sales', orgUnit: '电商分公司', customerName: A, companyKey: A, status: 'pending', rows: [], trucks: [], logs: [] },
    { _id: 'PC', schemeCode: 'JH-T-C', _openid: 'o-sC', salesOpenid: 'o-sC', byRole: 'sales', orgUnit: '运城分公司', customerName: B, companyKey: B, status: 'pending', rows: [], trucks: [], logs: [] }];
  S.orders = [{ _id: 'OA', mode: 'out', code: 'SJTH-T-A', salesOpenid: 'o-sA', orgUnit: '电商分公司', voided: false, items: [], logs: [] },
    { _id: 'OC', mode: 'out', code: 'SJTH-T-C', salesOpenid: 'o-sC', orgUnit: '运城分公司', voided: false, items: [], logs: [] }];
  S.requests = [{ _id: 'RC', _openid: 'o-sC', orgUnit: '运城分公司', status: 'pending', kind: 'order', orderId: 'OC', logs: [] }];
  S.customer_stock_jobs = [{ _id: 'csA', customerOpenid: 'o-gA', companyKey: A, company: A, status: 'keeper_export', rows: [], logs: [] }];
  S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
  // 2026-09-24 口径审核员补的几组用到的单
  S.plans.push({ _id: 'PL', schemeCode: 'JH-T-L', _openid: 'o-sA', salesOpenid: 'o-sA', byRole: 'sales', orgUnit: '电商分公司', customerName: A, companyKey: A, status: 'locked', lockAt: new Date(), rows: [], trucks: [], logs: [] });
  S.requests.push({ _id: 'RS', _openid: 'o-sA', orgUnit: '电商分公司', status: 'pending', kind: 'order', orderId: 'OA', signers: [{ openid: 'o-bb', name: '人bb' }], logs: [] });
  S.users.push(U('pz', 'keeper', { orgUnit: '运城分公司', status: 'pending' }));
  S.orders[1].actualAlerts = [{ spec: 'Φ12', text: '少 1 件' }];
  // 2026-09-24 返修 10（审核 5b-10）：别单位客户提交、还没确认的计划（以 planId 为键的 cancelMyPlan 用）
  S.plans.push({ _id: 'PS', schemeCode: 'JH-T-S', _openid: 'o-gB', byRole: 'guest', orgUnit: '运城分公司', customerName: B, companyKey: B, status: 'customer_submitted', rows: [], trucks: [], logs: [] });
  S.plans.push({ _id: 'PT', schemeCode: 'JH-T-T', _openid: 'o-sA', salesOpenid: 'o-sA', byRole: 'sales', orgUnit: '电商分公司', status: 'pending', rows: [], trucks: [], logs: [] });   // 别人的、还没批（状态话会先冒出来的那种）
}
// [分组, 身份, 动作, 参数（id 位置用 X 占位）, 别人的 id]
const CASES = [
  ['E-1', 'o-p', 'qOrderDoc', { id: 'X' }, 'OA'],
  ['E-2', 'o-gB', 'applyPlanWithdraw', { planId: 'X', reason: '改了' }, 'PA'],
  ['E-2', 'o-sB', 'applyPlanChange', { planId: 'X', type: 'edit', reason: '改了' }, 'PA'],
  ['E-2', 'o-bb', 'reviewPlan', { id: 'X', pass: true }, 'PC'],
  ['E-3', 'o-sB', 'applyRequest', { orderId: 'X', reason: '改一下', type: 'edit', changes: {} }, 'OA'],
  ['E-3', 'o-sB', 'markSaleInvoice', { id: 'X' }, 'OA'],
  ['E-4', 'o-w', 'applyRetake', { id: 'X', truck: '晋M·T0001', groups: ['tail'], reason: '照片模糊', note: '看不清' }, 'OA'],   // 09-24 带原因防空过（原来缺 reason，两次都先被「请写一句为什么要重传」拦住）
  ['E-5', 'o-gB', 'qCustStockDoc', { id: 'X' }, 'csA'],
  ['E-6', 'o-bb', 'reviewRequest', { id: 'X', pass: true }, 'RC'],
  ['E-7', 'o-bb', 'qSettleDoc', { no: 'X' }, 'OC'],
  // 2026-09-24 口径审核员（C7E4E5 审）：tableGate 读单后一律同一句；cancelRequest 先查单；存疑 ①②
  ['E-8', 'o-sB', 'issuePickup', { id: 'X' }, 'PL'],          // 业务经理拿别人的锁货计划点「去提货」
  ['E-9', 'o-bt', 'reviewRequest', { id: 'X', pass: true }, 'RS'],   // 领导审批不在会签名单里的申请
  ['E-10', 'o-sB', 'cancelRequest', { id: 'X' }, 'RC'],      // 撤别人的申请
  ['E-11', 'o-bb', 'reviewUser', { id: 'X', pass: true }, 'u-pz'],   // 别单位的待审人员 / 不存在的人员 id
  ['E-12', 'o-bb', 'ackActualAlert', { id: 'X' }, 'OC'],      // 分公司领导标别单位的实发异常
  // 口径审核员第二轮：savePlanTrucks——不存在 / 别人的计划 / 别人的出库单三次同一句
  ['E-13', 'o-sB', 'savePlanTrucks', { id: 'X', trucks: [{ truck: '晋测A0002' }] }, 'PT'],
  ['E-13', 'o-sB', 'savePlanTrucks', { id: 'X', trucks: [{ truck: '晋测A0002' }] }, 'OA'],
  // 2026-09-24 返修 10：以 planId 为键的 cancelMyPlan——分公司领导、库管、业务经理、物采拿别单位的计划号，和不存在的号同一句
  ['E-14', 'o-bb', 'cancelMyPlan', { planId: 'X', reason: '演练' }, 'PS'],
  ['E-14', 'o-k', 'cancelMyPlan', { planId: 'X', reason: '演练' }, 'PS'],
  ['E-14', 'o-sA', 'cancelMyPlan', { planId: 'X', reason: '演练' }, 'PS'],
  ['E-14', 'o-p', 'cancelMyPlan', { planId: 'X', reason: '演练' }, 'PS']
];
(async () => {
  console.log('\n【d241】E4 越权统一句');
  for (const [grp, who, action, arg, other] of CASES) {
    seed();
    const sub = v => JSON.parse(JSON.stringify(arg).replace(/"X"/g, JSON.stringify(v)));
    as(who); const r1 = await api.main(Object.assign({ action: action }, sub('NOPE-' + Date.now())));
    as(who); const r2 = await api.main(Object.assign({ action: action }, sub(other)));
    ok(!r1.ok && !r2.ok && r1.msg === NO_ACCESS && r2.msg === NO_ACCESS,
      grp + ' ' + action + '（' + who + '）：不存在「' + r1.msg + '」／别人的「' + r2.msg + '」');
  }
  // 注：客户、闻喜库在分发层按岗位整体拦（「客户账号无权进行此操作」「闻喜库账号仅可…」）——算不算 E4 范围由审核定（预审表已记）
  console.log('\n2.2 NOT_UNIT 删掉');
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const EXP = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
  ok(!/NOT_UNIT/.test(SRC), 'N-1 api 里没有 NOT_UNIT（现在 ' + (SRC.match(/NOT_UNIT/g) || []).length + ' 处）');
  ok(!/由本单位领导或公司领导处理/.test(SRC + EXP), 'N-2 api、export 都不出现指路句');
  ok(!/fail\('单据不存在'\)/.test(SRC), '「单据不存在」不再直接回（现在 ' + (SRC.match(/fail\('单据不存在'\)/g) || []).length + ' 处）');
  ok(!/msg: '单据不存在'|这张单不归你，看不了也导不了/.test(EXP), 'export 云函数同一句（09-24 预审第 5 批发现）');
  ok(!/人员工作量仅领导可看|请公司领导查看/.test(SRC), '审计读接口 qTrace 不出指路句');

  // ════ 3 · 全动作通扫（09-24 晚设计补，审核派：C7E4E5 那处 savePlanTrucks 漏网——只 grep 措辞会漏，改成按动作逐个过）════
  // 做法：从 api 分发 switch 里把所有 case 名取出来；每个动作、每个「局外人」岗位各调两次：
  //   ① 别人的单 X9（计划 / 出入库单 / 申请 / 客户存货都放一张 _id = X9、编号 X9 的，归运城分公司、业务经理 sC、客户乙）
  //   ② 不存在的 NOPE9
  // 常见 id 参数一次都带上（id / planId / orderId / requestId / jobId / no / code / schemeCode / saleSettleNo）。每次调用前重新造数（写动作会改单）。
  // 判红：两次都没成、回话不一样（能试出存不存在）；或 X9 成了、NOPE9 没成（成败本身就泄露）；或 X9 的回包里带出了别人的东西（运城 / 乙 / sC）。
  // 岗位整体拦截（两次同一句）、列表类不认 id（两次一样）都不算。确实该放行的写进 SWEEP_ALLOW 并写理由。
  console.log('\n3 全动作 × 局外人：别人的单和不存在的单回话一样');
  const SW_SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const swi = SW_SRC.indexOf('switch (action) {');
  const ACTS = [...new Set([...SW_SRC.slice(swi, SW_SRC.indexOf('\n    } })()', swi) > 0 ? SW_SRC.indexOf('\n    } })()', swi) : swi + 60000).matchAll(/case '(\w+)':/g)].map(m => m[1]))];
  const SWEEP_ALLOW = {
    // 'actionName': '为什么放行不算泄露（审核认过才加）',
  };
  const OUT = ['o-sA', 'o-bb', 'o-gA'];   // 电商业务经理 A、电商分公司领导、甲家客户——X9 对他们都是「别人的」
  const RY = '运城分公司';
  const seedX = () => {
    seed();
    S.plans.push({ _id: 'X9', schemeCode: 'X9', _openid: 'o-sC', salesOpenid: 'o-sC', byRole: 'sales', orgUnit: RY, customerName: B, companyKey: B, status: 'pending', rows: [{ spec: 'Φ25×9000', weight: 10, pieces: 5 }], trucks: [], logs: [] });
    S.orders.push({ _id: 'X9', mode: 'out', code: 'X9', ticketNo: 'X9', saleSettleNo: 'X9', salesOpenid: 'o-sC', orgUnit: RY, party: B, companyKey: B, voided: false, items: [{ spec: 'Φ25×9000', weight: 10, pieces: 5, salePrice: 3571 }], logs: [] });
    S.requests.push({ _id: 'X9', _openid: 'o-sC', orgUnit: RY, status: 'pending', kind: 'order', orderId: 'X9', logs: [] });
    S.customer_stock_jobs.push({ _id: 'X9', code: 'X9', customerOpenid: 'o-gB', companyKey: B, company: B, direction: 'out', status: 'keeper_export', rows: [{ spec: 'Φ25×9000', weight: 3, pieces: 2 }], logs: [] });
  };
  const ARGS = v => ({ id: v, planId: v, orderId: v, requestId: v, jobId: v, no: v, code: v, schemeCode: v, saleSettleNo: v, note: '演练', reason: '演练', pass: false });
  const LEAK = /运城分公司|山西测试乙|o-sC|3571/;
  const hits = [];
  for (const act of ACTS) {
    if (SWEEP_ALLOW[act]) continue;
    for (const who of OUT) {
      seedX(); as(who); let rx, rn;
      try { rx = await api.main(Object.assign({ action: act }, ARGS('X9'))); } catch (e) { rx = { ok: false, msg: 'THROW ' + e.message }; }
      seedX(); as(who);
      try { rn = await api.main(Object.assign({ action: act }, ARGS('NOPE9'))); } catch (e) { rn = { ok: false, msg: 'THROW ' + e.message }; }
      rx = rx || {}; rn = rn || {};
      const jx = JSON.stringify(rx.data || '');
      if (!rx.ok && !rn.ok && rx.msg !== rn.msg) hits.push(act + ' · ' + who + '：别人的「' + rx.msg + '」≠ 不存在的「' + rn.msg + '」');
      else if (rx.ok && !rn.ok) hits.push(act + ' · ' + who + '：别人的单成了、不存在的没成（「' + rn.msg + '」）');
      else if (rx.ok && LEAK.test(jx) && !LEAK.test(JSON.stringify(rn.data || ''))) hits.push(act + ' · ' + who + '：回包里带出别人的东西（' + (jx.match(LEAK) || [''])[0] + '）');
    }
  }
  ok(ACTS.length >= 100, '3-0 从分发 switch 取到 ' + ACTS.length + ' 个动作（少于 100 说明取法坏了）');
  ok(hits.length === 0, '3-1 全动作通扫：' + ACTS.length + ' 个动作 × 3 个局外人，别人的单和不存在的单回话一样、不带出别人的东西（有问题的 ' + hits.length + ' 处' + (hits.length ? '：\n       ' + hits.slice(0, 25).join('\n       ') : '') + '）');
  // 反证：savePlanTrucks 那种「别人的单回『无权操作』、不存在回『不存在』」，同一判据必红
  { const fake = [{ ok: false, msg: '无权操作' }, { ok: false, msg: '计划不存在' }];
    ok(!fake[0].ok && !fake[1].ok && fake[0].msg !== fake[1].msg, '3-a 反证：两句不同的样本被判成问题（判据本身有效）'); }

  // 2026-09-24 代码补：settleSaleBatch 按张回话（通扫不带 orders 数组，扫不到）——别人的、不存在的单跳过原因同一句
  seed(); as('o-sB');
  { const rb = await api.main({ action: 'settleSaleBatch', settleNo: 'T1', orders: [{ id: 'OA', prices: [{ spec: 'Φ12', price: 3500 }] }, { id: 'NOPE-B', prices: [{ spec: 'Φ12', price: 3500 }] }] });
    const sk = ((rb.data && rb.data.skipped) || []).map(x => String(x).split('：').slice(1).join('：'));
    ok(rb.ok && sk.length === 2 && sk[0] === NO_ACCESS && sk[1] === NO_ACCESS, '3-2 settleSaleBatch：别人的「' + sk[0] + '」／不存在的「' + sk[1] + '」同一句'); }

  console.log(bad ? '\n❌ d241 有 ' + bad + ' 处不对' : '\n✅ d241 全部通过');
  process.exit(bad ? 1 : 0);
})();
