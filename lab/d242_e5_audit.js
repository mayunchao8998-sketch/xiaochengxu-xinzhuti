// d242 · E5 运维写动作审计 + 三件订正进 oplogs + 审计页谁能看（演练断言-C7E4E5批 §三；设计 09-24 草稿，给代码抄进 lab/）
// 草稿：照现在的代码跑会红（E5 分发层补记、三件订正写 oplog 都没做）——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NO_ACCESS = '无权限或不存在';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '电商分公司' }), U('k', 'keeper'), U('p', 'purchase'),
    U('s', 'sales', { orgUnit: '电商分公司' }), U('g', 'guest', { company: '山西测试甲钢铁有限公司', companyKey: '山西测试甲钢铁有限公司', companyRole: 'owner' }), U('w', 'wenxi')];
  S.plans = [{ _id: 'P1', schemeCode: 'JH-T-1', _openid: 'o-s', salesOpenid: 'o-s', byRole: 'sales', status: 'customer_submitted', rows: [], trucks: [], logs: [] }];
  S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-T-1', salesOpenid: 'o-s', voided: false, driverPhone: '13800001111', items: [{ spec: 'Φ12×12', pieces: 10, weight: 20 }], logs: [] },
    // 2026-09-24 代码补造数：A-1 顶班 confirmPlan 要真办成（有库存）；O-2 重挂要有「指向已不存在出库单」的计划和对得上的目标单
    { _id: 'I1', mode: 'in', code: 'RK-T-1', voided: false, date: '2026-09-01', items: [{ spec: 'Φ12×9000', pieces: 100, weight: 88.8 }], logs: [] },
    { _id: 'O2', mode: 'out', code: 'SJTH-T-2', voided: false, party: '甲客户', date: '2026-09-21', totalWeight: 20, items: [{ spec: 'Φ12×12', pieces: 10, weight: 20 }], logs: [] }];
  S.plans.push({ _id: 'P2', schemeCode: 'JH-T-2', status: 'approved', exported: true, orderId: 'GONE', customerName: '甲客户', planDate: '2026-09-20', totalWeight: 20, rows: [{ spec: 'Φ12×12', pieces: 10, weight: 20 }], logs: [] });
  S.requests = []; S.customer_stock_jobs = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
const logsOf = act => (S.oplogs || []).filter(l => l.act === act || l.action === act);
(async () => {
  console.log('\n【d242】E5 运维审计');

  console.log('\n3.1 运维写动作在分发层记 oplog（带改前改后）');
  seed();
  as('o-a'); let r = await api.main({ action: 'confirmPlan', planId: 'P1', salesUid: 'u-s', rows: [{ cat: '螺纹钢', spec: 'Φ12×9000', pieces: 10, weight: 8.88, quotePrice: 3500 }], truckNo: '晋A12345', driver: '王师傅', driverPhone: '13800001111', driverIdNo: '140000199001011234', planDate: '2026-09-25', projectName: '演练工地', address: '运城市盐湖区' });   /* 2026-09-24 代码：草稿原传空 trucks，confirmPlan 必被拒，before/after 无从谈起；换成一份能办成的 */
  const L = (S.oplogs || []).filter(l => l.byRole === 'admin');
  ok(L.length === 1, 'A-1 运维顶班 confirmPlan：恰好一条 oplog（' + L.length + '）');
  ok(L[0] && L[0].before && L[0].after, 'A-1 带 before / after');
  seed();
  as('o-a'); r = await api.main({ action: 'reviewPlan', id: 'NOPE', pass: true });
  const D = (S.oplogs || []).filter(l => l.byRole === 'admin' && l.result === 'denied');
  ok(!r.ok && D.length === 1 && !D[0].before && !D[0].after && D[0].reason, 'A-3 运维被拒也记一条：result:denied、有 reason、没有 before/after');
  seed();
  as('o-k'); await api.main({ action: 'keeperConfirmBill', id: 'O1', rows: S.orders[0].items });
  ok((S.oplogs || []).filter(l => l.byRole === 'admin').length === 0, 'A-2 非运维做业务动作：分发层不多记');
  seed();
  as('o-a'); await api.main({ action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '改司机', changes: { fields: { driverPhone: '13900002222' } } });
  const txt = JSON.stringify((S.oplogs || []).filter(l => l.byRole === 'admin'));
  ok(!/13800001111|13900002222/.test(txt), 'A-4 before / after 里电话打码，不出全号');

  console.log('\n3.2 三件订正进 oplogs');
  seed();
  // 2026-09-24 C7 批 E5（口径审核员存疑③）：订正工具记的改前改后里，司机电话按 maskText 打码
  { const o0 = JSON.parse(JSON.stringify(S.orders[0])), n0 = S.oplogs.length;
    S.orders[0].items[0].driverPhone = '13800001111';
    as('o-a'); await api.main({ action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ _id: 'O1', why: '演练', rows: [{ i: 0, expect: { spec: S.orders[0].items[0].spec }, set: { driverPhone: '13900003333' } }] }] });
    const lg = JSON.stringify(S.oplogs.slice(n0));
    ok(/139\*\*\*\*3333/.test(lg) && !/13900003333|13800001111/.test(lg), 'O-1b 订正记录的改前改后：司机电话打码（' + lg.slice(0, 80) + '）');
    S.orders[0] = o0; S.oplogs.splice(n0); }
  as('o-a'); r = await api.main({ action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ _id: 'O1', why: '演练', rows: [{ i: 0, expect: { spec: S.orders[0].items[0].spec }, set: { weight: 19.8 } }] }] });   /* 2026-09-24 代码：草稿原传 key 'D242-TEST'（那是试跑，本就不该记）、补丁格式也不对；按真口令和真格式 */
  ok(logsOf('单据订正').length === 1, 'O-1 fixOrderRows 记一条「单据订正」（' + (r.ok ? 'ok' : r.msg) + '）');
  seed();
  as('o-a'); await api.main({ action: 'relinkPlan', plan: 'JH-T-2', target: 'O2' });   /* 2026-09-24 代码：relinkPlan 收的是计划号，造数见 seed */
  ok((S.oplogs || []).length === 0, 'O-2 relinkPlan 空跑不记');
  // 真写口令按代码实际口令改（RELINK-GO）
  as('o-a'); r = await api.main({ action: 'relinkPlan', plan: 'JH-T-2', target: 'O2', apply: 'RELINK-GO' }); if (!r.ok) console.log('    relink:', r.msg);
  ok((S.oplogs || []).length === 1, 'O-2 relinkPlan 真写记一条（计划号、原挂单、新挂单）');

  console.log('\n3.3 审计页只有公司领导和运维能看');
  for (const [who, can] of [['o-bt', true], ['o-a', true], ['o-bb', false], ['o-k', false], ['o-s', false], ['o-p', false]]) {
    seed(); as(who); r = await api.main({ action: 'qTrace', start: '2026-09-01', end: '2026-09-24' });
    ok(can ? r.ok : (!r.ok && r.msg === NO_ACCESS), 'V-' + (can ? 1 : 2) + ' ' + who + '：' + (r.ok ? '能看' : r.msg));
  }
  // 审核 09-24 定：客户、闻喜库在分发层按岗位整体拦，保留原话（不算 E4 统一句）；但必须在查任何单据之前返回
  console.log('\nV-2b 客户 / 闻喜库岗位整体拦：先于查单、存在与否回话一样');
  for (const [who, act, arg] of [['o-g', 'qOrderDoc', 'id'], ['o-g', 'qTrace', null], ['o-w', 'qOrderDoc', 'id'], ['o-w', 'qPlanDoc', 'id']]) {
    seed();
    S.__throwOn = { orders: '读了单据', plans: '读了单据', customer_stock_jobs: '读了单据', requests: '读了单据' };   // 碰一下单据集合就抛
    const mk = v => Object.assign({ action: act }, arg ? { [arg]: v } : { start: '2026-09-01', end: '2026-09-24' });
    as(who); const r1 = await api.main(mk('O1'));
    as(who); const r2 = await api.main(mk('NOPE'));
    S.__throwOn = null;
    ok(!r1.ok && !r2.ok && r1.msg === r2.msg && !/读了单据|未知错误/.test(r1.msg + r2.msg),
      'V-2b ' + who + ' ' + act + '：存在「' + r1.msg + '」／不存在「' + r2.msg + '」，没碰单据集合');
  }
  console.log(bad ? '\n❌ d242 有 ' + bad + ' 处不对' : '\n✅ d242 全部通过');
  process.exit(bad ? 1 : 0);
})();
