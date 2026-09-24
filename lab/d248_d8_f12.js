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
  // （原 7 天过渡期 09-24 取消，见下一行）
  seed('completed', { direction: 'in', zone: 'A1', ledgered: true });
  // 2026-09-24 F12 取消过渡期（Codex 第七八轮 + 审核派）：旧前端不带 seenRev 一律拒，库不动，不再记 seenRevMissing
  as('o-k'); r = await api.main({ action: 'fixCustZone', id: 'cs1', zone: 'B4', seenRev: undefined });
  ok(!r.ok && r.msg === '请更新小程序后再试' && J().zone === 'A1' && !(S.oplogs || []).some(l => l.kind === 'seenRevMissing'), 'F12 不带 seenRev：拒「请更新小程序后再试」，库不动，不记过渡期日志（' + r.msg + '）');

  // 2026-09-24 代码补（施工单 2-4 / 2-5 其余几条）
  console.log('\nF12 补 · 越权、reqResults、过渡期满、其余抢先类');
  const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
  seed('keeper_export', { noticeGenerated: true, noticeFileID: 'cloud://n' });
  S.plans = [{ _id: 'PG', schemeCode: 'JH-T-G', _openid: 'o-g', companyKey: A, status: 'customer_submitted', rows: [], logs: [], rev: 2 }];
  S.users.push(U('h', 'guest', { company: '山西测试丙公司', companyKey: '山西测试丙公司', companyRole: 'owner' }));
  as('o-h'); r = await api.main({ action: 'cancelMyPlan', planId: 'PG', seenRev: 2 });
  as('o-h'); const r0 = await api.main({ action: 'cancelMyPlan', planId: 'PG', seenRev: 1 });
  ok(!r.ok && r.msg === '无权限或不存在' && r0.msg === r.msg && S.plans[0].status === 'customer_submitted', 'F12 越权：别家带正确 / 旧 seenRev 撤计划都是「无权限或不存在」（先核权限再核版本，不说「刚被改过」）（' + r.msg + ' / ' + r0.msg + '）');
  as('o-g'); r = await api.main({ action: 'cancelMyPlan', planId: 'PG', seenRev: 1 });
  ok(!r.ok && /刚被改过（第 2 版）/.test(r.msg) && S.plans[0].status === 'customer_submitted', 'F12 cancelMyPlan 旧版本拒，库不动（' + r.msg + '）');
  const k1 = rid();
  as('o-k'); const x1 = await api.main({ action: 'exportCustStock', id: 'cs1', seenRev: 1, reqId: k1 });
  as('o-k'); const x2 = await api.main({ action: 'exportCustStock', id: 'cs1', seenRev: 1, reqId: k1 });
  const rr = (S.reqResults || []).find(x => x._id === k1);
  ok(!x1.ok && /刚被改过/.test(x1.msg) && J().status === 'keeper_export' && rr && rr.code === 'rejected' && !x2.ok && x2.msg === x1.msg, 'F12 exportCustStock 旧版本拒：reqResults 记 rejected，同键再交回同一个拒绝（' + (rr && rr.code) + ' / ' + x2.msg + '）');
  as('o-k'); r = await api.main({ action: 'exportCustStock', id: 'cs1', seenRev: 3 });
  ok(r.ok && J().status === 'wenxi_pending', 'F12 exportCustStock 版本对：照常导出');
  S.plans = [{ _id: 'PA', schemeCode: 'JH-T-A', _openid: 'o-g', status: 'approved', exported: false, rows: [], logs: [], rev: 5 },
    { _id: 'PB', schemeCode: 'JH-T-B', _openid: 'o-g', byRole: 'sales', status: 'pending', rows: [], logs: [], rev: 5 }];
  as('o-k'); const m1 = await api.main({ action: 'markPlanExported', id: 'PA', seenRev: 4 });
  as('o-bt'); const m2 = await api.main({ action: 'reviewPlan', id: 'PB', pass: false, note: '不行', seenRev: 4 });
  ok(!m1.ok && /第 5 版/.test(m1.msg) && !m2.ok && /第 5 版/.test(m2.msg) && S.plans[0].status === 'approved' && S.plans[1].status === 'pending', 'F12 markPlanExported、reviewPlan 旧版本拒（' + m1.msg + ' / ' + m2.msg + '）');
  // 2026-09-24 F12 取消过渡期：原「过渡期满拒 / 上线当天照放」两条翻成——设不设上线日都拒（REV_SEEN_FROM 已删，设了也不认）
  for (const from of [undefined, new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)]) {
    if (from) process.env.REV_SEEN_FROM = from; else delete process.env.REV_SEEN_FROM;
    seed('completed', { direction: 'in', zone: 'A1', ledgered: true });
    as('o-k'); r = await api.main({ action: 'fixCustZone', id: 'cs1', zone: 'B5', seenRev: undefined });
    ok(!r.ok && r.msg === '请更新小程序后再试' && J().zone === 'A1', 'F12 ' + (from ? '设了上线日（上线当天）' : '没设上线日') + '：不带 seenRev 照样拒，库不动（' + r.msg + '）');
  }
  delete process.env.REV_SEEN_FROM;

  // 2026-09-24 5a / 5b 并进 F12（审核 5c-10 的条件）：不带 seenRev → 「请更新小程序后再试」显式覆盖六个抢先类 + 客户存货撤单、标异常、解除异常 + 按单导出
  console.log('\nF12 · 不带 seenRev 逐动作拒（显式）');
  const NOREV = [
    ['fixCustZone', 'o-k', () => seed('completed', { direction: 'in', zone: 'A1', ledgered: true }), { id: 'cs1', zone: 'B9' }, () => J().zone === 'A1'],
    ['exportCustStock', 'o-k', () => seed('keeper_export', { noticeGenerated: true, noticeFileID: 'cloud://n' }), { id: 'cs1' }, () => J().status === 'keeper_export'],
    ['cancelCustStock', 'o-g', () => seed('keeper_export'), { id: 'cs1', reason: '不要了' }, () => J().status === 'keeper_export'],
    ['markCustException', 'o-k', () => seed('wenxi_pending'), { id: 'cs1', kind: '件数差异', note: '待核一下' }, () => J().status === 'wenxi_pending'],
    ['clearCustException', 'o-k', () => seed('exception', { prevState: 'wenxi_pending' }), { id: 'cs1', note: '核清了' }, () => J().status === 'exception'],
    ['cancelMyPlan', 'o-g', () => { seed('keeper_export'); S.plans = [{ _id: 'PG', _openid: 'o-g', companyKey: A, status: 'customer_submitted', rows: [], logs: [], rev: 2 }]; }, { planId: 'PG' }, () => S.plans[0].status === 'customer_submitted'],
    ['markPlanExported', 'o-k', () => { seed('keeper_export'); S.plans = [{ _id: 'PA', _openid: 'o-g', status: 'approved', exported: false, rows: [], logs: [], rev: 5 }]; }, { id: 'PA' }, () => S.plans[0].exported === false],
    ['reviewPlan', 'o-bt', () => { seed('keeper_export'); S.plans = [{ _id: 'PB', _openid: 'o-g', byRole: 'sales', status: 'pending', rows: [], logs: [], rev: 5 }]; }, { id: 'PB', pass: false, note: '不行' }, () => S.plans[0].status === 'pending'],
    ['reviewRequest', 'o-bt', () => { seed('keeper_export'); S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-T-1', items: [], logs: [], rev: 1 }]; S.requests = [{ _id: 'R1', _openid: 'o-k', status: 'pending', kind: 'order', type: 'void', orderId: 'O1', signers: [{ openid: 'o-bt', name: '人bt' }], logs: [], rev: 1 }]; }, { id: 'R1', pass: true }, () => S.requests[0].status === 'pending'],
    ['markPlanExported（按单）', 'o-k', () => { seed('keeper_export'); S.orders = [{ _id: 'O2', mode: 'out', code: 'SJTH-T-2', exported: false, items: [{ spec: 'Φ12×12', weight: 1, pieces: 1 }], logs: [], rev: 4 }]; }, { id: 'O2', rows: [] }, () => S.orders[0].exported === false]
  ];
  for (const [act, who, mk, ev, still] of NOREV) {
    mk(); as(who);
    const rx = await api.main(Object.assign({ action: act.replace(/（.*$/, ''), seenRev: undefined }, ev));
    ok(!rx.ok && rx.msg === '请更新小程序后再试' && still(), 'F12 ' + act + ' 不带 seenRev：拒「请更新小程序后再试」，库不动（' + rx.msg + '）');
  }

  // 2026-09-24 云会话代码（r83 d192 查出）：老单没有 rev，前端传 seenRev: p.rev 是 undefined，序列化时整个键丢掉，服务端当成没带版本拒——新前端批不了老单。
  // 原来 7 天过渡期把它盖住了。前端每一处回传所见版本都要 Number(…) || 0
  const fsx = require('fs'), px = require('path');
  const walk = d => fsx.readdirSync(d).reduce((a, f) => { const q = px.join(d, f); return fsx.statSync(q).isDirectory() ? a.concat(walk(q)) : (f.endsWith('.js') ? a.concat([q]) : a); }, []);
  const rawSeen = walk(px.join(__dirname, '..', 'miniprogram')).reduce((a, f) => a.concat(fsx.readFileSync(f, 'utf8').split('\n').map((l, i) => [f, i + 1, l])), [])
    .filter(x => /seenRev:(?!\s*Number\()/.test(x[2]) && !/^\s*\/\//.test(x[2])).map(x => px.relative(px.join(__dirname, '..'), x[0]) + ':' + x[1]);
  ok(rawSeen.length === 0, 'F12 前端回传所见版本一律 Number(…) || 0（老单没 rev 按 0）（没包的：' + (rawSeen.join('、') || '无') + '）');

  // 2026-09-24 返修 11（审核 5b-11）：fixCustZone 版本核原子——两个库管同时带同一个 seenRev，只有一个成，台账只多一条 zoneFix
  seed('completed', { direction: 'in', zone: 'A1', ledgered: true });
  { const rz = Number(S.customer_stock_jobs[0].rev) || 0; const n0 = (S.customer_stock_ledger || []).filter(x => x.kind === 'zoneFix').length;
    as('o-k');
    const [z1, z2] = await Promise.all([api.main({ action: 'fixCustZone', id: 'cs1', zone: 'C1', seenRev: rz }), api.main({ action: 'fixCustZone', id: 'cs1', zone: 'C2', seenRev: rz })]);
    const n1 = (S.customer_stock_ledger || []).filter(x => x.kind === 'zoneFix').length;
    ok([z1, z2].filter(x => x.ok).length === 1 && n1 - n0 === 1, '并发改库区：同一个 seenRev 两次同时到，只成一次、台账只多一条 zoneFix（成 ' + [z1, z2].filter(x => x.ok).length + '，多 ' + (n1 - n0) + ' 条）'); }
  // 老单没有 rev 字段：照样能改（按「没有这个字段」锁）
  seed('completed', { direction: 'in', zone: 'A1', ledgered: true }); delete S.customer_stock_jobs[0].rev;
  as('o-k'); r = await api.main({ action: 'fixCustZone', id: 'cs1', zone: 'D1', seenRev: 0 });
  ok(r.ok && S.customer_stock_jobs[0].zone === 'D1', '老单没有 rev：带 0 照样能改库区（' + (r.msg || 'ok') + '）');

  console.log(bad ? '\n❌ d248 有 ' + bad + ' 处不对' : '\n✅ d248 全部通过');
  process.exit(bad ? 1 : 0);
})();
