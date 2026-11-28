// d211 · 2026-09-24 §101 隔离复测 7 条 + 存疑定夺 + 设计 3 种写法 + 维护优先
// ★7（写坏数据，最急）：业务经理从认领池拿到打码号、原样交回——库里的全号不许被写成打码号；新号带 * 就拒；别的写入口带 * 一律拒
// 1 st.reason / hist   2 计划改单申请 changes.plan   3 撤回申请原因   4 看不了全号的：行备注、地址、项目名   5 qSealable 按单位、先打码再截
// 6 maskText：带分隔符、+86 / 86、全角、「司机」字样   存疑：客户联系人电话同一个判定；AI 草稿服务端代填；export 岗位按请求带
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const PII = require('../miniprogram/utils/pii.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const PH = '13811112222', ID = '110101199003074514', CPH = '13566667777';
const A = '山西甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, price: 3500, salePrice: 3500, quotePrice: 3500 }];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('g', 'guest', { company: A, companyKey: A }), U('s', 'sales', { orgUnit: '华东分公司' }), U('s2', 'sales', { orgUnit: '华东分公司' }), U('b', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '华东分公司' }), U('k', 'keeper'), U('a', 'admin')];
  S.plans = [{ _id: 'POOL', _openid: 'o-g', byRole: 'guest', companyKey: A, customerName: A, schemeCode: 'SH-POOL', status: 'customer_submitted', salesManager: 's', projectName: '项目 司机' + PH, address: '闻喜',
    contactor: '张', contactorPhone: CPH, trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: PH, driverIdNo: ID, rows: ROWS.map(x => Object.assign({ note: '司机电话' + PH }, x)) }], rows: ROWS, totalWeight: 1, createTime: new Date(), logs: [] }];
  S.orders = [{ _id: 'I1', code: 'RK-1', mode: 'in', date: '2026-09-20', voided: false, items: [{ spec: 'Φ16×9000', weight: 100, pieces: 50 }], totalWeight: 100, logs: [], remark: '司机电话 ' + PH + ' 送货', verified: false }];
  S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_jobs = []; S.customer_stock_ledger = [];
  S.prices = [{ _id: 'PR', date: '2026-09-18', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
}
(async () => {
  console.log('\n【d211】§101 复测返修');
  console.log('\n★7 打码号不许写进库');
  seed();
  as('o-s'); let r = await api.main({ action: 'qPlans', status: 'customer_submitted' });
  const card = ((r.data || []).find(p => p._id === 'POOL') || {});
  const t0 = (card.trucks || [])[0] || {};
  ok(r.ok && /\*/.test(t0.driverPhone || '') && /\*/.test(card.contactorPhone || ''), '认领池里没认领的单：业务经理拿到的是打码号（司机 ' + t0.driverPhone + '，联系人 ' + card.contactorPhone + '）');
  as('o-s'); r = await api.main({ action: 'confirmPlan', id: 'POOL', planId: 'POOL', rows: ROWS, projectName: '项目', address: '闻喜', contactor: '张', contactorPhone: card.contactorPhone, salesManager: 's',
    trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: t0.driverPhone, driverIdNo: t0.driverIdNo, rows: ROWS }] });
  const P = S.plans.find(p => p._id === 'POOL'), pt = (P.trucks || [])[0] || {};
  ok(pt.driverPhone === PH && pt.driverIdNo === ID && !/\*/.test(P.contactorPhone || '') , '★ 认领时原样交回打码号：库里仍是全号（' + (r.ok ? '认领成功' : r.msg) + '；司机 ' + pt.driverPhone + '，联系人 ' + P.contactorPhone + '）');
  seed(); S.plans[0].status = 'rejected'; S.plans[0].reviewNote = '改一下';
  as('o-g'); r = await api.main({ action: 'myPlans' });
  const mp = ((r.data || []).find(p => p._id === 'POOL') || {}), mt = (mp.trucks || [])[0] || {};
  as('o-g'); r = await api.main({ action: 'resubmitPlan', planId: 'POOL', rows: ROWS, projectName: '项目', address: '闻喜', salesManager: 's', trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: mt.driverPhone, driverIdNo: mt.driverIdNo, rows: ROWS }] });
  const P2 = S.plans.find(p => p._id === 'POOL'), pt2 = (P2.trucks || [])[0] || {};
  ok(pt2.driverPhone === PH && pt2.driverIdNo === ID, '★ 驳回后客户原样重交打码号：库里仍是全号（' + (r.ok ? '重交成功' : r.msg) + '；' + pt2.driverPhone + '）');
  seed();
  as('o-s'); r = await api.main({ action: 'confirmPlan', id: 'POOL', planId: 'POOL', rows: ROWS, projectName: '项目', address: '闻喜', salesManager: 's', trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: '139****0000', rows: ROWS }] });
  ok(!r.ok && /填完整/.test(r.msg) && S.plans[0].trucks[0].driverPhone === PH, '新号带 *（和库里对不上）：拒，库里不动（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'fixOrderRows', id: 'I1', rows: [{ driverPhone: '138****2222' }] });
  ok(!r.ok && r.msg === '司机电话、证件号要填完整', '★ 别的写入口（不在 MASK_OK 名单）带 *：一律拒（' + r.msg + '）');

  console.log('\n1～5');
  seed();
  S.plans[0].stReason = '联系司机 ' + PH; S.plans[0].withdrawPending = true;
  S.requests.push({ _id: 'RW', kind: 'plan', type: 'withdraw', planId: 'POOL', status: 'pending', _openid: 'o-g', reason: '司机电话 ' + PH + ' 不用了' },
    { _id: 'RC', kind: 'plan', type: 'edit', planId: 'POOL', status: 'pending', _openid: 'o-s', orgUnit: '华东分公司', reason: '改车', changes: { plan: { head: { contactorPhone: CPH }, trucks: [{ truckNo: '晋A12345', driverPhone: PH, driverIdNo: ID, rows: [{ note: '司机' + PH }] }] } } });
  as('o-b'); r = await api.main({ action: 'listRequests', status: 'pending' });
  const s1 = JSON.stringify(r.data || []);
  ok(r.ok && s1.indexOf(PH) < 0 && s1.indexOf(ID) < 0 && s1.indexOf(CPH) < 0, '★ 2 / 3 领导看申请：changes.plan（trucks / head / 行备注）、撤回原因里的号都打码');
  as('o-b'); r = await api.main({ action: 'qPlanDoc', id: 'POOL' });
  const s2 = JSON.stringify(r.data || {});
  ok(r.ok && s2.indexOf(PH) < 0 && s2.indexOf(CPH) < 0, '★ 1 / 4 领导看计划详情：状态原因、行备注、项目名、联系人电话都打码');
  const pd = PII.piiScrub({ role: 'boss' }, { st: { reason: '司机 ' + PH, hist: [{ reason: '电话' + PH }] }, projectName: '司机' + PH, address: '联系 ' + PH });
  ok(JSON.stringify(pd).indexOf(PH) < 0, '　piiScrub：st.reason / st.hist / 项目名 / 地址');
  as('o-bb'); r = await api.main({ action: 'qSealable', kind: 'all' });   // 2026-09-29 撤核实到货后 inNoPhoto 一条不列，这里换 all 看打码
  ok(r.ok && (r.data.rows || []).length === 0, '★ 5 分公司领导看待封账入库单：按单位筛（入库单归公司领导，分公司一张也没有）');
  as('o-b'); r = await api.main({ action: 'qSealable', kind: 'all' });
  ok(r.ok && (r.data.rows || []).length === 1 && r.data.rows[0].remark.indexOf(PH) < 0 && r.data.rows[0].remark.indexOf('138****2222') >= 0, '　公司领导：先打码再截 30 字（' + ((r.data.rows || [])[0] || {}).remark + '）');

  console.log('\n6 写法');
  const CASES = [['司机 138-1234-5678', '138-1234-5678'], ['电话 +8613812345678', '13812345678'], ['+8613812345678', '13812345678'], ['联系 86 138 1234 5678', '1234'], ['手机１３８１２３４５６７８', '12345678'], ['138 1111 2222', '1111']];
  CASES.forEach(([s, leak]) => { const a = PII.maskText(s); ok(a.indexOf(leak) < 0 && PII.maskText(a) === a, '「' + s + '」→「' + a + '」（打两遍不变）'); });
  ok(PII.maskText('单号 2026086613812345678') === '单号 2026086613812345678', '长单号里夹着 86 不误伤');
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/pii.js'), 'utf8');
  ok(!/\(\?<[!=]/.test(SRC.replace(/\/\/[^\n]*/g, '')), 'pii.js 没用后行断言（iOS 老版本微信不认）');

  console.log('\n存疑定夺');
  seed(); S.plans[0].salesOpenid = 'o-s'; S.plans[0].status = 'pending';
  for (const [who, full] of [['o-s', true], ['o-s2', false], ['o-b', false]]) {
    as(who); r = await api.main({ action: 'qPlanDoc', id: 'POOL' });
    if (r.ok) ok(JSON.stringify(r.data).indexOf(CPH) >= 0 === full, '客户联系人电话 · ' + who + '：' + (full ? '这单的业务经理全号' : '打码'));
  }
  const ASS = load('cloudfunctions/ai/assistant.js');
  const AS = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js'), 'utf8');
  // 2026-09-27 T6：fillDraftPhone 改回 { ph, st }，按新写法认
  ok(/const f = await fillDraftPhone\(me, draft\.truckNo, draft\.driver, dpIn\); draft\.driverPhone = f\.ph;/.test(AS) && /if \(me && me\.role === 'guest'\) draft\.driverPhone = dpIn;/.test(AS), 'AI 草稿：模型回的打码号——客户留打码（提交时代填），业务经理 / 运维服务端从源记录代填');
  const EX = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
  ok(!/let EXP_ROLE/.test(EX) && /new AsyncLocalStorage\(\)/.test(EX) && /EXP_CTX\.enterWith\(\{ role:/.test(EX) && /'理重', expTxt\(r\.it\.note\)/.test(EX), 'export：导出岗位按每次请求带（不放模块级）；那一处 note 也打码');
  const PF = fs.readFileSync(path.join(__dirname, 'preflight.py'), 'utf8');
  ok(/\(\?m\)\^\\\\s\*\/\/ pii-whitelist: \\\\S/.test(PF) || /pii-whitelist: \\S/.test(PF), '【四十五】白名单只认固定标记「// pii-whitelist: 理由」');
  const SW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/components/pg-spot/index.wxml'), 'utf8');
  ok(SW.indexOf('wx:if="{{error}}" bindtap="retry"') < SW.indexOf('wx:elif="{{profReq}}"') && SW.indexOf('wx:elif="{{profReq}}"') > 0, '客户现货：缺资料又碰上维护——先说维护（error 在前，补资料条 wx:elif）');
  console.log('\n隔离复测 §103（A / B / 兜底）');
  seed(); S.plans[0].status = 'approved'; S.plans[0].salesOpenid = 'o-s'; S.plans[0].orderId = 'O9';
  S.orders.push({ _id: 'O9', code: 'SJTH-9', mode: 'out', date: '2026-09-20', voided: false, salesOpenid: 'o-s', truck: '晋A12345', driver: '老王', driverPhone: PH, driverIdNo: ID, items: [{ spec: 'Φ16×9000', weight: 1, truck: '晋A12345', driver: '老王', driverPhone: PH, driverIdNo: ID }], logs: [] });
  as('o-s'); r = await api.main({ action: 'applyPlanChange', planId: 'POOL', reason: '换车', changes: { head: { contactorPhone: '135****0000' }, trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: '138****9999', rows: ROWS }] } });
  ok(!r.ok && /填完整/.test(r.msg) && S.plans[0].trucks[0].driverPhone === PH, '★ A applyPlanChange：e.changes.trucks / head 里对不上的打码号 → 拒，库不动（' + r.msg + '）');
  S.plans[0].status = 'pending';
  as('o-s'); r = await api.main({ action: 'applyPlanChange', planId: 'POOL', reason: '换车', changes: { head: {}, trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: PII.maskPhone(PH), driverIdNo: PII.maskId(ID), rows: ROWS.map(x => Object.assign({ driverPhone: PII.maskPhone(PH) }, x, { weight: 2 })) }] } });
  const rq = S.requests.filter(q => q.planId === 'POOL').pop() || {};
  ok(r.ok && JSON.stringify(rq.changes || {}).indexOf('*') < 0 && JSON.stringify(rq.changes || {}).indexOf(PH) >= 0, 'A applyPlanChange：原样交回的打码号（车 / 行）→ 按计划记着的全号代填，申请里不留 *（' + (r.ok ? '已提交' : r.msg) + '）');
  S.requests = []; S.plans[0].status = 'approved';
  as('o-k'); r = await api.main({ action: 'markPlanExported', id: 'POOL', rows: [{ truck: '晋A12345', driver: '老王', driverPhone: '138****9999' }] });
  ok(!r.ok && /填完整/.test(r.msg) && S.orders.find(o => o._id === 'O9').driverPhone === PH, '★ B markPlanExported：e.rows 里对不上的打码号 → 拒，出库单不动（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'markPlanExported', id: 'POOL', rows: [{ truck: '晋A12345', driver: '老王', driverPhone: PII.maskPhone(PH) }] });
  ok(r.ok && S.orders.find(o => o._id === 'O9').driverPhone === PH, 'B markPlanExported：带回的打码号和出库单记着的一致 → 沿用全号（' + (r.ok ? '导出成功' : r.msg) + '）');
  seed();
  as('o-s'); r = await api.main({ action: 'confirmPlan', id: 'POOL', planId: 'POOL', rows: ROWS, projectName: '项目', address: '闻喜', salesManager: 's', extra: { secretPhone: 'x' }, trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: PII.maskPhone(PH), driverIdNo: PII.maskId(ID), rows: ROWS, spare: { driverIdNo: '110101********9999' } }] });
  ok(!r.ok && r.msg === '司机电话、证件号要填完整' && S.plans[0].status === 'customer_submitted', '★ 兜底：名单里的动作在没登记的位置（trucks[0].spare.driverIdNo）带 * → 拒');
  console.log('\nmaskText 补');
  [['司机 138－1234－5678', '1234'], ['电话 138　1234　5678', '1234'], ['138.1234.5678', '1234'], ['138_1234_5678', '1234'], ['1101 0119 9003 0745 14', '0119 9003']].forEach(([s, leak]) => {
    const a = PII.maskText(s); ok(a.indexOf(leak) < 0 && PII.maskText(a) === a, '「' + s + '」→「' + a + '」');
  });
  ok(PII.maskText('单号 2026 0924 0000 0000 01') === '单号 2026 0924 0000 0000 01', '带空格的单号（不是身份证结构）不动');
  console.log('\nD13');
  const AP = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/approve/index.js'), 'utf8'), APW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/approve/index.wxml'), 'utf8');
  ok(/who: CUSTN\.whoLabel\(u\.name, u\.role, u\.company, u\.orgUnit\)/.test(AP) && APW.indexOf('<view class="rn">{{item.who}}<text wx:if="{{item.role !== \'guest\' && item.role !== \'wenxi\'}}"> · {{item.roleName}}</text></view>') >= 0 && !/当前岗位/.test(APW), '在册人员每行「所属单位 · 姓名 · 岗位」；客户照旧「公司 · 姓名」；闻喜库只「闻喜库」（审核 20）');
  const CN = require('../miniprogram/utils/custname.js');
  ok(CN.whoLabel('张三', 'keeper', '', '华东分公司') === '华东分公司 · 张三' && CN.whoLabel('李四', 'guest', '甲公司', '') === '甲公司 · 李四', '　whoLabel：内部岗带单位、客户带公司');

  console.log(bad ? ('\n❌ d211 有 ' + bad + ' 处不对') : '\n✅ d211 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
