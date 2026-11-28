// d280 · 2026-09-24 云会话代码：第 3-4 批 4-1（C8 退回补充，规格-C8 §三、演练断言-第3-4批 4.1）
// 客户存货：待库管导出退给客户（驳回重提、客户看到「类型：说明」）；待库管确认退给闻喜库（回现场核实、闻喜库任务卡出「库管要求重拍」、重交后翻篇）
// 出库单：待库管确认按车退给闻喜库（只那一车写 retakes agreed，别的车不动；状态回现场核实；确认实发拒到重交）；说明必填；越权
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, stub, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ST12 = require('../miniprogram/utils/state12.js');
const WXD = require('../miniprogram/utils/wxdone.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', T1 = '晋M12345', T2 = '晋M67890', TC = '晋测·A0001';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const bill = t => ({ truck: t, at: new Date(), by: '闻喜库', files: ['cloud://b'], billNo: 'X', rows: [{ spec: 'Φ14×9000', weight: 11.7, pieces: 5 }] });
const wx = t => ({ truck: t, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], rows: [{ spec: 'Φ14×9000', weight: 11.7, pieces: 5 }], by: '闻喜库', at: new Date() });
function seed(csStatus) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper', { name: '李建军' }), U('w', 'wenxi'), U('s', 'sales'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', _openid: 'o-g', companyKey: A, company: A, direction: 'in', status: csStatus || 'keeper_confirm', truck: TC,
    rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], actualRows: [{ spec: 'Φ20×12', pieces: 62, weight: 24.8 }], noticeGenerated: true, noticeFileID: 'cloud://n', exported: true, exportTime: new Date(),
    wenxiBills: [{ ver: 1, current: true, bill: ['b1'], stamp: ['s1'], head: ['h1'], tail: ['t1'], by: '闻喜库', at: new Date(), rows: [] }], logs: [], rev: 2 }];
  S.orders = [{ _id: 'o1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-20', party: A, truck: T1 + '、' + T2, salesOpenid: 'o-s', exported: true, wxStatus: 'kconfirm', wbRequired: true,
    warehouseBills: [bill(T1), bill(T2)], wenxiBills: [wx(T1), wx(T2)],
    items: [{ spec: 'Φ14×9000', weight: 11.7, pieces: 5, salePrice: 3200, saleAmount: 37440, truck: T1 }, { spec: 'Φ14×9000', weight: 11.7, pieces: 5, salePrice: 3200, saleAmount: 37440, truck: T2 }],
    totalWeight: 23.4, logs: [], rev: 4, createTime: new Date() }];
  S.customer_stock_ledger = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
  stub.__clearSent();
}
const J = () => S.customer_stock_jobs[0], O = () => S.orders[0];
const oSt = () => ST12.of('order', O(), { wbDone: true }).code;

(async () => {
  console.log('\n【d280】C8 退回补充（第 3-4 批 4-1）');

  console.log('\n一 · 客户存货退给客户（待库管导出）');
  seed('keeper_export');
  as('o-k'); let r = await api.main({ action: 'returnForMore', id: 'cs1', to: 'customer', type: '资料缺失', note: '司机证件号不全' });
  ok(r.ok && J().status === 'rejected' && J().returnTo === 'customer' && J().reviewNote === '资料缺失：司机证件号不全', '退给客户：驳回重提（rejected），原因「资料缺失：司机证件号不全」');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  const stc = r.ok && r.data && (r.data.st || (r.data.job && r.data.job.st));
  ok(r.ok && /司机证件号不全/.test(JSON.stringify(r.data)) && !/李建军/.test(JSON.stringify(r.data)), '客户看得到退回原因，看不到库管姓名');
  ok(stub.__sent().some(x => /退回补充|补资料/.test(JSON.stringify(x.arg))), '通知客户');
  seed('keeper_export');
  as('o-k'); r = await api.main({ action: 'returnForMore', id: 'cs1', to: 'wenxi', type: '照片不清', note: '车尾看不清' });
  ok(!r.ok && J().status === 'keeper_export', '待库管导出退给闻喜库：拒（还没到现场）（' + r.msg + '）');

  console.log('\n二 · 客户存货退给闻喜库（待库管确认）');
  seed('keeper_confirm');
  as('o-k'); r = await api.main({ action: 'returnForMore', id: 'cs1', to: 'wenxi', type: '照片不清', note: '车尾看不清' });
  const rt = (J().retakes || [])[0] || {};
  ok(r.ok && J().status === 'wenxi_pending' && rt.status === 'agreed' && rt.note === '照片不清：车尾看不清' && rt.by === '李建军', '退给闻喜库：回现场核实，retakes 记库管同意的重拍');
  as('o-w'); r = await api.main({ action: 'qWenxiTasks' });
  const tk = r.ok ? [].concat(r.data || []).find(t => t && t._id === 'cs_cs1') : null;
  const tr0 = tk && tk.trucks && tk.trucks[0];
  ok(tr0 && tr0.retake && tr0.retake.status === 'agreed' && tr0.retake.note === '照片不清：车尾看不清' && !tk.locked, '闻喜库任务卡：出「库管要求重拍：照片不清：车尾看不清」（页面现成的那一行）');
  ok(tk && WXD.isDone(tk) === false, '闻喜库待办判成「待上传」');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && S.customer_stock_ledger.length === 0, '退回后库管确认：拒（' + r.msg + '）');
  as('o-w'); r = await api.main({ action: 'uploadWenxiBill', id: 'cs_cs1', pieces: [{ spec: 'Φ20×12', pieces: 64 }], bill: ['b2'], stamp: ['s2'], head: ['h2'], tail: ['t2'] });
  ok(r.ok && J().status === 'keeper_confirm' && (J().retakes || [])[0].status === 'retaken' && (J().wenxiBills || []).length === 2, '闻喜库重交：回待库管确认，重拍翻篇（retaken），第 2 版');
  as('o-w'); r = await api.main({ action: 'qWenxiTasks' });
  const tk2 = r.ok ? [].concat(r.data || []).find(t => t && t._id === 'cs_cs1') : null;
  ok(tk2 && tk2.trucks[0].retake === null, '重交后任务卡不再挂重拍');

  console.log('\n三 · 出库单按车退给闻喜库');
  seed();
  ok(oSt() === 'keeper_confirm', '造数：出库单待库管确认（两车）');
  as('o-k'); r = await api.main({ action: 'returnForMore', id: 'o1', docKind: 'order', type: '照片不清', note: '车尾看不清' });
  ok(!r.ok && !(O().retakes || []).length, '两车不选车：拒（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'returnForMore', id: 'o1', docKind: 'order', truck: T2, type: '照片不清', note: '车尾看不清' });
  const rts = O().retakes || [];
  ok(r.ok && rts.length === 1 && rts[0].truck === T2 && rts[0].status === 'agreed' && rts[0].note === '照片不清：车尾看不清' && rts[0].by === '李建军', '只退第 2 车：那一车 retakes agreed，第 1 车没有');
  ok(oSt() === 'wenxi_pending' && ST12.of('order', O(), { wbDone: true }).role === 'wenxi', '统一状态回「闻喜库现场核实」、等闻喜库');
  as('o-w'); r = await api.main({ action: 'qWenxiTasks' });
  const to = r.ok ? [].concat(r.data || []).find(t => t && t._id === 'o1') : null;
  const t1 = to && to.trucks.find(x => x.truck === T1), t2 = to && to.trucks.find(x => x.truck === T2);
  ok(t2 && t2.retake && t2.retake.status === 'agreed' && t1 && !t1.retake, '闻喜库任务卡：第 2 车出「库管要求重拍」，第 1 车不动');
  as('o-k'); r = await api.main({ action: 'keeperConfirmBill', id: 'o1' });
  ok(!r.ok && O().wbConfirmed !== true, '退回后确认实发：拒（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'returnForMore', id: 'o1', docKind: 'order', truck: T2, type: '照片不清', note: '再说一次' });
  ok(!r.ok && (O().retakes || []).length === 1, '同一车再退：拒，不重复记（' + r.msg + '）');
  as('o-w'); r = await api.main({ action: 'uploadWenxiBill', id: 'o1', truck: T2, bill: ['b3'], stamp: ['s3'], head: ['h3'], tail: ['t3'], pieces: [{ spec: 'Φ14×9000', pieces: 5 }] });
  ok(r.ok && O().retakes[0].status === 'retaken' && oSt() === 'keeper_confirm', '闻喜库重交第 2 车：翻篇，回待库管确认（' + (r.msg || 'ok') + '）');
  as('o-k'); r = await api.main({ action: 'keeperConfirmBill', id: 'o1' });
  ok(r.ok && O().wbConfirmed === true, '重交后确认实发：照常');

  // 2026-09-25 审核 5d 存疑 1：车已经走了、拍不了 → 库管结束重拍 → 领导 / 运维接受缺证 → 能确认（出库单和客户存货同一套）
  console.log('\n三之二 · 出库单重拍不了：结束重拍 → 接受缺证 → 确认');
  seed();
  S.users.push(U('bb', 'boss', { orgUnit: '电商分公司' }));
  as('o-k'); await api.main({ action: 'returnForMore', id: 'o1', docKind: 'order', truck: T2, type: '照片不清', note: '车尾看不清' });
  as('o-k'); r = await api.main({ action: 'endRetake', id: 'o1', docKind: 'order', truck: T2, reason: '车已经走了拍不了' });
  ok(r.ok && O().gapPending === true && O().evidenceGap === true && O().retakes[0].status === 'ended' && oSt() === 'keeper_confirm', '存疑1-1 库管结束重拍：那一车重拍翻篇（ended），单上挂「待接受缺证」、永久标「证据未补齐」，回待库管确认');
  ok(JSON.stringify(ST12.flags('order', O(), { role: 'keeper' })).indexOf('待接受缺证') >= 0 && O().wenxiBills.length === 2, '存疑1-2 统一状态带「待接受缺证」小签；现场老版本照留（凭证没删）');
  as('o-k'); r = await api.main({ action: 'keeperConfirmBill', id: 'o1' });
  ok(!r.ok && O().wbConfirmed !== true, '存疑1-3 接受前确认：拒（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'acceptGap', id: 'o1', docKind: 'order', reason: '现场核过无误' });
  as('o-bb'); const rb = await api.main({ action: 'acceptGap', id: 'o1', docKind: 'order', reason: '现场核过无误' });
  ok(!r.ok && !rb.ok && O().gapPending === true, '存疑1-4 库管、分公司领导接受：拒（要公司领导或运维）');
  as('o-bt'); r = await api.main({ action: 'acceptGap', id: 'o1', docKind: 'order', reason: '车走了，按现有照片认' });
  ok(r.ok && O().gapPending === false && O().evidenceGap === true && O().gapAccepted && O().gapAccepted.by === '人bt', '存疑1-5 公司领导接受缺证：不再挂待接受，「证据未补齐」标记保留');
  as('o-k'); r = await api.main({ action: 'keeperConfirmBill', id: 'o1' });
  ok(r.ok && O().wbConfirmed === true, '★ 存疑1-6 接受后能确认（' + (r.msg || 'ok') + '）');
  as('o-w'); r = await api.main({ action: 'qWenxiTasks' });
  const to2 = r.ok ? [].concat(r.data || []).find(t => t && t._id === 'o1') : null;
  ok(!to2 || !(to2.trucks || []).some(x => x.retake), '存疑1-7 闻喜库任务卡上不再挂那条已结束的重拍');

  console.log('\n四 · 必填、越权');
  for (const [x, why] of [[{ type: '' }, '不选类型'], [{ note: '' }, '不写说明'], [{ note: '糊' }, '说明 1 个字'], [{ to: '' }, '不选退给谁']]) {
    seed('keeper_confirm'); as('o-k'); r = await api.main(Object.assign({ action: 'returnForMore', id: 'cs1', to: 'wenxi', type: '照片不清', note: '车尾看不清' }, x));
    ok(!r.ok && J().status === 'keeper_confirm', why + '：拒（' + r.msg + '）');
  }
  for (const who of ['o-w', 'o-g', 'o-bt', 'o-s']) {
    seed('keeper_confirm'); as(who);
    const a = await api.main({ action: 'returnForMore', id: 'cs1', to: 'wenxi', type: '照片不清', note: '车尾看不清' });
    as(who); const b = await api.main({ action: 'returnForMore', id: 'o1', docKind: 'order', truck: T2, type: '照片不清', note: '车尾看不清' });
    ok(!a.ok && !b.ok && a.msg === b.msg && J().status === 'keeper_confirm' && !(O().retakes || []).length, who + '：两处都拒、同一句，单不动（' + a.msg + '）');
  }
  seed(); as('o-k'); r = await api.main({ action: 'returnForMore', id: 'nope', docKind: 'order', truck: T2, type: '照片不清', note: '车尾看不清' });
  ok(!r.ok && r.msg === '无权限或不存在', '不存在的单：「无权限或不存在」');

  console.log(bad ? '\n❌ d280 有 ' + bad + ' 处不对' : '\n✅ d280 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
