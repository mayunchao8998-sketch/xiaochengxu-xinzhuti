// d328 · 2026-09-26 设计（草稿，给代码 57b 用；代码落地时拷进 lab/ 再改）
// 57b · 脏账「多」「冲销不配对」的出路（审核 5cb ② 第 27 条：「多」「冲销不配对」出路另立 57b，上线前定，不挡 57）
// 规格：docs/规格-57b-脏账多与冲销不配对出路-20260926.md（每条断言后的【xx】对应规格 §9 编号）
// 口径：不改原记录，只追加一笔订正（kind:'ledgerFix'）；订正量由系统按台账算，人不填数；按钮只运维（U21 未定前）、依据必填、另一人复核；
//       系统算不准的（件吨一多一少、原单确认后改过、冲减后客户账面成负）只列、必须人判，不自动写。
// 只看行为：台账每行净额、原行还在不在、订正行几条、客户账面、ledgered、差异状态、审计条数、服务端下发什么。
// 防空过：未实现的动作回「未知操作」，所有拒绝类断言都绑一条「运维同一请求能办成 / 服务端下发了 fixPlan」的正例，前提断言标 ▲。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { AsyncLocalStorage } = require('async_hooks');
const { load, stub, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, pass = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) pass++; else bad++; };

// ── 故障注入 + 谁在读写（同 d322 写法，不改 lab/stubs）──────────────────
const als = new AsyncLocalStorage();
const db = stub.database();
const QP = Object.getPrototypeOf(db.collection('customer_stock_ledger'));
const trace = [];
let failPlan = null;
const _add = QP.add, _get = QP.get, _doc = QP.doc;
const injHit = {};
const hitMark = name => { if (S.__throwOn && S.__throwOn[name]) injHit[name] = (injHit[name] || 0) + 1; };
QP.add = async function (o) {
  if (this.name === 'customer_stock_ledger') {
    trace.push({ who: als.getStore() || '', op: 'add', id: o && o.data && o.data._id, kind: o && o.data && o.data.kind });
    const fp = failPlan;
    if (fp && !fp.fired && o && o.data && o.data.kind === fp.kind) {
      if ((fp.skip || 0) > 0) fp.skip--;
      else { fp.fired = true; const e = new Error('database request timeout (d328 inject)'); e.errCode = -501001; throw e; }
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

// ── 样本（假数据）───────────────────────────────────────────────────
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6 }, L2 = { spec: 'Φ22×12', pieces: 50, weight: 20.35 };
const BASE = { direction: 'in', batch: 'KH-T-01', zone: 'A3', confirmBy: '人k', confirmTime: new Date('2026-09-20T10:00:00+08:00') };
const row = (id, l, x) => Object.assign({ _id: id, spec: l.spec, pieces: l.pieces, weight: l.weight }, BASE, x || {});
function seed(opt) {
  opt = opt || {};
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('a2', 'admin'), U('k', 'keeper'), U('b', 'boss', { orgUnit: '公司领导' }), U('b2', 'boss', { orgUnit: '电商分公司' }), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false,
    truck: '晋测·A0001', zone: 'A3', rows: [L1, L2], actualRows: [L1, L2], wenxiBills: [{ ver: 1 }], logs: [], rev: 7, confirmBy: '人k',
    confirmTime: new Date('2026-09-20T10:00:00+08:00'), createTime: new Date('2026-09-19T10:00:00+08:00') }, opt.job || {})].concat(opt.jobs || []);
  S.customer_stock_ledger = (opt.ledger || []).map(x => Object.assign({ customerOpenid: 'o-g', companyKey: A, company: A, jobId: 'cs1', code: 'KH-T-01', ownerType: 'customer', ownerKey: 'o-g', warehouse: '闻喜库' }, x));
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'recon_exceptions'].forEach(c => { S[c] = []; });
  S.diff_cases = (opt.diffs || []).slice();
  S.__missing = []; S.__throwOn = null; failPlan = null; trace.length = 0; Object.keys(injHit).forEach(k => { delete injHit[k]; });
  stub.__clearSent();
}
const J = () => S.customer_stock_jobs[0];
const D = () => S.diff_cases.find(d => d.kind === '状态与台账不一致') || {};
const led = () => S.customer_stock_ledger;
const ADJ = ['zoneFix', 'diffCase', 'diffCaseRev', 'batchFix'];   // 57 §2：事后调整流水不计净额；ledgerFix / ledgerFixRev 计（57b §1）
function net(spec, jobId) {
  jobId = jobId || 'cs1';
  const dir = S.customer_stock_jobs.find(j => j._id === jobId).direction;
  return led().filter(x => x.jobId === jobId && x.spec === spec && ADJ.indexOf(x.kind) < 0 && (x.direction === 'in' || x.direction === 'out'))
    .reduce((a, x) => { const s = x.direction === dir ? 1 : -1; return { p: a.p + s * Number(x.pieces || 0), w: Number((a.w + s * Number(x.weight || 0)).toFixed(3)) }; }, { p: 0, w: 0 });
}
const eqLine = (spec, want) => { const n = net(spec); return n.p === want.pieces && Math.abs(n.w - want.weight) < 0.0005; };
const fixes = () => led().filter(x => x.kind === 'ledgerFix');
const fixRevs = () => led().filter(x => x.kind === 'ledgerFixRev');
const audits = () => (S.oplogs || []).filter(l => /台账订正/.test(l.act)).length;
async function call(who, ev, tag) { as(who); return als.run(tag || who, () => api.main(ev)); }
async function openGap() { await call('o-k', { action: 'confirmCustStock', id: 'cs1' }); return D()._id; }
async function view(dg, who) { const r = await call(who || 'o-a', { action: 'qDiffCase', id: dg }); return r.ok ? r.data : null; }
const stOf = (lc, spec) => ((lc || []).find(x => x && x.spec === spec) || {}).state;
const planOf = (v, spec) => ((v && v.fixPlan && v.fixPlan.lines) || []).find(x => x && x.spec === spec) || null;
const manualOf = (v, spec) => ((v && v.fixPlan && v.fixPlan.manual) || []).find(x => x && x.spec === spec) || null;
async function bookOf(spec) { const r = await call('o-g', { action: 'custStockList' }); const b = r.ok && r.data.balance && r.data.balance[spec]; return b ? { p: b.bookPieces, w: b.book } : { p: 0, w: 0 }; }
const FIX = (dg, reason, who, tag) => call(who || 'o-a', { action: 'fixCustLedger', diffId: dg, reason: reason === undefined ? '核实重复入账' : reason }, tag).catch(e => ({ ok: false, msg: 'THROW ' + String(e && e.message) }));
const BUSY = '暂时办不了，请稍后再试';
// 多：L1 同一车确认流水记了两遍（重复入账）
const LEDGER_DUP = () => [row('n1', L1), row('n1b', L1), row('n2', L2)];

(async () => {
  console.log('\n【d328】57b 脏账「多」「冲销不配对」出路');

  // ═══ 一、多：重复入账 → 追加一笔冲减订正，原行都在 ═══════════════════
  console.log('\n一、多（重复入账）');
  seed({ ledger: LEDGER_DUP() });
  let dg = await openGap();
  ok(!!dg && D().status === 'open' && led().length === 3 && net(L1.spec).p === 128, '▲ 前提：差异已开，Φ20×12 台账净 128 件（原单 64）');
  let v = await view(dg, 'o-a');
  const p1 = planOf(v, L1.spec);
  // 为什么：订正量由系统按台账算（净额 − 原单），人不填数；前端照下发的画（同 canRepair），不自己判
  ok(!!v && stOf(v.lineCheck, L1.spec) === '多' && v.canFix === true && !!p1 && p1.op === '冲减' && p1.pieces === 64 && Math.abs(p1.weight - 25.6) < 0.0005,
    '【M1】运维打开差异：逐行「多」、fixPlan 冲减 64 件 25.600 吨、canFix（' + JSON.stringify(v && { lc: v.lineCheck, plan: v.fixPlan, canFix: v.canFix }) + '）');
  const orig = JSON.stringify(led().map(x => [x._id, x.pieces, x.weight, x.direction]));
  let r = await FIX(dg);
  ok(r.ok && eqLine(L1.spec, L1) && eqLine(L2.spec, L2), '【M2】订正后每行净额 = 原单（' + JSON.stringify([net(L1.spec), net(L2.spec)]) + '）（' + (r.msg || 'ok') + '）');
  // 为什么：不改原记录，只追加一笔订正——原两条确认流水一个字不动，大表、对账才追得回来
  ok(r.ok && JSON.stringify(led().filter(x => ['n1', 'n1b', 'n2'].indexOf(x._id) >= 0).map(x => [x._id, x.pieces, x.weight, x.direction])) === orig, '【M3】原行都还在、没被改（n1、n1b、n2）');
  const f1 = fixes();
  ok(r.ok && f1.length === 1 && f1[0].direction === 'out' && f1[0].pieces === 64 && Math.abs(f1[0].weight - 25.6) < 0.0005 && f1[0].batch === 'KH-T-01' && f1[0].spec === L1.spec,
    '【M4】只追加一条 ledgerFix：方向与原单相反、64 件 25.600 吨、批次 = 本车单号（' + JSON.stringify(f1.map(x => [x._id, x.direction, x.pieces, x.weight, x.batch])) + '）');
  const k1 = (f1[0] || {}).fixKey || '';
  ok(!!k1 && k1.indexOf('cs1') >= 0 && !/_r\d+/.test(k1) && !/r[0-9a-f]{32}/.test(k1) && k1.indexOf(D().code || '#') < 0 && /#0$/.test((f1[0] || {})._id || ''),
    '【M5】业务键 fixKey 带原单、不带第几次 / 请求编号 / 差异号，_id = fixKey#0（' + k1 + ' / ' + (f1[0] || {})._id + '）');
  ok(r.ok && J().ledgered === true && D().status === 'review' && audits() === 1 && D().result === '订正', '【M6】逐行核齐才设 ledgered、差异进待复核（结果「订正」）、审计一条（' + audits() + '）');
  const bk = await bookOf(L1.spec);
  ok(r.ok && bk.p === 64 && Math.abs(bk.w - 25.6) < 0.0005, '【M7】客户账面 Φ20×12 64 件 25.600 吨（' + JSON.stringify(bk) + '）');
  v = await view(dg, 'o-k');
  ok(r.ok && !!v && [L1.spec, L2.spec].every(s => stOf(v.lineCheck, s) === '齐') && Array.isArray(v.fixRows) && v.fixRows.length === 1 && v.canFix !== true && !v.fixPlan,
    '【M8】复核人（库管）打开：逐行全「齐」、看得到这次订正写的那一行（fixRows），没有 canFix / fixPlan');

  // ═══ 二、重复点、换 reqId 再点 ════════════════════════════════════
  console.log('\n二、重复点');
  const n0 = led().length, a0 = audits(), rev0 = J().rev;
  const r1 = await FIX(dg, '再点'), r2 = await call('o-a', { action: 'fixCustLedger', diffId: dg, reason: '换编号再点', reqId: 'r' + 'f'.repeat(32) });
  ok(r.ok && r1.ok && r1.data && r1.data.again && r2.ok && r2.data && r2.data.again && led().length === n0, '【M9】订正完再点两次（含换 reqId）：回 again，台账行数不变（' + led().length + '）');
  ok(r.ok && audits() === a0 && J().rev === rev0, '【M10】不多记审计、单上 rev 不跳');
  r = await call('o-a', { action: 'reviewDiff', id: dg, pass: true });
  ok(fixes().length === 1 && !r.ok, '【M11】订正的运维自己复核：拒（照现有规则）');

  // ═══ 三、两人同时订正 ════════════════════════════════════════════
  console.log('\n三、两人同时订正');
  seed({ ledger: LEDGER_DUP() }); dg = await openGap(); trace.length = 0;
  const [ra, rb] = await Promise.all([FIX(dg, '甲订正', 'o-a', 'A'), FIX(dg, '乙订正', 'o-a2', 'B')]);
  const firstAdd = trace.findIndex(x => x.op === 'add' && x.kind === 'ledgerFix');
  const readA = trace.findIndex(x => x.who === 'A' && x.op === 'get'), readB = trace.findIndex(x => x.who === 'B' && x.op === 'get');
  const pre3 = firstAdd >= 0 && readA >= 0 && readB >= 0 && readA < firstAdd && readB < firstAdd;
  ok(pre3, '▲ 前提：两个请求都在第一笔订正写入前读过台账（A 读 #' + readA + '、B 读 #' + readB + '、首写 #' + firstAdd + '）');
  ok(pre3 && fixes().length === 1 && eqLine(L1.spec, L1), '【M12】只落一笔订正：净额 = 原单，不是冲两次（订正 ' + fixes().length + ' 条，净 ' + JSON.stringify(net(L1.spec)) + '）');
  ok(pre3 && audits() === 1 && [ra, rb].filter(x => x.ok && !(x.data && x.data.again)).length === 1, '【M13】审计一条、只一人回「订正了」（' + [ra, rb].map(x => x.ok ? (x.data.again ? 'again' : '订正了') : x.msg).join(' / ') + '）');

  // ═══ 四、订正写到一半 ═════════════════════════════════════════════
  console.log('\n四、两行都多，第 2 行订正写失败');
  seed({ ledger: [row('n1', L1), row('n1b', L1), row('n2', L2), row('n2b', L2)] }); dg = await openGap();
  failPlan = { kind: 'ledgerFix', skip: 1 };
  r = await FIX(dg);
  const pre4 = failPlan.fired && fixes().length === 1;
  ok(pre4, '▲ 前提：第 2 行订正确实写失败，第 1 行已写（订正 ' + fixes().length + ' 条）');
  ok(pre4 && !r.ok && /没写全/.test(String(r.msg || '')) && J().ledgered === false && D().status === 'open' && audits() === 0, '【M14】没写全：回「订正没写全，请再点一次」、ledgered 不设、差异 open、不记审计（' + r.msg + '）');
  r = await FIX(dg, '再点一次');
  ok(pre4 && r.ok && fixes().length === 2 && eqLine(L1.spec, L1) && eqLine(L2.spec, L2) && D().status === 'review', '【M15】再点：只补写第 2 行，第 1 行不重，逐行齐后进待复核（订正 ' + fixes().length + ' 条）');

  // ═══ 五、复核退回 → 冲回订正 → 重订正 ══════════════════════════════
  console.log('\n五、复核退回');
  seed({ ledger: LEDGER_DUP() }); dg = await openGap();
  await FIX(dg);
  const fk = (fixes()[0] || {}).fixKey;
  r = await call('o-k', { action: 'reviewDiff', id: dg, pass: false, note: '重复那条要再核' });
  ok(fixes().length === 1 && r.ok && fixRevs().length === 1 && fixRevs()[0]._id === fixes()[0]._id + '_rev' && net(L1.spec).p === 128 && J().ledgered === false && D().status === 'open',
    '【M16】退回：订正行被一笔 ledgerFixRev 冲回（_id = 原订正 + _rev），净额回到订正前、ledgered 回原值、差异 open');
  r = await FIX(dg, '重核后确实重复');
  const live = fixes().filter(x => !fixRevs().some(y => y._id === x._id + '_rev'));
  ok(fixRevs().length === 1 && r.ok && eqLine(L1.spec, L1) && live.length === 1 && live[0].fixKey === fk && /#1$/.test(live[0]._id) && D().status === 'review',
    '【M17】重订正：沿用同一 fixKey、_id 落 #1，净额 = 原单（不是冲两次）（' + JSON.stringify(fixes().map(x => x._id)) + '）');

  // ═══ 六、原单外多一行 ═════════════════════════════════════════════
  console.log('\n六、原单外多一行');
  const L9 = { spec: 'Φ25×12', pieces: 10, weight: 5 };
  seed({ ledger: [row('n1', L1), row('n2', L2), row('n9', L9)] }); dg = await openGap();
  v = await view(dg);
  ok(!!v && stOf(v.lineCheck, L9.spec) === '多' && !!planOf(v, L9.spec) && planOf(v, L9.spec).op === '冲减' && v.canFix === true, '【M18】原单没有的一行：逐行「多」、fixPlan 整行冲减');
  r = await FIX(dg);
  ok(r.ok && net(L9.spec).p === 0 && net(L9.spec).w === 0 && led().some(x => x._id === 'n9') && D().status === 'review', '【M19】订正后这一行净 0、原行 n9 还在、差异进待复核');
  // 原单外一行 + 原单两行整行缺：订正后差异不进复核，按钮换成「补账」（57）
  seed({ ledger: [row('n9', L9)] }); dg = await openGap();
  r = await FIX(dg);
  v = await view(dg);
  ok(r.ok && r.data && r.data.needRepair === 2 && net(L9.spec).p === 0 && D().status === 'open' && J().ledgered === false && !!v && v.canRepair === true,
    '【M20】订正完还有整行缺的：回「还缺 2 行」、差异仍 open、ledgered 不设，补账按钮出来（' + JSON.stringify(r.ok ? r.data : r.msg) + '）');

  // ═══ 七、冲销不配对 ═══════════════════════════════════════════════
  console.log('\n七、冲销不配对');
  // 7a 孤儿冲回：有冲回、它冲的那条补账不存在
  seed({ ledger: [row('n1', L1), row('n2', L2), row('repair_cs1_Lx#0_rev', L1, { kind: 'repairRev', repairKey: 'repair_cs1_Lx', direction: 'out' })] }); dg = await openGap();
  v = await view(dg);
  let pp = planOf(v, L1.spec);
  ok(!!v && stOf(v.lineCheck, L1.spec) === '冲销不配对' && !!pp && pp.op === '反冲' && pp.fixOf === 'repair_cs1_Lx#0_rev' && pp.pieces === 64 && v.canFix === true,
    '【P1】孤儿冲回：逐行「冲销不配对」、fixPlan 反冲那条冲回 64 件（' + JSON.stringify(v && v.fixPlan) + '）');
  r = await FIX(dg, '冲回找不到补账');
  ok(r.ok && eqLine(L1.spec, L1) && led().some(x => x._id === 'repair_cs1_Lx#0_rev') && fixes().length === 1 && fixes()[0].direction === 'in' && fixes()[0].fixOf === 'repair_cs1_Lx#0_rev' && D().status === 'review',
    '【P2】追加一笔反冲（入 64 件、fixOf 指向那条冲回），孤儿冲回原行还在，净额 = 原单');
  v = await view(dg, 'o-k');
  ok(r.ok && !!v && stOf(v.lineCheck, L1.spec) === '齐', '【P3】反冲之后那条冲回算已配对，逐行「齐」（不再标冲销不配对）');
  // 7b 冲回金额与原行不等
  seed({ ledger: [row('n1', L1), row('n2', L2), row('repair_cs1_Ly#0', L1, { kind: 'repair', repairKey: 'repair_cs1_Ly' }),
    row('repair_cs1_Ly#0_rev', { spec: L1.spec, pieces: 60, weight: 24.0 }, { kind: 'repairRev', repairKey: 'repair_cs1_Ly', direction: 'out' })] }); dg = await openGap();
  v = await view(dg); pp = planOf(v, L1.spec);
  ok(!!v && stOf(v.lineCheck, L1.spec) === '冲销不配对' && !!pp && pp.op === '补差' && pp.pieces === 4 && Math.abs(pp.weight - 1.6) < 0.0005 && pp.fixOf === 'repair_cs1_Ly#0_rev',
    '【P4】冲回比补账少：fixPlan 补差 4 件 1.600 吨（' + JSON.stringify(v && v.fixPlan) + '）');
  r = await FIX(dg, '冲回少冲了');
  ok(r.ok && eqLine(L1.spec, L1) && fixes().length === 1 && fixes()[0].direction === 'out' && D().status === 'review', '【P5】补差后这一对一正一负抵平，净额 = 原单');
  // 7c 同一条补账被冲两次
  seed({ ledger: [row('n1', L1), row('n2', L2), row('repair_cs1_Lz#0', L1, { kind: 'repair', repairKey: 'repair_cs1_Lz' }),
    row('repair_cs1_Lz#0_rev', L1, { kind: 'repairRev', repairKey: 'repair_cs1_Lz', direction: 'out' }),
    row('legacy_rev_dup', L1, { kind: 'repairRev', repairKey: 'repair_cs1_Lz', revOf: 'repair_cs1_Lz#0', direction: 'out' })] }); dg = await openGap();
  v = await view(dg); pp = planOf(v, L1.spec);
  ok(!!v && stOf(v.lineCheck, L1.spec) === '冲销不配对' && !!pp && pp.op === '反冲' && pp.fixOf === 'legacy_rev_dup', '【P6】冲回重复：fixPlan 只反冲多出来那条（非标准 _id 的 legacy_rev_dup）');
  r = await FIX(dg, '冲回记了两遍');
  ok(r.ok && eqLine(L1.spec, L1) && fixes().length === 1 && led().some(x => x._id === 'legacy_rev_dup') && D().status === 'review', '【P7】反冲后净额 = 原单，重复那条原行还在');

  // ═══ 八、需人判：只列、不自动写 ════════════════════════════════════
  console.log('\n八、需人判');
  const manual = async (tag, label, opt, why) => {
    seed(opt); const g = await openGap();
    const vv = await view(g), m = manualOf(vv, L1.spec), c0 = led().length;
    const x = await FIX(g, '想订正');
    // 为什么：系统算不准该往哪边订，自动写就是替人拍板；只列出来，按钮不给，硬调也拒
    ok(!!vv && !!m && why.test(String(m.why || '')) && vv.canFix !== true && !planOf(vv, L1.spec) && !x.ok && /人工核实/.test(String(x.msg || '')) && led().length === c0 && D().status === 'open',
      '【' + tag + '】' + label + '：fixPlan.manual 标出依据、不给 canFix；硬调回「这件要人工核实，不能订正」、一行不写（' + JSON.stringify(vv && vv.fixPlan) + ' / ' + x.msg + '）');
    return g;
  };
  await manual('H1', '件吨一多一少', { ledger: [row('n1', { spec: L1.spec, pieces: 70, weight: 25.0 }), row('n2', L2)] }, /件吨/);
  await manual('H2', '原单确认后改过（同单有「现场与申请不一致」差异）', { ledger: LEDGER_DUP(),
    diffs: [{ _id: 'cy_seed_mismatch', bizType: 'custstock', bizId: 'cs1', kind: '现场与申请不一致', spec: L1.spec, status: 'closed', code: 'CY-SEED', events: [], rev: 1 }] }, /改过/);
  await manual('H3', '冲减后客户账面成负（同规格已出库 100 件）', { ledger: LEDGER_DUP().concat([row('o1', { spec: L1.spec, pieces: 100, weight: 40 }, { jobId: 'cs2', code: 'KH-T-02', direction: 'out' })]),
    jobs: [{ _id: 'cs2', code: 'KH-T-02', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: 'completed', ledgered: true, truck: '晋测·A0002', rows: [{ spec: L1.spec, pieces: 100, weight: 40 }], actualRows: [{ spec: L1.spec, pieces: 100, weight: 40 }], logs: [], rev: 3, createTime: new Date('2026-09-21T10:00:00+08:00') }] }, /成负/);
  // 人判后的出路：照现有「维持」（写依据、另一人复核），台账净额不动（现状应绿）
  seed({ ledger: [row('n1', { spec: L1.spec, pieces: 70, weight: 25.0 }), row('n2', L2)] }); dg = await openGap();
  const nb = JSON.stringify(net(L1.spec));
  r = await call('o-a', { action: 'resolveDiff', id: dg, result: '维持', reason: '现场复磅以台账为准' });
  ok(r.ok && JSON.stringify(net(L1.spec)) === nb && D().status === 'review', '【H4】人判后走「维持」：进待复核、净额不动（护栏，现状应绿）');

  // ═══ 九、谁能按 ═══════════════════════════════════════════════════
  console.log('\n九、谁能按');
  seed({ ledger: LEDGER_DUP() }); dg = await openGap();
  const rej = {};
  for (const who of ['o-k', 'o-b', 'o-b2', 'o-g']) { rej[who] = await FIX(dg, '核实', who); }
  const c9 = led().length;
  const rEmpty = await FIX(dg, '');
  const rAdmin = await FIX(dg, '核实重复入账');
  // 为什么：拒绝要和「运维同一请求办得成」绑在一起看，不然动作不存在时也全是「拒」（空过）
  ['o-k', 'o-b', 'o-b2', 'o-g'].forEach(w => ok(!rej[w].ok && c9 === 3 && rAdmin.ok && fixes().length === 1, '【R1】' + w + ' 订正：拒、一行不写；运维同一请求办得成（' + rej[w].msg + ' / 运维 ' + (rAdmin.ok ? 'ok' : rAdmin.msg) + '）'));
  ok(!rEmpty.ok && /依据/.test(String(rEmpty.msg || '')) && rAdmin.ok, '【R2】不写依据：拒（「写一句依据」）；写了办得成');
  seed({ ledger: LEDGER_DUP() }); dg = await openGap();
  const vk = await view(dg, 'o-k'), vb = await view(dg, 'o-b'), va = await view(dg, 'o-a');
  ok(!!va && va.canFix === true && !!vk && stOf(vk.lineCheck, L1.spec) === '多' && vk.canFix !== true && !vk.fixPlan && !!vb && stOf(vb.lineCheck, L1.spec) === '多' && vb.canFix !== true && !vb.fixPlan,
    '【R3】库管、公司领导看得到逐行表（「多」），不带 canFix / fixPlan；运维带');
  const xg = await call('o-g', { action: 'qDiffCase', id: dg });
  ok(!xg.ok && !!va && va.canFix === true, '【R4】客户打不开这件差异（内部类）；运维打得开且带 canFix');

  // ═══ 十、读失败关闭 ═══════════════════════════════════════════════
  console.log('\n十、读失败关闭');
  const readFail = async (tag, label, colName) => {
    seed({ ledger: LEDGER_DUP() }); const g = await openGap();
    const c0 = led().length, st0 = D().status, l0 = J().ledgered;
    S.__throwOn = { [colName]: 'database request timeout (d328 inject)' };
    const x = await FIX(g);
    S.__throwOn = null;
    ok((injHit[colName] || 0) > 0, '▲ 前提（' + label + '）：读 ' + colName + ' 的故障确实打进去了（' + (injHit[colName] || 0) + ' 次）');
    ok((injHit[colName] || 0) > 0 && !x.ok && x.msg === BUSY && led().length === c0 && D().status === st0 && J().ledgered === l0 && audits() === 0,
      '【' + tag + '】' + label + '：拒、回「' + BUSY + '」、一行不写、差异 / ledgered 不动（' + x.msg + '）');
  };
  await readFail('E1', '订正时读台账出错', 'customer_stock_ledger');
  await readFail('E2', '订正时读原单出错', 'customer_stock_jobs');
  await readFail('E3', '订正时读差异事项出错', 'diff_cases');
  seed({ ledger: LEDGER_DUP() }); dg = await openGap();
  S.__throwOn = { customer_stock_ledger: 'timeout' };
  const ve = await view(dg, 'o-a');
  S.__throwOn = null;
  ok(!!ve && ve.lineErr === true && !ve.fixPlan && ve.canFix !== true, '【E4】打开差异时读台账出错：带 lineErr，不下发 fixPlan、canFix（' + JSON.stringify(ve && { lineErr: ve.lineErr, canFix: ve.canFix }) + '）');

  // ═══ 十一、客户看到什么 ═══════════════════════════════════════════
  console.log('\n十一、客户看到什么');
  seed({ ledger: LEDGER_DUP() }); dg = await openGap();
  r = await FIX(dg);
  const cl = await call('o-g', { action: 'custStockLedger', spec: L1.spec });
  const fr = cl.ok ? cl.data.filter(x => x.dir === '订正') : [];
  ok(r.ok && cl.ok && fr.length === 1 && fr[0].pieces === -64 && Math.abs(fr[0].weight + 25.6) < 0.0005 && fr[0].code === 'KH-T-01' && !/核实|人a|运维|fixKey|reason/.test(JSON.stringify(fr)),
    '【C1】客户台账流水：多一行「订正」−64 件 −25.600 吨、同单号，不带原因、人名、键（' + JSON.stringify(fr) + '）');

  // ═══ 十二、已入账的脏账：运维「核对台账」开差异 ═════════════════════
  console.log('\n十二、已入账的脏账');
  seed({ ledger: LEDGER_DUP(), job: { ledgered: true } });
  const rk = await call('o-k', { action: 'checkCustLedger', id: 'cs1' });
  const kNone = !S.diff_cases.length;
  const rc = await call('o-a', { action: 'checkCustLedger', id: 'cs1' });
  ok(rc.ok && D().status === 'open' && D().kind === '状态与台账不一致' && !rk.ok && kNone, '【K1】ledgered 已是 true 的脏单：运维「核对台账」开一件「状态与台账不一致」；库管点拒（' + (rc.ok ? 'ok' : rc.msg) + ' / ' + rk.msg + '）');
  const rc2 = await call('o-a', { action: 'checkCustLedger', id: 'cs1' });
  ok(rc.ok && rc2.ok && S.diff_cases.length === 1, '【K2】再点「核对台账」：回同一件，不多开');
  seed({ ledger: [row('n1', L1), row('n2', L2)], job: { ledgered: true } });
  const rc3 = await call('o-a', { action: 'checkCustLedger', id: 'cs1' });
  ok(rc3.ok && rc3.data && rc3.data.same === true && !S.diff_cases.length, '【K3】台账和原单一致：不开差异（回 same）');

  console.log('\n' + (bad ? '❌ d328 ' + pass + ' 过 / ' + bad + ' 红' : '✅ d328 全部通过（' + pass + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('💥 d328 跑崩：', e); process.exit(2); });
