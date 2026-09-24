// 演练一二六 · 客户存货完整链路
// 客户入库 → 领导审批 → 库管导通知单 → 闻喜库上传四类资料和件数 → 库管确认入账
// 客户出库 → 库管导提货通知单 → 闻喜库上传 → 库管确认出账。
// 客户货权只进 customer_stock_ledger，不得进入公司 orders。
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const call = async (who, ev) => { as(who); return api.main(ev); };
const exportDoc = async (who, ev) => { as(who); return ex.main(ev); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const job = id => (S.customer_stock_jobs || []).find(x => x._id === id);
const balance = spec => (S.customer_stock_ledger || []).filter(x => x.spec === spec)
  .reduce((n, x) => n + (x.direction === 'out' ? -1 : 1) * Number(x.weight || 0), 0);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'active', company: '客户甲公司' },
    { _id: 'b', _openid: 'o-b', name: '领导甲', role: 'boss', status: 'active' },
    { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active' },
    { _id: 'w', _openid: 'o-w', name: '闻喜库甲', role: 'wenxi', status: 'active' }
  ];
  S.customer_stock_jobs = [];
  S.customer_stock_ledger = [];
  S.orders = [{ _id: 'company-order', mode: 'in', items: [{ spec: 'Φ16×9000', weight: 100 }] }];
  S.counters = []; S.oplogs = []; S.exportLogs = [];
}

async function passWenxi(id, pieces) {
  const r = await call('o-w', { action: 'uploadWenxiBill', id: 'cs_' + id,
    bill: ['cloud://bill'], stamp: ['cloud://notice'], head: ['cloud://head'], tail: ['cloud://tail'],
    pieces: [{ spec: 'Φ16×9000', pieces: pieces }] });
  ok(r.ok && job(id).status === 'keeper_confirm', '闻喜库传齐单据、通知单、车头车尾照和实收件数');
}

(async function () {
  seed();
  console.log('\n【d126】客户存货完整链路');

  console.log('\n══ ① 入库：客户 → 领导 → 库管 → 闻喜库 → 库管 ══');
  let r = await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋A10001', driver: '张师傅',
    driverPhone: '13800000001', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 20 }] });
  const inId = r.data && r.data.id;
  ok(r.ok && job(inId).status === 'pending_approval', '客户按车辆提交入库，先到领导审批');
  r = await call('o-b', { action: 'reviewCustStock', id: inId, pass: true });
  ok(r.ok && job(inId).status === 'keeper_export', '领导批准后到库管导入库通知单');
  r = await exportDoc('o-k', { type: 'custstocknotice', jobId: inId });
  ok(r.ok && job(inId).noticeGenerated === true && /入库通知单/.test(r.fileName), '库管生成客户存货入库通知单');
  r = await call('o-k', { action: 'exportCustStock', id: inId });
  ok(r.ok && job(inId).status === 'wenxi_pending', '通知单生成后自动流转给闻喜库');
  r = await call('o-w', { action: 'qWenxiTasks' });
  ok(r.ok && r.data.some(x => x._id === 'cs_' + inId && x.taskLabel === '客户存货入库'), '闻喜库现有任务页出现客户存货入库');
  await passWenxi(inId, 9);
  // 2026-09-23 F1：申请 10 件、现场 9 件——现场与申请不一致，库管不写说明确认不了
  r = await call('o-k', { action: 'confirmCustStock', id: inId });   // F1 返修：申请 10 件、现场 9 件，说明选填、照现场数入账
  ok(r.ok && !r.data.already && balance('Φ16×9000') === 18, '库管确认后按现场 9 件折算 18 吨入客户台账');
  const ledgerN = S.customer_stock_ledger.length;
  r = await call('o-k', { action: 'confirmCustStock', id: inId });
  ok(r.ok && r.data.already && S.customer_stock_ledger.length === ledgerN, '重复确认不重复入账');
  ok(S.orders.length === 1 && S.orders[0]._id === 'company-order', '客户存货不写入公司经营库存 orders');

  console.log('\n══ ② 出库：客户 → 库管 → 闻喜库 → 库管 ══');
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋A20001',
    rows: [{ spec: 'Φ16×9000', pieces: 20, weight: 40 }] });
  ok(!r.ok && /不足/.test(r.msg), '超过本人可用存货的出库被拦');
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋A20002',
    rows: [{ spec: 'Φ16×9000', pieces: 4, weight: 8 }] });
  const outId = r.data && r.data.id;
  ok(r.ok && job(outId).status === 'keeper_export', '客户出库不经领导，直接到库管导提货通知单');
  r = await exportDoc('o-k', { type: 'custstocknotice', jobId: outId });
  ok(r.ok && /提货通知单/.test(r.fileName), '库管生成客户存货提货通知单');
  r = await call('o-k', { action: 'exportCustStock', id: outId });
  ok(r.ok && job(outId).status === 'wenxi_pending', '提货通知单生成后自动流转给闻喜库');
  await passWenxi(outId, 3);
  r = await call('o-k', { action: 'confirmCustStock', id: outId, note: '现场少提一件' });   // F1：申请 4 件、现场 3 件，要说明
  ok(r.ok && balance('Φ16×9000') === 12, '库管确认后按现场 3 件折算 6 吨出客户台账，余 12 吨');
  r = await call('o-g', { action: 'custStockList' });
  ok(r.ok && r.data.balance['Φ16×9000'].weight === 12 && r.data.jobs.length === 2, '客户只看到自己的两笔业务和本人结存');

  console.log(bad ? ('\n❌ d126 有 ' + bad + ' 处不对') : '\n✅ d126 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
