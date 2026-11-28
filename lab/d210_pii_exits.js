// d210 · 2026-09-24 个人信息出口统一（审核定；设计《清单-个人信息出口-20260924》§七）
// 判定 canFullPii：库管、闻喜库、运维、这一单的业务经理拿全号；领导、物采、客户、别人的业务经理拿打码版（客户存货没有业务经理归属）
// ① 七个岗位 + 「非本单业务经理」× 各读出口：抓包拿到的司机电话 / 证件号是全号还是打码
// ② showPii 只对能看全号的生效；操作记录 note 一律打码（能看全号的带 showPii 才给原文）
// ③ §四 选 B：客户拿打码号，提交时服务端按本公司报过的车代填全号；别家的车 / 号码对不上 → 要填完整
// ④ 账号列表白名单（不带 _openid）、领导范围内看本人全号
// ⑤ export 提货申请单只有库管全号；AI 送模型前 / 留痕前打码
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const PH = '13811112222', ID = '110101199003074514', PH2 = '13933334444', ID2 = '11010519491231002X';
const A = '山西甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const leaks = o => { const s = JSON.stringify(o || {}); return { ph: s.indexOf(PH) >= 0 || s.indexOf(PH2) >= 0, id: s.indexOf(ID) >= 0 || s.indexOf(ID2) >= 0 }; };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper'), U('w', 'wenxi'), U('s', 'sales', { orgUnit: '贸易分公司' }), U('s2', 'sales', { orgUnit: '贸易分公司' }), U('b', 'boss', { orgUnit: '公司领导' }),
    U('p', 'purchase'), U('a', 'admin'), U('g', 'guest', { company: A, companyKey: A, phone: '13700001111', orgUnit: '贸易分公司' })];
  const d0 = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  S.orders = [{ _id: 'O1', code: 'SJTH-202609-001', mode: 'out', date: d0, voided: false, exported: true, wxStatus: 'pending', salesOpenid: 'o-s', orgUnit: '贸易分公司', party: A, truck: '晋A12345', driver: '老王',
    driverPhone: PH, driverIdNo: ID, items: [{ spec: 'Φ16×9000', weight: 10, pieces: 5, truck: '晋A12345', driver: '老王', driverPhone: PH, driverIdNo: ID, salePrice: 3500 }], totalWeight: 10,
    saleSettleStatus: 'settled', settleStatus: 'settled', logs: [{ t: new Date(), by: '库管', byRole: 'keeper', act: '改单', note: '司机电话 ' + PH + '，身份证 ' + ID }], planId: 'P1' },
    { _id: 'I1', code: 'RK-1', mode: 'in', date: d0, voided: false, items: [{ spec: 'Φ16×9000', weight: 100, pieces: 50 }], totalWeight: 100, logs: [] }];
  S.plans = [{ _id: 'P1', _openid: 'o-g', byRole: 'guest', companyKey: A, customerName: A, schemeCode: 'SH-1', status: 'approved', salesOpenid: 'o-s', orgUnit: '贸易分公司', orderId: 'O1',
    truckNo: '晋A12345', driver: '老王', driverPhone: PH, driverIdNo: ID, trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: PH, driverIdNo: ID, rows: [] }], rows: [{ spec: 'Φ16×9000', weight: 10 }], totalWeight: 10, createTime: new Date(), logs: [] }];
  S.customer_stock_jobs = [{ _id: 'C1', code: 'KC-1', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', truck: '晋B77777', date: d0, driver: '老李', driverPhone: PH2, rows: [], logs: [{ t: new Date(), by: '库管', note: '司机 ' + PH2 }] }];
  S.requests = [{ _id: 'R1', orderId: 'O1', kind: 'order', type: 'edit', status: 'pending', _openid: 'o-k', byName: '库管', reason: '改司机 ' + PH2, orgUnit: '贸易分公司',
    changes: { fields: { driverPhone: PH2, driverIdNo: ID2 } }, snap: { driverPhone: PH, driverIdNo: ID }, diffs: [], signers: [{ openid: 'o-b', name: 'b' }], signed: [] }];
  S.counters = []; S.oplogs = []; S.prices = [{ _id: 'PR', date: '2026-09-18', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }]; S.customer_stock_ledger = [];
}
(async () => {
  console.log('\n【d210】个人信息出口：同一个判定、统一出口');
  const FULL = { 'o-k': true, 'o-w': true, 'o-a': true, 'o-s': true, 'o-s2': false, 'o-b': false, 'o-p': false };
  const EXITS = [['qOrders', { mode: 'out' }], ['qStock', {}], ['qSettled', {}], ['qFlow', { month: '' }], ['qOrderDoc', { id: 'O1' }], ['qPlans', { status: 'approved' }], ['qPlanDoc', { id: 'P1' }], ['listRequests', { status: 'pending' }]];
  console.log('\n①');
  seed();
  for (const [act, ev] of EXITS) {
    for (const who of Object.keys(FULL)) {
      as(who); const r = await api.main(Object.assign({ action: act }, ev));
      if (!r.ok) continue;   // 这个岗位本来就调不了这个接口
      const lk = leaks(r.data);
      if (FULL[who]) { if (act === 'qFlow' || act === 'qStock' || act === 'qSettled' || act === 'listRequests') continue; ok(lk.ph || lk.id, act + ' · ' + who + '：能看全号（' + (lk.ph ? '电话全号' : '—') + '）'); }
      else ok(!lk.ph && !lk.id, '★ ' + act + ' · ' + who + '：抓包拿到的是打码版');
    }
  }
  for (const who of ['o-b', 'o-k', 'o-a']) {
    as(who); const r = await api.main({ action: 'custStockList' });
    const lk = leaks(r.data);
    ok(r.ok && (who === 'o-b' ? !lk.ph : lk.ph), 'custStockList · ' + who + '：' + (who === 'o-b' ? '领导打码' : '全号'));
  }
  for (const [who, full] of [['o-k', true], ['o-a', true], ['o-b', false], ['o-s', false]]) {
    as(who); const r = await api.main({ action: 'qCustStockDoc', id: 'C1' });
    if (!r.ok) continue;
    const s = JSON.stringify((r.data.job || {}).driverPhone || '');
    ok(full ? s.indexOf(PH2) >= 0 : s.indexOf(PH2) < 0, 'qCustStockDoc · ' + who + '：' + (full ? '全号' : '打码（客户存货没有业务经理归属）'));
  }
  as('o-b'); let r = await api.main({ action: 'qVehicle', truck: '晋A12345' });
  ok(r.ok && !leaks(r.data).ph, 'qVehicle · 领导：打码');
  as('o-s2'); r = await api.main({ action: 'qTruckHint', truck: '晋A12345' });
  ok(!r.data || !leaks(r.data).ph, '★ qTruckHint · 别人的业务经理：带不出全号');
  as('o-s'); r = await api.main({ action: 'qTruckHint', truck: '晋A12345' });
  ok(r.ok && r.data && r.data.phoneFill === PH, 'qTruckHint · 这单的业务经理：带入用全号');

  console.log('\n②');
  as('o-k'); r = await api.main({ action: 'qOrderDoc', id: 'O1' });
  ok(r.ok && ((r.data.order.logs || [])[0] || {}).note.indexOf(PH) < 0, '库管默认拿到的 note 也是打码的');
  as('o-k'); r = await api.main({ action: 'qOrderDoc', id: 'O1', showPii: true });
  ok(r.ok && ((r.data.order.logs || [])[0] || {}).note.indexOf(PH) >= 0, '库管带 showPii：note 原文');
  for (const who of ['o-b', 'o-p', 'o-s2']) {
    as(who); r = await api.main({ action: 'qOrderDoc', id: 'O1', showPii: true });
    if (r.ok) ok(!leaks(r.data).ph && !leaks(r.data).id, '★ ' + who + ' 带 showPii：照样打码（不是能看这单全号的岗位）');
  }

  console.log('\n③ §四 选 B');
  seed();
  as('o-g'); r = await api.main({ action: 'myPlans' });
  ok(r.ok && !leaks(r.data).ph && !leaks(r.data).id, '★ 客户 myPlans：自己报过的车也只给打码号');
  as('o-g'); r = await api.main({ action: 'qPlanSuggest' });
  const dv = ((r.data || {}).drivers || []).find(d => d.driver === '老王') || {};
  ok(r.ok && /\*/.test(dv.phone) && /\*/.test(dv.idNo), '客户 qPlanSuggest：打码号（' + dv.phone + '）');
  as('o-g'); r = await api.main({ action: 'custStockList' });
  ok(r.ok && !leaks(r.data).ph, '客户 custStockList：预填电话打码');
  const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, price: 3500, salePrice: 3500, quotePrice: 3500 }];
  // 客户提计划页一律按车提交（trucks[]）
  as('o-g'); r = await api.main({ action: 'submitPlan', projectName: '项目', address: '闻喜', salesManager: 's', trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: dv.phone, driverIdNo: dv.idNo, rows: ROWS }] });
  const np = S.plans.find(p => p._id !== 'P1'), nt = ((np && np.trucks) || [])[0] || {};
  ok(r.ok && nt.driverPhone === PH && nt.driverIdNo === ID, '★ 客户带打码号提交：服务端按本公司报过的车代填全号（' + (r.ok ? nt.driverPhone : r.msg) + '）');
  as('o-g'); r = await api.main({ action: 'submitPlan', projectName: '项目', address: '闻喜', salesManager: 's', trucks: [{ truckNo: '晋Z00000', driver: '老王', driverPhone: dv.phone, rows: ROWS }] });
  ok(!r.ok && /填完整/.test(r.msg), '★ 别的车（本公司没报过）带打码号：要填完整（' + r.msg + '）');
  as('o-g'); r = await api.main({ action: 'submitPlan', projectName: '项目', address: '闻喜', salesManager: 's', trucks: [{ truckNo: '晋A12345', driver: '老王', driverPhone: '138****9999', rows: ROWS }] });
  ok(!r.ok && /填完整/.test(r.msg), '号码打码后对不上：要填完整');
  S.customer_stock_ledger = [];
  as('o-g'); r = await api.main({ action: 'submitCustStock', direction: 'in', truck: '晋B77777', driver: '老李', driverPhone: '139****4444', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], reqId: 'r-pii-exits-00000001' });
  const nj = S.customer_stock_jobs.find(j => j._id !== 'C1');
  ok(r.ok && nj && nj.driverPhone === PH2, '客户存货申请带打码电话：服务端代填全号（' + (r.ok ? nj && nj.driverPhone : r.msg) + '）');

  console.log('\n④ 账号列表');
  seed(); S.users.push(U('pend', 'keeper', { status: 'pending', phone: '13600002222', orgUnit: '贸易分公司' }));
  as('o-b'); r = await api.main({ action: 'pendingUsers' });
  const pu = (r.data || [])[0] || {};
  ok(r.ok && pu.phone === '13600002222' && pu._openid === undefined && pu.uid === undefined, '公司领导：范围内看本人全号；记录白名单下发（没有 _openid / uid）');
  as('o-a'); r = await api.main({ action: 'activeUsers' });
  ok(r.ok && (r.data || []).every(u => u._openid === undefined && u.pwdHash === undefined), '运维 activeUsers：白名单（没有 _openid、密码字段）');

  console.log('\n⑤ 导出 / AI（静态）');
  const EX = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
  // §103 存疑定夺：导出岗位按每次请求带（AsyncLocalStorage，expRole()），不放模块级；拿不到岗位（不在请求里）默认打码
  ok(/expRole\(\) === 'keeper' \? r\.driverPhone : PII\.maskPhone\(r\.driverPhone\)/.test(EX) && /EXP_CTX\.enterWith\(\{ role: String\(_u\.data\[0\]\.role/.test(EX), '提货申请单：只有库管导出给全号，领导 / 运维打码（岗位按请求取）');
  { const m = EX.match(/const EXP_CTX = new AsyncLocalStorage\(\);\nfunction expRole\(\) \{[^\n]*\}/);
    const expRole = m ? new Function('AsyncLocalStorage', m[0] + '; return { EXP_CTX, expRole };')(require('async_hooks').AsyncLocalStorage) : null;
    ok(!!expRole && expRole.expRole() === '' && expRole.EXP_CTX.run({ role: 'keeper' }, () => expRole.expRole()) === 'keeper' && expRole.expRole() === '',
      '★ 反证：请求外拿不到岗位 → 空（按不是库管、打码）；只有这次请求里才是库管；请求结束不串到别处'); }
  const LLM = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/llm.js'), 'utf8'), AIX = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
  ok(/messages = \(messages \|\| \[\]\)\.map\(scrubMsg\);/.test(LLM) && /rec = scrubDeep\(rec\);/.test(AIX), 'AI：送模型前、写 ailogs 前都打码');
  const llm = load('cloudfunctions/ai/llm.js');
  let seen = null; llm._setModel(async p => { seen = p.messages; return { text: 'ok' }; });
  try { await llm.chat({ system: '系统', user: '司机电话 ' + PH + ' 身份证 ' + ID }); } catch (e) {}
  ok(seen && !JSON.stringify(seen).includes(PH) && !JSON.stringify(seen).includes(ID), '★ 真跑：送到模型的消息里号码已打码');
  console.log(bad ? ('\n❌ d210 有 ' + bad + ' 处不对') : '\n✅ d210 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
