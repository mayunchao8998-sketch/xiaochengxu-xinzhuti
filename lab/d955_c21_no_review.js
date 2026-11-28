// d955 · 2026-10-04 C21：删差异复核（12b08f2 派活第四件）——处置即结案 open→closed；reviewDiff 整个删、回未知操作；
// 库里已有的 review 按已结案读（内部、客户、待办、可用、冻结都一样），不改库；待办没有「等复核」；前端没有复核按钮和「待复核」字样
// 变异：D955_MUT=1 去掉 diffLoad 里的 diffNoReview（旧 review 内部看不按已结案 → 红）；D955_MUT=2 去掉客户视图的兼容（→ 红）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const MUT = process.env.D955_MUT || '';
const DROP = { '1': ['  diffNoReview(d);   // 2026-10-04 C21：旧 review 按已结案'], '2': ['  d = diffNoReview(Object.assign({}, d));   // C21：客户看的各处（单据详情、计划详情、单件）旧 review 同样按已处理\n'] }[MUT];
const api = load('cloudfunctions/api/index.js', DROP ? { drop: DROP } : undefined);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = 'FAKE_甲公司', SP = 'Φ12×9000';
const PW = 2.597, W = n => Number((n * PW).toFixed(3));
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('k2', 'keeper'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-CK-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: 'completed', ledgered: true, truck: 'FAKE_车1',
    rows: [{ spec: SP, pieces: 36, weight: W(36) }], actualRows: [{ spec: SP, pieces: 36, weight: W(36) }],
    wenxiBills: [{ ver: 1, current: true, rows: [{ spec: SP, pieces: 36, weight: W(36) }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], by: '闻喜库', at: new Date() }], logs: [], rev: 5 }];
  S.customer_stock_ledger = [{ customerOpenid: 'o-g', companyKey: A, direction: 'in', spec: SP, pieces: 60, weight: W(60) }, { customerOpenid: 'o-g', companyKey: A, direction: 'out', spec: SP, pieces: 36, weight: W(36), jobId: 'cs1' }];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases', 'recon_exceptions'].forEach(c => { S[c] = []; });
}
const D = () => S.diff_cases[0] || {};
const avail = async () => { as('o-g'); const r = await api.main({ action: 'custStockList' }); const b = (r.data && r.data.balance) || {}; return b[SP] ? Number(b[SP].pieces) : NaN; };
const todo = async who => { as(who); const t = await api.main({ action: 'qTodo' }); return (t.data && t.data.mine) || []; };

(async () => {
  console.log('\n【d955】C21 删差异复核' + (MUT ? '（变异 ' + MUT + '）' : ''));

  console.log('\n一 · 处置即结案');
  seed();
  const av0 = await avail();
  as('o-g'); let r = await api.main({ action: 'reportDiff', id: 'cs1', spec: SP, kind: '少', pieces: 2 });
  const id = D()._id;
  ok(r.ok && D().status === 'open' && (await avail()) === av0 - 2, '开一件：open，冻结 2 件');
  as('o-k'); await api.main({ action: 'qDiffCase', id });
  as('o-k'); r = await api.main({ action: 'resolveDiff', id, result: '维持', reason: 'FAKE_核过无误' });
  ok(r.ok && r.data.status === 'closed' && D().status === 'closed' && !!D().closedAt && D().closedBy && D().closedByOpenid === 'o-k', '处置一步就 closed，写 closedAt、closedBy（' + (r.msg || D().status) + '）');
  ok((await avail()) === av0, '结案即解冻，可用回到 ' + av0);
  as('o-k2'); r = await api.main({ action: 'reviewDiff', id, approve: true });
  ok(!r.ok && D().status === 'closed', '另一人调 reviewDiff：不认这个操作，状态不变（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'resolveDiff', id, result: '补发', reason: 'FAKE_再处置' });
  ok(!r.ok && /已关闭/.test(r.msg || '') && D().result === '维持', '已结案再处置：拒「这件已关闭」，结果不变');

  console.log('\n二 · 库里旧的 review 按已结案读，不改库');
  seed();
  S.diff_cases = [{ _id: 'cy_FAKE_old', code: 'CY-FAKE01', bizType: 'custstock', bizId: 'cs1', customerOpenid: 'o-g', companyKey: A, spec: SP, kind: '少', status: 'review',
    sources: { wenxi: 36, keeper: 36, customer: 34 }, frozen: { pieces: 2, weight: W(2) }, result: '维持', reason: 'FAKE_旧处置', resolver: 'FAKE_人k', resolverOpenid: 'o-k', handlerOpenid: 'o-k', handler: 'FAKE_人k', events: [], rev: 3, atMs: Date.now() }];
  const raw = JSON.stringify(S.diff_cases);
  as('o-k2'); r = await api.main({ action: 'qDiffCase', id: 'cy_FAKE_old' });
  ok(r.ok && r.data.status === 'closed' && !r.data.canReview, '库管看：状态 closed、没有复核（' + (r.data && r.data.status) + '）');
  as('o-g'); r = await api.main({ action: 'qDiffCase', id: 'cy_FAKE_old' });
  ok(r.ok && r.data.statusLabel === '已处理' && r.data.result === '维持', '客户看单件：「已处理」，看得到处置结果（' + (r.data && r.data.statusLabel) + '）');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  const gd = ((r.data && (r.data.diffs || (r.data.job && r.data.job.diffs))) || []);
  ok(r.ok && gd.length === 1 && gd[0].statusLabel === '已处理', '客户看存货单详情：那件「已处理」（' + JSON.stringify(gd.map(x => x.statusLabel)) + '）');
  ok((await avail()) === 24, '旧 review 不再冻结：可用 24 件');
  as('o-k'); r = await api.main({ action: 'resolveDiff', id: 'cy_FAKE_old', result: '补发', reason: 'FAKE_x' });
  ok(!r.ok && /已关闭/.test(r.msg || ''), '旧 review 再处置：拒「这件已关闭」');
  ok(JSON.stringify(S.diff_cases) === raw, '库里那条一个字没改（只读侧兼容）');
  const all = (await todo('o-k')).concat(await todo('o-a'));
  ok(!all.some(x => /复核/.test(String(x.label || ''))), '库管、运维待办里没有「等复核」行（' + all.map(x => x.label).join('、') + '）');

  console.log('\n三 · 源码里不留复核这一环');
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8').replace(/\/\/[^\n]*/g, '');
  ok(!/_\.in\(\[\s*'open',\s*'review'\s*\]\)/.test(src) && !/case 'reviewDiff'/.test(src) && !/actReviewDiff/.test(src) && !/canReview/.test(src), 'api：没有 open/review 并查、没有 reviewDiff 分支、没有 canReview');
  ['export/index.js', 'dailyExportMail/exportCore.js', 'api/custstock.js', 'export/custstock.js', 'dailyExportMail/custstock.js'].forEach(f => {
    const s = fs.readFileSync(path.join(__dirname, '../cloudfunctions/' + f), 'utf8').replace(/\/\/[^\n]*/g, '');
    ok(!/'review'/.test(s), f + '：不再把 review 当未结');
  });
  const pj = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8'), pw = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8');
  ok(!/rpToReview|_dfReview|reviewDiff|待复核/.test(pj.replace(/\/\/[^\n]*/g, '')) && !/rpToReview|rpD\.canReview|>复核</.test(pw), '详情页：没有差异复核按钮、复核弹框、「待复核」字样（改单申请的 pendingReq.canReview 是另一件，不在此列）');

  console.log('\n' + (bad ? '❌ d955 有 ' + bad + ' 处不对' : '✅ d955 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
