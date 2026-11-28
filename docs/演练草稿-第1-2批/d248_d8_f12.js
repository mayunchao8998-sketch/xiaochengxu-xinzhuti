// d248 · D8 客户存货「已取消」「异常」真状态 + F12 业务单 rev / 所见版本（演练断言-第1-2批 第 2 批；设计 09-24 草稿，给代码抄进 lab/）
// 草稿：动作名 cancelCustStock、markCustException / clearCustException 和字段名 rev、seenRev 按规格写；代码定了别的名字就改这里
// 现在的代码跑会红（状态机没这两态、业务单没有 rev）——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const CUST = require('../cloudfunctions/api/custstock.js');
const ST12 = require('../cloudfunctions/api/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed(status, extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }),
    U('g2', 'guest', { company: A, companyKey: A, companyRole: 'staff' })];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: status || 'keeper_export',
    truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], wenxiBills: [], logs: [], rev: 3 }, extra || {})];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ20×12', pieces: 200, weight: 80 }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
}
const J = () => S.customer_stock_jobs[0];
(async () => {
  console.log('\n【d248】D8 / F12 底层');

  console.log('\nD8 状态机');
  let st;
  try { st = CUST.transition('out', 'keeper_export', 'cancel'); } catch (e) { st = 'ERR ' + e.message; }
  ok(st === 'canceled', 'D8 状态机：待库管导出 → 撤单 → canceled（' + st + '）');
  ok(ST12.of('custstock', { status: 'canceled' }).code === 'canceled' && ST12.of('custstock', { status: 'canceled' }).label === '已取消', 'D8 state12 认「已取消」');
  ok(ST12.of('custstock', { status: 'exception' }).code === 'exception' && ST12.of('custstock', { status: 'exception' }).role === 'keeper', 'D8 state12 认「异常」、等库管');
  seed('keeper_export');
  as('o-g'); let r = await api.main({ action: 'cancelCustStock', id: 'cs1', reason: '计划改了' });
  ok(r.ok && J().status === 'canceled', 'D8 撤单：status → canceled（' + (r.ok ? J().status : r.msg) + '）');
  Object.assign(J(), { noticeGenerated: true, noticeFileID: 'cloud://n' });   // 排除「没生成通知单」这条别的原因
  as('o-k'); r = await api.main({ action: 'exportCustStock', id: 'cs1' });
  ok(J().status === 'canceled' && !r.ok, 'D8 撤了的单导不出去（' + r.msg + '）');
  as('o-g'); r = await api.main({ action: 'custStockList' });
  ok(J().status === 'canceled' && r.ok && !(JSON.stringify(r.data.balance || {}).match(/"reserved":[1-9]/)), 'D8 撤单后不占用（可用回来）');
  seed('wenxi_pending');
  as('o-k'); r = await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: '实点 62 计划 64' });
  ok(r.ok && J().status === 'exception' && J().prevState === 'wenxi_pending', 'D8 标异常：status exception、prevState 记原状态');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(J().status === 'exception' && !r.ok, 'D8 异常期间不能确认入账');
  as('o-k'); r = await api.main({ action: 'clearCustException', id: 'cs1', note: '核清了' });
  ok(r.ok && J().status === 'wenxi_pending', 'D8 解除异常：回原状态');

  console.log('\nF12 底层 · rev / 所见版本');
  seed('completed', { direction: 'in', zone: 'A1', ledgered: true });   // fixCustZone 只对入库已入账的单
  const rev0 = J().rev;
  as('o-k'); r = await api.main({ action: 'fixCustZone', id: 'cs1', zone: 'B2', seenRev: rev0 });
  ok(J().rev === rev0 + 1, 'F12 每次写 rev +1（' + rev0 + ' → ' + J().rev + '）');
  as('o-k'); r = await api.main({ action: 'fixCustZone', id: 'cs1', zone: 'B3', seenRev: rev0 });
  ok(J().rev === rev0 + 1 && !r.ok && J().zone !== 'B3', 'F12 带旧 seenRev 的抢先类写入被拒（' + r.msg + '）');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(r.ok && r.data && r.data.job && typeof r.data.job.rev === 'number', 'F12 详情下发 rev（前端提交时带回 seenRev）');
  // 7 天过渡期（审核 09-24 定，E8 §十三）：老前端不带 seenRev → 放行 + 记日志
  seed('completed', { direction: 'in', zone: 'A1', ledgered: true });
  as('o-k'); r = await api.main({ action: 'fixCustZone', id: 'cs1', zone: 'B4' });
  ok(r.ok && (S.oplogs || []).some(l => /seenRev|所见版本/.test(JSON.stringify(l))), 'F12 过渡期：不带 seenRev 放行并记日志');

  console.log(bad ? '\n❌ d248 有 ' + bad + ' 处不对' : '\n✅ d248 全部通过');
  process.exit(bad ? 1 : 0);
})();
