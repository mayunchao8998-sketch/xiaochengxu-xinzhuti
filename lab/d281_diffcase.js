// d281 · 2026-09-24 云会话代码：第 3-4 批 4-4 / 4-5（F8 / F9 差异事项 diffCase，演练断言-第3-4批 4.2）
// 开一件（稳定 ID、三方数、open）→ 冻结可用（账面不动）→ 接手落人 → 超时只记「已知会领导」不关 → 处置四选一都写新流水、原单不改、处置即结案 closed、解冻
// （2026-10-04 C21：删差异复核，reviewDiff 整个删了、调用回未知操作；原「进待复核 / 处置人不能复核 / 另一人复核通过」的断言改口径保留）；越权；客户只见岗位名；4-5 接入：现场与申请不一致、超账面出库各开一件
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙建材有限公司', SP = 'Φ12×9000';
const PW = 2.597, W = n => Number((n * PW).toFixed(3));   // Φ12×9000 一件约 2.597 吨（按件核重的闸要对得上）
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('k', 'keeper', { name: '李建军' }), U('k2', 'keeper', { name: '王库管' }),
    U('w', 'wenxi'), U('s', 'sales'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-CK-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: 'completed', ledgered: true, truck: '晋测·A0001',
    rows: [{ spec: SP, pieces: 36, weight: W(36) }], actualRows: [{ spec: SP, pieces: 36, weight: W(36) }],
    wenxiBills: [{ ver: 1, current: true, rows: [{ spec: SP, pieces: 36, weight: W(36) }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], by: '闻喜库', at: new Date() }], logs: [], rev: 5 }];
  S.customer_stock_ledger = [{ customerOpenid: 'o-g', companyKey: A, direction: 'in', spec: SP, pieces: 60, weight: W(60) }, { customerOpenid: 'o-g', companyKey: A, direction: 'out', spec: SP, pieces: 36, weight: W(36), jobId: 'cs1' }];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases', 'recon_exceptions'].forEach(c => { S[c] = []; });
}
const D = () => S.diff_cases[0] || {};
const J = () => S.customer_stock_jobs[0];
const avail = async () => { as('o-g'); const r = await api.main({ action: 'custStockList' }); const b = (r.data && r.data.balance) || {}; return b[SP] ? Number(b[SP].pieces) : NaN; };
const book = () => S.customer_stock_ledger.filter(x => x.spec === SP).reduce((s, x) => s + (x.direction === 'out' ? -1 : (x.direction === 'in' ? 1 : 0)) * Number(x.pieces || 0), 0);
const REP = { action: 'reportDiff', id: 'cs1', spec: SP, kind: '少', pieces: 2 };

(async () => {
  console.log('\n【d281】差异事项 diffCase（第 3-4 批 4-4 / 4-5）');

  console.log('\n一 · 开一件、稳定 ID、冻结');
  seed();
  const av0 = await avail(), bk0 = book(), job0 = JSON.stringify(J());
  as('o-g'); let r = await api.main(REP);
  const d1 = D();
  ok(r.ok && S.diff_cases.length === 1 && /^cy_/.test(d1._id) && d1.status === 'open' && /^CY-/.test(d1.code), '客户报「少 2 件」：开一件，稳定 _id、编号 CY-、状态 open（' + (r.msg || d1.code) + '）');
  ok(d1.sources && d1.sources.wenxi === 36 && d1.sources.keeper === 36 && d1.sources.customer === 34, '三方数并排：闻喜库 36 / 库管 36 / 客户 34');
  as('o-g'); r = await api.main(REP);
  ok(r.ok && r.data.again && S.diff_cases.length === 1 && r.data.id === d1._id, '再报一次一样的：回同一件（不多开）');
  const av1 = await avail();
  ok(av1 === av0 - 2 && book() === bk0 && JSON.stringify(J()) === job0, '冻结：可用少 2 件（' + av0 + '→' + av1 + '），账面不变（' + bk0 + '），原单一个字没改');
  as('o-g'); r = await api.main({ action: 'submitCustStock', direction: 'out', truck: '晋测·B0002', driver: '老王', driverPhone: '13800000000', rows: [{ spec: SP, pieces: 23, weight: W(23) }] });
  ok(!r.ok && /可用存货不足/.test(r.msg || ''), '冻结的 2 件提不走：按可用 22 件，申请 23 件被拒（' + r.msg + '）');

  console.log('\n二 · 接手、已知会领导');
  as('o-k'); r = await api.main({ action: 'qDiffCase', id: d1._id });
  ok(r.ok && D().handlerOpenid === 'o-k' && D().handler === '李建军' && (D().events || []).some(x => x.t === '接手'), '库管第一次打开：接手落人（李建军）');
  as('o-k2'); r = await api.main({ action: 'qDiffCase', id: d1._id });
  ok(r.ok && D().handlerOpenid === 'o-k', '另一个库管再打开：处理人不变');
  const far = Date.now() + 10 * 86400000;
  D().atMs = Date.now() - 10 * 86400000;
  as(''); r = await api.main({ Type: 'Timer', now: far, nowMs: far });
  ok(r.ok && D().status === 'open' && (D().events || []).some(x => x.t === '已知会领导'), '超时：记「已知会领导」，状态仍 open（不算解决）（' + JSON.stringify(r.data && r.data.diffTold) + '）');

  console.log('\n三 · 处置即结案（2026-10-04 C21 删复核）');
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: d1._id, result: '补发', reason: '' });
  ok(!r.ok && D().status === 'open', '处置不写原因：拒（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: d1._id, result: '赔钱', reason: '少装两件' });
  ok(!r.ok, '处置不在四种里：拒（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: d1._id, result: '补发', reason: '少装两件补发' });
  const flow = S.customer_stock_ledger.find(x => x.kind === 'diffCase');
  // 2026-10-04 C21：处置即结案——原「状态待复核」改成 closed，写 closedAt / closedBy
  ok(r.ok && D().status === 'closed' && !!D().closedAt && D().closedByOpenid === 'o-k' && flow && flow.result === '补发' && flow.diffId === d1._id && JSON.stringify(J()) === job0, '处置「补发」：写一条新流水（kind diffCase），原单不改，处置即结案（closed、closedAt / closedBy）');
  // 2026-10-04 C21：原「待复核期间仍冻结」改成处置后已解冻
  ok(book() === bk0 && (await avail()) === av0, '　补发不动账面（实物在原单已扣过），处置即结案、已解冻（可用回到 ' + av0 + '）');
  // 2026-10-04 C21：reviewDiff 已删——处置人调复核回未知操作，状态不变（原「处置人自己复核：拒」）
  as('o-k'); r = await api.main({ action: 'reviewDiff', id: d1._id, pass: true });
  ok(!r.ok && /未知操作/.test(r.msg || '') && D().status === 'closed', '★ 处置人调 reviewDiff：未知操作，状态不变（' + r.msg + '）');
  // 2026-10-04 C21：退回重办随复核一起删——调用回未知操作，处置结果不清（原「退回重办不写一句：拒」）
  as('o-k2'); r = await api.main({ action: 'reviewDiff', id: d1._id, pass: false, note: '' });
  ok(!r.ok && /未知操作/.test(r.msg || '') && D().status === 'closed' && D().result === '补发', '退回重办（已删）：未知操作，仍 closed、处置结果不清');
  // 2026-10-04 C21：另一个库管调复核通过也回未知操作；结案、解冻已在处置那一步（原「另一个库管复核通过：closed，解冻」）
  as('o-k2'); r = await api.main({ action: 'reviewDiff', id: d1._id, pass: true });
  ok(!r.ok && /未知操作/.test(r.msg || '') && D().status === 'closed' && (await avail()) === av0, '另一个库管调 reviewDiff：未知操作；仍 closed、可用 ' + av0);
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: d1._id, result: '维持', reason: '再处置一次' });
  ok(!r.ok, '关了的不能再处置');

  console.log('\n四 · 四种结果都写新流水');
  for (const [res, x, want] of [['维持', {}, 0], ['退库', { pieces: 2 }, 2], ['调整', { pieces: -3 }, -3], ['补发', {}, 0]]) {
    seed(); as('o-g'); await api.main(REP);
    const bk = book();
    as('o-k'); r = await api.main(Object.assign({ action: 'resolveDiff', id: D()._id, result: res, reason: '演练' + res }, x));
    const f = S.customer_stock_ledger.filter(y => y.kind === 'diffCase');   // 2026-10-04 C21：四种处置都即结案（原断言 status review 改 closed）
    ok(r.ok && f.length === 1 && f[0].result === res && book() - bk === want && D().status === 'closed', res + '：一条新流水，账面变动 ' + (book() - bk) + '（应 ' + want + '）');
  }
  seed(); as('o-g'); await api.main(REP);
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: D()._id, result: '调整', reason: '盘点' });
  ok(!r.ok && D().status === 'open', '调整不写几件：拒');
  // 2026-10-04 C21：处置即结案，「领导不能处置」挪到库管处置之前测（原来靠退回重办回 open 再测）
  as('o-bt'); await api.main({ action: 'resolveDiff', id: D()._id, result: '维持', reason: 'x' });
  ok(D().status === 'open' && !D().result, '领导不能处置（处置是库管的事）');
  as('o-k'); await api.main({ action: 'resolveDiff', id: D()._id, result: '维持', reason: '核实无误' });
  // 2026-10-04 C21：退回重办已删——调用回未知操作，仍 closed、处置不清空（原「复核退回重办：回 open，处置清空」）
  as('o-k2'); r = await api.main({ action: 'reviewDiff', id: D()._id, pass: false, note: '照片看着少' });
  ok(!r.ok && /未知操作/.test(r.msg || '') && D().status === 'closed' && D().result === '维持', '退回重办（已删）：未知操作，仍 closed、处置不清空');
  // 2026-10-04 C21：公司领导也没有复核这一步了——调用回未知操作，状态不变（原「公司领导能复核」）
  as('o-bt'); r = await api.main({ action: 'reviewDiff', id: D()._id, pass: true });
  ok(!r.ok && /未知操作/.test(r.msg || '') && D().status === 'closed', '公司领导调 reviewDiff：未知操作（处置即结案，不再复核）');

  // 2026-09-24 返修 15（审核 5d-15 方案 b）/ 24 / 26
  console.log('\n四之二 · 退回重办余额只动一次、同时处置只成一个（返修 15）；退库件数必填（24）；没入账不许调整（26）');
  seed(); as('o-g'); await api.main(REP);
  let bk = book();
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: D()._id, result: '退库', reason: '退回库里两件', pieces: 2 });
  ok(r.ok && book() - bk === 2 && S.customer_stock_ledger.some(x => x._id === 'dfx_' + D()._id + '_1'), '15-1 处置退库 2：写固定编号的流水（差异号 + 第 1 次），账面 +2');
  // 2026-10-04 C21：退回重办已删——调用回未知操作，不写冲回，账面仍 +2、仍 closed（原「复核退回重办：写一笔冲回（_rev），账面回到处置前」）
  as('o-k2'); r = await api.main({ action: 'reviewDiff', id: D()._id, pass: false, note: '件数不对再核' });
  ok(!r.ok && /未知操作/.test(r.msg || '') && D().status === 'closed' && book() - bk === 2 && !S.customer_stock_ledger.some(x => x.kind === 'diffCaseRev' || /_rev$/.test(String(x._id || ''))), '15-2 退回重办（已删）：未知操作，不写冲回，账面仍 +2、仍 closed');
  // 2026-10-04 C21：原「退库 → 退回 → 再处置」改成处置一次即结案，再处置拒，余额只动一次、没有第 2 笔
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: D()._id, result: '退库', reason: '重核后退回两件', pieces: 2 });
  ok(!r.ok && r.msg === '这件已关闭' && book() - bk === 2 && S.customer_stock_ledger.filter(x => x.kind === 'diffCase').length === 1 && !S.customer_stock_ledger.some(x => x._id === 'dfx_' + D()._id + '_2'), '★ 15-3 退库一次即结案、再处置拒（' + r.msg + '）：余额只动一次（净 +2），没有第 2 笔');
  seed(); as('o-g'); await api.main(REP);
  bk = book();
  as('o-k');
  const [c1, c2] = await Promise.all([api.main({ action: 'resolveDiff', id: D()._id, result: '退库', reason: '甲处置两件', pieces: 2 }), api.main({ action: 'resolveDiff', id: D()._id, result: '退库', reason: '乙处置两件', pieces: 2 })]);
  ok([c1, c2].filter(x => x.ok).length === 1 && book() - bk === 2 && S.customer_stock_ledger.filter(x => x.kind === 'diffCase').length === 1, '★ 15-4 两人同时处置：只成一个，账面只 +2（成 ' + [c1, c2].filter(x => x.ok).length + '）');
  seed(); as('o-g'); await api.main(REP);
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: D()._id, result: '退库', reason: '退回库里' });
  ok(!r.ok && D().status === 'open' && !S.customer_stock_ledger.some(x => x.kind === 'diffCase'), '24-1 退库不写件数：拒（不再拿冻结数当默认）');
  seed(); as('o-g'); await api.main(REP);
  Object.assign(J(), { status: 'keeper_confirm', ledgered: false });
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: D()._id, result: '调整', reason: '盘点多出', pieces: 50 });
  ok(!r.ok && !S.customer_stock_ledger.some(x => x.kind === 'diffCase'), '26-2 单子还没入账：不许「调整」写台账（' + r.msg + '）');

  // 2026-09-24 返修 24 / 25（审核 5e）
  console.log('\n四之三 · 报差异件数上限（24）、客户只看得到四类（25）');
  seed();
  const av24 = await avail();
  as('o-g'); r = await api.main(Object.assign({}, REP, { pieces: 99999 }));
  ok(!r.ok && S.diff_cases.length === 0 && (await avail()) === av24, '24-2 客户报「少 99999 件」（超过确认的 36 件）：拒，可用不被冻');
  as('o-g'); r = await api.main(Object.assign({}, REP, { kind: '多', pieces: 37 }));
  ok(!r.ok && S.diff_cases.length === 0, '24-3 报「多」上限同样取确认件数（37 > 36 拒）');
  // 2026-09-25 返修 34（审核 5k）：盘螺行（确认件数 0）按吨报
  const CO = '盘螺Φ8';
  const coilJob = () => { seed(); Object.assign(J(), { actualRows: [{ spec: CO, pieces: 0, weight: 10 }] }); };
  coilJob(); as('o-g'); r = await api.main({ action: 'reportDiff', id: 'cs1', spec: CO, kind: '少', weight: 0.5 });
  ok(r.ok && S.diff_cases.length === 1 && D().frozen && D().frozen.weight === 0.5 && D().sources.unit === '吨' && D().sources.customer === 9.5, '34-1 盘螺行报「少 0.5 吨」：开一件，冻 0.5 吨，客户说 9.5 吨（' + (r.msg || 'ok') + '）');
  as('o-g'); const g34 = await api.main({ action: 'qDiffCase', id: D()._id });
  ok(g34.ok && g34.data.unit === '吨' && g34.data.customerSays === 9.5, '34-2 客户看这件：带单位「吨」');
  coilJob(); as('o-g'); r = await api.main({ action: 'reportDiff', id: 'cs1', spec: CO, kind: '多', weight: 10.5 });
  ok(!r.ok && S.diff_cases.length === 0 && /10 吨/.test(r.msg), '34-3 盘螺行上限按确认吨数（报多 10.5 > 10 拒：' + r.msg + '）');
  coilJob(); as('o-g'); r = await api.main({ action: 'reportDiff', id: 'cs1', spec: CO, kind: '少', pieces: 2 });
  ok(!r.ok && r.msg === '写差几吨' && S.diff_cases.length === 0, '34-4 盘螺行只写件数：回「写差几吨」');
  // 2026-09-25 返修 42（审核 5m）：盘螺差异处置按吨——台账吨数等于填的吨数、件数不变（原来记成「1 件 0 吨」）
  coilJob(); as('o-g'); await api.main({ action: 'reportDiff', id: 'cs1', spec: CO, kind: '少', weight: 0.5 });
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: D()._id, result: '调整', reason: '过磅少了', pieces: 1 });
  ok(!r.ok && r.msg === '写调整几吨' && !S.customer_stock_ledger.some(x => x.kind === 'diffCase'), '42-1 盘螺处置只写件数：回「写调整几吨」，台账不动');
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: D()._id, result: '调整', reason: '过磅少了', weight: -0.5 });
  const lf = S.customer_stock_ledger.filter(x => x.kind === 'diffCase');
  ok(r.ok && lf.length === 1 && lf[0].direction === 'out' && lf[0].weight === 0.5 && lf[0].pieces === 0 && D().resultWeight === -0.5, '★ 42-2 盘螺调整 -0.5 吨：台账一条出 0.5 吨、件数 0（' + JSON.stringify(lf.map(x => [x.direction, x.pieces, x.weight])) + '）');
  const PG42 = require('fs').readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8'), WX42 = require('fs').readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8');
  ok(/d\.dfCoil \? \{ weight: n \|\| undefined \} : \{ pieces: n \|\| undefined \}/.test(PG42) && /dfCoil \? '调整几吨' : '件数'/.test(WX42), '42-3 详情页处置框：盘螺问「调整几吨」、按吨交');
  const PG34 = require('fs').readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8'), WX34 = require('fs').readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8');
  // 2026-10-26 分诊（演练过时·A类）：问139 起页面规格行写作 coil: isCoil(x.spec) || !(件数>0)——盘螺一律按吨，件数 0 的规格同样按吨；断言改认新写法（两个条件都必须在），判定更严不放宽
  ok(/coil: isCoil\(x\.spec\) \|\| !\(Math\.round\(Number\(x\.pieces\) \|\| 0\) > 0\)/.test(PG34) && /d\.c8Coil \? \{ weight: n \} : \{ pieces: n \}/.test(PG34) && /c8Coil \? '差几吨' : '差几件'/.test(WX34), '34-5 页面：确认件数 0 的规格问「差几吨」、按吨交');
  seed();
  Object.assign(J(), { status: 'keeper_confirm', ledgered: false });
  as('o-k'); await api.main({ action: 'confirmCustStock', id: 'cs1', plateCheck: 'mismatch', plate: '晋测·Z9999' });
  const vd = S.diff_cases.find(x => x.kind === '车辆不匹配') || {};
  as('o-g'); r = await api.main({ action: 'qDiffCase', id: vd._id });
  as('o-g'); const rc = await api.main({ action: 'qDiffCase', id: vd.code });
  as('o-g'); const rn = await api.main({ action: 'qDiffCase', id: 'cy_nope000000000000000000' });
  ok(vd._id && !r.ok && r.msg === '无权限或不存在' && !rc.ok && rc.msg === rn.msg, '★ 25-1 客户按单号、按摘要查「车辆不匹配」：和不存在同一句');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(r.ok && !/车辆不匹配/.test(JSON.stringify(r.data || {})), '25-2 客户存货详情的差异卡里也不列内部类');
  // 2026-09-25 审核 5t 第 47 条：spec 空的差异（车辆不匹配、状态与台账不一致）不对应哪一行——不给退库 / 调整（原来被当盘螺要吨数，硬交吨数台账进空规格）
  as('o-k'); const vv = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  const vvd = ((vv.data && vv.data.job && vv.data.job.diffs) || []).find(d => d._id === vd._id) || {};
  ok(vvd.noAdj === true && vvd.coil === false, '47-3 详情下发：车辆不匹配 noAdj 真、coil 假（页面只出维持 / 补发）');
  const lg0 = S.customer_stock_ledger.length;
  as('o-k'); const x1 = await api.main({ action: 'resolveDiff', id: vd._id, result: '退库', reason: '核实', weight: 1, pieces: 1 });
  as('o-k'); const x2 = await api.main({ action: 'resolveDiff', id: vd._id, result: '调整', reason: '核实', weight: 1, pieces: 1 });
  ok(!x1.ok && /不能退库 \/ 调整/.test(x1.msg) && !x2.ok && x2.msg === x1.msg && S.customer_stock_ledger.length === lg0 && S.diff_cases.find(x => x._id === vd._id).status === 'open', '★ 47-4 spec 空：退库、调整都回「不能退库 / 调整」，台账不动（' + x1.msg + '）');
  as('o-k'); const x3 = await api.main({ action: 'resolveDiff', id: vd._id, result: '维持', reason: '核实是同一辆车' });
  ok(x3.ok, '47-5 spec 空：维持照常能交');
  // 2026-09-25 审核 5ac / 5ad 47b：spec 不空、单上却找不到那一行（旧版通知单提交、补拍件数不同等）也不给退库 / 调整；退库同调整要已入账
  seed();
  J().rows.push({ spec: 'Φ14×12', pieces: 10, weight: 5 });
  S.diff_cases = [{ _id: 'dx', bizType: 'custstock', bizId: 'cs1', code: 'CY-X', kind: '现场与申请不一致', spec: 'Φ14×12', status: 'open', companyKey: A, customerOpenid: 'o-g', events: [], sources: {} }];
  as('o-k'); const vx = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  const vxd = ((vx.data && vx.data.job && vx.data.job.diffs) || []).find(d => d._id === 'dx') || {};
  const lgx = S.customer_stock_ledger.length;
  as('o-k'); const x4 = await api.main({ action: 'resolveDiff', id: 'dx', result: '调整', reason: '核实', pieces: -2 });
  as('o-k'); const x5 = await api.main({ action: 'resolveDiff', id: 'dx', result: '退库', reason: '核实', pieces: 2 });
  ok(vxd.noAdj === true && !x4.ok && !x5.ok && /不能退库 \/ 调整/.test(x4.msg) && S.customer_stock_ledger.length === lgx, '★ 47b-1 规格不空、确认行里没有：noAdj 真，调整、退库都拒，台账不动（' + x4.msg + '）');
  seed(); Object.assign(J(), { status: 'keeper_confirm', ledgered: false });
  S.diff_cases = [{ _id: 'dy', bizType: 'custstock', bizId: 'cs1', code: 'CY-Y', kind: '少', spec: SP, status: 'open', companyKey: A, customerOpenid: 'o-g', events: [], sources: {} }];
  as('o-k'); const x6 = await api.main({ action: 'resolveDiff', id: 'dy', result: '退库', reason: '核实', pieces: 2 });
  ok(!x6.ok && /还没入账，不能退库/.test(x6.msg) && !S.customer_stock_ledger.some(x => x.kind === 'diffCase'), '★ 47b-2 还没入账的单：退库也拒（同调整），台账不动（' + x6.msg + '）');
  // 2026-09-25 审核 5aq 47c：老批次差异（spec 是「规格 + 批次」、没有 realSpec）维持以后，客户余额里不许多出带批次号的键（D7）
  seed();
  S.diff_cases = [{ _id: 'dz', bizType: 'custstock', bizId: 'cs1', code: 'CY-Z', kind: '批次超账面', spec: SP + ' KH-RK-0918-1', status: 'open', companyKey: A, customerOpenid: 'o-g', events: [], sources: {} }];
  as('o-k'); const x7 = await api.main({ action: 'resolveDiff', id: 'dz', result: '维持', reason: '核实无误' });
  as('o-g'); const bz = (await api.main({ action: 'custStockList' })).data.balance || {};
  ok(x7.ok && S.customer_stock_ledger.some(x => x.direction === 'diffNote' && /KH-RK/.test(x.spec)) && Object.keys(bz).join() === SP && !/KH-RK/.test(JSON.stringify(bz)), '★ 47c 老批次差异维持后：客户余额只有规格键，没有带批次号的键（' + Object.keys(bz).join('、') + '）');
  const WX47 = require('fs').readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8'), PG47 = require('fs').readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8');
  ok(/wx:for="\{\{dfRs\}\}"/.test(WX47) && /dfRs: d\.noAdj \? \['维持', '补发'\]/.test(PG47) && /coil: d\.coil === true, noAdj: d\.noAdj === true/.test(PG47), '47-6 详情页处置框：胶囊按 noAdj 出、盘螺读服务端 coil（前后端同一个判法）');

  // 2026-09-25 审核 5f-3：「差异待处置」小签改成读时查 diff_cases（原单一个字不回写）
  console.log('\n四之四 · 「差异待处置」小签读时查 diff_cases（5f-3）');
  seed(); as('o-g'); await api.main(REP);
  const flagOf = async who => { as(who); const rr = await api.main({ action: 'custStockList' }); const jj = ((rr.data && rr.data.jobs) || []).find(x => x._id === 'cs1'); return JSON.stringify((jj && jj.st) || {}); };
  ok(/差异待处置/.test(await flagOf('o-k')) && J().diffOpen === undefined, '5f3-1 有开着的差异：库管列表上挂「差异待处置」，原单上没写 diffOpen');
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(/差异待处置/.test(JSON.stringify(((r.data || {}).job || r.data || {}).st || {})), '5f3-2 详情同一个小签');
  // 2026-10-04 C21：没有等复核了——库里旧的 review 按已结案，不挂小签（原「等复核的也算」）
  D().status = 'review';
  ok(!/差异待处置/.test(await flagOf('o-k')) && !/差异待处置/.test(await flagOf('o-g')), '5f3-3 库里旧的 review：按已结案，不挂小签');
  D().status = 'open';
  // 2026-10-04 C21：处置即结案，不再经复核（删掉中间那步 reviewDiff）
  as('o-k'); await api.main({ action: 'resolveDiff', id: D()._id, result: '维持', reason: '核实无误' });
  ok(D().status === 'closed' && !/差异待处置/.test(await flagOf('o-k')), '5f3-4 处置即结案：小签自己没了（不用回写原单）');
  J().batchNoReason = true; J().batchUnknown = true;
  ok(/库管未写原因/.test(await flagOf('o-k')) && !/库管未写原因|批次不明/.test(await flagOf('o-g')), '5f3-5 小签随状态行下发：库管看得到内部的（库管未写原因），客户只给异常 / 差异待处置 / 改单在等三类');

  console.log('\n五 · 越权、客户视图');
  seed(); as('o-g'); await api.main(REP);
  as('o-k'); await api.main({ action: 'qDiffCase', id: D()._id });
  as('o-k'); await api.main({ action: 'resolveDiff', id: D()._id, result: '补发', reason: '司机漏装两件' });
  as('o-h'); r = await api.main({ action: 'qDiffCase', id: D()._id });
  as('o-h'); const r2 = await api.main(Object.assign({}, REP));
  ok(!r.ok && r.msg === '无权限或不存在' && !r2.ok && r2.msg === '无权限或不存在', '测试乙客户查 / 报测试甲的：「无权限或不存在」');
  as('o-bE'); r = await api.main({ action: 'qDiffCase', id: D()._id });
  ok(!r.ok && r.msg === '无权限或不存在', '分公司领导：「无权限或不存在」（客户存货归公司领导）');
  for (const who of ['o-w', 'o-s']) { as(who); r = await api.main({ action: 'qDiffCase', id: D()._id }); ok(!r.ok, who + ' 看不了'); }
  // 2026-10-04 C21：上面库管处置即结案，客户看到的状态是「已处理」（原断言「处理中」，那时停在待复核）
  as('o-g'); r = await api.main({ action: 'qDiffCase', id: D()._id });
  const gv = JSON.stringify(r.data || {});
  ok(r.ok && !/李建军|司机漏装|sources|handler|已知会领导/.test(gv) && /库管/.test(gv) && r.data.statusLabel === '已处理', '客户看：只岗位名，没有内部说明、处理人姓名、三方数（' + gv.slice(0, 80) + '…）');
  seed(); as('o-g'); r = await api.main(Object.assign({}, REP, { pieces: 0 }));
  ok(!r.ok && !S.diff_cases.length, '不写差几件：拒');
  J().status = 'keeper_confirm';
  as('o-g'); r = await api.main(REP);
  ok(!r.ok && !S.diff_cases.length, '没完成的单不能报差异（' + r.msg + '）');
  seed(); S.__missing = ['diff_cases'];
  as('o-g'); r = await api.main(REP);
  ok(!r.ok && /还没开通/.test(r.msg || ''), '集合没建：回「差异事项还没开通」（' + r.msg + '）');
  S.__missing = [];

  console.log('\n六 · 4-5 接入');
  seed();
  Object.assign(J(), { direction: 'in', status: 'keeper_confirm', ledgered: false, mismatch: true, rows: [{ spec: SP, pieces: 36, weight: W(36) }], actualRows: [{ spec: SP, pieces: 34, weight: W(34) }],
    wenxiBills: [{ ver: 1, current: true, rows: [{ spec: SP, pieces: 34, weight: W(34) }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], by: '闻喜库', at: new Date() }] });
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(r.ok && J().status === 'completed' && S.diff_cases.length === 1 && D().kind === '现场与申请不一致' && D().sources.apply === 36 && D().sources.wenxi === 34 && D().sources.keeper === 34 && !D().frozen,
    '现场与申请不一致：照实入账，另开 1 件（类型对、申请 36 / 闻喜库 34 / 库管 34，不冻结）');
  // 2026-09-25 返修 42：库管这边开的盘螺差异按吨（比吨数、三方数记吨）
  seed();
  Object.assign(J(), { direction: 'in', status: 'keeper_confirm', ledgered: false, mismatch: true, rows: [{ spec: '盘螺Φ8', pieces: 0, weight: 10 }], actualRows: [{ spec: '盘螺Φ8', pieces: 0, weight: 9.2 }],
    wenxiBills: [{ ver: 1, current: true, rows: [{ spec: '盘螺Φ8', pieces: 0, weight: 9.2 }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], by: '闻喜库', at: new Date() }] });
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(r.ok && S.diff_cases.length === 1 && D().kind === '现场与申请不一致' && D().sources.unit === '吨' && D().sources.apply === 10 && D().sources.keeper === 9.2 && D().sources.wenxi === 9.2,
    '42-4 盘螺现场与申请不一致：按吨开（申请 10 / 闻喜库 9.2 / 库管 9.2 吨）（' + (r.msg || JSON.stringify(D().sources)) + '）');
  seed();
  Object.assign(J(), { status: 'keeper_confirm', ledgered: false, rows: [{ spec: SP, pieces: 30, weight: W(30) }], actualRows: [{ spec: SP, pieces: 30, weight: W(30) }] });
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(r.ok && J().status === 'completed' && S.diff_cases.length === 1 && D().kind === '超账面出库' && D().sources.ledgerW === W(24) && D().sources.outW === W(30),
    '超账面出库：照实入账，另开 1 件（账面 24 件的吨数 / 出 30 件的吨数）（' + (r.msg || 'ok') + '）');

  console.log('\n七 · 4-6 车牌对不上（D3）');
  seed();
  Object.assign(J(), { direction: 'in', status: 'keeper_confirm', ledgered: false });
  const bk6 = book();
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', plateCheck: 'mismatch', plate: '晋测·Z9999' });
  ok(r.ok && r.data.paused && J().status === 'keeper_confirm' && J().plateCheck === 'mismatch' && book() === bk6, '标「车牌对不上」：这一车先不入（台账不动、还在待库管确认），plateCheck mismatch');
  ok(S.diff_cases.length === 1 && D().kind === '车辆不匹配' && D().sources.apply === '晋测·A0001' && D().sources.seen === '晋测·Z9999' && !D().frozen, '开一件「车辆不匹配」：申请车牌 / 现场车牌并排');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && J().status === 'keeper_confirm' && book() === bk6, '差异事项没关：再点确认拒（' + r.msg + '）');
  as('o-k'); await api.main({ action: 'resolveDiff', id: D()._id, result: '维持', reason: '换车了，按实际车辆继续' });   // 2026-10-04 C21：处置即结案，删掉随后的 reviewDiff 那步
  // 2026-09-24 返修 26（审核 5e-26）：关了以后再标一次「车牌对不上」——开新一件（编号带第 2 次），不拿回那件已关闭的放行
  const d1id = D()._id;
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', plateCheck: 'mismatch', plate: '晋测·Y8888' });
  const d2c = S.diff_cases.find(x => x._id === d1id + '_2') || {};
  ok(r.ok && S.diff_cases.length === 2 && d2c.status === 'open' && /-2$/.test(d2c.code || '') && J().plateDiffId === d1id + '_2', '26-1 关了再标车牌不符：开新一件（' + (d2c.code || '无') + '），不拿回已关闭那件');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && J().status === 'keeper_confirm', '26-1b 新那件没关：确认照样拒（' + r.msg + '）');
  as('o-k'); await api.main({ action: 'resolveDiff', id: d2c._id, result: '维持', reason: '又换了车，按实际车辆继续' });   // 2026-10-04 C21：处置即结案，删掉随后的 reviewDiff 那步
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(r.ok && J().status === 'completed' && book() > bk6, '差异事项关了：确认入账照常');
  seed(); as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', plateCheck: 'mismatch', plate: 'x' });
  ok(!r.ok && !S.diff_cases.length, '已入账的单标车牌：拒（走报差异）');

  console.log(bad ? '\n❌ d281 有 ' + bad + ' 处不对' : '\n✅ d281 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
