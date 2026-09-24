// d290 · 2026-09-24 云会话代码：第 6 批 D2 一张申请多车（规格-客户存货 §二；d254 草稿 D2 三条 + 断言「领导按申请审」「库管一次导出整张」「每车各走各的」）
const path = require('path'), crypto = require('crypto');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const KR = () => 'r' + crypto.randomBytes(12).toString('hex');
const lockId = t => 'cslock_truck_' + crypto.createHash('sha1').update(String(t)).digest('hex').slice(0, 20);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('g2', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ14×9000', pieces: 40, weight: 104.12 }];
  S.customer_stock_jobs = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
}
const car = (t, p, w) => ({ truck: t, driver: '司机' + t.slice(-1), driverPhone: '1000000000' + t.slice(-1), rows: [{ spec: 'Φ14×9000', pieces: p || 9, weight: w || Number(((p || 9) * 2.603).toFixed(3)) }] });
const two = dir => ({ direction: dir || 'in', trucks: [car('晋测·A0001'), car('晋测·A0002', 8)] });
const call = async (who, ev) => { as(who); return api.main(ev); };
const byCode = c => S.customer_stock_jobs.find(j => j.code === c);

(async () => {
  console.log('\n【d290】D2 一张申请多车');

  console.log('\n一 · 提交（d254 草稿三条）');
  seed();
  const K = KR();
  let r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, two()));
  const js = S.customer_stock_jobs;
  ok(r.ok && js.length === 2 && js[0].applyCode && js[0].applyCode === js[1].applyCode && r.data.applyCode === js[0].applyCode, '一张申请两车：两条按车 job，共用 applyCode（' + (r.msg || r.data.applyCode) + '）');
  ok(js[0].code === js[0].applyCode + '-1' && js[1].code === js[0].applyCode + '-2' && js[1].carSeq === 2 && js[1].carTotal === 2 && js[1].truck === '晋测·A0002' && js[1].rows[0].pieces === 8, '按车单号 -1 / -2，每车自己的规格件数吨数');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, two()));
  ok(r.ok && (r.again || r.data.again) && S.customer_stock_jobs.length === 2, '同一编号断网重交：不多建');
  ok(!S.counters.some(c => c.kind === 'csLock'), '办完锁都放了');
  seed();
  // 占住排序后靠后的那把（车锁按 id 排序拿）——前面那把会先拿到，拿不齐时要放掉
  const late = [lockId('晋测·A0001'), lockId('晋测·A0002')].sort()[1];
  S.counters.push({ _id: late, kind: 'csLock', owner: 'other', t: Date.now() });
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: KR() }, two()));
  ok(!r.ok && /这几辆车/.test(r.msg || '') && !S.customer_stock_jobs.length && S.counters.filter(c => c.kind === 'csLock' && c.owner !== 'other').length === 0, '一辆车被占着：整单拒，已拿的锁全放（' + r.msg + '）');
  seed();
  r = await call('o-g', { action: 'submitCustStock', reqId: KR(), direction: 'in', trucks: [car('晋测·A0001'), car('晋测·A0001')] });
  ok(!r.ok && /两次/.test(r.msg) && !S.customer_stock_jobs.length, '同一辆车填两次：拒');
  r = await call('o-g', { action: 'submitCustStock', reqId: KR(), direction: 'in', trucks: [car('晋测·A0001'), car('晋测·A0002', 30, 23.427)] });
  ok(!r.ok && /晋测·A0002：/.test(r.msg) && !S.customer_stock_jobs.length, '有一车件数吨数对不上：整单不收，话里带车号（' + r.msg + '）');
  r = await call('o-g', { action: 'submitCustStock', reqId: KR(), direction: 'out', trucks: [car('晋测·A0001', 20), car('晋测·A0002', 21)] });
  ok(!r.ok && /可用存货不足/.test(r.msg) && !S.customer_stock_jobs.length, '出库两车合计 41 件超可用 40 件：整单拒（' + r.msg + '）');
  r = await call('o-g', { action: 'submitCustStock', reqId: KR(), direction: 'out', trucks: [car('晋测·A0001', 20, 52.06), car('晋测·A0002', 20, 52.06)] });
  as('o-g'); const bal = (await api.main({ action: 'custStockList' })).data.balance['Φ14×9000'];
  ok(r.ok && S.customer_stock_jobs.length === 2 && bal.reserved === 104.12 && bal.availPieces === 0, '出库两车正好 40 件：收，两车都占用（' + (r.msg || bal.reserved) + '）');

  console.log('\n二 · 领导按申请审（通过整张、驳回按车）');
  seed();
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: KR() }, two()));
  const ac = r.data.applyCode;
  r = await call('o-bt', { action: 'reviewCustStock', id: byCode(ac + '-1')._id, pass: true });
  ok(r.ok && r.data.cars === 2 && byCode(ac + '-1').status === 'keeper_export' && byCode(ac + '-2').status === 'keeper_export', '通过一次：两车都到待库管导出');
  seed();
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: KR() }, two()));
  const ac2 = r.data.applyCode;
  r = await call('o-bt', { action: 'reviewCustStock', id: byCode(ac2 + '-2')._id, pass: false, note: '这车吨数再核一下' });
  ok(r.ok && byCode(ac2 + '-2').status === 'rejected' && byCode(ac2 + '-1').status === 'pending_approval', '驳回按车：驳第 2 车，第 1 车还在待审批');
  r = await call('o-bt', { action: 'reviewCustStock', id: byCode(ac2 + '-1')._id, pass: true });
  ok(r.ok && r.data.cars === 1 && byCode(ac2 + '-2').status === 'rejected', '再批第 1 车：只过这一车，被驳的不带上');

  console.log('\n三 · 库管一次导出整张、每车各走各的');
  seed();
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: KR() }, two()));
  const ac3 = r.data.applyCode;
  await call('o-bt', { action: 'reviewCustStock', id: byCode(ac3 + '-1')._id, pass: true });
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: byCode(ac3 + '-1')._id });
  const j1 = byCode(ac3 + '-1'), j2 = byCode(ac3 + '-2');
  ok(r.ok && j1.noticeFileID && j1.noticeFileID === j2.noticeFileID && j2.notices && j2.notices[0].ver === 1, '生成通知单：一份文件，两车都记上（每车一段）');
  r = await call('o-k', { action: 'exportCustStock', id: j1._id });
  ok(r.ok && r.data.cars === 2 && j1.status === 'wenxi_pending' && j2.status === 'wenxi_pending', '转闻喜库：两车一起');
  as('o-w'); const ts = (await api.main({ action: 'qWenxiTasks' })).data.filter(t => t.sourceType === 'customer_stock');
  ok(ts.length === 2 && ts.every(t => t.trucks.length === 1), '闻喜库：每车一条任务');
  const UP = (id, sp, p) => ({ action: 'uploadWenxiBill', id: 'cs_' + id, pieces: [{ spec: sp, pieces: p }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] });
  await call('o-w', UP(j1._id, 'Φ14×9000', 9));
  r = await call('o-k', { action: 'confirmCustStock', id: j1._id });
  ok(r.ok && j1.status === 'completed' && j2.status === 'wenxi_pending' && S.customer_stock_ledger.filter(x => x.jobId === j1._id).length === 1 && !S.customer_stock_ledger.some(x => x.jobId === j2._id), '第 1 车确认入账：只记第 1 车，第 2 车照旧在闻喜库');
  await call('o-w', UP(j2._id, 'Φ14×9000', 8));
  r = await call('o-k', { action: 'confirmCustStock', id: j2._id });
  ok(r.ok && j2.status === 'completed' && S.customer_stock_ledger.filter(x => x.jobId === j2._id).length === 1, '第 2 车确认：各自入账');

  console.log(bad ? '\n❌ d290 有 ' + bad + ' 处不对' : '\n✅ d290 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
