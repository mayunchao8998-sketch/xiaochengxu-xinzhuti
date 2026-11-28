// d404 · 2026-09-27 代码：第 74b 条（审核 5do，D28 上线前必做六项）
// L1 计划读全不截在 1000；C4 退回原因给客户前过 maskText；C15 补认批次余额不够照记、开「批次超账面」；
// C16 批次栏直接填「批次不明」同样置 batchUnknown、进待补认；C17 退库 / 调整封顶到这一行确认数；O1 客户 myPlans 不带运费、回款方式、销售去向，地区只在客户能改的两态给
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const SP = 'Φ12×12', UNK = '批次不明';
function clear() { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__writeOpenManual = true; }
function base() {
  clear();
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('k2', 'keeper'), U('s', 'sales'), U('s2', 'sales'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases', 'customer_stock_jobs', 'customer_stock_ledger', 'recon_exceptions'].forEach(c => { S[c] = []; });
  S.switches = [{ _id: 'writeOpen', rev: 1, custOut: true, retake: true }];   // 2026-09-27 T5：本演练测开着时的补认批次，两把新开关开、老三项照旧不建（关）
}
const LIN = (batch, w) => ({ companyKey: A, company: A, customerOpenid: 'o-g', ownerKey: 'o-g', direction: 'in', spec: SP, pieces: 30, weight: w, batch: batch, date: '2026-09-18' });
const JOB = (id, x) => Object.assign({ _id: id, code: 'KC-CK0927-0' + id.slice(-1) + '-1', direction: 'out', status: 'keeper_confirm', customerOpenid: 'o-g', customerName: A, company: A, companyKey: A,
  truck: '晋测·A000' + id.slice(-1), actualRows: [{ spec: SP, pieces: 26, weight: 10 }], rows: [{ spec: SP, pieces: 26, weight: 10 }], wenxiBills: [], logs: [], rev: 1 }, x || {});
const job = id => S.customer_stock_jobs.find(j => j._id === id) || {};
const say = r => (r && (r.ok ? 'ok' : r.msg)) || '无回话';
(async () => {
  console.log('\n【d404】74b 上线前必做六项');

  console.log('\nL1 计划读全（锁单越积越多，不截在 1000）');
  base();
  for (let i = 0; i < 1203; i++) S.plans.push({ _id: 'P' + String(i).padStart(5, '0'), schemeCode: 'JH' + i, status: 'locked', lockMode: true, salesOpenid: 'o-s', _openid: 'o-g', companyKey: A, customerName: A, rows: [{ spec: SP, pieces: 1, weight: 0.4 }], totalWeight: 0.4, rev: 1 });
  as('o-a'); let r = await api.main({ action: 'qHandoverInfo', id: 'u-s' });
  ok(r.ok && r.data.plans === 1203, '★ L1-1 交接半屏数在途计划：1203 张锁单一张不少（' + (r.ok ? r.data.plans : r.msg) + '）');
  as('o-a'); r = await api.main({ action: 'handoverUser', id: 'u-s', kind: 'role', to: 'u-s2', reason: '调岗演练' });
  const moved = S.plans.filter(p => p.salesOpenid === 'o-s2').length;
  ok(r.ok && moved === 1203, '★ L1-2 交接转走 1203 张，一张不留在原人名下（' + say(r) + '，转走 ' + moved + '）');
  as('o-a'); r = await api.main({ action: 'qHandoverInfo', id: 'u-s' });
  ok(r.ok && r.data.plans === 0, 'L1-3 转完再看：原人名下 0 张（' + (r.ok ? r.data.plans : r.msg) + '）');

  console.log('\nC4 退回原因给客户前过 maskText');
  base();
  S.plans.push({ _id: 'PR1', schemeCode: 'JH-R1', status: 'rejected', _openid: 'o-g', companyKey: A, customerName: A, salesOpenid: 'o-s', rows: [{ spec: SP, pieces: 1, weight: 0.4 }], totalWeight: 0.4,
    reviewNote: '找业务经理 电话13812345678 再核一下', stReason: '找业务经理 电话13812345678 再核一下', stAt: new Date(), rev: 2 });
  as('o-g'); r = await api.main({ action: 'myPlans' });
  const mp = r.ok && (r.data || []).find(p => p._id === 'PR1');
  ok(!!mp && !/13812345678/.test(JSON.stringify(mp)) && /138\*{4}5678/.test(mp.reviewNote), '★ C4-1 客户「我的计划」里退回原因打码（' + (mp && mp.reviewNote) + '）');
  as('o-g'); r = await api.main({ action: 'qPlanDoc', id: 'PR1' });
  ok(r.ok && !/13812345678/.test(JSON.stringify(r.data)) && /退回|再核/.test(JSON.stringify(r.data)), '★ C4-2 客户计划详情退回原因打码、原因还在');
  S.plans.push(Object.assign({}, S.plans[0], { _id: 'PR2', _openid: 'o-s' }));
  as('o-s'); r = await api.main({ action: 'myPlans' });
  const sp = r.ok && (r.data || []).find(p => p._id === 'PR2');
  ok(!!sp && /再核一下/.test(String(sp.reviewNote || '')), 'C4-3 业务经理自己看原因照在（内部岗本来就过 piiScrub，不另动）');

  console.log('\nC15 补认批次余额不够：照记，开「批次超账面」提醒库管');
  base();
  S.customer_stock_ledger.push(LIN('KC-RK0918-01-1', 11.4), Object.assign(LIN(UNK, 12), { direction: 'out', jobId: 'J1', truck: '晋测·A0001' }));
  S.customer_stock_jobs.push(JOB('J1', { status: 'completed', ledgered: true, batchUnknown: true, batchAlloc: [{ spec: SP, batch: UNK, slot: '', weight: 12, pieces: 30 }], actualRows: [{ spec: SP, pieces: 30, weight: 12 }] }));
  as('o-k'); r = await api.main({ action: 'fixBatchUnknown', id: 'J1', batches: [{ spec: SP, batch: 'KC-RK0918-01-1', weight: 12, pieces: 30 }] });
  const dc = S.diff_cases.filter(d => d.kind === '批次超账面');
  ok(r.ok && job('J1').batchUnknown === false, 'C15-1 余额 11.4 补认 12 吨：不拦，照记（' + say(r) + '）');
  ok(dc.length === 1 && dc[0].realSpec === SP && near(dc[0].sources.ledgerW, 11.4) && near(dc[0].sources.outW, 12) && dc[0].status === 'open', '★ C15-2 同时开一件「批次超账面」（账面 11.4 / 出 12），进库管差异待办（' + dc.length + ' 件）');
  base();
  S.customer_stock_ledger.push(LIN('KC-RK0918-01-1', 11.4), Object.assign(LIN(UNK, 10), { direction: 'out', jobId: 'J2', truck: '晋测·A0002' }));
  S.customer_stock_jobs.push(JOB('J2', { status: 'completed', ledgered: true, batchUnknown: true, batchAlloc: [{ spec: SP, batch: UNK, slot: '', weight: 10, pieces: 26 }] }));
  as('o-k'); r = await api.main({ action: 'fixBatchUnknown', id: 'J2', batches: [{ spec: SP, batch: 'KC-RK0918-01-1', weight: 10, pieces: 26 }] });
  ok(r.ok && S.diff_cases.length === 0, 'C15-3 余额够（11.4 补 10）：不开差异');

  console.log('\nC16 批次栏直接填「批次不明」');
  for (const [tag, pre, txt] of [['台账里没有批次不明', false, UNK], ['台账里已有批次不明（此前补认 / 认不出留下的）', true, UNK], ['写法带空格', true, '批次 不明']]) {
    base();
    S.customer_stock_ledger.push(LIN('KC-RK0918-01-1', 11.4));
    if (pre) S.customer_stock_ledger.push(Object.assign(LIN(UNK, 2), { direction: 'in', kind: 'batchFix', jobId: 'J0' }));
    S.customer_stock_jobs.push(JOB('J3'));
    as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'J3', batches: [{ spec: SP, batch: txt, weight: 10 }] });
    const o = S.customer_stock_ledger.filter(l => l.jobId === 'J3' && l.direction === 'out');
    ok(r.ok && job('J3').batchUnknown === true && o.length === 1 && o[0].batch === UNK && job('J3').batchChanged === false && S.diff_cases.length === 0,
      '★ C16 ' + tag + '：置 batchUnknown、台账记「批次不明」、不开换批次差异（' + say(r) + '，batchUnknown=' + job('J3').batchUnknown + '）');
  }
  as('o-k'); r = await api.main({ action: 'fixBatchUnknown', id: 'J3', batches: [{ spec: SP, batch: 'KC-RK0918-01-1', weight: 10, pieces: 26 }] });
  ok(r.ok && job('J3').batchUnknown === false, 'C16-4 填了批次不明的单进得了补认、补认得成（' + say(r) + '）');

  console.log('\nC17 退库 / 调整封顶到这一行确认数');
  const seed17 = () => {
    base();
    S.customer_stock_jobs.push({ _id: 'cs1', code: 'KH-CK-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: 'completed', ledgered: true, truck: '晋测·A0001',
      rows: [{ spec: SP, pieces: 36, weight: 13.68 }], actualRows: [{ spec: SP, pieces: 36, weight: 13.68 }], wenxiBills: [{ ver: 1, current: true, rows: [{ spec: SP, pieces: 36, weight: 13.68 }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], by: '闻喜库', at: new Date() }], logs: [], rev: 5 });
    S.customer_stock_ledger.push({ customerOpenid: 'o-g', companyKey: A, direction: 'in', spec: SP, pieces: 60, weight: 22.8 }, { customerOpenid: 'o-g', companyKey: A, direction: 'out', spec: SP, pieces: 36, weight: 13.68, jobId: 'cs1' });
  };
  for (const [res, pcs, pass] of [['调整', -99999, false], ['退库', 99999, false], ['调整', 37, false], ['调整', -37, false], ['退库', 36, true], ['调整', -36, true]]) {
    seed17();
    as('o-g'); await api.main({ action: 'reportDiff', id: 'cs1', spec: SP, kind: '少', pieces: 2 });
    const d = S.diff_cases[0] || {};
    as('o-k'); r = await api.main({ action: 'resolveDiff', id: d._id, result: res, reason: '演练封顶', pieces: pcs });
    const f = S.customer_stock_ledger.filter(y => y.kind === 'diffCase').length;
    ok(pass ? (r.ok && f === 1) : (!r.ok && f === 0 && (S.diff_cases[0] || {}).status === 'open'), (pass ? '' : '★ ') + 'C17 ' + res + ' ' + pcs + ' 件（这一行确认 36 件）：' + (pass ? '能办' : '拒、不写流水') + '（' + say(r) + '）');
  }

  console.log('\nO1 客户 myPlans 白名单');
  base();
  const P0 = { _openid: 'o-g', companyKey: A, customerName: A, salesOpenid: 'o-s', rows: [{ spec: SP, pieces: 1, weight: 0.4 }], totalWeight: 0.4, rev: 1,
    channel: 'internal', payMode: 'credit', freight: 35, region: '运城', delivery: 'ship' };
  S.plans.push(Object.assign({ _id: 'PA', schemeCode: 'JH-A', status: 'approved' }, P0), Object.assign({ _id: 'PB', schemeCode: 'JH-B', status: 'customer_submitted' }, P0), Object.assign({ _id: 'PC', schemeCode: 'JH-C', status: 'rejected', reviewNote: '量改一下' }, P0));
  as('o-g'); r = await api.main({ action: 'myPlans' });
  const L = (r.ok && r.data) || [], by = id => L.find(p => p._id === id) || {};
  ok(r.ok && L.length === 3 && L.every(p => p.freight === undefined && p.payMode === undefined && p.channel === undefined), '★ O1-1 三张都不带运费、回款方式、销售去向');
  ok(by('PA').region === '' && by('PA').delivery === 'ship', '★ O1-2 业务经理已确认的（approved）不给交货地区，提货方式照给');
  ok(by('PB').region === '运城' && by('PC').region === '运城', 'O1-3 客户自己还能改的两态（待业务经理确认、被退回）给交货地区，改单页回填');
  S.plans.push(Object.assign({ _id: 'PS', schemeCode: 'JH-S', status: 'approved' }, P0, { _openid: 'o-s' }));
  as('o-s'); r = await api.main({ action: 'myPlans' });
  ok(r.ok && (r.data || []).some(p => p._id === 'PS' && p.freight === 35 && p.payMode === 'credit'), 'O1-4 业务经理自己的计划照旧全给');

  console.log(bad ? '❌ d404 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d404 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
