// d332 · 2026-09-26 本机代码：审核 5bt / 5cb / 回第 28 条 第 57 条——详情页差异事项的补账入口（规格-57 §5b、§9b F1–F9b）：
// 运维：那一行「补账 ›」、点开「补账」半屏（逐行表、后果警示、依据满 2 字才亮），提交走 repairCustLedger；脏账「台账对不上 ›」、没有补账按钮。
// 库管：「逐行核对 ›」（能处置的照「处置 ›」），半屏同一张表、没有补账按钮和依据框，可补时写「等运维补账」
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(res => setTimeout(res, 40));
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6 };
function seed(ledger) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: false,
    truck: '晋测·A0001', zone: 'A3', rows: [L1], actualRows: [L1], wenxiBills: [{ ver: 1 }], logs: [], rev: 7, confirmBy: '人k', confirmTime: new Date() }];
  S.customer_stock_ledger = (ledger || []).map(x => Object.assign({ customerOpenid: 'o-g', companyKey: A, jobId: 'cs1', code: 'KH-T-01', direction: 'in' }, x));
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases'].forEach(c => { S[c] = []; });
}
async function open(who, role) {
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', role); global.wx.setStorageSync('view_role', role);
  const modals = [], calls = [];
  const pg = mkPage('pages/detail/index.js', { me: me, modal: o => modals.push(o), alert: (t, e) => modals.push({ alert: t, e: e && e.message }),
    call: async (a, d) => { calls.push([a, d]); as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) { const e = new Error(x.msg); if (x.unknown) e.unknown = true; throw e; } return x.data; } });
  pg.onLoad({ cs: 'cs1' }); pg.onShow(); await flush(); await flush();
  pg._calls = calls; pg._modals = modals;
  return pg;
}
const gapLine = pg => ((pg.data.cs && pg.data.cs.diffs) || []).find(d => /状态与台账不一致/.test(d.t));
(async () => {
  console.log('\n【d332】57 详情页补账入口');
  seed();
  as('o-k'); await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(S.diff_cases.length === 1 && S.diff_cases[0].kind === '状态与台账不一致', '（前提）已完成未入账的单开出「状态与台账不一致」');

  const pa = await open('o-a', 'admin');
  let d = gapLine(pa);
  ok(!!d && d.canRepair && /　补账 ›$/.test(d.tail) && d.lc && d.lc.length === 1 && /原单 64 件 25\.600 吨　台账 0 件 0\.000 吨　少/.test(d.lc[0].v) && d.lc[0].red, '★ 57-p1 运维那一行「补账 ›」，逐行表「原单 …　台账 …　少」（' + (d && d.tail) + '）');
  pa.dfAct({ currentTarget: { dataset: { i: pa.data.cs.diffs.indexOf(d) } } });
  ok(pa.data.rpOpen && pa.data.rpTitle === '补账' && pa.data.rpSt === '待补账' && pa.data.rpD.canRepair, '57-p2 点开「补账」半屏，状态字「待补账」');
  pa.rpSubmit(); await flush();
  ok(!pa._calls.some(c => c[0] === 'repairCustLedger'), '57-p3 依据不满 2 字：「补账」不发请求');
  const toasts = []; global.wx.showToast = o => toasts.push(o.title); pa.selectComponent = () => null;
  pa.onRpWhy({ detail: { value: '核实确实缺账' } }); pa.rpSubmit(); await flush(); await flush();
  // 2026-10-04 C21：删差异复核——补账核齐即结案，对勾只写「已补账」，不再带「等复核」/ 复核人；差异 closed
  ok(toasts.indexOf('已补账') >= 0 && !toasts.some(t => /复核/.test(String(t))) && S.diff_cases[0].status === 'closed', '★ 57c-1 补账成功的对勾写「已补账」（不带复核），差异核齐即 closed（' + toasts.join(' / ') + '）');
  ok(pa._calls.some(c => c[0] === 'repairCustLedger' && c[1].diffId === d.id && c[1].reason === '核实确实缺账') && S.customer_stock_jobs[0].ledgered === true && !pa.data.rpOpen, '★ 57-p4 填了依据点「补账」：发 repairCustLedger，补上、关半屏');

  seed([{ _id: 'n1', spec: L1.spec, pieces: 70, weight: 28.0, batch: 'KH-T-01', zone: 'A3' }]);
  as('o-k'); await api.main({ action: 'confirmCustStock', id: 'cs1' });
  const pa2 = await open('o-a', 'admin');
  d = gapLine(pa2);
  ok(!!d && !d.canRepair && /　台账对不上 ›$/.test(d.tail) && d.lc[0].state === '多', '★ 57-p5 脏账：运维那一行「台账对不上 ›」、没有补账（' + (d && d.tail) + '）');
  pa2.dfAct({ currentTarget: { dataset: { i: pa2.data.cs.diffs.indexOf(d) } } });
  ok(pa2.data.rpOpen && pa2.data.rpSt === '台账对不上' && !pa2.data.rpD.canRepair, '57-p6 半屏状态字「台账对不上」，不给补账和依据框');

  seed();
  as('o-k'); await api.main({ action: 'confirmCustStock', id: 'cs1' });
  const pk = await open('o-k', 'keeper');
  d = gapLine(pk);
  ok(!!d && !d.canRepair && d.lc && d.lc[0].state === '少' && /　(逐行核对|处置) ›$/.test(d.tail), '★ 57-p7 库管拿得到同一张逐行表、没有补账（' + (d && d.tail) + '）');
  pk.rpOpenOf(d);
  ok(pk.data.rpTitle === '逐行核对' && pk.data.rpSt === '等运维补账' && !pk.data.rpD.canRepair, '57-p8 库管半屏「逐行核对」，可补时写「等运维补账」，没有补账按钮');

  // 57c-2：半屏开着时服务端回「对不上」（这期间台账被别人多写了一条），重取之后半屏里的逐行表、按钮跟着换
  seed();
  as('o-k'); await api.main({ action: 'confirmCustStock', id: 'cs1' });
  const pr = await open('o-a', 'admin');
  d = gapLine(pr);
  pr.dfAct({ currentTarget: { dataset: { i: pr.data.cs.diffs.indexOf(d) } } });
  S.customer_stock_ledger.push({ _id: 'late', customerOpenid: 'o-g', companyKey: A, jobId: 'cs1', code: 'KH-T-01', direction: 'in', spec: L1.spec, pieces: 64, weight: 25.6, batch: 'KH-T-01', zone: 'A3' },
    { _id: 'late2', customerOpenid: 'o-g', companyKey: A, jobId: 'cs1', code: 'KH-T-01', direction: 'in', spec: L1.spec, pieces: 10, weight: 4, batch: 'KH-T-01', zone: 'A3' });
  pr.onRpWhy({ detail: { value: '核实确实缺账' } }); pr.rpSubmit(); await flush(); await flush(); await flush();
  ok(pr.data.rpOpen && /台账对不上/.test(pr.data.rpRes) && pr.data.rpD.lc[0].state === '多' && !pr.data.rpD.canRepair && pr.data.rpSt === '台账对不上', '★ 57c-2 回「对不上」后半屏不关，逐行表重取成「多」、补账按钮没了（' + (pr.data.rpD.lc[0] || {}).state + '）');

  console.log(bad ? '\n❌ d332 有 ' + bad + ' 处不对' : '\n✅ d332 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
