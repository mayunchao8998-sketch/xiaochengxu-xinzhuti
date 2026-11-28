// d158 · 人员称呼（2026-09-23 待办 1.8 立；1.10（D13，用户定）改：客户「公司 · 姓名」、内部「单位 · 姓名」、闻喜库「闻喜库」）
// 显示函数本身；服务端给的 byLabel / 状态史 / 单据上的「谁」；客户自助出提货单经办「公司 · 姓名」；导出流水经办列、
// 提货申请单业务经理、客户存货通知单；闻喜库任务的购货单位仍是公司全称；AI 系统提示；同名不同人不乱标；客户看内部仍只见岗位。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx-js-style');
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const CN = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'custname.js'));
const asst = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'assistant.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const readX = r => { const wb = XLSX.read(files[String(r.fileID || '').replace('cloud://lab/', '')], { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }).map(x => x.join('|')).join('\n'); };
const CO = '山西立昂钢铁有限公司', PERSON = '张三客户', CP = CO + ' · ' + PERSON;
const SALES = '电商分公司 · 杨晓锋', BOSS = '公司领导 · 领导';

(async function () {
  console.log('\n【d158】人员称呼（D13）');
  console.log('\n① 显示函数');
  ok(CN.whoLabel(PERSON, 'guest', CO) === CP, '客户 →「公司 · 姓名」');
  ok(CN.whoLabel(PERSON, 'guest', '') === '未填公司的客户 · ' + PERSON, '没公司的老客户 →「未填公司的客户 · 姓名」');
  ok(CN.whoLabel('', 'guest', CO) === CO, '客户只知道公司（没存姓名）→ 公司');
  ok(CN.whoLabel('承岳库房', 'wenxi', '') === '闻喜库', '闻喜库 →「闻喜库」');
  ok(CN.whoLabel('杨晓锋', 'sales', '', '电商分公司') === SALES, '内部 →「单位 · 姓名」');
  ok(CN.whoLabel('王库管', 'keeper', '', '') === '王库管', '内部单位为空的老账号 → 只显示姓名');
  ok(CN.whoLabel(SALES, 'sales', '', '电商分公司') === SALES, '已经拼好的不再拼第二遍');
  ok(CN.opLabel('客户自助（' + PERSON + '）', CO) === CP && CN.opLabel(CN.selfOp(PERSON), CO) === CP, '经办「客户自助（姓名）」→「公司 · 姓名」');
  ok(CN.opLabel('客户自助', CO) === CO + '（客户自助）', '只存了「客户自助」、没姓名 →「公司（客户自助）」');
  const dir = CN.buildPeople([{ name: '杨晓锋', role: 'sales', orgUnit: '电商分公司' }, { name: '重名', role: 'sales', orgUnit: 'A 分公司' }, { name: '重名', role: 'keeper', orgUnit: '' }]);
  ok(CN.opLabel('杨晓锋', CO, '', dir) === SALES && CN.nameLabel('王库管', dir) === '王库管', '内部经办人按名录补单位；名录里没有的原样');
  ok(CN.nameLabel('重名', dir) === '重名', '同名不同人：不标单位（免得张冠李戴）');
  ok(CN.custOf({ customerName: '', byName: PERSON }) === '未填公司的客户', '购货单位（party / custOf）不是人：仍只认公司，不拿提交人姓名兜底');

  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'g', _openid: 'o-g', name: PERSON, role: 'guest', status: 'active', phoneVerified: true, company: CO, companyKey: CO, orgUnit: '贸易分公司' },
    { _id: 's', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'k', _openid: 'o-k', name: '王库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none', items: [{ spec: 'Φ14×9000', pieces: 100, weight: 260 }], totalWeight: 260 }];
  S.plans = [
    // 老计划：没存 byRole，客户提的
    { _id: 'pOld', schemeCode: 'SH-OLD', status: 'pending', _openid: 'o-g', byName: PERSON, customerName: CO, salesOpenid: 'o-s', salesManager: '杨晓锋', planDate: '2026-09-22', truckNo: '晋A11111', driver: '司机甲',
      rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 1, pieces: 1, quotePrice: 3100 }], totalWeight: 1, createTime: new Date() },
    { _id: 'pS', schemeCode: 'SH-S', status: 'pending', _openid: 'o-s', byName: '杨晓锋', customerName: '别的客户', salesOpenid: 'o-s', rows: [], totalWeight: 1, createTime: new Date() }
  ];
  S.requests = [{ _id: 'q1', kind: 'plan', type: 'withdraw', status: 'pending', _openid: 'o-g', byName: PERSON, byRole: 'guest', planId: 'pOld', createTime: new Date(),
    signed: [{ openid: 'o-b', name: '领导', at: new Date() }] }];
  S.counters = []; S.oplogs = []; S.prices = []; S.customer_stock_jobs = []; S.customer_stock_ledger = [];

  console.log('\n② 服务端给的「谁提交的」');
  let r = await call('o-b', { action: 'qPlans', status: 'pending' });
  const bl = {}, sl = {}; (r.data || []).forEach(p => { bl[p.schemeCode] = p.byLabel; sl[p.schemeCode] = p.salesLabel; });
  ok(bl['SH-OLD'] === CP, '老计划没存 byRole、客户提的：byLabel「公司 · 姓名」（' + bl['SH-OLD'] + '）');
  ok(bl['SH-S'] === SALES, '业务经理录的：byLabel「单位 · 姓名」（' + bl['SH-S'] + '）');
  ok(sl['SH-OLD'] === SALES && (r.data || []).find(p => p.schemeCode === 'SH-OLD').salesManager === '杨晓锋', '计划上的业务经理：另给 salesLabel，salesManager 原值（表单值）不动');
  r = await call('o-b', { action: 'listRequests', status: 'pending' });
  ok(r.ok && r.data[0].byLabel === CP && r.data[0].signed[0].name === BOSS && r.data[0].signed[0].openid === 'o-b', '撤回申请：提交人「公司 · 姓名」、会签人「单位 · 姓名」，openid 照给（页面认「我签过没有」）');
  r = await call('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: '项目', address: '山西省运城市闻喜县', delivery: 'self',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 5, pieces: 2, quotePrice: 3100 }] });
  ok(r.ok && S.plans.find(p => p._id === r.data.id).byRole === 'guest', '新计划记 byRole');

  console.log('\n③ 出库单备注、客户自助出提货单、导出经办列');
  r = await call('o-b', { action: 'reviewPlan', id: 'pOld', pass: true });
  const o1 = S.orders.find(o => o.code && o.code !== 'RK-1');
  const note = JSON.stringify((o1 && o1.logs) || []);
  ok(r.ok && o1 && note.indexOf(CP + ' 提交') >= 0, '领导批客户的老计划：出库单备注写「公司 · 姓名 提交」' + (r.ok ? '' : '：' + r.msg));
  let doc = await call('o-k', { action: 'qOrderDoc', id: o1._id });
  const sg = (doc.data.order.logs || []).map(l => l.sign || '').join('|');
  ok(doc.ok && sg.indexOf('审批：' + BOSS) >= 0, '单据操作记录的签字「审批：单位 · 姓名」（存的是姓名，下发时换称呼）：' + sg);
  ok(doc.data.order.logs.some(l => l.by === BOSS), '操作记录「谁」：' + BOSS);
  S.plans.push({ _id: 'pL', schemeCode: 'SH-L', status: 'locked', lockMode: true, _openid: 'o-g', byName: PERSON, byRole: 'guest', customerName: CO, salesOpenid: 'o-s', salesManager: '杨晓锋', planDate: '2026-09-20',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 2, pieces: 1, quotePrice: 3100, salePrice: 3100 }], totalWeight: 2,
    trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13800000000', driverIdNo: '142701199001010000', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 2, pieces: 1, quotePrice: 3100 }] }], createTime: new Date() });
  r = await call('o-g', { action: 'issuePickup', id: 'pL' });
  const o2 = S.orders.find(o => (S.plans.find(p => p._id === 'pL').orderId || '') === o._id) || S.orders[S.orders.length - 1];
  ok(r.ok && o2 && o2.operator === '客户自助（' + PERSON + '）', '客户自助出提货单：经办人存「客户自助（姓名）」——标明客户自助、也记得是谁' + (r.ok ? '' : '：' + r.msg));
  doc = await call('o-b', { action: 'qOrderDoc', id: o2._id });
  ok(doc.ok && doc.data.order.operatorLabel === CP && doc.data.order.st.hist.some(h => h.by === CP), '领导打开这张单：经办「公司 · 姓名」，状态变更史里「谁」也是「公司 · 姓名」');
  ok(doc.data.order.salesLabel === SALES, '单据上的业务经理 salesLabel「单位 · 姓名」');
  ok(S.oplogs.some(l => /客户自助出提货单/.test(JSON.stringify(l)) && JSON.stringify(l).indexOf(PERSON) >= 0), '具体是谁点的：内部 oplog 照记本人（审计用）');
  as('o-b');
  r = await ex.main({ type: 'flow', start: '2026-09-01', end: '2026-12-31' });
  const flowTxt = r.ok ? readX(r) : '';
  ok(r.ok && flowTxt.indexOf(CP) >= 0, '导出流水表：经办列印「公司 · 姓名」' + (r.ok ? '' : '：' + r.msg));
  ok(r.ok && flowTxt.indexOf('|' + CO + '|') >= 0, '  购货单位那列仍是公司全称（交易主体不是人）');

  console.log('\n④ 内部人员：单位 · 姓名；闻喜库；客户看内部仍只见岗位');
  S.orders.push({ _id: 'oX', code: 'SJTH-X', mode: 'out', date: '2026-09-21', voided: false, party: CO, customerName: CO, salesManager: '杨晓锋', salesOpenid: 'o-s', operator: '王库管',
    items: [{ spec: 'Φ12×9000', weight: 10, pieces: 4, salePrice: 3300, truck: '晋B1' }], truck: '晋B1', editCount: 1,
    lastEdit: { by: '杨晓锋（代' + PERSON + '）', approvedBy: '领导', at: new Date() }, edits: [{ by: '杨晓锋', approvedBy: '领导', at: new Date(), diffs: [] }],
    warehouseBills: [{ truck: '晋B1', by: '承岳库房', byRole: 'wenxi', files: ['f'], at: new Date() }],
    logs: [{ t: new Date(), by: '王库管', byRole: 'keeper', act: '登记', sign: '会签：领导 09-21 10:00、杨晓锋；运维 王库管 执行' }], createTime: new Date() });
  doc = await call('o-k', { action: 'qOrderDoc', id: 'oX' });
  const O = doc.data.order;
  ok(O.lastEdit.by === SALES + '（代' + CP + '）' && O.lastEdit.approvedBy === BOSS, '改单人「单位 · 姓名（代 公司 · 姓名）」、批的人「单位 · 姓名」：' + O.lastEdit.by);
  ok(O.edits[0].by === SALES && O.edits[0].approvedBy === BOSS, '逐次改动同样');
  ok(O.wbBills[0].by === '闻喜库', '闻喜库传的盖章单：「闻喜库」，不露库房里的人名');
  // 演练台 lab/load.js:73 给没填单位的内部账号默认补「贸易分公司」（只是演练台，线上 api 不补——线上内部 10 人都没填单位，届时只显示姓名）
  const KEEP = '贸易分公司 · 王库管';
  ok(O.logs[0].by === KEEP && O.logs[0].sign === '会签：' + BOSS + ' 09-21 10:00、' + SALES + '；运维 ' + KEEP + ' 执行', '会签串逐个换称呼：' + O.logs[0].sign);
  ok(O.operatorLabel === KEEP && O.operator === '王库管', '经办 operatorLabel 换称呼，operator 原值不动');
  as('o-k');
  r = await ex.main({ type: 'outbill', orderId: 'oX' });
  const ob = r.ok ? readX(r) : '';
  ok(r.ok && ob.indexOf('业务经理：' + SALES) >= 0, '提货申请单「业务经理：单位 · 姓名」' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-g', { action: 'qPlanDoc', id: 'pL' });
  const gs = JSON.stringify((r.data && r.data.plan && r.data.plan.st) || {});
  ok(r.ok && gs.indexOf('电商分公司') < 0 && gs.indexOf('公司领导 ·') < 0, '客户看自己的计划：状态里内部的人仍只到岗位（谁能看到谁不变）');

  console.log('\n⑤ 客户存货：通知单、闻喜库任务');
  S.customer_stock_ledger = [{ customerOpenid: 'o-g', direction: 'in', spec: 'Φ16×9000', pieces: 10, weight: 20 }];
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋B12345', rows: [{ spec: 'Φ16×9000', pieces: 2, weight: 4 }] });
  const jid = r.data && r.data.id;
  as('o-k');
  r = await ex.main({ type: 'custstocknotice', jobId: jid });
  const nt = r.ok ? readX(r) : '';
  ok(r.ok && nt.indexOf(CP) >= 0, '客户存货提货通知单：客户那一格恢复「公司 · 姓名」（D13 覆盖 D11）');
  await call('o-k', { action: 'exportCustStock', id: jid });
  r = await call('o-w', { action: 'qWenxiTasks' });
  const t = (r.data || []).find(x => x._id === 'cs_' + jid) || {};
  ok(t.party === CO, '闻喜库任务的购货单位：仍是公司全称（' + t.party + '）');

  console.log('\n⑥ AI 系统提示');
  const sysG = asst.agentSystem({ role: 'guest', name: PERSON, company: CO });
  const ctxG = asst.agentContext({ role: 'guest', name: PERSON, company: CO });   // 问043：身份挪到末尾 user 消息（agentContext），称「您」留在同岗位固定的 system
  ok(ctxG.indexOf(CP) >= 0 && sysG.indexOf('您') >= 0 && sysG.indexOf(CP) < 0, 'AI 对客户：身份「公司 · 姓名」（在末尾 user 消息的身份段，不在 system），仍称「您」');
  const sysS = asst.agentSystem({ role: 'sales', name: '杨晓锋', orgUnit: '电商分公司' });
  ok(asst.agentContext({ role: 'sales', name: '杨晓锋', orgUnit: '电商分公司' }).indexOf(SALES) >= 0 && sysS.indexOf(SALES) < 0, 'AI 对内部岗：身份「单位 · 姓名」（在末尾 user 消息的身份段，不在 system）');

  console.log(bad ? ('\n❌ d158 有 ' + bad + ' 处不对') : '\n✅ d158 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
