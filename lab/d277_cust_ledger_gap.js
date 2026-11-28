// d277 · 2026-09-24 云会话代码：客户存货「已完成但台账没这一笔」再点确认（Codex 第七八轮正式回复第 2 部分第 6 问，审核定）
// 口径：拒绝普通再次确认，回「单据已完成，但台账记录缺失，已转核实」；开一件差异事项（先落 recon_exceptions，稳定 _id，同一单再点不多开）；
// 不改单、不补账、不发通知。正常已入账的再点照旧回「已确认」（护栏）。补账动作在第 3-4 批 4-12 做，本文件不核
// 2026-09-24 第 3-4 批 4-11：差异事项落 diff_cases（类型「状态与台账不一致」、稳定 ID = 原单 + 类型）；diff_cases 没建时才退回 recon_exceptions
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, stub, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed(extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false,
    truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], actualRows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }],
    wenxiBills: [{ ver: 1 }], logs: [], rev: 7, confirmTime: new Date('2026-09-20T10:00:00+08:00') }, extra || {})];
  S.customer_stock_ledger = [];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'recon_exceptions', 'diff_cases'].forEach(c => { S[c] = []; });
  S.__missing = [];
  stub.__clearSent();
}
const J = () => S.customer_stock_jobs[0];

(async () => {
  console.log('\n【d277】客户存货已完成但没入账，再点确认');
  seed();
  const before = JSON.stringify(J());
  as('o-k'); let r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && r.msg === '单据已完成，但台账记录缺失，已转核实', '★ 回「单据已完成，但台账记录缺失，已转核实」（' + r.msg + '）');
  ok(JSON.stringify(J()) === before && S.customer_stock_ledger.length === 0, '★ 不改单、不补账（台账还是 0 笔，单上 rev / 确认时间都没动）');
  ok(stub.__sent().length === 0, '　不发通知（' + stub.__sent().length + ' 条）');
  const ex = S.diff_cases;
  ok(ex.length === 1 && /^cy_/.test(ex[0]._id) && ex[0].status === 'open' && ex[0].kind === '状态与台账不一致' && ex[0].bizCode === 'KH-T-01' && S.recon_exceptions.length === 0, '★ 开一件差异事项（diff_cases）：稳定 _id、状态 open、类型「状态与台账不一致」（' + ex.map(x => x._id).join(',') + '）');
  ok(ex[0] && ex[0].sources.status === 'completed' && ex[0].sources.ledgered === false && ex[0].sources.wenxiVer === 1, '　来源并排：原单状态、台账查询结果、现场凭证版本');
  ok(!/(?<!\d)1[3-9]\d{9}(?!\d)/.test(JSON.stringify(Object.assign({}, ex[0] || {}, { _id: '' }))), '　差异事项里没有号码（_id 是摘要，不看）');
  as('o-a'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && r.msg === '单据已完成，但台账记录缺失，已转核实' && S.diff_cases.length === 1 && S.diff_cases[0].seen === 2, '★ 同一单再点（运维）：还是这一句，差异事项不多开（' + S.diff_cases.length + ' 件，看到 ' + (S.diff_cases[0] || {}).seen + ' 次）');
  ok((S.oplogs || []).filter(l => /状态与台账不一致/.test(l.act)).length === 2, '　每次都记一条操作日志');
  as('o-k'); r = await api.main({ action: 'qDiffCase', id: ex[0]._id });
  ok(r.ok && r.data.kind === '状态与台账不一致' && r.data.handler, '　库管打开这件：看得到，接手落人（' + (r.data && r.data.handler) + '）');
  seed(); S.__missing = ['diff_cases'];
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  const rx = S.recon_exceptions;
  ok(!r.ok && r.msg === '单据已完成，但台账记录缺失，已转核实' && rx.length === 1 && rx[0]._id === 'csledger_cs1' && rx[0].kind === 'custLedgerGap', 'diff_cases 集合还没建：退回记对账异常（recon_exceptions，稳定 _id），回话不变');
  as('o-k'); r = await api.main({ action: 'qReconExceptions' });
  ok(r.ok && (r.data || []).some(x => x._id === 'csledger_cs1' && x.kindText === '状态与台账不一致'), '　库管的对账异常待办里看得到');
  S.__missing = [];

  console.log('\n4-12 运维补账（第 3-4 批）');
  seed();
  as('o-k'); await api.main({ action: 'confirmCustStock', id: 'cs1' });
  const dg = S.diff_cases[0]._id, ct0 = String(J().confirmTime), sent0 = stub.__sent().length;
  for (const who of ['o-k', 'o-g']) { as(who); r = await api.main({ action: 'repairCustLedger', diffId: dg, reason: '核实确实缺账' }); ok(!r.ok && S.customer_stock_ledger.length === 0, who + ' 补账：拒（只运维）（' + r.msg + '）'); }
  as('o-a'); r = await api.main({ action: 'repairCustLedger', diffId: dg, reason: '' });
  ok(!r.ok && S.customer_stock_ledger.length === 0, '不写依据：拒');
  as('o-a'); r = await api.main({ action: 'repairCustLedger', diffId: dg, reason: '核实确实缺账' });
  const L = S.customer_stock_ledger;
  ok(r.ok && L.length === 1 && L[0].kind === 'repair' && L[0].spec === 'Φ20×12' && L[0].pieces === 64 && L[0].weight === 25.6 && L[0].direction === 'in' && J().ledgered === true, '★ 运维补账：只补缺的那一笔（Φ20×12 64 件 25.6 吨），单上 ledgered 补成 true');
  ok(String(J().confirmTime) === ct0 && stub.__sent().length === sent0, '★ 不改原确认时间、不重发通知');
  // 2026-10-04 C21：删差异复核——补账核齐即结案（closed，写 closedAt / closedBy），不再进待复核
  ok(S.diff_cases[0].status === 'closed' && !!S.diff_cases[0].closedAt && S.diff_cases[0].closedBy === '人a' && r.data && !('reviewer' in r.data) && (S.oplogs || []).some(l => /运维补账/.test(l.act) && /依据/.test(l.note)), '差异事项补账核齐即结案（closed、closedAt / closedBy，回包不带复核人）；记审计（谁、依据、补了多少）');
  as('o-a'); r = await api.main({ action: 'repairCustLedger', diffId: dg, reason: '再点一次' });
  ok(r.ok && r.data.again && S.customer_stock_ledger.length === 1, '★ 同键再补：回第一次的结果，不重复（台账还是 1 行）');
  // 2026-09-25 审核 5s 第 46 条：「再交一次」是换新编号重发的——补账业务键和 reqId 无关，换两个 reqId 再补同一件仍只一笔（日后谁把 reqId 加进键，这条红）
  const rq = () => 'r' + require('crypto').randomBytes(16).toString('hex');
  as('o-a'); const ra = await api.main({ action: 'repairCustLedger', diffId: dg, reason: '换编号再补', reqId: rq() });
  as('o-a'); const rb = await api.main({ action: 'repairCustLedger', diffId: dg, reason: '换编号再补', reqId: rq() });
  ok(ra.ok && ra.data.again && rb.ok && rb.data.again && S.customer_stock_ledger.length === 1, '★ 换 reqId 再补同一件：都回 again，台账还是 1 行（' + JSON.stringify(ra.data || ra.msg) + '）');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(r.ok && S.customer_stock_ledger.length === 1, '补完再点确认：回已确认，不再开差异、不再记账');
  // 2026-10-04 C21：reviewDiff 整个删了——谁调都回未知操作，状态、台账不变
  const snap77 = JSON.stringify([S.diff_cases, S.customer_stock_ledger]);
  as('o-a'); r = await api.main({ action: 'reviewDiff', id: dg, pass: true });
  ok(!r.ok && /未知操作/.test(r.msg) && JSON.stringify([S.diff_cases, S.customer_stock_ledger]) === snap77, '补账的运维调 reviewDiff：拒（已删，' + r.msg + '），差异、台账不变');
  as('o-k'); r = await api.main({ action: 'reviewDiff', id: dg, pass: true });
  ok(!r.ok && /未知操作/.test(r.msg) && S.diff_cases[0].status === 'closed' && JSON.stringify([S.diff_cases, S.customer_stock_ledger]) === snap77, '库管调 reviewDiff：拒（已删），差异仍是补账时结的 closed');

  // 2026-09-24 返修 27（审核 5e-27）：补账被复核退回——冲回那笔补账、放开业务键；重补编号带第几次；账只动一次
  console.log('\n补账被退回（返修 27）');
  seed();
  as('o-k'); await api.main({ action: 'confirmCustStock', id: 'cs1' });
  const dg2 = S.diff_cases[0]._id;
  const net = () => S.customer_stock_ledger.filter(x => x.spec === 'Φ20×12').reduce((a, x) => a + (x.direction === 'out' ? -1 : 1) * Number(x.pieces || 0), 0);
  as('o-a'); await api.main({ action: 'repairCustLedger', diffId: dg2, reason: '核实确实缺账' });
  // 2026-10-04 C21：退回重办（reviewDiff pass:false）已删——调用被拒，不冲回、ledgered 不动、差异仍 closed
  as('o-k'); r = await api.main({ action: 'reviewDiff', id: dg2, pass: false, note: '件数要再核' });
  ok(!r.ok && /未知操作/.test(r.msg) && S.diff_cases[0].status === 'closed' && net() === 64 && !S.customer_stock_ledger.some(x => x.kind === 'repairRev') && J().ledgered === true, '27-1 退回重办已删：调用被拒，不冲回（净 64）、ledgered 仍 true、差异仍 closed');
  // 2026-10-04 C21：库里旧数据——C21 之前已被退回、挂着冲回收尾标（open + repairRevertPending + revertIds）的，补账那条收尾路照走：先冲回、再沿用同一键重补
  Object.assign(S.diff_cases[0], { status: 'open', result: '', resultNote: '', repairRevertPending: true, revertIds: S.customer_stock_ledger.filter(x => x.kind === 'repair').map(x => String(x._id)) });
  as('o-a'); r = await api.main({ action: 'repairCustLedger', diffId: dg2, reason: '重核后确实缺 64 件' });
  // 2026-09-26 57 口径（审核 5bt ⑤：27 条「重开时编号带第几次」对补账作废）：重补沿用同一 repairKey，写入 _id 后缀是「已配对冲回笔数」（#1），不是第几次
  const rk27 = (S.customer_stock_ledger.find(x => x.kind === 'repair') || {}).repairKey;
  ok(r.ok && !r.data.again && net() === 64 && !!rk27 && S.customer_stock_ledger.filter(x => x.kind === 'repair').every(x => x.repairKey === rk27) && S.customer_stock_ledger.some(x => String(x._id) === rk27 + '#1') && S.customer_stock_ledger.some(x => x.kind === 'repairRev') && S.diff_cases[0].status === 'closed' && S.diff_cases[0].repairRevertPending === false, '★ 27-2 旧数据退回后能重补：先收尾冲回、沿用同一业务键（57）、不再卡在 again；账只动一次（净 64）；核齐即 closed（2026-10-04 C21）');

  console.log('\n护栏');
  seed({ ledgered: true });
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(r.ok && S.recon_exceptions.length === 0 && S.diff_cases.length === 0, '正常已入账的再点：照旧回成功（已确认），不开差异事项（' + (r.msg || 'ok') + '）');
  seed({ status: 'keeper_export' });
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && r.msg === '现场资料尚未传齐' && S.recon_exceptions.length === 0 && S.diff_cases.length === 0, '还没传齐的：照旧「现场资料尚未传齐」');
  as('o-g'); seed(); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && S.recon_exceptions.length === 0 && S.diff_cases.length === 0, '客户点：岗位闸先拦，不开差异事项（' + r.msg + '）');

  console.log(bad ? '\n❌ d277 有 ' + bad + ' 处不对' : '\n✅ d277 全部通过');
  process.exit(bad ? 1 : 0);
})();
