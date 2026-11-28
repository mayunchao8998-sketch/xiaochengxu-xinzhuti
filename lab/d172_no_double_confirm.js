// d172 · 待办 4.4 确认类动作防重复（2026-09-23）：同一动作同时点两次（两人同时 / 手抖连点），只有一次生效——
// 账只落一次、推送只发一次；第二次回「已处理 / 已导出过」，不报错也不重复。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
require('./lossfix').auto();   // 问055～057：亏损闸算不出即送领导，造数补带成本底货，断言不动
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = (who, ev) => { as(who); return api.main(ev); };
const twice = async (who1, who2, ev) => Promise.all([call(who1, ev), call(who2, ev)]);
const eff = rs => rs.filter(r => r && r.ok && !(r.data && (r.data.already || r.data.again))).length;

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-b2', _openid: 'o-b2', name: '领导乙', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'u-k2', _openid: 'o-k2', name: '库管乙', role: 'keeper', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none', items: [{ spec: 'Φ14×9000', pieces: 28, weight: 72.884 }], totalWeight: 72.884, logs: [] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.customer_stock_jobs = []; S.customer_stock_ledger = [];
  console.log('\n【d172】确认类动作防重复');

  await call('o-s', { action: 'submitPlan', salesManager: '杨晓锋', customerName: '山西立昂钢铁有限公司', projectName: '项目', address: '山西省运城市闻喜县', planDate: '2026-09-22',
    trucks: [{ truckNo: '晋LA0446', driver: '袁艳', driverPhone: '13850000011', driverIdNo: '142522199001010011', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] }] });
  const P = S.plans[0];
  let rs = await twice('o-b', 'o-b2', { action: 'reviewPlan', id: P._id, pass: true });
  ok(rs.filter(r => r.ok).length === 1 && P.status === 'approved', '两位领导同时批：只有一个批成，另一个回「已处理」（' + rs.map(r => r.ok ? 'ok' : r.msg).join(' / ') + '）');

  S.__sent = [];
  rs = await twice('o-k', 'o-k2', { action: 'markPlanExported', id: P._id, truck: '晋LA0446', driver: '袁艳' });
  const O = S.orders.find(o => o.mode === 'out');
  const wxPush = (S.__sent || []).filter(x => x.arg && x.arg.touser === 'o-w').length;
  ok(eff(rs) === 1 && wxPush === 1, '两个库管同时导出：首次只算一次，闻喜库只收到 1 条推送（收到 ' + wxPush + '）');
  S.__sent = [];
  await call('o-k', { action: 'markPlanExported', id: P._id, truck: '晋LA0446', driver: '袁艳' });
  ok(!(S.__sent || []).some(x => x.arg && x.arg.touser === 'o-w'), '再导出一次：不再推闻喜库');

  await call('o-w', { action: 'uploadWenxiBill', id: O._id, bill: ['f1'], stamp: ['f2'], head: ['f3'], tail: ['f4'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] });
  rs = await twice('o-k', 'o-k2', { action: 'keeperConfirmBill', id: O._id });
  ok(eff(rs) === 1 && O.wbConfirmed === true, '两个库管同时确认实发：只生效一次，另一个回 already');

  rs = await twice('o-s', 'o-s', { action: 'issueSaleBill', id: O._id, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3200 }] });
  ok(rs.filter(r => r.ok).length === 1 && O.saleSettleStatus === 'settled', '连点两次开销售结算单：只开一张（' + rs.map(r => r.ok ? 'ok' : r.msg).join(' / ') + '）');

  global.__photo = 'cloud://verify/in1.jpg';
  rs = await twice('o-k', 'o-k2', { action: 'verifyOrder', id: 'in1', photo: 'cloud://verify/in1.jpg' });
  const in1 = S.orders.find(o => o._id === 'in1');
  ok(rs.filter(r => r.ok).length === 1 && (in1.photos || []).length === 1, '两个库管同时核实到货：只核一次、凭证只挂一张');

  await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋LA0446', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] });
  const J = S.customer_stock_jobs[0];
  rs = await twice('o-b', 'o-b2', { action: 'reviewCustStock', id: J._id, pass: true });
  ok(rs.filter(r => r.ok).length === 1 && J.status === 'keeper_export', '客户存货两位领导同时批：只批一次');
  Object.assign(J, { status: 'keeper_confirm', currentRole: 'keeper', actualRows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] });
  rs = await twice('o-k', 'o-k2', { action: 'confirmCustStock', id: J._id });
  ok(eff(rs) === 1 && S.customer_stock_ledger.length === 1, '客户存货两个库管同时确认入账：台账只落 1 行（落了 ' + S.customer_stock_ledger.length + '）');

  // 2026-09-24 C7 批 2-12：再点确认照这张单真实状态回话（已驳回说已驳回；还没传齐的原句不变）
  { const JR = Object.assign({}, J, { _id: 'csR', code: 'KH-RK-R', status: 'rejected' }), JW = Object.assign({}, J, { _id: 'csW', code: 'KH-RK-W', status: 'wenxi_upload' });
    S.customer_stock_jobs.push(JR, JW);
    as('o-k'); const r1 = await api.main({ action: 'confirmCustStock', id: 'csR' });
    as('o-k'); const r2 = await api.main({ action: 'confirmCustStock', id: 'csW' });
    ok(!r1.ok && r1.msg === '这张单已驳回' && !r2.ok && r2.msg === '现场资料尚未传齐', '2-12 再点确认：已驳回的回「' + r1.msg + '」，没传齐的回「' + r2.msg + '」'); }
  console.log(bad ? ('\n❌ d172 有 ' + bad + ' 处不对') : '\n✅ d172 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
