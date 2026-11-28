// d413 · 2026-09-27 代码：T1（Codex 第十轮 §二.2，落实单 T1）——57b 隔离补齐：
// 「状态与台账不一致」没关（含等复核）行齐了也挡、一单多件要全关；差异指着的单找不到按整家；台账行指着的单不在 / 没完成且净额不为 0 按规格挡（规格空按整家）；
// 个人客户（无公司键）的差异也算；差异读到上限按读不全回系统忙；复核通过要 holdOf 为空（旧批次差异没冲回不许关）；导出侧（通知单、每日表）同口径
// 2026-10-04 C21：删差异复核——处置即结案；reviewDiff 已删（回未知操作）；库里旧的 review 按已结案对待（holdOf / diffOpen 只认 open）；「维持」核齐即 closed
const H = require('./h83_common');
const { S, A, RID, seed, call, exp, say, U } = H;
const snap = () => JSON.stringify(['customer_stock_jobs', 'cust_stock_applies', 'customer_stock_ledger', 'diff_cases', 'counters', 'oplogs', 'exports', 'switches'].map(c => S[c] || []));
const ok = H.mkOk();
const { load } = require('./load');
const core = load('cloudfunctions/dailyExportMail/exportCore.js');
const XLSX = require('xlsx');
const S20 = 'Φ20×12000', S22 = 'Φ22×12000', S25 = 'Φ25×12000';
const R = (spec, p) => ({ spec: spec, pieces: p, weight: p * 2 });
const LD = (id, spec, p, x) => Object.assign({ _id: id, companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: spec, pieces: p, weight: p * 2 }, x || {});
const JIN = { _id: 'jin', code: 'KH-RK-20260927-001', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true, truck: '晋测A0009',
  rows: [R(S20, 10), R(S22, 10)], actualRows: [R(S20, 10), R(S22, 10)], wenxiBills: [{ ver: 1 }], logs: [], rev: 5 };
// 干净：原单和台账逐行齐；另有一笔无单的 Φ25 期初 10 件
const CLEAN = () => [LD('a20', S20, 10, { jobId: 'jin' }), LD('a22', S22, 10, { jobId: 'jin' }), LD('o25', S25, 10)];
const GAP = (id, st, x) => Object.assign({ _id: id, code: 'CY-' + id, kind: '状态与台账不一致', bizType: 'custstock', bizId: 'jin', companyKey: A, customerOpenid: 'o-g', status: st, events: [] }, x || {});
function base(led, diffs) {
  seed('open');
  S.customer_stock_jobs = [JSON.parse(JSON.stringify(JIN))];
  S.customer_stock_ledger = led || CLEAN();
  S.diff_cases = diffs || [];
}
let n = 0;
const sub = (rows, who) => call(who || 'o-g', { action: 'submitCustStock', reqId: RID('d413-' + (n++)), direction: 'out', truck: '晋测C0001', driver: '司机', driverPhone: '13800000002', rows: rows });
const HOLD = sp => sp + ' 的存货在核对，暂不能出库', ALL = '本公司存货在核对，暂不能出库', KEEP = '本车有规格在核对，先不导出', DOWN = '暂时办不了，请稍后再试';
(async () => {
  console.log('\n【d413】T1 57b 隔离补齐');

  // ── 一、差异没关：行齐了也挡；等复核也挡；一单两件只关一件还挡
  base(CLEAN(), [GAP('g1', 'open')]); let s0 = snap();
  let r = await sub([R(S20, 1)]);
  ok(!r.ok && r.msg === HOLD(S20) && snap() === s0, '★ T1-1 「状态与台账不一致」没关、逐行已齐：Φ20 出库拒、零副作用（' + say(r) + '）');
  r = await sub([R(S25, 1)]);
  ok(r.ok, 'T1-1b 这张单没涉及的 Φ25 照办（' + say(r) + '）');
  // 2026-10-04 C21：库里旧的 review（C21 前补的、等复核）按已结案对待，不再挡
  base(CLEAN(), [GAP('g1', 'review')]);
  r = await sub([R(S22, 1)]);
  ok(r.ok, '★ T1-2 库里旧的 review 差异（C21 起按已结案）、逐行已齐：不再挡，放行（' + say(r) + '）');
  base(CLEAN(), [GAP('g1', 'closed'), GAP('g2', 'open')]);
  r = await sub([R(S20, 1)]);
  ok(!r.ok && r.msg === HOLD(S20), '★ T1-3 同一单两件差异只关一件：还挡（' + say(r) + '）');
  base(CLEAN(), [GAP('g1', 'closed'), GAP('g2', 'closed')]);
  r = await sub([R(S20, 1)]);
  ok(r.ok, 'T1-3b 两件都关了：放行（' + say(r) + '）');

  // ── 二、归属不明 / 记录缺失：扩大
  base(CLEAN(), [GAP('g1', 'open', { bizId: 'nojob' })]); s0 = snap();
  r = await sub([R(S25, 1)]);
  ok(!r.ok && r.msg === ALL && snap() === s0, '★ T1-4 差异指着的单查不到：整家按未核清（' + say(r) + '）');
  base(CLEAN().concat([LD('x25', S25, 5, { jobId: 'gone' })])); s0 = snap();
  r = await sub([R(S25, 1)]);
  const r4b = await sub([R(S22, 1)]);
  ok(!r.ok && r.msg === HOLD(S25) && r4b.ok, '★ T1-5 台账行指着的单不在、净额不为 0：挡 Φ25、Φ22 照办（' + say(r) + ' / ' + say(r4b) + '）');
  base(CLEAN().concat([LD('x25', S25, 5, { jobId: 'gone' }), LD('x25r', S25, 5, { jobId: 'gone', direction: 'out' })]));
  r = await sub([R(S25, 1)]);
  ok(r.ok, 'T1-5b 缺单的行净额 0（进出抵平）：不挡（' + say(r) + '）');
  base(CLEAN().concat([LD('xe', '', 5, { jobId: 'gone' })]));
  r = await sub([R(S22, 1)]);
  ok(!r.ok && r.msg === ALL, '★ T1-6 缺单的行规格也空：整家按未核清（' + say(r) + '）');
  base(CLEAN().concat([LD('xk', S25, 5, { jobId: 'jk' })]));
  S.customer_stock_jobs.push(Object.assign(JSON.parse(JSON.stringify(JIN)), { _id: 'jk', code: 'KH-RK-20260927-002', status: 'keeper_confirm', ledgered: false, rows: [R(S25, 5)], actualRows: [] }));
  r = await sub([R(S25, 1)]);
  ok(!r.ok && r.msg === HOLD(S25), '★ T1-7 台账行指着的单还没完成、净额不为 0：挡 Φ25（' + say(r) + '）');
  const CUST = require('../cloudfunctions/api/custstock.js');
  const JK = Object.assign(JSON.parse(JSON.stringify(JIN)), { _id: 'jk', status: 'keeper_confirm', rows: [R(S25, 5)], actualRows: [] });
  const hk = CUST.holdOf([JK], [LD('xk', S25, 5, { jobId: 'jk' })], []);
  ok(!!(hk.specs || {})[S25], '★ T1-7b holdOf 拿到的就是这张没完成的单（补账 / 复核那样单张传进来）：台账已动净额不为 0 照样挡（' + JSON.stringify(hk.specs) + '）');
  base(CLEAN().concat([LD('xb', S25, 5, { jobId: 'jb', companyKey: H.B, customerOpenid: 'o-h' })]));
  S.customer_stock_ledger = S.customer_stock_ledger.map(x => x._id === 'xb' ? Object.assign(x, { companyKey: A, customerOpenid: 'o-g' }) : x);
  S.customer_stock_jobs.push(Object.assign(JSON.parse(JSON.stringify(JIN)), { _id: 'jb', code: 'KH-RK-20260927-003', customerOpenid: 'o-h', companyKey: H.B, company: H.B, rows: [R(S25, 5)], actualRows: [R(S25, 5)] }));
  r = await sub([R(S25, 1)]);
  ok(!r.ok && r.msg === HOLD(S25), '★ T1-8 本家台账行指着别家的单（键冲突）：不认那张单、挡 Φ25（' + say(r) + '）');

  // ── 三、个人客户（没有公司键）的差异也算
  base(CLEAN());
  S.users.push(U('p', 'guest'));
  const PJ = Object.assign(JSON.parse(JSON.stringify(JIN)), { _id: 'jp', code: 'KH-RK-20260927-009', customerOpenid: 'o-p', companyKey: '', company: '' });
  S.customer_stock_jobs.push(PJ);
  S.customer_stock_ledger.push(LD('p20', S20, 10, { jobId: 'jp', companyKey: '', customerOpenid: 'o-p' }), LD('p22', S22, 10, { jobId: 'jp', companyKey: '', customerOpenid: 'o-p' }));
  r = await sub([R(S20, 1)], 'o-p');
  const okP = r.ok;
  base(CLEAN(), [GAP('gp', 'open', { bizId: 'jp', companyKey: '', customerOpenid: 'o-p' })]);
  S.users.push(U('p', 'guest'));
  S.customer_stock_jobs.push(JSON.parse(JSON.stringify(PJ)));
  S.customer_stock_ledger.push(LD('p20', S20, 10, { jobId: 'jp', companyKey: '', customerOpenid: 'o-p' }), LD('p22', S22, 10, { jobId: 'jp', companyKey: '', customerOpenid: 'o-p' }));
  r = await sub([R(S20, 1)], 'o-p');
  const lp = await call('o-p', { action: 'custStockList' });
  const bp = ((lp.data && lp.data.balance) || {})[S20] || {};
  ok(okP && !r.ok && r.msg === HOLD(S20) && bp.held === true, '★ T1-9 个人客户的「状态与台账不一致」：出库拒、客户页 held（无差异时 ' + okP + '，' + say(r) + '，' + JSON.stringify(bp) + '）');
  const rg = await sub([R(S20, 1)]);
  ok(rg.ok, 'T1-9b 公司客户不受个人客户那件差异影响（' + say(rg) + '）');

  // ── 四、差异读到上限：按读不全
  base(CLEAN(), Array.from({ length: 500 }, (_, i) => ({ _id: 'cap' + i, kind: '其他', bizType: 'custstock', bizId: 'x' + i, companyKey: A, customerOpenid: 'o-g', status: 'open', events: [] })));
  s0 = snap();
  r = await sub([R(S25, 1)]);
  ok(!r.ok && r.msg === DOWN && snap() === s0, '★ T1-10 未关差异读到 500 条上限：回系统忙、零副作用（' + say(r) + '）');

  // ── 五、复核通过：逐行齐但旧批次差异没冲回——不许关
  const RV = () => GAP('dr', 'review', { resolvedByOpenid: 'o-a', result: '调整' });
  base([LD('a20', S20, 10, { jobId: 'jin' }), LD('a22', S22, 10, { jobId: 'jin' }), LD('dcj', S20 + ' KH-RK-20260927-001', 1, { jobId: 'jin', kind: 'diffCase', direction: 'out' })], [RV()]);
  s0 = snap();
  // 2026-10-04 C21：reviewDiff 已删——调用被拒（未知操作）、库不动；这道「逐行核齐」的关挪到处置「维持」（T1-11c）和补账（d322 S8）
  r = await call('o-k', { action: 'reviewDiff', id: 'dr', pass: true, note: '核过' });
  ok(!r.ok && /未知操作/.test(r.msg) && snap() === s0, '★ T1-11 复核通过已删：reviewDiff 被拒（未知操作）、零副作用（' + say(r) + '）');
  S.customer_stock_ledger.push(LD('dcj_rev', S20 + ' KH-RK-20260927-001', 1, { jobId: 'jin', kind: 'diffCaseRev' }));
  s0 = snap();
  r = await call('o-k', { action: 'reviewDiff', id: 'dr', pass: true, note: '核过' });
  ok(!r.ok && /未知操作/.test(r.msg) && snap() === s0 && S.diff_cases[0].status === 'review', 'T1-11b 冲回以后再调 reviewDiff 仍被拒、库不动（旧 review 记录留着，按已结案读）（' + say(r) + '）');

  base([LD('a20', S20, 10, { jobId: 'jin' }), LD('a22', S22, 10, { jobId: 'jin' }), LD('dcj', S20 + ' KH-RK-20260927-001', 1, { jobId: 'jin', kind: 'diffCase', direction: 'out' })], [GAP('do', 'open')]);
  s0 = snap();
  r = await call('o-k', { action: 'resolveDiff', id: 'do', result: '维持', reason: '核过' });
  ok(!r.ok && r.msg === '台账还没逐行核齐，不能维持' && snap() === s0, '★ T1-11c 处置「维持」：逐行齐但旧批次差异没冲回，拒（' + say(r) + '）');
  S.customer_stock_ledger.push(LD('dcj_rev', S20 + ' KH-RK-20260927-001', 1, { jobId: 'jin', kind: 'diffCaseRev' }));
  r = await call('o-k', { action: 'resolveDiff', id: 'do', result: '维持', reason: '核过' });
  // 2026-10-04 C21：处置即结案——「维持」过了核齐那一关直接 closed，写 closedAt / closedBy
  ok(r.ok && S.diff_cases[0].status === 'closed' && !!S.diff_cases[0].closedAt && S.diff_cases[0].closedBy === '人k', 'T1-11d 冲回以后「维持」直接结案 closed（' + say(r) + '，closedBy ' + S.diff_cases[0].closedBy + '）');

  // ── 六、导出侧同口径：通知单、每日表
  base(CLEAN(), [GAP('g1', 'open')]);
  S.customer_stock_jobs.push({ _id: 'cs02', code: 'KH-CK-20260927-002', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: 'keeper_export', truck: '晋测B0002', driver: '司机', driverPhone: '13800000001', rev: 3, rows: [R(S22, 1)], alloc: [], wenxiBills: [], logs: [] });
  s0 = snap();
  const k2 = await exp('o-k', { type: 'custstocknotice', jobId: 'cs02' });
  ok(!k2.ok && k2.msg === KEEP && snap() === s0, '★ T1-12 生成通知单：本车规格所在单有未关差异（行齐）不导出（' + say(k2) + '）');
  S.diff_cases[0].status = 'closed';
  S.customer_stock_ledger.push(LD('x25', S25, 5, { jobId: 'gone' }));
  S.customer_stock_jobs.find(j => j._id === 'cs02').rows = [R(S25, 1)];
  const k3 = await exp('o-k', { type: 'custstocknotice', jobId: 'cs02' });
  ok(!k3.ok && k3.msg === KEEP, '★ T1-13 生成通知单：台账行指着的单不在，挡 Φ25（' + say(k3) + '）');
  base(CLEAN(), [GAP('gp', 'open', { bizId: 'jp', companyKey: '', customerOpenid: 'o-p' })]);
  S.users.push(U('p', 'guest'));
  S.customer_stock_jobs.push(JSON.parse(JSON.stringify(PJ)), { _id: 'cs0p', code: 'KH-CK-20260927-008', customerOpenid: 'o-p', companyKey: '', company: '', direction: 'out', status: 'keeper_export', truck: '晋测B0008', driver: '司机', driverPhone: '13800000001', rev: 3, rows: [R(S20, 1)], alloc: [], wenxiBills: [], logs: [] });
  S.customer_stock_ledger.push(LD('p20', S20, 10, { jobId: 'jp', companyKey: '', customerOpenid: 'o-p' }), LD('p22', S22, 10, { jobId: 'jp', companyKey: '', customerOpenid: 'o-p' }));
  s0 = snap();
  const k4 = await exp('o-k', { type: 'custstocknotice', jobId: 'cs0p' });
  ok(!k4.ok && k4.msg === KEEP && snap() === s0, '★ T1-13b 生成通知单：个人客户（无公司键）的未关差异也挡（' + say(k4) + '）');
  base(CLEAN(), Array.from({ length: 500 }, (_, i) => ({ _id: 'cap' + i, kind: '其他', bizType: 'custstock', bizId: 'x' + i, companyKey: A, customerOpenid: 'o-g', status: 'open', events: [] })));
  S.customer_stock_jobs.push({ _id: 'cs0c', code: 'KH-CK-20260927-009', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: 'keeper_export', truck: '晋测B0009', driver: '司机', driverPhone: '13800000001', rev: 3, rows: [R(S25, 1)], alloc: [], wenxiBills: [], logs: [] });
  s0 = snap();
  const k5 = await exp('o-k', { type: 'custstocknotice', jobId: 'cs0c' });
  ok(!k5.ok && k5.msg === DOWN && snap() === s0, '★ T1-13c 生成通知单：未关差异读到 500 条上限，回系统忙（' + say(k5) + '）');
  const cellsOf = async () => { const bk = await core.buildCustStockBook('2026-09-27 18:00'); const wb = XLSX.read(bk.buf, { type: 'buffer' }); return [].concat.apply([], wb.SheetNames.map(nm => XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1 }))); };
  base(CLEAN(), [GAP('g1', 'open')]);
  let cells = await cellsOf();
  let l22 = cells.find(x => x.indexOf(S22) >= 0) || [], l25 = cells.find(x => x.indexOf(S25) >= 0) || [];
  ok(l22.indexOf('核对中') >= 0 && l25.indexOf('核对中') < 0, '★ T1-14 每日表：未关差异那张单的 Φ22 写「核对中」、Φ25 照出数（' + JSON.stringify([l22, l25]) + '）');
  base(CLEAN().concat([LD('xk', S25, 5, { jobId: 'jk' })]));
  S.customer_stock_jobs.push(Object.assign(JSON.parse(JSON.stringify(JIN)), { _id: 'jk', code: 'KH-RK-20260927-002', status: 'keeper_confirm', ledgered: false, rows: [R(S25, 5)], actualRows: [] }));
  cells = await cellsOf();
  l25 = cells.find(x => x.indexOf(S25) >= 0) || [];
  ok(l25.indexOf('核对中') >= 0, '★ T1-15 每日表：台账行指着没完成的单，Φ25 写「核对中」（' + JSON.stringify(l25) + '）');
  base(CLEAN(), [GAP('gp', 'open', { bizId: 'jp', companyKey: '', customerOpenid: 'o-p' })]);
  S.users.push(U('p', 'guest'));
  S.customer_stock_jobs.push(JSON.parse(JSON.stringify(PJ)));
  S.customer_stock_ledger.push(LD('p20', S20, 10, { jobId: 'jp', companyKey: '', customerOpenid: 'o-p' }));
  cells = await cellsOf();
  const rowsP = cells.filter(x => x.indexOf(S20) >= 0);
  ok(rowsP.length >= 2 && rowsP.filter(x => x.indexOf('核对中') >= 0).length === 1, '★ T1-16 每日表：个人客户的差异只让个人客户那行写「核对中」（' + JSON.stringify(rowsP) + '）');

  ok.end('d413');
})().catch(e => { console.error(e); process.exit(1); });
