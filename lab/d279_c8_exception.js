// d279 · 2026-09-24 云会话代码：第 3-4 批 4-2（C8 标为异常，规格-C8 §四、演练断言-第3-4批 4.1）
// 标异常：类型、说明必填（事前动作）；七节字段 excType / excNote / excBy / excAt + prevState；出库单也能标（docKind:'order'）；
// 异常期间客户存货确认入账、出库单确认实发都拒；解除要写一句；越权（闻喜库、客户、领导）一律「无权限或不存在」；
// C8 必填和闻喜库 D10 选填分开判（闻喜库不写说明照样交）；客户看不到内部原因
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ST12 = require('../miniprogram/utils/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', TR = '晋测·A0001';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const wb = () => [{ truck: TR, at: new Date(), by: '闻喜库', files: ['cloud://b'], billNo: 'X', rows: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9 }] }];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('k', 'keeper', { name: '李建军' }), U('w', 'wenxi'),
    U('s', 'sales', { orgUnit: '电商分公司' }), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'keeper_confirm', truck: TR,
    rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], actualRows: [{ spec: 'Φ20×12', pieces: 62, weight: 24.8 }],
    wenxiBills: [{ ver: 1, current: true, bill: ['b1'], stamp: ['s1'], head: ['h1'], tail: ['t1'], by: '闻喜库', at: new Date() }], logs: [], rev: 2 }];
  S.orders = [{ _id: 'o1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-20', party: A, truck: TR, salesOpenid: 'o-s', orgUnit: '电商分公司', exported: true, wxStatus: 'kconfirm',
    wbRequired: true, warehouseBills: wb(), wenxiBills: [], items: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9, salePrice: 3200, saleAmount: 74966.4, truck: TR }],
    totalWeight: 23.427, logs: [], rev: 4, createTime: new Date() }];
  S.customer_stock_ledger = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
}
const J = () => S.customer_stock_jobs[0], O = () => S.orders.find(o => o._id === 'o1');
const MK = x => Object.assign({ action: 'markCustException', id: 'cs1', type: '件数差异', note: '实点 62 计划 64' }, x || {});
const MKO = x => Object.assign({ action: 'markCustException', id: 'o1', docKind: 'order', type: '件数差异', note: '实点 8 计划 9' }, x || {});

(async () => {
  console.log('\n【d279】C8 标为异常（第 3-4 批 4-2）');

  console.log('\n一 · 必填（事前动作）');
  for (const [x, why] of [[{ type: '' }, '不选类型'], [{ type: '库存不足' }, '类型不在五类里（库存不足归领导审批 B4）'], [{ note: '' }, '不写说明'], [{ note: '少' }, '说明 1 个字'], [{ note: { a: 1 } }, '说明不是字符串']]) {
    seed(); as('o-k'); const r = await api.main(MK(x));
    ok(!r.ok && J().status === 'keeper_confirm', '客户存货 · ' + why + '：拒，单不动（' + r.msg + '）');
  }
  seed(); as('o-k'); let r = await api.main(MKO({ note: ' ' }));
  ok(!r.ok && O().exception !== true, '出库单 · 不写说明：拒（' + r.msg + '）');

  console.log('\n二 · 客户存货标异常 / 异常期间 / 解除');
  seed(); as('o-k'); r = await api.main(MK());
  const j = J();
  ok(r.ok && j.status === 'exception' && j.prevState === 'keeper_confirm' && j.excType === '件数差异' && j.excNote === '实点 62 计划 64' && j.excBy === '李建军' && !!j.excAt, '标异常：status exception、prevState、excType / excNote / excBy / excAt 都落');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(!r.ok && J().status === 'exception' && S.customer_stock_ledger.length === 0, '异常期间确认入账：拒，不进账（' + r.msg + '）');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(r.ok && !/实点 62 计划 64|件数差异|李建军/.test(JSON.stringify(r.data)), '客户看异常：不给内部原因、类型、库管姓名');
  as('o-k'); r = await api.main({ action: 'clearCustException', id: 'cs1', note: '' });
  ok(!r.ok && J().status === 'exception', '解除不写一句：拒（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'clearCustException', id: 'cs1', note: '核清了，是 62 件' });
  ok(r.ok && J().status === 'keeper_confirm' && !J().prevState, '解除：回到 prevState');
  seed(); J().status = 'pending_approval';
  as('o-k'); r = await api.main(MK());
  ok(!r.ok && J().status === 'pending_approval', '待审批（领导的节点）：库管标不了（' + r.msg + '）');

  console.log('\n三 · 出库单也能标');
  seed();
  ok(ST12.of('order', O(), { wbDone: true }).code === 'keeper_confirm', '造数：出库单待库管确认');
  as('o-k'); r = await api.main(MKO());
  ok(r.ok && O().exception === true && O().prevState === 'keeper_confirm' && O().excType === '件数差异' && O().rev === 5, '出库单标异常：exception、prevState、exc 四项、rev +1');
  const st = ST12.of('order', O(), { wbDone: true });
  ok(st.code === 'exception' && st.role === 'keeper', '统一状态：异常、等库管（' + st.code + ' / ' + st.role + '）');
  as('o-k'); r = await api.main({ action: 'keeperConfirmBill', id: 'o1' });
  ok(!r.ok && O().wbConfirmed !== true, '异常期间确认实发：拒（' + r.msg + '）');
  as('o-k'); r = await api.main(MKO());
  ok(!r.ok, '已经是异常的再标：拒（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'clearCustException', id: 'o1', docKind: 'order', note: '核清了' });
  ok(r.ok && O().exception === false && ST12.of('order', O(), { wbDone: true }).code === 'keeper_confirm', '解除：回到待库管确认');
  as('o-k'); r = await api.main({ action: 'keeperConfirmBill', id: 'o1' });
  ok(r.ok && O().wbConfirmed === true, '解除后确认实发：照常');
  seed(); O().wbConfirmed = true; O().wxStatus = 'done';
  as('o-k'); r = await api.main(MKO());
  ok(!r.ok && O().exception !== true, '已确认的出库单：标不了（' + r.msg + '）');

  console.log('\n四 · 越权');
  for (const who of ['o-w', 'o-g', 'o-bt', 'o-bE', 'o-s']) {
    seed(); as(who); const a = await api.main(MK()); as(who); const b = await api.main(MKO());
    as(who); const c = await api.main({ action: 'clearCustException', id: 'cs1', note: '核清了' });
    // 岗位本来就不能做的，进口处岗位闸先拦（全站统一的岗位话术，不涉及哪张单）；不许漏出单的状态
    ok(!a.ok && !b.ok && !c.ok && a.msg === b.msg && [a, b, c].every(x => !/当前状态|待库管|已确认|核清/.test(x.msg)) && J().status === 'keeper_confirm' && O().exception !== true, who + '：标客户存货、标出库单、解除都拒，标的两处同一句、不说单的状态（' + a.msg + '）');
  }
  seed(); as('o-k'); r = await api.main(MKO({ id: 'nope' }));
  ok(!r.ok && r.msg === '无权限或不存在', '不存在的单：同一句');

  console.log('\n五 · C8 必填和闻喜库 D10 选填分开');
  seed(); J().status = 'wenxi_pending';
  as('o-w'); r = await api.main({ action: 'uploadWenxiBill', id: 'cs_cs1', pieces: [{ spec: 'Φ20×12', pieces: 62 }], bill: ['b2'], stamp: ['s2'], head: ['h2'], tail: ['t2'] });
  ok(r.ok, '闻喜库不写说明照样交（D10 选填）（' + (r.msg || 'ok') + '）');
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const body = n => { const i = src.indexOf('async function ' + n + '('); return i < 0 ? '' : src.slice(i, src.indexOf('\nasync function ', i + 10)); };
  ok(/c8Note\(/.test(body('actMarkCustException')) && !/c8Note\(/.test(body('actUploadWenxiBill')) && !/c8Note\(/.test(body('actUploadCustStockWenxi')), '静态：c8Note 只在 C8 动作里用，闻喜库上传不用它');

  console.log(bad ? '\n❌ d279 有 ' + bad + ' 处不对' : '\n✅ d279 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
