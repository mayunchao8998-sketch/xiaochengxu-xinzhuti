// 2026-09-24 代码：设计草稿 d272_d8_states 抄进，lab 的 d272 已被隔离第二轮占用，改号 d273
// d272 · D8 客户存货「已取消」「异常」两态：底层全套（第 1-2 批 1-1、2-6～2-9；审核 09-24 定放本批建；设计草稿，给代码抄进 lab/）
// 比 d248 的 D8 段细：谁能改、从哪些状态能迁、迁完客户 / 库管各看到什么、可用量怎么变、记录记什么。每组带反证。
// d260（lab/wip_d260_e1_states.js）那 3 红由这套底层转绿：状态机 cancel / markException 两条迁移 + markCustException 动作。
// 名字：API 动作 cancelCustStock / markCustException / clearCustException；状态机动作 cancel / markException / resolve（施工单 1-1）。代码定了别的名字就改这里，d260 同步。
// 先红后绿。跑法同 d248：拷进临时 lab 目录跑。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const CUST = require('../cloudfunctions/api/custstock.js');
const ST12 = require('../cloudfunctions/api/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙建材有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed(status, dir, extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('g2', 'guest', { company: A, companyKey: A, companyRole: 'staff' }),
    U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: dir || 'out', status: status || 'keeper_export',
    truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], wenxiBills: [], logs: [], rev: 3 }, extra || {})];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ20×12', pieces: 200, weight: 80 }];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults'].forEach(c => { S[c] = []; });
}
const J = () => S.customer_stock_jobs[0];
const TT = (d, s, a) => { try { return CUST.transition(d, s, a); } catch (e) { return 'ERR'; } };
const avail = async who => { as(who); const r = await api.main({ action: 'custStockList' }); const b = (r.data && r.data.balance) || {}; return b['Φ20×12'] ? Number(b['Φ20×12'].weight) : NaN; };
const logs = () => JSON.stringify(J().logs || []);

(async () => {
  console.log('\n【d273】D8 已取消 / 异常');

  console.log('\n一 · 状态机（custstock.js FLOW）');
  ok(TT('in', 'pending_approval', 'cancel') === 'canceled' && TT('out', 'keeper_export', 'cancel') === 'canceled' && TT('in', 'keeper_export', 'cancel') === 'canceled',
    '1-1 撤单：待审批（入库）、待库管导出（入 / 出）→ canceled');
  ok(TT('in', 'wenxi_pending', 'cancel') === 'ERR' && TT('out', 'wenxi_pending', 'cancel') === 'ERR' && TT('out', 'keeper_confirm', 'cancel') === 'ERR',
    '1-2 反证：已导出给闻喜库（wenxi_pending）以后不能直接撤（只能申请取消，走 F5）');
  const NT = [['in', 'pending_approval'], ['in', 'keeper_export'], ['in', 'wenxi_pending'], ['in', 'keeper_confirm'], ['out', 'keeper_export'], ['out', 'wenxi_pending'], ['out', 'keeper_confirm']];
  ok(NT.every(([d, s]) => TT(d, s, 'markException') === 'exception'), '1-3 标异常：任一非终态 → exception');
  ok(['completed', 'rejected', 'canceled'].every(s => TT('in', s, 'markException') === 'ERR' && TT('in', s, 'cancel') === 'ERR'), '1-4 反证：终态（已完成、已驳回、已取消）不能再标异常、再撤');
  ok(TT('out', 'exception', 'export') === 'ERR' && TT('out', 'exception', 'confirm') === 'ERR' && TT('out', 'canceled', 'export') === 'ERR', '1-5 异常、已取消的单：导出、确认一律拒');
  ok(ST12.of('custstock', { status: 'canceled' }).label === '已取消' && ST12.of('custstock', { status: 'exception' }).label === '异常' && ST12.of('custstock', { status: 'exception' }).role === 'keeper',
    '1-6 显示：「已取消」「异常」（异常等库管）');

  console.log('\n二 · 客户撤单（cancelCustStock）');
  seed('keeper_export');
  const a0 = await avail('o-g');
  as('o-g2'); let r = await api.main({ action: 'cancelCustStock', id: 'cs1', reason: '计划改了' });
  ok(r.ok && J().status === 'canceled', '2-1 本公司员工撤待导出的出库单：canceled（' + (r.ok ? J().status : r.msg) + '）');
  const a1 = await avail('o-g');
  ok(a0 === 54.4 && a1 === 80, '2-2 可用量：撤前 80 − 25.6 = 54.4，撤后回到 80（现在 ' + a0 + ' → ' + a1 + '）');
  ok(/计划改了/.test(logs()) && /撤/.test(logs()) && /人g2/.test(logs()), '2-3 记录：谁撤的、撤的原因都记在这张单的记录里');
  seed('keeper_export');
  as('o-g'); r = await api.main({ action: 'cancelCustStock', id: 'cs1', reason: '' });
  ok(!r.ok && J().status === 'keeper_export', '2-4 撤单原因必填：空原因拒，单子不动（' + r.msg + '）');
  as('o-h'); const rh = await api.main({ action: 'cancelCustStock', id: 'cs1', reason: '试' });
  as('o-h'); const rn = await api.main({ action: 'cancelCustStock', id: 'NOPE', reason: '试' });
  ok(!rh.ok && rh.msg === '无权限或不存在' && rn.msg === rh.msg && J().status === 'keeper_export', '2-5 别家客户撤：「无权限或不存在」，和不存在的单同一句，单子不动');
  seed('wenxi_pending');
  as('o-g'); r = await api.main({ action: 'cancelCustStock', id: 'cs1', reason: '不要了' });
  ok(!r.ok && J().status === 'wenxi_pending', '2-6 已导出给闻喜库的：客户撤不了（' + r.msg + '），状态不动');
  seed('keeper_export'); as('o-g'); await api.main({ action: 'cancelCustStock', id: 'cs1', reason: '计划改了' });
  Object.assign(J(), { noticeGenerated: true, noticeFileID: 'cloud://n' });
  as('o-k'); r = await api.main({ action: 'exportCustStock', id: 'cs1' });
  ok(!r.ok && J().status === 'canceled', '2-7 撤了的单库管导不出去');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' }); const gd = JSON.stringify(r.data || {});
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' }); const kd = JSON.stringify(r.data || {});
  ok(/已取消/.test(gd) && /已取消/.test(kd), '2-8 客户、库管打开这张单都看到「已取消」');

  console.log('\n三 · 库管标异常 / 解除（markCustException / clearCustException）');
  seed('wenxi_pending');
  const b0 = await avail('o-g');
  as('o-k'); r = await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: '实点 62 计划 64' });
  ok(r.ok && J().status === 'exception' && J().prevState === 'wenxi_pending', '3-1 库管标异常：exception，prevState 记原状态（' + (r.ok ? J().status + ' / ' + J().prevState : r.msg) + '）');
  ok(/实点 62 计划 64/.test(logs()) && /异常/.test(logs()) && /人k/.test(logs()), '3-2 记录：谁标的、什么问题、说明都记下');
  const b1 = await avail('o-g');
  ok(b0 === 54.4 && b1 === 54.4, '3-3 异常期间占用不释放（审核 09-24 定）（按原状态算，货可能已在路上）：可用量 54.4 不变（现在 ' + b0 + ' → ' + b1 + '）');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' }); const gx = JSON.stringify(r.data || {});
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' }); const kx = JSON.stringify(r.data || {});
  ok(/异常/.test(gx) && !/实点 62|件数差异|prevState/.test(gx), '3-4 客户看到「异常」，看不到内部原因（件数差异、实点 62）');
  ok(/实点 62/.test(kx) && /异常/.test(kx), '3-5 反证：库管看得到原因');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(!r.ok && J().status === 'exception', '3-6 异常期间不能确认入账 / 出账');
  as('o-g'); r = await api.main({ action: 'clearCustException', id: 'cs1', note: '我说没事' });
  ok(!r.ok && J().status === 'exception', '3-7 客户解除不了异常');
  as('o-k'); r = await api.main({ action: 'clearCustException', id: 'cs1', note: '核清了，是 64 件' });
  ok(r.ok && J().status === 'wenxi_pending' && !J().prevState, '3-8 库管解除：回到原状态 wenxi_pending，prevState 清掉');
  ok(/核清了/.test(logs()), '3-9 解除也记一笔');
  seed('completed');
  as('o-k'); r = await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: 'x' });
  ok(!r.ok && J().status === 'completed', '3-10 反证：已完成的单不能再标异常');
  seed('keeper_confirm');
  for (const who of ['o-g', 'o-w', 'o-bt']) { as(who); r = await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: 'x' }); if (r.ok) break; }
  ok(!r.ok && J().status === 'keeper_confirm', '3-11 客户、闻喜库、领导都标不了异常（只有库管、运维）');

  // 2026-09-24 返修 1（审核 5a-1 定甲）：异常、且原状态待现场核实——闻喜库照样能传，照实存进 wenxiBills，主状态保持异常；解除后按原状态接着走
  console.log('\n三之二 · 异常期间闻喜库的现场事实照实留存（返修 1）');
  seed('wenxi_pending', 'out', { exported: true, exportTime: new Date() });
  as('o-k'); await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: '待核' });
  as('o-w'); r = await api.main({ action: 'qWenxiTasks' });
  ok(r.ok && (r.data || []).some(t => t._id === 'cs_cs1' && t.wxStatus === 'pending'), '3-12 闻喜库任务列表照样列出这张（待传）');
  r = await api.main({ action: 'uploadWenxiBill', id: 'cs_cs1', bill: ['b1'], stamp: ['s1'], head: ['h1'], tail: ['t1'], pieces: [{ spec: 'Φ20×12', pieces: 62 }] });
  ok(r.ok && J().status === 'exception' && (J().wenxiBills || []).length === 1 && J().prevState === 'keeper_confirm', '3-13 异常期间闻喜库能传：照实存进 wenxiBills，主状态仍是异常（' + (r.ok ? J().status + ' / ' + J().prevState : r.msg) + '）');
  ok((J().actualRows || [])[0] && J().actualRows[0].pieces === 62 && /异常期间，照实留存/.test(logs()), '3-14 现场件数 62 照实记下、日志写明异常期间');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(!r.ok && J().status === 'exception', '3-15 异常没解除照样不能确认');
  r = await api.main({ action: 'clearCustException', id: 'cs1', note: '核清了' });
  ok(r.ok && J().status === 'keeper_confirm', '3-16 解除后按原状态接着走：已传 → 待库管确认');
  seed('keeper_export', 'out', { exported: false });
  as('o-k'); await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: '待核' });
  as('o-w'); r = await api.main({ action: 'uploadWenxiBill', id: 'cs_cs1', bill: ['b1'], stamp: ['s1'], head: ['h1'], tail: ['t1'], pieces: [{ spec: 'Φ20×12', pieces: 62 }] });
  ok(!r.ok && (J().wenxiBills || []).length === 0, '3-17 反证：标异常前还没发到闻喜库的，闻喜库传不进来');

  // 2026-09-24 返修 2 / 9（审核 5a-2、5b-9）：撤单原因、异常类型和说明给领导打码；标的人、撤的人 openid 不给领导
  console.log('\n三之三 · 领导看撤单原因 / 异常说明是打码的（返修 2、9）');
  seed('wenxi_pending', 'out', { reviewByOpenid: 'o-bt', reviewBy: '人bt' });
  as('o-k'); await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: '司机说打13912345678' });
  as('o-bt'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' }); let bx = JSON.stringify(r.data || {});
  ok(r.ok && !/13912345678/.test(bx) && /139\*+5678|139\*{4}5678/.test(bx) && !/excByOpenid|o-k/.test(bx), '3-18 领导看异常说明：手机号打码，看不到标异常的人的 openid');
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(/13912345678/.test(JSON.stringify(r.data || {})) || /139/.test(JSON.stringify(r.data || {})), '3-19 反证：库管那边照样看得到这条说明');
  seed('keeper_export', 'out', { reviewByOpenid: 'o-bt', reviewBy: '人bt' });
  as('o-g'); await api.main({ action: 'cancelCustStock', id: 'cs1', reason: '换车了联系13812345678' });
  as('o-bt'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' }); bx = JSON.stringify(r.data || {});
  ok(r.ok && !/13812345678/.test(bx) && !/cancelByOpenid/.test(bx), '3-20 领导看撤单原因：手机号打码，看不到撤单人 openid（' + (r.ok ? 'ok' : r.msg) + '）');

  console.log('\n四 · d260 那 3 条（lab/wip_d260_e1_states.js）同口径');
  ok(TT('in', 'pending_approval', 'cancel') === 'canceled' && TT('out', 'keeper_export', 'cancel') === 'canceled', '4-1 = d260「D8 撤单」');
  ok(['keeper_export', 'wenxi_pending', 'keeper_confirm'].every(s => TT('in', s, 'markException') === 'exception'), '4-2 = d260「D8 标异常」（d260 原写动作名 exception，按施工单 1-1 统一成 markException）');
  seed('keeper_confirm', 'in'); as('o-k'); r = await api.main({ action: 'markCustException', id: 'cs1', kind: '件数差异', note: '实点 62 计划 64' });
  ok(r.ok && J().status === 'exception' && J().prevState === 'keeper_confirm', '4-3 = d260「客户存货能标异常、记 prevState」');

  console.log(bad ? '\n❌ d273 有 ' + bad + ' 处不对' : '\n✅ d273 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
