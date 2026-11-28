// d435 · 2026-09-27 U7（第十一轮落实单；Codex E15）同岗不同人隔离
// 两个业务经理、两个分公司领导、两家客户（加同公司员工）、两个库管、两个闻喜库：
// 待办数量 / 单号、详情、列表、导出、AI 取数；同公司客户共享；库管、闻喜库共享；前端换身份后看板快照和读缓存不串
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const aiData = load('cloudfunctions/ai/data.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const E = '集采分公司', TJ = '物资贸易总部', HQ = '贸易分公司';   // 问1085：电商/天津已撤；两个分公司领导换成现行的两家寄存单位（集采、本部，领导按本单位范围）；贸易分公司领导 isFullUnit 看全公司，不能当「别单位」对照；两家寄存单位的计划货主（stockOwner）＝本单位；业务经理库管仍在贸易分公司
const base = { mode: 'out', voided: false, date: '2026-09-20', exported: true, saleSettleStatus: 'settled', todoSealed: false,
  items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3000 }], totalWeight: 10, createTime: new Date() };
const U = (id, role, unit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true, orgUnit: unit }, extra || {});
const fix = { type: '资料缺失', note: '缺司机电话', fields: ['driverPhone'], status: 'pending', at: new Date() };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    U('sA', 'sales', HQ), U('sB', 'sales', HQ),
    U('bE', 'boss', E), U('bJ', 'boss', TJ),
    U('k1', 'keeper', HQ), U('k2', 'keeper', HQ),
    U('w1', 'wenxi', ''), U('w2', 'wenxi', ''),
    U('gA', 'guest', '', { company: '甲公司', companyKey: '甲公司' }),
    U('gA2', 'guest', '', { company: '甲公司', companyKey: '甲公司' }),
    U('gB', 'guest', '', { company: '乙公司', companyKey: '乙公司' })
  ];
  S.orders = [
    Object.assign({ _id: 'oA', code: 'SJTH-A-01', salesOpenid: 'o-sA', orgUnit: HQ, party: '甲公司', salesFix: fix }, base),
    Object.assign({ _id: 'oB', code: 'SJTH-B-01', salesOpenid: 'o-sB', orgUnit: HQ, party: '乙公司', salesFix: fix }, base),
    Object.assign({ _id: 'oE', code: 'SJTH-E-01', salesOpenid: 'o-sE', orgUnit: E, party: '集采客户' }, base),
    Object.assign({ _id: 'oJ', code: 'SJTH-J-01', salesOpenid: 'o-sJ', orgUnit: TJ, party: '本部客户' }, base),
    Object.assign({ _id: 'oW', code: 'SJTH-W-01', salesOpenid: 'o-sA', orgUnit: HQ, party: '甲公司', wxStatus: 'pending', exportTime: new Date(),
      trucks: [{ truckNo: '晋A11111', driver: '司机', rows: [] }] }, base, { saleSettleStatus: 'none' }),
    { _id: 'in-stock', code: 'RK-0', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: 'Φ16×9000', weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }
  ];
  const P = (id, code, st, sales, unit, co, extra) => Object.assign({ _id: id, schemeCode: code, status: st, salesOpenid: sales ? 'o-' + sales : '', orgUnit: unit,
    _openid: co === '甲公司' ? 'o-gA' : 'o-gB', companyKey: co, customerName: co, rows: [], trucks: [], totalWeight: 5, createTime: new Date() }, extra || {});
  S.plans = [
    P('pA', 'FA-A', 'customer_submitted', 'sA', HQ, '甲公司'),
    P('pB', 'FA-B', 'customer_submitted', 'sB', HQ, '乙公司'),
    P('pE', 'FA-E', 'pending', 'sE', E, '甲公司', { stockOwner: E }),
    P('pJ', 'FA-J', 'pending', 'sJ', TJ, '乙公司', { stockOwner: TJ })
  ];
  S.requests = []; S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.prices = [];
}
const todo = async who => { const r = await call(who, { action: 'qTodo' }); return r.ok ? r.data : { err: r.msg }; };
const flat = d => ((d && d.mine) || []).concat((d && d.others) || []).map(x => x.label + ':' + x.n + ':' + (x.items || []).map(i => i.code).sort().join('|')).sort().join(' / ');
const codesOf = d => JSON.stringify(d || {}).match(/(SJTH|FA)-[A-Z]-?[A-Z0-9]*/g) || [];

(async function () {
  console.log('\n【d435】同岗不同人隔离');
  seed();

  console.log('\n① 同单位两个业务经理');
  const tA = await todo('o-sA'), tB = await todo('o-sB');
  const fxA = (tA.mine || []).find(x => x.label === '补资料') || {}, fxB = (tB.mine || []).find(x => x.label === '补资料') || {};
  ok(fxA.n === 1 && fxA.items.map(i => i.code).join() === 'SJTH-A-01', '甲业务的「补资料」只有自己那张：' + JSON.stringify(fxA.items || []));
  ok(fxB.n === 1 && fxB.items.map(i => i.code).join() === 'SJTH-B-01', '乙业务的「补资料」只有自己那张');
  ok(!codesOf(tA).some(c => /-B-|-E-|-J-|FA-B/.test(c)), '甲业务的整份待办里没有别人的单号：' + codesOf(tA).join());
  ok(!codesOf(tB).some(c => /-A-|-E-|-J-|FA-A|-W-/.test(c)), '乙业务的整份待办里没有别人的单号：' + codesOf(tB).join());
  let r = await call('o-sA', { action: 'qOrderDoc', id: 'oB' });
  ok(!r.ok, '甲业务拿乙业务的单 id 读详情：拒');
  r = await call('o-sA', { action: 'qOrderDoc', id: 'oA' });
  ok(r.ok, '甲业务读自己的单：能');
  r = await call('o-sB', { action: 'qPlanDoc', id: 'pA' });
  ok(!r.ok, '乙业务读甲业务客户的计划详情：拒');
  r = await call('o-sA', { action: 'qPlans', status: 'customer_submitted' });
  ok(r.ok && (r.data || []).map(p => p.schemeCode).sort().join() === 'FA-A', '甲业务的计划列表：只有自己的：' + (r.ok ? r.data.map(p => p.schemeCode).join() : r.msg));
  r = await call('o-sA', { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 });
  ok(r.ok && r.data.map(o => o.code).sort().join() === 'SJTH-A-01,SJTH-W-01', '甲业务的流水：只有自己的：' + (r.ok ? r.data.map(o => o.code).join() : r.msg));
  as('o-sA'); r = await ex.main({ type: 'salebill', orderId: 'oB' });
  ok(!r.ok, '甲业务导乙业务的销售结算单：拒' + (r.ok ? '' : '「' + r.msg + '」'));
  as('o-sA'); r = await ex.main({ type: 'salebill', orderId: 'oA' });
  ok(r.ok, '甲业务导自己的：能' + (r.ok ? '' : '：' + r.msg));
  let ao = await aiData.scopedOrders(S.users.find(u => u._id === 'sA'));
  ok(ao.map(o => o._id).sort().join() === 'oA,oW', 'AI 取数（单）：甲业务只有自己的：' + ao.map(o => o._id).join());
  let ap = await aiData.scopedPlans(S.users.find(u => u._id === 'sA'));
  ok(ap.map(p => p._id).sort().join() === 'pA', 'AI 取数（计划）：甲业务只有自己的：' + ap.map(p => p._id).join());

  console.log('\n② 两个分公司领导');
  const tE = await todo('o-bE'), tJ = await todo('o-bJ');
  const pl = d => ((d.mine || []).find(x => /计划/.test(x.label)) || {}).n;
  ok(pl(tE) === 1 && pl(tJ) === 1, '待审计划：各 1 条（各是本单位的）');
  ok(!codesOf(tE).some(c => /-J-|-A-|-B-|FA-J/.test(c)) && !codesOf(tJ).some(c => /-E-|-A-|-B-|FA-E/.test(c)), '两人整份待办里都没有别单位的单号：' + codesOf(tE).join() + ' ｜ ' + codesOf(tJ).join());
  r = await call('o-bE', { action: 'qPlans', status: 'pending' });
  ok(r.ok && r.data.map(p => p.schemeCode).join() === 'FA-E', '集采领导的待审计划列表：只有 FA-E');
  r = await call('o-bE', { action: 'qPlanDoc', id: 'pJ' });
  ok(!r.ok, '集采领导读本部的计划详情：拒');
  r = await call('o-bJ', { action: 'qOrderDoc', id: 'oE' });
  ok(!r.ok, '本部领导读集采的单：拒');
  as('o-bJ'); r = await ex.main({ type: 'salebill', orderId: 'oE' });
  ok(!r.ok, '本部领导导集采的单：拒');
  ao = await aiData.scopedOrders(S.users.find(u => u._id === 'bJ'));
  ap = await aiData.scopedPlans(S.users.find(u => u._id === 'bJ'));
  ok(ao.map(o => o._id).join() === 'oJ' && ap.map(p => p._id).join() === 'pJ', 'AI 取数：本部领导只有本部的单和计划：' + ao.map(o => o._id).join() + ' / ' + ap.map(p => p._id).join());

  console.log('\n③ 两家客户，同公司员工共享');
  r = await call('o-gB', { action: 'qPlanDoc', id: 'pA' });
  ok(!r.ok, '乙公司客户读甲公司的计划：拒');
  r = await call('o-gA2', { action: 'qPlanDoc', id: 'pA' });
  ok(r.ok, '甲公司另一位员工读本公司的计划：能（公司共享）' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-gA', { action: 'qOrderDoc', id: 'oB' });
  ok(!r.ok, '甲公司客户读乙公司的出库单：拒');
  { const gB = S.users.find(u => u._id === 'gB'); const gp = aiData.guestPlansFrom(await aiData.scopedPlans(gB, true), gB);   // 客户问 AI「我的计划」走 guestPlansFrom（assistant.js myPlans）
    ok(gp.map(p => p.code).sort().join() === 'FA-B,FA-J', 'AI 取数：乙公司客户只有乙公司的计划：' + gp.map(p => p.code).join()); }

  console.log('\n④ 库管、闻喜库：同岗共享');
  const k1 = await todo('o-k1'), k2 = await todo('o-k2');
  ok(!k1.err && flat(k1) === flat(k2), '两个库管的待办一样：' + flat(k1));
  const w1 = await todo('o-w1'), w2 = await todo('o-w2');
  ok(w1.err && w1.err === w2.err, '闻喜库不走通用待办（活在提货任务页），两人同一句：' + w1.err);
  const x1 = await call('o-w1', { action: 'qWenxiTasks' }), x2 = await call('o-w2', { action: 'qWenxiTasks' });
  ok(x1.ok && x1.data.length === 1 && JSON.stringify(x1.data) === JSON.stringify(x2.data), '两个闻喜库的待传任务一样（' + (x1.ok ? x1.data.length : x1.msg) + ' 条）');

  console.log('\n⑤ 前端：同一微信账号换了岗位 / 单位，看板快照和读缓存不串给新身份');
  {
    const store = {}; let who = null, calls = 0;
    global.wx = { getStorageSync: k => store[k] === undefined ? '' : store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
      getStorageInfoSync: () => ({ keys: Object.keys(store) }),
      cloud: { callFunction: o => { calls++; const d = o.data || {}; if (d.action === 'me' || d.action === 'login') return Promise.resolve({ result: { ok: true, data: { user: Object.assign({}, who) } } });
        return Promise.resolve({ result: { ok: true, data: { n: calls, as: who && who.orgUnit } } }); } },
      showToast() {}, showModal() {}, showLoading() {}, hideLoading() {} };
    global.getApp = () => ({ globalData: {} });
    const MP = path.join(__dirname, '..', 'miniprogram');
    Object.keys(require.cache).filter(f => f.indexOf(MP) === 0).forEach(f => { delete require.cache[f]; });
    const user = require(path.join(MP, 'utils/user.js')), mpApi = require(path.join(MP, 'utils/api.js'));
    const snap = () => ({ boardSnap: store.boardSnap, boardPrev: store.boardPrev, boardMPrev: store.boardMPrev });
    const fill = () => { store.boardSnap = { t: Date.now(), d: { total: 1234 } }; store.boardPrev = { a: 1 }; store.boardMPrev = { b: 1 }; };
    who = Object.assign({}, S.users.find(u => u._id === 'bE'));
    await user.fetchMe(true); fill();
    const c1 = await mpApi.call('qBoot');
    await user.fetchMe(true);
    ok(!!store.boardSnap && !!store.boardPrev, '同一身份再取一次：看板快照留着（不误清）');
    const c1b = await mpApi.call('qBoot');
    ok(c1b.n === c1.n, '同一身份：读缓存照用');
    who = Object.assign({}, who, { orgUnit: TJ });                  // 调岗到本部
    await user.fetchMe(true);
    ok(!store.boardSnap && !store.boardPrev && !store.boardMPrev, '同账号换单位（集采 → 本部）：看板三份快照清掉：' + JSON.stringify(snap()));
    const c2 = await mpApi.call('qBoot');
    ok(c2.n !== c1.n && c2.as === TJ, '同账号换单位：读缓存清掉，重新向服务端取（不拿集采的结果）');
    fill(); who = Object.assign({}, who, { role: 'sales' });         // 改岗
    await user.fetchMe(true);
    ok(!store.boardSnap && !store.boardPrev && !store.boardMPrev, '同账号改岗（领导 → 业务经理）：看板快照清掉');
    fill(); who = Object.assign({}, who, { role: 'boss' });
    await user.login();
    ok(!store.boardSnap && !store.boardPrev && !store.boardMPrev, '登录回来身份变了：看板快照清掉');
    delete global.wx; delete global.getApp;
  }

  console.log(bad ? '\n❌ d435 有 ' + bad + ' 条不过' : '\n✅ d435 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
