// render_ga2 · G11～G14 与「今天的 3 条」实渲（详情页提醒条／周报一节／问 AI 欢迎区）。用法：node lab/render_ga2.js [输出目录=/tmp/gar2]
// 每个编号三帧：触发／没触发／lite；数据全走真实服务端函数（api qPlanDoc／qRemind／qPriceCheck、ai weekrisk），不手填。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/gar2'; fs.mkdirSync(OUT, { recursive: true });
const SPEC = 'Φ20×12000';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const ago = d => bj(Date.now() - d * 86400e3), TODAY = bj(Date.now());
const U = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
const IN = (id, w, pr, d) => ({ _id: id, code: id, mode: 'in', date: ago(d), voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const OD = (id, party, d, w, pr, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', date: ago(d), voided: false, party, salesManager: '业务甲', salesOpenid: 'o-s', totalWeight: w, orgUnit: '物资贸易总部', channel: 'external', items: [{ spec: SPEC, weight: w, pieces: 4, salePrice: pr, saleAmount: w * pr }], saleSettleStatus: 'settled', logs: [] }, x || {});
const plan = (id, st, w, pr, x) => { const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
  return Object.assign({ _id: id, schemeCode: 'FA-' + id, status: st, _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'prepaid',
    rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }], totalWeight: w, logs: [], createTime: new Date() }, x || {}); };
const BASE = () => [IN('A', 40, 800, 30), IN('B', 25, 780, 20), IN('C', 60, 810, 10)];
const B13 = () => [IN('A', 40, 1000, 30), IN('B', 25, 900, 20), IN('C', 60, 1010, 10)];
const HIST = pr => [OD('X1', '甲公司', 10, 10, 960), OD('X2', '乙公司', 8, 10, 965), OD('X3', '演练客户', 3, 10, pr)];
function seed(orders, plans) { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans; S.prices = []; S.requests = []; S.counters = []; S.oplogs = []; }
const callAs = async (who, action, data) => { as(who); const r = await api.main(Object.assign({ action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const jobs = [];
const LG = [{ act: '提交提货计划', by: '业务甲', note: '', t: '10-15 09:12' }, { act: '业务经理确认', by: '业务甲', note: '', t: '10-15 09:20' }];
async function detail(nm, orders, plans, id, q) {
  seed(orders, plans);
  const pg = mkPage('pages/detail/index.js', { me: Object.assign({}, U[0]), call: callAs.bind(null, 'o-b'), modal() {}, alert() {} });
  global.wx.navigateBack = () => {}; global.wx.navigateTo = () => {}; global.wx.reLaunch = () => {};
  pg.okSign = () => {}; pg._role = 'boss'; pg.onLoad(q || { plan: id }); pg._guest = false; await pg.load(); await wait(60);
    const rm = ((pg.data.plan || {}).review || {}).remind || [], sr = pg.data.scaleRemind || (pg.data.plan || {}).scaleRemind || [];
  console.log(nm, 'remind=', rm.map(x => x.id).join() || '-', 'scale=', sr.map(x => x.id).join() || '-');
  for (const lite of [false, true]) { const f = path.join(OUT, nm + (lite ? '-lite' : '')); fs.writeFileSync(f + '.html', pageHtml('pages/detail/index', Object.assign({}, pg.data, { lite }), false)); jobs.push(f + '.html', f + '.png'); }
}
(async () => {
  // G11：低于近 30 天均价（本单 910、均价 960、该客户上次 955）／没触发（968）
  await detail('g11', BASE().concat(HIST(955)), [plan('P1', 'pending', 30, 910)], 'P1');
  await detail('g11-none', BASE().concat(HIST(955)), [plan('P1', 'pending', 30, 968)], 'P1');
  // G13：运费吃掉毛利一半以上（送货、运费 30 元/吨）／没触发（20）
  await detail('g13', B13(), [plan('P1', 'pending', 30, 1050, { delivery: 'ship', freight: 30 })], 'P1');
  await detail('g13-none', B13(), [plan('P1', 'pending', 30, 1050, { delivery: 'ship', freight: 20 })], 'P1');
  // G14：出库 30 吨、结算 29.4 吨（落点：计划详情）／没触发（29.9）
  const sd = (o, s) => ({ outT: o, setT: s, price: 910 });
  await detail('g14', BASE().concat([OD('Q', '演练客户', 1, 30, 910, { planId: 'PL-Q', scaleDiff: sd(30, 29.4), saleSettleStatus: 'settled', saleSettleNo: 'XS-202610-001', saleSettlePrice: 910, saleSettleDate: ago(0), wbConfirmed: true })]), [plan('PL-Q', 'done', 30, 910, { orderId: 'Q', orderIds: ['Q'] })], 'PL-Q', { id: 'Q' });
  await detail('g14-none', BASE().concat([OD('Q', '演练客户', 1, 30, 910, { planId: 'PL-Q', scaleDiff: sd(30, 29.9), saleSettleStatus: 'settled', saleSettleNo: 'XS-202610-001', saleSettlePrice: 910, saleSettleDate: ago(0), wbConfirmed: true })]), [plan('PL-Q', 'done', 30, 910, { orderId: 'Q', orderIds: ['Q'] })], 'PL-Q', { id: 'Q' });
  // 周报一节 G12：同周同规格两位经理 960／910（本周一到今天；取本周内日期）
  { const WRK = require('../cloudfunctions/ai/weekrisk.js'), F = require('./g56_fixture');
    const mk = (a, b) => { const d = F.sealed({ orders: F.orders().concat([{ _id: 'X1', code: 'X1', mode: 'out', date: '2026-10-08', voided: false, payStatus: 'paid', salesManager: 'FAKE_张一', totalWeight: 5, items: [{ spec: F.P20, weight: 5, salePrice: a, saleAmount: 5 * a }] }, { _id: 'X2', code: 'X2', mode: 'out', date: '2026-10-08', voided: false, payStatus: 'paid', salesManager: 'FAKE_张二', totalWeight: 5, items: [{ spec: F.P20, weight: 5, salePrice: b, saleAmount: 5 * b }] }]) }); return WRK.fromSnapshot(d).spread; };
    for (const [nm, a, b] of [['g12', 960, 910], ['g12-none', 960, 950]]) { const sp = mk(a, b); console.log(nm, 'sp=', JSON.stringify(sp && Object.keys(sp)), 'strip=', sp && sp.strip ? (Array.isArray(sp.strip) ? sp.strip.map(x => x.id).join() : typeof sp.strip) : '-');
      for (const lite of [false, true]) { const f = path.join(OUT, nm + (lite ? '-lite' : '')); fs.writeFileSync(f + '.html', pageHtml('pages/report/index', { lite, loading: false, v: { ok: true, stamps: {} }, rk: { nRows: 0, sp: { title: sp.title, cells: sp.cells, strip: sp.strip ? [Object.assign({ id: 'g12' }, sp.strip)] : null } } }, false)); jobs.push(f + '.html', f + '.png'); } } }
  // 今天的 3 条：问 AI 欢迎区（头像下、对话上）；数据来自 qRemind
  { const o = (id, w, set) => OD(id, '演练客户', 1, w, 910, { scaleDiff: sd(w, set), planId: 'PL-' + id });
    const wk = (id, mgr, pr) => OD(id, '演练客户', 3, 5, pr, { salesManager: mgr });
    const richer = () => seed(B13().concat([o('S1', 30, 29.4), o('S2', 30, 28), wk('X1', 'FAKE_张一', 960), wk('X2', 'FAKE_张二', 910)]), [plan('P1', 'pending', 30, 1050, { delivery: 'ship', freight: 30 }), plan('P2', 'pending', 30, 990)]);
    richer();
    for (const [nm, n] of [['feed', 4], ['feed-none', 0]]) { if (!n) seed(BASE(), []); else richer();
      const d = await callAs('o-b', 'qRemind');
      const pg = mkPage('pages/aiask/index.js', { call: async () => ({}), modal() {} });
      const data = Object.assign({}, pg.data, { on: true, ready: true, rm: d.items, rmw: d.items.map(i => [i]), rmMore: d.items.length && d.more > 0 ? d.more : 0, hello: '', greet: { title: '我是山晋国贸智能体' }, msgs: [],
        chips: [{ key: 'c1', label: '今天库存怎么样' }, { key: 'c2', label: '本周谁的价差大' }, { key: 'c3', label: '哪几单要先批' }], quicks: [{ key: 'q1', label: '库存盘点' }, { key: 'q2', label: '盈亏对照' }, { key: 'q3', label: '价格合适吗' }], welcome: [] });
      console.log(nm, 'items=', d.items.map(x => x.id + ':' + x.key).join() || '-', 'more=', d.more);
      for (const lite of [false, true]) { const f = path.join(OUT, nm + (lite ? '-lite' : '')); fs.writeFileSync(f + '.html', pageHtml('pages/aiask/index', Object.assign({}, data, { lite }), false)); jobs.push(f + '.html', f + '.png'); } } }
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1500', E5C_MAX: '6000' }) });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
