// d322 · 2026-09-26 设计（草稿，给代码第 57 条用；代码落地时拷进 lab/ 再改）
// 57 · P0 补账逐行核齐（审核结论 5y 第 880 行；Codex《全量复核与上线闸门》第 5 条）：
//   原单 + 原始行做稳定业务键，逐行核齐数量、吨数、冲销关系才设 ledgered、关差异。
//   反证：第 2 行失败、复核退回、重复点、两人同时补；已有真实脏账只列差异，不自动补（46 的键规则并进这里）。
// 规格：docs/规格-57-补账逐行核齐-20260926.md（下面每条断言后的【Sx】对应规格验收清单编号）
// 2026-09-26 审核 09-26 定（5bt）：读台账 / 读原单失败一律拒、不写（八段 S35–S38）；逐行表和「补账」按钮只运维看得到（七段库管那条改成「拿不到」、S39–S40）
// 2026-09-26 审核 09-26 定（5cb ①）：逐行表库管也能看、只看不按，「补账」按钮只给运维——改回原设计：七段库管那条、S39 改成「库管拿得到逐行表、但没有 canRepair」
// 2026-09-26 审核 09-26 定（回第 28 条）：公司领导（boss 无 unitScope）也能看逐行表、只看不按（下发 lineCheck / lineErr，不下发 canRepair）；分公司领导看不到客户存货，不给（S40、S41）
// 只看行为：台账每行净额、客户看到的账面、单上 ledgered、差异事项状态、运维看到的逐行核对、审计条数。不看函数内部怎么写。
// 故障注入：本草稿自己包一层 Query.prototype.add（不改 lab/stubs）——代码落地时建议把它挪进桩（S.__failAddNth，见规格 §7）。
//   每个注入点先断言「故障确实打进去了」（前提断言，标 ▲），前提不成立整件记红，防空过。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { AsyncLocalStorage } = require('async_hooks');
const { load, stub, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, pass = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) pass++; else bad++; };

// ── 故障注入 + 谁在读写（两人同时补要证明真的交错了）──────────────────────────
const als = new AsyncLocalStorage();
const db = stub.database();
const QP = Object.getPrototypeOf(db.collection('customer_stock_ledger'));
const trace = [];
let failPlan = null;   // { kind, skip, fired }：往台账 add 这种 kind 的第 skip+1 条时报超时（只坏那一下）
// 2026-09-27 U11（第十一轮落实单；审核 5ie ①）：补账挪进事务后第 2 行失败整批回滚、造不出半截；半截（U11 之前留下的历史状态）改为把第 1 行原样种回台账
const halfSeed = () => { const r0 = (failPlan && failPlan.seen || [])[0]; if (r0) S.customer_stock_ledger.push(Object.assign({}, r0)); return !!r0; };
const _add = QP.add, _get = QP.get, _doc = QP.doc;
const injHit = {};   // 5bt：S.__throwOn 打到的集合读次数（前提断言用，证明读失败真打进去了）
const hitMark = name => { if (S.__throwOn && S.__throwOn[name]) injHit[name] = (injHit[name] || 0) + 1; };
QP.add = async function (o) {
  if (this.name === 'customer_stock_ledger') {
    trace.push({ who: als.getStore() || '', op: 'add', id: o && o.data && o.data._id, kind: o && o.data && o.data.kind });
    const fp = failPlan;
    if (fp && !fp.fired && o && o.data && o.data.kind === fp.kind) {
      if ((fp.skip || 0) > 0) { fp.skip--; (fp.seen = fp.seen || []).push(JSON.parse(JSON.stringify(o.data))); }
      else { fp.fired = true; const e = new Error('database request timeout (d322 inject)'); e.errCode = -501001; throw e; }
    }
  }
  return _add.call(this, o);
};
QP.get = async function () {
  if (this.name === 'customer_stock_ledger') trace.push({ who: als.getStore() || '', op: 'get' });
  hitMark(this.name);
  return _get.call(this);
};
QP.doc = function (id) {
  const o = _doc.call(this, id), g = o.get, name = this.name;
  o.get = async function () { hitMark(name); return g.apply(this, arguments); };
  return o;
};

// ── 样本 ─────────────────────────────────────────────────────────────
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6 }, L2 = { spec: 'Φ22×12', pieces: 50, weight: 20.35 };
function seed(opt) {
  opt = opt || {};
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('a2', 'admin'), U('k', 'keeper'), U('k2', 'keeper'), U('b', 'boss', { orgUnit: '公司领导' }), U('b2', 'boss', { orgUnit: '电商分公司' }), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  const rows = opt.rows || [L1, L2];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false,
    truck: '晋测·A0001', zone: 'A3', rows: rows, actualRows: rows, wenxiBills: [{ ver: 1 }], logs: [], rev: 7, confirmBy: '人k',
    confirmTime: new Date('2026-09-20T10:00:00+08:00') }, opt.job || {})];
  S.customer_stock_ledger = (opt.ledger || []).map(x => Object.assign({ customerOpenid: 'o-g', companyKey: A, company: A, jobId: 'cs1', code: 'KH-T-01', ownerType: 'customer', ownerKey: 'o-g', warehouse: '闻喜库' }, x));
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'recon_exceptions', 'diff_cases'].forEach(c => { S[c] = []; });
  S.__missing = []; S.__throwOn = null; failPlan = null; trace.length = 0; Object.keys(injHit).forEach(k => { delete injHit[k]; });
  stub.__clearSent();
}
const J = () => S.customer_stock_jobs[0];
const D = () => S.diff_cases[0] || {};
const led = () => S.customer_stock_ledger;
const ADJ = ['zoneFix', 'diffCase', 'diffCaseRev', 'batchFix'];   // 事后调整流水，不算原单那一笔
// 这一行在台账上的净额（按原单方向记正）：原确认流水 + 补账 − 冲回
function net(spec, dir) {
  dir = dir || J().direction;
  return led().filter(x => x.jobId === 'cs1' && x.spec === spec && ADJ.indexOf(x.kind) < 0 && (x.direction === 'in' || x.direction === 'out'))
    .reduce((a, x) => { const s = x.direction === dir ? 1 : -1; return { p: a.p + s * Number(x.pieces || 0), w: Number((a.w + s * Number(x.weight || 0)).toFixed(3)) }; }, { p: 0, w: 0 });
}
const eqLine = (spec, want) => { const n = net(spec); return n.p === want.pieces && Math.abs(n.w - want.weight) < 0.0005; };
const repairs = () => led().filter(x => x.kind === 'repair');
const revs = () => led().filter(x => x.kind === 'repairRev');
const audits = () => (S.oplogs || []).filter(l => /运维补账/.test(l.act)).length;
async function call(who, ev, tag) { as(who); return als.run(tag || who, () => api.main(ev)); }
async function openGap() { await call('o-k', { action: 'confirmCustStock', id: 'cs1' }); return D()._id; }
async function bookOf(spec) { const r = await call('o-g', { action: 'custStockList' }); const b = r.ok && r.data.balance && r.data.balance[spec]; return b ? { p: b.bookPieces, w: b.book } : { p: 0, w: 0 }; }
async function lineView(dg, who) { const r = await call(who || 'o-a', { action: 'qDiffCase', id: dg }); return (r.ok && Array.isArray(r.data.lineCheck)) ? r.data.lineCheck : null; }
const stOf = (lc, spec) => ((lc || []).find(x => x && x.spec === spec) || {}).state;
// 5bt：详情页差异事项段（qCustStockDoc 的 diffs）里这件差异下发了什么
// 2026-10-04 C21：reviewDiff（退回重办）已删，造不出新的「退回」。库里 C21 之前已被退回的旧件长这样：差异回 open、挂冲回收尾标、revertIds = 当时还没冲的补账；
// 服务端补账那条收尾路没删，这里直接把差异改成这种旧数据来测。gateOff 时补账开关临时关：补账只收尾冲回、不写新补账行（停在「冲回完」那一步，同原退回后的状态）
function oldBounce() { const rv = {}; revs().forEach(y => { rv[y._id] = 1; }); Object.assign(S.diff_cases[0], { status: 'open', result: '', resultNote: '', resultPieces: 0, repairRevertPending: true, revertIds: repairs().filter(x => !rv[x._id + '_rev']).map(x => String(x._id)) }); }
async function revertOnly() { const sw = S.switches.find(x => x && x._id === 'writeOpen'); sw.repairLedger = false; try { return await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '收尾冲回' }).catch(e => ({ ok: false, msg: String(e && e.message) })); } finally { sw.repairLedger = true; } }
async function docDiff(dg, who) { const r = await call(who, { action: 'qCustStockDoc', id: 'cs1' }); return r.ok && r.data && r.data.job ? ((r.data.job.diffs || []).find(x => x && (x._id === dg || x.id === dg)) || null) : null; }

(async () => {
  console.log('\n【d322】57 补账逐行核齐');

  // ═══ 一、正常补：两行都补、键稳定 ═══════════════════════════════════
  console.log('\n一、正常补');
  seed();
  let dg = await openGap();
  ok(!!dg && D().kind === '状态与台账不一致' && led().length === 0, '▲ 前提：已完成未入账的单开出一件「状态与台账不一致」，台账 0 行');
  { const da = await docDiff(dg, 'o-a'), dk = await docDiff(dg, 'o-k');
    // 为什么：前端不自己判能不能补（同 noAdj 做法），按服务端下发的 canRepair 出按钮；按钮 U21 未定前只运维
    // ~~库管不带（5bt）~~ → 审核 09-26 定（5cb ①）：库管带同一张逐行表（只看不按），不带 canRepair
    ok(!!da && da.canRepair === true && Array.isArray(da.lineCheck) && stOf(da.lineCheck, L1.spec) === '少' && !!dk && dk.canRepair !== true && Array.isArray(dk.lineCheck) && stOf(dk.lineCheck, L1.spec) === '少',
      '【S39】补前：运维详情页这件差异带 canRepair 和逐行表（Φ20×12「少」）；库管带同一张逐行表、不带 canRepair（5cb）（' + JSON.stringify(da && { canRepair: da.canRepair, lc: da.lineCheck }) + ' / 库管 ' + JSON.stringify(dk && { canRepair: dk.canRepair, lc: dk.lineCheck }) + '）'); }
  // 审核 09-26 定（回第 28 条）：公司领导照原设计同库管——差异详情拿得到逐行表、没有 canRepair。
  // 客户存货详情（qCustStockDoc）对公司领导照 D9：这张已完成单直查回「无权限或不存在」，所以公司领导从差异详情（qDiffCase）看表
  { const rb = await call('o-b', { action: 'qDiffCase', id: dg });
    const lb = rb.ok && Array.isArray(rb.data.lineCheck) ? rb.data.lineCheck : null;
    ok(!!lb && stOf(lb, L1.spec) === '少' && rb.data.canRepair !== true,
      '【S40】公司领导打开差异详情：拿得到逐行表（Φ20×12「少」）、没有 canRepair（回第 28 条）（' + JSON.stringify(rb.ok ? { canRepair: rb.data.canRepair, lc: rb.data.lineCheck } : rb.msg) + '）');
    // 分公司领导看不到客户存货：差异详情、客户存货详情都回「无权限或不存在」，拿不到这件差异，更拿不到表（照现有隔离，不新增）
    const rb2 = await call('o-b2', { action: 'qDiffCase', id: dg }), db2 = await call('o-b2', { action: 'qCustStockDoc', id: 'cs1' });
    ok(!rb2.ok && !db2.ok && !/lineCheck|canRepair/.test(JSON.stringify([rb2, db2])),
      '【S41】分公司领导：拿不到这件差异、拿不到逐行表（' + [rb2.msg, db2.msg].join(' / ') + '）'); }
  let r = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '核实确实缺账' });
  // 为什么：两行原单，补完每行净额必须恰好等于原单那一行，不能多不能少
  ok(r.ok && eqLine(L1.spec, L1) && eqLine(L2.spec, L2) && repairs().length === 2, '【S1】两行逐行补齐：每行净额 = 原单（' + JSON.stringify([net(L1.spec), net(L2.spec)]) + '）');
  // 2026-10-04 C21：删差异复核——补账核齐即结案（closed，写 closedAt / closedBy），不再进待复核
  ok(J().ledgered === true && D().status === 'closed' && !!D().closedAt && D().closedBy === '人a', '【S2】全部核齐才设 ledgered、差异核齐即结案（closed）');
  const keys1 = repairs().map(x => x.repairKey);
  // 为什么：业务键 = 原单 + 原始行；两行键不同，同一张单每行一个，不带第几次、不带请求编号
  ok(keys1.length === 2 && keys1[0] && keys1[1] && keys1[0] !== keys1[1] && keys1.every(k => k.indexOf('cs1') >= 0), '【S3】每一行一个业务键，两行不同，都带原单（' + keys1.join(' / ') + '）');
  ok(keys1.every(k => !/_r\d+/.test(k) && !/r[0-9a-f]{32}/.test(k) && k.indexOf(D().code || '#') < 0), '【S4】业务键不含第几次、不含请求编号、不含差异号');
  // 为什么：补账流水进客户账要和确认入账同一套批次 / 货位，不然批次余额把这车货记成「期初」
  ok(repairs().every(x => x.batch === 'KH-T-01' && String(x.zone || x.slot || '') === 'A3'), '【S5】入库补账的批次 = 本车单号、货位 = 单上库区（同确认入账）（' + repairs().map(x => x.batch + '@' + (x.zone || '')).join(',') + '）');
  const bk = await bookOf(L2.spec);
  ok(bk.p === 50 && Math.abs(bk.w - 20.35) < 0.0005, '【S6】客户看到的账面：Φ22×12 50 件 20.350 吨（' + JSON.stringify(bk) + '）');
  ok(audits() === 1, '【S7】审计一条（谁、依据、逐行补了多少）');

  // ═══ 二、第 2 行写失败 ═════════════════════════════════════════════
  console.log('\n二、第 2 行写失败');
  seed(); dg = await openGap();
  failPlan = { kind: 'repair', skip: 1 };
  r = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '核实确实缺账' }).catch(e => ({ ok: false, msg: String(e && e.message) }));
  ok(failPlan.fired && repairs().length === 0, 'U11 第 2 行写失败：整批回滚、一行不写（补账 ' + repairs().length + ' 行）');
  const pre2 = failPlan.fired && halfSeed() && repairs().length === 1 && eqLine(L1.spec, L1) && net(L2.spec).p === 0;
  ok(pre2, '▲ 前提：第 2 行确实写失败，第 1 行已在台账（种回历史半截；补账 ' + repairs().length + ' 行）');
  // 为什么：只补上一行就回「成功」或把单标成已入账，运维会以为补完了，客户账上少一行
  ok(!r.ok && J().ledgered === false && D().status === 'open', '【S8】没写全：不回成功、ledgered 不设、差异仍待处理（' + (r.msg || 'ok') + '）');
  ok(!r.ok && /没写全|再点一次/.test(String(r.msg || '')), '【S9】回话「补账没写全，请再点一次」（' + r.msg + '）');
  const id1 = (repairs()[0] || {})._id;
  r = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '再点一次' });
  // 为什么：再点不能回 again 了事（现状），要把缺的第 2 行补上，第 1 行不能再写一遍
  ok(pre2 && r.ok && !(r.data && r.data.again) && repairs().length === 2 && eqLine(L1.spec, L1) && eqLine(L2.spec, L2), '【S10】再补：只补第 2 行、第 1 行不重（补账 ' + repairs().length + ' 行，净 ' + JSON.stringify([net(L1.spec), net(L2.spec)]) + '）');
  ok(pre2 && repairs().filter(x => x._id === id1).length === 1 && J().ledgered === true && D().status === 'closed', '【S11】核齐后才 ledgered、差异核齐即结案（2026-10-04 C21：原「进待复核」）');
  ok(pre2 && audits() === 1, '【S12】审计只在核齐那次记一条（半截那次不记「补了」）（' + audits() + ' 条）');

  // ═══ 三、重复点 ═══════════════════════════════════════════════════
  console.log('\n三、重复点');
  seed(); dg = await openGap();
  await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '核实确实缺账' });
  const n0 = led().length, a0 = audits(), rev0 = J().rev;
  const r1 = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '再点' });
  const r2 = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '再点' });
  // 为什么：已核齐的再点，只回第一次的结果，不多一行、不多一条审计、单上版本不跳
  ok(r1.ok && r1.data && r1.data.again && r2.ok && r2.data && r2.data.again && led().length === n0, '【S13】核齐后再点两次：回 again，台账行数不变（' + led().length + '）');
  ok(audits() === a0 && J().rev === rev0, '【S14】不多记审计、单上 rev 不跳');

  // ═══ 四、复核退回 ═════════════════════════════════════════════════
  console.log('\n四、复核退回（2026-10-04 C21：reviewDiff 已删，退回只剩库里旧数据）');
  seed(); dg = await openGap();
  await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '核实确实缺账' });
  const kBefore = {}; repairs().forEach(x => { kBefore[x.spec] = x.repairKey; });
  // 2026-10-04 C21：reviewDiff 整个删了——调用回未知操作，差异、台账、单都不变
  { const s0 = JSON.stringify([S.diff_cases, led(), J()]);
    r = await call('o-k', { action: 'reviewDiff', id: dg, pass: false, note: '件数要再核' });
    ok(!r.ok && /未知操作/.test(r.msg) && JSON.stringify([S.diff_cases, led(), J()]) === s0 && D().status === 'closed', '【S15-0】reviewDiff 已删：退回重办被拒（' + r.msg + '），状态和台账不变（2026-10-04 C21）'); }
  // 2026-10-04 C21：以下按旧数据走——C21 之前已被退回、挂着收尾标的件，补账开关关着时补账只收尾冲回（同原退回那一下的效果）
  oldBounce();
  r = await revertOnly();
  // 为什么：退回＝这笔补账不算，要逐行冲回，净额回 0，单回未入账，差异回待处理
  ok(/冲回已收尾/.test(String(r.msg || '')) && net(L1.spec).p === 0 && net(L2.spec).p === 0 && revs().length === 2 && J().ledgered === false && D().status === 'open', '【S15】退回：两行逐行冲回（净 0）、ledgered 放回 false、差异回待处理');
  ok(repairs().every(x => revs().filter(y => y._id === x._id + '_rev').length === 1), '【S16】冲回一一配对（每行补账恰有一笔冲回）');
  const bk0 = await bookOf(L1.spec);
  ok(bk0.p === 0, '【S17】客户账面回到补账前（Φ20×12 ' + bk0.p + ' 件）');
  r = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '重核后确实缺' });
  // 为什么：退回后重补不能卡在 again；账只动一次（净 = 原单，不是两倍）
  ok(r.ok && !(r.data && r.data.again) && eqLine(L1.spec, L1) && eqLine(L2.spec, L2) && J().ledgered === true && D().status === 'closed', '【S18】退回后重补：净额 = 原单（不是两倍）、ledgered、核齐即结案（2026-10-04 C21：原「待复核」）（' + JSON.stringify([net(L1.spec), net(L2.spec)]) + '）');
  const kAfter = {}; repairs().filter(x => !revs().some(y => y._id === x._id + '_rev')).forEach(x => { kAfter[x.spec] = x.repairKey; });
  ok(kAfter[L1.spec] === kBefore[L1.spec] && kAfter[L2.spec] === kBefore[L2.spec], '【S19】重补沿用同一业务键（原单 + 原始行不变，键不变）（' + JSON.stringify(kAfter) + '）');
  r = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '再点' });
  ok(r.ok && r.data && r.data.again && eqLine(L1.spec, L1), '【S20】重补后再点：again，不多一行');

  // 退回冲回写到一半
  console.log('\n四-b、退回冲回写到一半');
  seed(); dg = await openGap();
  await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '核实确实缺账' });
  failPlan = { kind: 'repairRev', skip: 1 };
  // 2026-10-04 C21：reviewDiff 已删——改为旧数据（已退回、挂收尾标），收尾冲回时第 2 行写失败
  oldBounce();
  await revertOnly();
  const pre4 = failPlan.fired && revs().length === 1;
  ok(pre4, '▲ 前提：冲回第 2 行确实写失败，只冲了 1 行（冲回 ' + revs().length + ' 行）');
  r = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '重核后确实缺' });
  // 为什么：冲回半截时再补，先把没冲完的冲完，再补；不能卡死，也不能按旧键回 again 假完成
  ok(pre4 && r.ok && !(r.data && r.data.again) && eqLine(L1.spec, L1) && eqLine(L2.spec, L2) && J().ledgered === true && D().status === 'closed', '【S21】（2026-10-04 C21：核齐即 closed）冲回半截后再补：先补完冲回再补账，净额 = 原单（' + JSON.stringify([net(L1.spec), net(L2.spec)]) + '）');
  ok(pre4 && repairs().filter(x => !revs().some(y => y._id === x._id + '_rev')).length === 2, '【S22】冲完后只剩两行有效补账（每行一笔）');

  // ═══ 五、两人同时补 ═══════════════════════════════════════════════
  console.log('\n五、两人同时补');
  seed(); dg = await openGap();
  trace.length = 0;
  const [ra, rb] = await Promise.all([
    call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '甲补' }, 'A'),
    call('o-a2', { action: 'repairCustLedger', diffId: dg, reason: '乙补' }, 'B'),
  ]);
  const firstAdd = trace.findIndex(x => x.op === 'add' && x.kind === 'repair');
  const readA = trace.findIndex(x => x.who === 'A' && x.op === 'get'), readB = trace.findIndex(x => x.who === 'B' && x.op === 'get');
  const pre5 = firstAdd >= 0 && readA >= 0 && readB >= 0 && readA < firstAdd && readB < firstAdd;
  ok(pre5, '▲ 前提：两个请求都在第一笔补账写入前读过台账（真交错）（A 读 #' + readA + '、B 读 #' + readB + '、首写 #' + firstAdd + '）');
  // 为什么：两个运维同时点，账只能落一份；两人都不该看到「失败」以外的假结果
  ok(pre5 && repairs().length === 2 && eqLine(L1.spec, L1) && eqLine(L2.spec, L2), '【S23】只一份：每行净额 = 原单（补账 ' + repairs().length + ' 行）');
  ok(pre5 && J().ledgered === true && D().status === 'closed' && audits() === 1, '【S24】ledgered、核齐即结案（2026-10-04 C21：原「待复核」），审计只一条（' + audits() + '）');
  ok(pre5 && [ra, rb].filter(x => x.ok && !(x.data && x.data.again)).length <= 1, '【S25】最多一人回「补了」，另一人回 again 或「刚被处理过」（' + [ra, rb].map(x => x.ok ? (x.data.again ? 'again' : '补了') : x.msg).join(' / ') + '）');

  // ═══ 六、出库单：按确认时分到的批次补 ═════════════════════════════
  console.log('\n六、出库单');
  seed({ rows: [L1], job: { direction: 'out', batchAlloc: [{ spec: L1.spec, batch: 'KH-IN-09', slot: 'B2', pieces: 64, weight: 25.6 }] } });
  dg = await openGap();
  ok(!!dg && D().kind === '状态与台账不一致' && led().length === 0, '▲ 前提：出库单已完成未入账，差异已开，台账 0 行');
  r = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '核实确实缺账' });
  // 为什么：出库补账不带批次就从「期初」扣，批次余额对不上（大表按批次对账会差一车）
  ok(r.ok && repairs().length === 1 && repairs()[0].batch === 'KH-IN-09' && String(repairs()[0].zone || repairs()[0].slot || '') === 'B2' && repairs()[0].direction === 'out' && eqLine(L1.spec, L1), '【S26】出库补账按确认时分到的批次、货位扣（' + repairs().map(x => String(x.batch) + '@' + (x.zone || x.slot || '')).join(',') + '）');

  // ═══ 七、已有脏账：只列差异，不自动补 ═══════════════════════════════
  console.log('\n七、已有脏账');
  const dirty = async (label, ledger, spec, want) => {
    seed({ ledger: ledger }); const g = await openGap();
    const n0 = led().length;
    ok(!!g && D().status === 'open', '▲ 前提（' + label + '）：差异已开、台账已有 ' + n0 + ' 行');
    const x = await call('o-a', { action: 'repairCustLedger', diffId: g, reason: '核实' });
    // 为什么：台账已经有东西又对不上，自动补可能把同一车再记一遍；只列出来让人核
    ok(!x.ok && led().length === n0 && J().ledgered === false && D().status === 'open', '【' + spec + '】' + label + '：不自动补（台账仍 ' + led().length + ' 行、ledgered 不动、差异仍待处理）（' + (x.msg || 'ok') + '）');
    ok(!x.ok && /对不上|已列差异/.test(String(x.msg || '')), '　回话「台账和原单对不上，已列差异，不自动补」（' + x.msg + '）');
    const lc = await lineView(g, 'o-a');
    ok(!!lc && stOf(lc, L1.spec) === want, '　运维看差异详情：逐行核对，Φ20×12 标「' + want + '」（' + JSON.stringify(lc) + '）');
    // ~~库管看得到同一张逐行表~~ → ~~审核 09-26 定（5bt）：逐行表和按钮只运维看得到~~
    // → 审核 09-26 定（5cb ①）：改回原设计，库管拿得到同一张逐行表、但没有 canRepair（只看不按）
    const lk = await lineView(g, 'o-k');
    const dkk = await docDiff(g, 'o-k');
    ok(!!lk && stOf(lk, L1.spec) === want && !!dkk && dkk.canRepair !== true && stOf(dkk.lineCheck, L1.spec) === want,
      '　库管拿得到同一张逐行表（Φ20×12「' + want + '」）、但没有 canRepair（5cb：只看不按）（' + JSON.stringify(lk) + '）');
    const da = await docDiff(g, 'o-a');
    ok(!!da && da.canRepair !== true && stOf(da.lineCheck, L1.spec) === want, '　运维详情页：同一张逐行表、不给「补账」按钮（canRepair 不为 true）');
    const xg = await call('o-g', { action: 'qDiffCase', id: g });
    const cl = await call('o-g', { action: 'custStockList' });
    ok(!xg.ok && cl.ok && !/lineCheck/.test(JSON.stringify(cl.data)), '　客户看不到逐行核对（差异是内部类，列表里也不带）');
    return g;
  };
  const base = { direction: 'in', batch: 'KH-T-01', zone: 'A3', confirmBy: '人k' };
  await dirty('台账比原单多', [Object.assign({ _id: 'n1', spec: L1.spec, pieces: 70, weight: 28.0 }, base), Object.assign({ _id: 'n2', spec: L2.spec, pieces: 50, weight: 20.35 }, base)], 'S27', '多');
  await dirty('台账比原单少', [Object.assign({ _id: 'n1', spec: L1.spec, pieces: 30, weight: 12.0 }, base)], 'S28', '少');
  await dirty('冲销不配对', [Object.assign({ _id: 'repair_x_rev', kind: 'repairRev', repairKey: 'repair_x', spec: L1.spec, pieces: 64, weight: 25.6 }, base, { direction: 'out' })], 'S29', '冲销不配对');
  seed({ ledger: [Object.assign({ _id: 'n9', spec: 'Φ25×12', pieces: 10, weight: 5 }, base)] });
  dg = await openGap();
  r = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '核实' });
  const lc9 = await lineView(dg, 'o-a');
  ok(!r.ok && led().length === 1 && !!lc9 && stOf(lc9, 'Φ25×12') === '多', '【S30】台账有原单没有的一行：不自动补，逐行表里这一行标「多」');

  // ═══ 八、读失败关闭（审核 09-26 定 5bt）═══════════════════════════
  console.log('\n八、读台账 / 读原单失败');
  const BUSY = '暂时办不了，请稍后再试';
  const readFail = async (label, colName, tag, preLedger) => {
    const n0 = led().length, a0 = audits(), led0 = J().ledgered, st0 = D().status;
    Object.keys(injHit).forEach(k => { delete injHit[k]; });
    S.__throwOn = { [colName]: 'database request timeout (d322 inject)' };
    const x = await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实确实缺账' }).catch(e => ({ ok: false, msg: 'THROW ' + String(e && e.message) }));
    S.__throwOn = null;
    ok((injHit[colName] || 0) > 0, '▲ 前提（' + label + '）：读 ' + colName + ' 的故障确实打进去了（打到 ' + (injHit[colName] || 0) + ' 次）');
    // 为什么：读不出来当成空台账接着补，会把已有的账再记一遍（5bt：失败关闭）
    ok((injHit[colName] || 0) > 0 && !x.ok && led().length === n0 && J().ledgered === led0 && D().status === st0 && audits() === a0,
      '【' + tag + '】' + label + '：拒、台账 ' + n0 + '→' + led().length + ' 行、ledgered 不动、差异不动、不记审计（' + (x.msg || 'ok') + '）');
    ok(!x.ok && x.msg === BUSY, '　回话「' + BUSY + '」（' + x.msg + '）');
  };
  seed(); await openGap();
  await readFail('补账时读台账出错', 'customer_stock_ledger', 'S35');
  seed(); await openGap();
  failPlan = { kind: 'repair', skip: 1 };
  await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实确实缺账' }).catch(() => null);
  ok(failPlan.fired && halfSeed() && repairs().length === 1, '▲ 前提：已补了半截（第 1 行在台账上；种回历史半截）');
  failPlan = null;
  await readFail('补了半截、再补时读台账出错', 'customer_stock_ledger', 'S36');
  seed(); await openGap();
  await call('o-a', { action: 'repairCustLedger', diffId: D()._id, reason: '核实确实缺账' });
  failPlan = { kind: 'repairRev', skip: 1 };
  // 2026-10-04 C21：reviewDiff 已删——改为旧数据（已退回、挂收尾标），收尾冲回写到一半
  oldBounce();
  await revertOnly();
  ok(failPlan.fired && revs().length === 1, '▲ 前提：冲回写了半截（冲回 1 行）');
  failPlan = null;
  await readFail('冲回半截、再补时读台账出错（读冲回）', 'customer_stock_ledger', 'S37');
  seed(); await openGap();
  await readFail('补账时读原单出错', 'customer_stock_jobs', 'S38');

  // ═══ 九、护栏（现状应绿）═══════════════════════════════════════════
  console.log('\n九、护栏');
  seed(); dg = await openGap();
  for (const who of ['o-k', 'o-g']) { r = await call(who, { action: 'repairCustLedger', diffId: dg, reason: '核实' }); ok(!r.ok && led().length === 0, '【S31】' + who + ' 补账：拒（只运维，U21 未定前）'); }
  r = await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '' });
  ok(!r.ok && led().length === 0, '【S32】不写依据：拒');
  const ct0 = String(J().confirmTime), sent0 = stub.__sent().length;
  await call('o-a', { action: 'repairCustLedger', diffId: dg, reason: '核实确实缺账' });
  ok(String(J().confirmTime) === ct0 && stub.__sent().length === sent0, '【S33】不改原确认时间、不重发通知');
  // 2026-10-04 C21：reviewDiff 已删——补账的运维调「复核通过」被拒，差异仍是补账时结的 closed、台账不变
  { const s0 = JSON.stringify([S.diff_cases, led()]);
    r = await call('o-a', { action: 'reviewDiff', id: dg, pass: true });
    ok(!r.ok && /未知操作/.test(r.msg) && D().status === 'closed' && JSON.stringify([S.diff_cases, led()]) === s0, '【S34】补账的运维调 reviewDiff：拒（已删，' + r.msg + '），状态和台账不变'); }

  console.log('\n' + (bad ? '❌ d322 ' + pass + ' 过 / ' + bad + ' 红' : '✅ d322 全部通过（' + pass + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('💥 d322 跑崩：', e); process.exit(2); });
