// d252 · 第 4 批：C8 退回补充 / 标异常 · F8/F9 diffCase · D3 客户存货重传 · F7 证据版本（演练断言-第3-4批 4.1～4.4；设计 09-24 草稿）
// 动作名 returnForMore / markCustException / clearCustException / reportDiff / resolveDiff / endRetake / acceptGap
// 和字段 prevState / diff_cases / confirmedOnVer / gapPending 按规格写；代码定了别的名字就改这里
// 草稿：第 4 批还没做，现在跑会红——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const G = ['bill', 'stamp', 'head', 'tail'];
function seed(status, dir) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper', { orgUnit: '仓储部', name: '李建军' }), U('k2', 'keeper', { orgUnit: '仓储部' }),
    U('w', 'wenxi'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: dir || 'in', status: status || 'keeper_confirm',
    truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], actualRows: [{ spec: 'Φ20×12', pieces: 62, weight: 24.8 }],
    wenxiBills: [{ ver: 1, current: true, bill: ['b1'], stamp: ['s1'], head: ['h1'], tail: ['t1'], by: '闻喜库', at: new Date() }], logs: [] }];
  S.customer_stock_ledger = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
}
const J = () => S.customer_stock_jobs[0];
const real = r => r && (r.ok || !/未知操作/.test(r.msg || ''));
const up = extra => Object.assign({ action: 'uploadWenxiBill', id: 'cs_cs1', pieces: [{ spec: 'Φ20×12', pieces: 62 }] }, G.reduce((o, g) => (o[g] = [g + '2'], o), {}), extra || {});
(async () => {
  console.log('\n【d252】第 4 批');

  console.log('\n4.1 C8 退回补充 / 标为异常');
  seed('keeper_confirm');
  as('o-k'); let r = await api.main({ action: 'returnForMore', id: 'cs1', to: 'wenxi', issue: '照片不清', note: '车尾看不清' });
  ok(r.ok && J().status === 'wenxi_pending', '退回闻喜库：回到待现场核实（' + (r.msg || 'ok') + '）');
  seed('keeper_confirm');
  as('o-k'); r = await api.main({ action: 'returnForMore', id: 'cs1', to: 'wenxi', issue: '照片不清', note: '' });
  ok(real(r) && !r.ok, '退回说明必填（事前动作）');
  seed('keeper_confirm');
  as('o-k'); r = await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: '实点 62 计划 64' });
  ok(r.ok && J().status === 'exception' && J().prevState === 'keeper_confirm', '标异常：status exception、prevState 记原状态');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(J().status === 'exception' && !r.ok, '异常期间不能确认入账');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(J().status === 'exception' && r.ok && !/实点 62 计划 64/.test(JSON.stringify(r.data)), '客户看异常：不给内部原因');
  seed('wenxi_pending');
  as('o-w'); r = await api.main(up());
  ok(r.ok, 'C8 必填和 D10 选填分开：闻喜库不写说明照样交（' + (r.msg || 'ok') + '）');

  console.log('\n4.2 F8 / F9 diffCase');
  seed('completed');
  as('o-g'); r = await api.main({ action: 'reportDiff', id: 'cs1', spec: 'Φ20×12', kind: '少', pieces: 2 });
  const d1 = (S.diff_cases || [])[0] || {};
  ok(r.ok && d1._id && d1.status === 'open', '客户报差异：开一件 diffCase，状态 open（' + (r.msg || 'ok') + '）');
  as('o-g'); r = await api.main({ action: 'reportDiff', id: 'cs1', spec: 'Φ20×12', kind: '少', pieces: 2 });
  ok((S.diff_cases || []).length === 1, '同一件再报：仍 1 件（稳定 ID）');
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: d1._id, result: '补发', reason: '少装两件补发' });
  // 2026-10-04 C21：删差异复核——处置即结案（原断言「处置后待复核，没关」改口径）
  const c1 = S.diff_cases[0] || {};
  ok(r.ok && r.data && r.data.status === 'closed' && c1.status === 'closed' && !!c1.closedAt && c1.closedByOpenid === 'o-k', '处置即结案：closed，写 closedAt / closedBy（' + (r.msg || c1.status) + '）');
  // 2026-10-04 C21：reviewDiff 整个删了——处置人再调复核：回未知操作，状态不变（原断言「处置人自己复核：拒」）
  as('o-k'); r = await api.main({ action: 'reviewDiff', id: d1._id, pass: true });
  ok(!r.ok && /未知操作/.test(r.msg || '') && (S.diff_cases || []).length === 1 && (S.diff_cases[0] || {}).status === 'closed', '处置人调 reviewDiff：未知操作，状态不变（' + (r.msg || 'ok') + '）');
  // 2026-10-04 C21：另一人调复核同样未知操作；另一人再处置也拒（已关闭），只结一次（原断言「另一人复核通过：closed」）
  as('o-k2'); r = await api.main({ action: 'reviewDiff', id: d1._id, pass: true });
  const r2 = await api.main({ action: 'resolveDiff', id: d1._id, result: '维持', reason: '再处置一次试试' });
  ok(!r.ok && /未知操作/.test(r.msg || '') && real(r2) && !r2.ok && (S.diff_cases[0] || {}).status === 'closed' && (S.diff_cases[0] || {}).result === '补发', '另一人调 reviewDiff：未知操作；再处置：拒（' + (r2.msg || 'ok') + '），仍 closed、处置结果不变');

  console.log('\n4.3 D3 客户存货重传');
  seed('keeper_confirm');
  as('o-w'); r = await api.main({ action: 'applyRetake', id: 'cs_cs1', truck: '晋测·A0001', groups: ['tail'], reason: '车尾糊了' });
  ok(r.ok, '客户存货也能申请重传（现在只查出库单）（' + (r.msg || 'ok') + '）');

  console.log('\n4.4 F7 证据版本');
  seed('wenxi_pending');
  as('o-w'); await api.main(up());
  as('o-w'); r = await api.main(up());
  ok((J().wenxiBills || []).length >= 2 && (J().wenxiBills || []).filter(b => b.current && !b.superseded).length === 1, '重交一次：历史版都在，只有 1 版当前有效');
  seed('keeper_confirm');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(r.ok && J().confirmedOnVer === 1, '确认固定当时版本 confirmedOnVer（' + J().confirmedOnVer + '）');
  seed('keeper_confirm');
  as('o-k'); r = await api.main({ action: 'endRetake', id: 'cs1', reason: '重拍不了' });
  ok(r.ok && J().status !== 'completed' && J().gapPending === true, '结束重拍：不当场办结，进 gapPending');
  as('o-bt'); r = await api.main({ action: 'acceptGap', id: 'cs1', reason: '车已走' });
  ok(r.ok && J().evidenceGap === true, '领导接受缺证：才关，「证据未补齐」永久保留');

  console.log(bad ? '\n❌ d252 有 ' + bad + ' 处不对' : '\n✅ d252 全部通过');
  process.exit(bad ? 1 : 0);
})();
