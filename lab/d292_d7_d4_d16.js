// d292 · 2026-09-24 云会话代码：第 7 批 D7 / D4、第 8 批 D16 服务端补齐（d255 草稿之外：三格车数、琥珀、批次数、台账流水不出批次号 / 负数 / 隔离、
// 七格含异常、我的页待办数；扫码定位待上传 / 已传齐 / 同意重拍回待上传 / 旧版码失效 / 新版码 / 乱码别家同一句 / 客户调不了）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
if (!S.__newGate) S.__newGate = 'on';   // 2026-09-27 第 54 条（审核 09-26 ⑤）：桩没记录默认按关，本演练钉的是开闸行为，显式开（offrun 那一遍已写 'off' 的照关）
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司', SP = 'Φ20×12';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const job = (id, dir, status, w, x) => Object.assign({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: dir, status: status,
  truck: '晋测·' + id, rows: [{ spec: SP, pieces: 30, weight: w }], wenxiBills: [], logs: [], rev: 1 }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('w', 'wenxi'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('g2', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_ledger = [
    { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 100, weight: 40, batch: 'KH-RK-0918-1', zone: 'A-01', date: '2026-09-18', truck: '晋测·R1', code: 'KH-RK-0918-1' },
    { companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 140, weight: 56, batch: 'KH-RK-0922-1', zone: 'A-02', date: '2026-09-22', truck: '晋测·R2', code: 'KH-RK-0922-1' },
    { companyKey: A, customerOpenid: 'o-g', direction: 'out', spec: SP, pieces: 105, weight: 42, batch: 'KH-RK-0918-1', zone: 'A-01', date: '2026-09-23', truck: '晋测·C1', code: 'KH-CK-0923-1' },
    { companyKey: B, customerOpenid: 'o-g2', direction: 'in', spec: SP, pieces: 30, weight: 12, batch: 'KH-RK-0917-9', zone: 'C-03', date: '2026-09-17', truck: '晋测·B9', code: 'KH-RK-0917-9' }];
  S.customer_stock_jobs = [job('i1', 'in', 'pending_approval', 10), job('i2', 'in', 'wenxi_pending', 12), job('o1', 'out', 'keeper_export', 6), job('o2', 'out', 'wenxi_pending', 4), job('o3', 'out', 'keeper_confirm', 2),
    job('x1', 'out', 'exception', 3, { prevState: 'keeper_export' }), job('d1', 'out', 'completed', 5)];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
}
const call = async (who, ev) => { as(who); return api.main(ev); };

(async () => {
  console.log('\n【d292】D7 / D4 / D16');

  console.log('\n一 · D7 我的存货');
  seed();
  let r = await call('o-g', { action: 'custStockList' });
  const b = r.data.balance[SP], sm = r.data.sum;
  ok(b.book === 54 && b.batches === 1 && b.lock === true, '账面 54、有余额的批次 1 个（0918 批已扣成负数不算；只给数）、可用 < 账面琥珀（' + JSON.stringify([b.book, b.batches, b.lock]) + '）');
  ok(sm.inbound.weight === 22 && sm.inbound.cars === 2 && sm.toExport.weight === 6 && sm.toExport.cars === 1 && sm.inTransit.weight === 6 && sm.inTransit.cars === 2, '三格：入库中 22 吨 · 2 车、待导出 6 吨 · 1 车、在途 6 吨 · 2 车（' + JSON.stringify(sm) + '）');
  r = await call('o-k', { action: 'custStockList' });
  ok(r.ok && !r.data.sum && r.data.balance === null, '库管列表：没有客户的三格和余额');
  r = await call('o-g', { action: 'custStockLedger', spec: SP });
  const lg = r.data || [];
  ok(r.ok && lg.length === 3 && lg[0].date === '2026-09-23' && lg[0].dir === '出' && lg[0].weight === -42 && lg[0].slot === 'A-01' && lg[0].truck === '晋测·C1' && lg[0].code === 'KH-CK-0923-1', '台账流水：本公司 3 行、日期倒序，入 / 出、± 吨、货位、车、单号');
  ok(!/batch|KH-RK-0917|B9/.test(JSON.stringify(lg)) && lg.filter(x => x.neg).length === 2, '不出批次号、别家的不在；0918 批被扣成 −2 的两行 neg:true');
  r = await call('o-g2', { action: 'custStockLedger' });
  ok(r.ok && r.data.length === 1 && r.data[0].truck === '晋测·B9', '别家只看到自己那 1 行');
  r = await call('o-k', { action: 'custStockLedger' });
  ok(!r.ok, '库管调客户台账流水：拒');

  console.log('\n二 · D4 七格、我的页');
  r = await call('o-k', { action: 'custStockList' });
  const c = r.data.counts;
  ok(c.inExport === 0 && c.inWenxi === 1 && c.outExport === 1 && c.outWenxi === 1 && c.outConfirm === 1 && c.exception === 1, '七格：异常单独一格（' + JSON.stringify(c) + '）');
  r = await call('o-k', { action: 'qTodo' });
  const it = (r.data.mine || []).find(x => x.label === '客户存货待办');
  // 2026-09-24 r88「(关)」：开关关着时新待办不下发，关着那面断言不出
  if (process.env.GATE === 'off') ok(!it, '开关关着：待办里不出客户存货（旧前端认不得）');
  else ok(it && it.n === 3 && it.go === 'custstock', '我的页：客户存货待办 3（待导出 1 + 待确认 1 + 异常 1；闻喜库那两格不算）');

  console.log('\n三 · D16 扫码定位');
  seed();
  S.customer_stock_jobs = [job('t1', 'out', 'keeper_export', 6)];
  as('o-k'); await ex.main({ type: 'custstocknotice', jobId: 't1' });
  const sc1 = S.customer_stock_jobs[0].qrScene;
  ok(/^[a-f0-9]{24}$/.test(sc1 || '') && S.customer_stock_jobs[0].notices[0].scene === sc1, '生成通知单：这一版带不可猜的码');
  await call('o-k', { action: 'exportCustStock', id: 't1' });
  r = await call('o-w', { action: 'qWenxiLocate', scene: sc1 });
  ok(r.ok && r.data.seg === 'pending' && r.data.taskId === 'cs_t1' && r.data.truck === '晋测·t1', '扫码：待上传段、这一车');
  await call('o-w', { action: 'uploadWenxiBill', id: 'cs_t1', pieces: [{ spec: SP, pieces: 30 }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] });
  r = await call('o-w', { action: 'qWenxiLocate', scene: sc1 });
  ok(r.ok && r.data.seg === 'done', '传齐了：已完成段');
  await call('o-w', { action: 'applyRetake', id: 'cs_t1', truck: '晋测·t1', reason: '车尾糊了' });
  await call('o-k', { action: 'reviewRetake', id: 'cs_t1', truck: '晋测·t1', agree: true, groups: ['tail'] });
  r = await call('o-w', { action: 'qWenxiLocate', scene: sc1 });
  ok(r.ok && r.data.seg === 'pending', '同意重拍后：回待上传段');
  // 2026-09-25 返修 43（审核 5m）：异常期间（原状态待现场核实）扫当前通知单：照常定位到待上传段，不说「码已失效」
  seed();
  S.customer_stock_jobs = [job('t3', 'out', 'keeper_export', 6)];
  as('o-k'); await ex.main({ type: 'custstocknotice', jobId: 't3' });
  const sc3 = S.customer_stock_jobs[0].qrScene;
  await call('o-k', { action: 'exportCustStock', id: 't3' });
  Object.assign(S.customer_stock_jobs[0], { status: 'exception', prevState: 'wenxi_pending', excType: '资料缺失', excNote: '演练' });
  r = await call('o-w', { action: 'qWenxiLocate', scene: sc3 });
  ok(r.ok && r.data.seg === 'pending' && r.data.taskId === 'cs_t3', '★ 43-1 异常期间扫当前通知单：待上传段、这一车（不说码已失效）（' + (r.msg || 'ok') + '）');
  // 2026-09-25 审核 5t 第 48 条：43 只修了一半——异常期间闻喜库一上传，prevState 推成 keeper_confirm，扫码原来又掉到「码已失效」
  await call('o-w', { action: 'uploadWenxiBill', id: 'cs_t3', pieces: [{ spec: SP, pieces: 30 }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] });
  const pv48 = S.customer_stock_jobs[0].prevState;
  r = await call('o-w', { action: 'qWenxiLocate', scene: sc3 });
  ok(S.customer_stock_jobs[0].status === 'exception' && pv48 === 'keeper_confirm' && r.ok && r.data.seg === 'done' && r.data.taskId === 'cs_t3', '★ 48-1 异常、原状态待库管确认（异常期间已传齐）扫当前通知单：已完成段，不说码已失效（' + pv48 + ' / ' + (r.msg || (r.data && r.data.seg)) + '）');
  Object.assign(S.customer_stock_jobs[0], { prevState: 'completed' });
  r = await call('o-w', { action: 'qWenxiLocate', scene: sc3 });
  ok(r.ok && r.data.seg === 'done', '48-2 异常、原状态已完成：同样定位到已完成段（' + (r.msg || 'ok') + '）');
  const r1 = await call('o-w', { action: 'qWenxiLocate', scene: 'NOPE' });
  const r2 = await call('o-w', { action: 'qWenxiLocate', scene: 'a'.repeat(24) });
  const r3 = await call('o-g', { action: 'qWenxiLocate', scene: sc1 });
  ok(!r1.ok && !r2.ok && r1.msg === r2.msg && !r3.ok, '乱编的码、没有的码：回话逐字一样；客户调：拒（' + r1.msg + '）');
  seed();
  S.customer_stock_jobs = [job('t2', 'out', 'keeper_export', 6)];
  as('o-k'); await ex.main({ type: 'custstocknotice', jobId: 't2' });
  const s1 = S.customer_stock_jobs[0].qrScene;
  await call('o-k', { action: 'exportCustStock', id: 't2' });
  await call('o-g', { action: 'requestCustChange', id: 't2', rows: [{ spec: SP, pieces: 25, weight: 5 }], reason: '改' });
  await call('o-k', { action: 'reviewCustChange', id: 't2', pass: true });
  r = await call('o-w', { action: 'qWenxiLocate', scene: s1 });
  ok(!r.ok && r.msg === '码已失效', '第 1 版作废中：扫旧码「码已失效」');
  await call('o-k', { action: 'stopNotice', id: 't2', how: '电话', who: '闻喜库 · 赵刚' });
  as('o-k'); await ex.main({ type: 'custstocknotice', jobId: 't2' });
  await call('o-k', { action: 'exportNoticeV2', id: 't2' });
  const s2 = S.customer_stock_jobs[0].qrScene;
  const a1 = await call('o-w', { action: 'qWenxiLocate', scene: s1 }), a2 = await call('o-w', { action: 'qWenxiLocate', scene: s2 });
  ok(s2 && s2 !== s1 && !a1.ok && a1.msg === '码已失效' && a2.ok && a2.data.seg === 'pending', '导出第 2 版：新码定位到这一车，旧码照旧失效');

  console.log('\n四 · 闻喜库页扫码进来（冻结页已批例外：只多认一个参数）');
  const { mkPage } = require('./mpload');
  const H = { call: async (a, d) => { as('o-w'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; }, askNotice: async () => true, alert: () => {} };
  const toasts = [];
  global.wx.showToast = o => toasts.push(o.title);
  global.wx.pageScrollTo = o => { toasts.push('scroll:' + o.selector); };
  let wp = mkPage('pages/wxtask/index.js', H); wp.getTabBar = () => ({ loadTodo() {}, refresh() {}, setData() {} });
  wp.onLoad({ scene: encodeURIComponent(s2) }); for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 30));
  ok(wp.data.tab === 'pending' && wp.data.hl === 'cs_t2' && toasts.indexOf('scroll:.todofocus-wrap') >= 0, '带码进来：切到待上传、这一车柔光、滚过去');
  toasts.length = 0; wp.load(null, true); for (let i = 0; i < 3; i++) await new Promise(r => setTimeout(r, 30));
  ok(!toasts.some(t => /scroll/.test(t)), '下拉 / 静默重取：不再滚');
  wp = mkPage('pages/wxtask/index.js', H); wp.getTabBar = () => ({ loadTodo() {}, refresh() {}, setData() {} }); toasts.length = 0;
  wp.onLoad({ scene: 'NOPE' }); for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 30));
  ok(toasts.length === 1 && toasts[0] === '无权限或不存在' && !wp.data.hl && (wp.data.pending || []).length === 1, '乱码：只说一句，列表照常');
  wp = mkPage('pages/wxtask/index.js', H); wp.getTabBar = () => ({ loadTodo() {}, refresh() {}, setData() {} }); toasts.length = 0;
  wp.onLoad({}); for (let i = 0; i < 4; i++) await new Promise(r => setTimeout(r, 30));
  ok(!toasts.length && !wp.data.hl, '不带码进来：和原来一样（不问、不滚）');

  console.log(bad ? '\n❌ d292 有 ' + bad + ' 处不对' : '\n✅ d292 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
