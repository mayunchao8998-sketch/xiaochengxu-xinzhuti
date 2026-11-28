// d1784 · 2026-10-12 任务中心（用户令「任务中心，加。用 A 版」）：页面真本接真服务端
// ① 各岗位进页：分组、条数、卡面字段（只用服务端给的）；客户不带售价以外的内部价；闻喜库无入口也进不去
// ② 点卡 / 点下一步钮直达：目标页与参数（走 route.open），没有现成落点的类型落父页
// ③ 空状态、读取失败（整页重试、单组重试）、无权限、下拉刷新、从单据返回后刷新
// ④ 入口：「我的」页一行，闻喜库不出；客户没任务不出
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { setClock } = require('./fixclock');
setClock('2026-10-12T04:00:00Z');
require('./mpload');
const { mkPage } = require('./mpload');
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 10; i++) await tick(); };
const SRC = ['orders', 'plans', 'requests', 'reqResults', 'reqVerify', 'customer_stock_jobs', 'cust_stock_applies', 'unit_stock_jobs', 'unit_stock_fixes', 'unit_stock_diffs', 'diff_cases', 'inbound_holds', 'pendingReassign'];
const ROLES = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest', 'wenxi'];
function seed(empty) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  SRC.forEach(c => { S[c] = []; });
  S.users = ROLES.map(role => ({ _id: 'FAKE_USER_' + role, _openid: 'FAKE_' + role, name: 'FAKE_人' + role, role, status: 'active', phoneVerified: true,
    orgUnit: role === 'boss' ? '公司领导' : '贸易分公司', company: role === 'guest' ? 'FAKE_COMPANY' : '山西建投物资贸易有限公司', companyKey: role === 'guest' ? 'FAKE_COMPANY' : '' }));
  S.counters = []; S.oplogs = [];
  if (empty) return;
  S.plans = [{ _id: 'FAKE_PLAN_1', _openid: 'FAKE_sales', salesOpenid: 'FAKE_sales', status: 'pending', orgUnit: '贸易分公司', schemeCode: 'FAKE-JH-001', customerName: 'FAKE_COMPANY', companyKey: 'FAKE_COMPANY', planDate: '2026-10-11',
    rows: [{ spec: 'FAKE_螺纹钢 HRB400 Φ25', weight: 12.5 }], trucks: [{ plate: 'FAKE晋A1' }, { plate: 'FAKE晋A2' }], logs: [], costPrice: 999999 }];
}
const call = (role, a, d) => { as('FAKE_' + role); return api.main(Object.assign({ action: a || 'qTaskIndex' }, d || {})); };
const api = load('cloudfunctions/api/index.js');
const unwrap = async (role, a, d) => { const r = await call(role, a, d); if (!r || !r.ok) throw new Error((r && r.msg) || '无权限或不存在'); return r.data; };

(async () => {
  console.log('\n【d1784】任务中心页');
  global.getCurrentPages = () => [];
  global.wx._store = {};
  const navs = [];
  global.wx.navigateTo = o => { navs.push(o.url); if (o.success) o.success(); if (o.complete) o.complete(); };
  global.wx.getDeviceInfo = () => ({ benchmarkLevel: 30 });
  global.wx.stopPullDownRefresh = () => {};
  const page = async (role, srv) => {
    global.wx._store = {}; global.wx.setStorageSync('user_role', role);
    const pg = mkPage('pages/taskcenter/index.js', { call: srv || ((a, d) => unwrap(role, a, d)), me: S.users.find(u => u.role === role) });
    pg.onLoad({}); await settle(); return pg;
  };

  console.log('\n① 各岗位进页');
  seed();
  const boss = await page('boss');
  ok(boss.data.ready && !boss.data.err && boss.data.tiles.length === 5 && boss.data.tiles.map(t => t.g).join() === 'mine,waiting,started,exception,completed', '★ 1784-1 五格数格顺序 该我办/等别人办/已开始/有异常/已完成');
  const total = g => boss.data.tiles.find(t => t.g === g).n;
  ok(boss.data.tiles.filter(t => t.er).length === 1 && boss.data.tiles.find(t => t.er).g === 'exception', '1784-2 只有「有异常」格带红染标记');
  ok(boss.data.bars.length === 4 && boss.data.bars.every(b => b.g !== boss.data.cur), '★ 1784-3 当前组外的四组折成玻璃条');
  const sales = await page('sales');
  const row = [].concat(...['mine', 'waiting', 'started', 'exception', 'completed'].map(g => { sales.pickGroup({ currentTarget: { dataset: { g } } }); return sales.data.list; })).find(x => x.objectId === 'FAKE_PLAN_1');
  ok(!!row && row.title.indexOf('螺纹钢') >= 0 && row.party.indexOf('FAKE-JH-001') >= 0 && row.tons === '12.500', '★ 1784-4 业务经理的计划卡：规格、客户·单号、吨数来自服务端（' + JSON.stringify(row && { t: row.title, p: row.party, w: row.tons }) + '）');
  ok(!JSON.stringify(sales.data).includes('999999'), '★ 1784-5 页面数据不带进价');
  const wx = await page('wenxi');
  ok(wx.data.deny === true && !wx.data.list.length, '★ 1784-6 闻喜库直进也给「无权限」，不拉任务');

  console.log('\n② 直达');
  const gi = ['mine', 'waiting', 'started', 'exception', 'completed'].find(k => { sales.pickGroup({ currentTarget: { dataset: { g: k } } }); return sales.data.list.some(x => x.objectId === 'FAKE_PLAN_1'); });
  const idx = sales.data.list.findIndex(x => x.objectId === 'FAKE_PLAN_1');
  global.wx.setStorageSync('user_role', 'sales');
  navs.length = 0; sales.open({ currentTarget: { dataset: { i: idx } } }); await settle();
  ok(navs.length === 1 && /^\/pages\/detail\/index\?plan=FAKE_PLAN_1&from=task$/.test(navs[0]), '★ 1784-7 点计划卡进详情页（' + (navs[0] || '没跳') + '）');

  console.log('\n②b 各岗位分组与条数、客户隔离、其他类型落点');
  seed();
  S.plans.push({ _id: 'FAKE_PLAN_OTHER', _openid: 'FAKE_OTHER', salesOpenid: 'FAKE_OTHER', status: 'pending', orgUnit: '电商分公司', schemeCode: 'FAKE-JH-OTHER', customerName: 'FAKE_OTHER_CO', companyKey: 'FAKE_OTHER_CO', rows: [], trucks: [], logs: [] });
  S.customer_stock_jobs = [{ _id: 'FAKE_CS_1', direction: 'in', status: 'keeper_export', company: 'FAKE_COMPANY', companyKey: 'FAKE_COMPANY', rows: [{ spec: 'FAKE_线材', weight: 3 }, { spec: 'FAKE_线材2', weight: 2 }], logs: [] }];
  S.pendingReassign = [{ _id: 'FAKE_PR_1', status: 'pending' }];
  let ag0; const grp = pg => ['mine', 'waiting', 'started', 'exception', 'completed'].reduce((m, k) => { pg.pickGroup({ currentTarget: { dataset: { g: k } } }); m[k] = pg.data.list.map(x => x.objectId); return m; }, {});
  const keeper = await page('keeper'), kg = grp(keeper);
  const allK = [].concat(...Object.values(kg));
  ok(allK.indexOf('FAKE_CS_1') >= 0, '★ 1784-17 库管：旧存货任务在分组里（' + JSON.stringify(kg) + '）');
  const csG = Object.keys(kg).find(k => kg[k].indexOf('FAKE_CS_1') >= 0);
  keeper.pickGroup({ currentTarget: { dataset: { g: csG } } });
  const csRow = keeper.data.list.find(x => x.objectId === 'FAKE_CS_1');
  ok(csRow && csRow.tons === '5.000' && csRow.steps.length === 5, '★ 1784-18 客户存货卡：吨数 5.000（行重量和）、步骤条 5 段（' + JSON.stringify(csRow && { t: csRow.tons, s: csRow.steps }) + '）');
  global.wx.setStorageSync('user_role', 'keeper'); navs.length = 0;
  keeper.open({ currentTarget: { dataset: { i: keeper.data.list.findIndex(x => x.objectId === 'FAKE_CS_1') } } }); await settle();
  ok(navs.length === 1 && /\/pages\/detail\/index\?cs=FAKE_CS_1/.test(navs[0]), '★ 1784-19 点客户存货卡进详情 cs（' + (navs[0] || '没跳') + '）');
  const guest = await page('guest'), gg = grp(guest), allG = [].concat(...Object.values(gg));
  console.log('   客户分组', JSON.stringify(gg), '运维分组', JSON.stringify(ag0 = grp(await page('admin'))));
  ok(allG.indexOf('FAKE_PLAN_OTHER') < 0 && !JSON.stringify(guest.data).includes('999999') && !JSON.stringify(guest.data).includes('FAKE_OTHER_CO'), '★ 1784-21 客户页不含别家公司、不含内部价');
  S.users.push({ _id: 'FAKE_PEND_USER', _openid: 'FAKE_PEND', name: 'FAKE_待审人', role: 'sales', status: 'pending', phoneVerified: true, orgUnit: '贸易分公司' });
  S.unit_stock_jobs = [{ _id: 'usj_FAKE_OWN', createdBy: 'FAKE_sales', unit: '贸易分公司', direction: 'out', status: 'pending_approval', rows: [], rev: 0 }];
  const bossB = await page('boss'), bg = grp(bossB), bAll = [].concat(...Object.values(bg));
  const uk = Object.keys(bg).find(k => bg[k].indexOf('FAKE_PEND_USER') >= 0);
  console.log('   领导分组', JSON.stringify(bg));
  ok(!!uk, '★ 1784-22 注册审批任务进领导的分组');
  global.wx.setStorageSync('user_role', 'boss'); navs.length = 0;
  if (uk) { bossB.pickGroup({ currentTarget: { dataset: { g: uk } } }); const r = bossB.data.list.find(x => x.objectId === 'FAKE_PEND_USER');
    bossB.open({ currentTarget: { dataset: { i: bossB.data.list.indexOf(r) } } }); await settle();
    ok(!!r.parent && navs.length <= 1 && navs[0] === '/pages/approve/index', '★ 1784-22b 没有逐条落点的类型只落服务端给的父页，不编页面（' + r.parent + ' → ' + (navs[0] || '页签/首页') + '）'); }
  // 异常组：来源单据上本岗看得到的现成字段才出原因 / 差额；没有就不出（不编数）
  S.orders = [
    { _id: 'FAKE_ORD_OUT', mode: 'out', code: 'FAKE-CK-001', date: '2026-10-09', customerName: 'FAKE_COMPANY', orgUnit: '贸易分公司', items: [{ spec: 'FAKE_HRB400E Φ20', weight: 20.5, truck: 'FAKE晋A1', price: 4321 }, { spec: 'FAKE_HRB400E Φ25', weight: 9.34, truck: 'FAKE晋A2', price: 4321 }], exported: true, ticketNo: 'FAKE_T1', exception: true, excType: '过磅差异', excNote: 'FAKE_内部备注', costPrice: 'FAKE_COST', logs: [] },
    { _id: 'FAKE_ORD_OUT2', mode: 'out', code: 'FAKE-CK-002', date: '2026-10-10', customerName: 'FAKE_COMPANY', orgUnit: '贸易分公司', items: [{ spec: 'FAKE_HRB500 Φ16', weight: 5, truck: 'FAKE晋C1' }], exported: true, ticketNo: 'FAKE_T2', logs: [] },
    { _id: 'FAKE_ORD_IN', mode: 'in', code: 'FAKE-RK-001', date: '2026-10-08', supplierName: 'FAKE_SUP', orgUnit: '贸易分公司', items: [{ spec: 'FAKE_线材', weight: 6, truck: 'FAKE晋B1', price: 3000 }], logs: [] }
  ];
  S.diff_cases = [
    { _id: 'cy_FAKE_1', bizType: 'order', bizId: 'FAKE_ORD_OUT', bizCode: 'FAKE-CK-001', kind: '超账面出库', status: 'open', spec: 'FAKE_HRB400E Φ20', sources: { ledgerW: 10, outW: 10.12 }, companyKey: 'FAKE_COMPANY', customerOpenid: 'FAKE_guest', events: [], rev: 1 },
    { _id: 'cy_FAKE_2', bizType: 'custstock', bizId: 'FAKE_CS_1', bizCode: 'FAKE-CS', kind: '少', status: 'open', spec: 'FAKE_线材', sources: { customer: 1, unit: '吨' }, companyKey: 'FAKE_COMPANY', customerOpenid: 'FAKE_guest', events: [], rev: 1 },
    { _id: 'cy_FAKE_3', bizType: 'order', bizId: 'FAKE_ORD_OUT', bizCode: 'FAKE-CK-001', kind: '车辆不匹配', status: 'open', spec: 'FAKE_HRB400E Φ25', sources: { apply: 'FAKE晋A1', seen: 'FAKE晋A9' }, companyKey: 'FAKE_COMPANY', customerOpenid: 'FAKE_guest', events: [], rev: 1 }
  ];
  S.customer_stock_jobs[0].costPrice = 'FAKE_COST'; S.customer_stock_jobs[0].code = 'FAKE-CS-001'; S.customer_stock_jobs[0].date = '2026-10-07';
  S.customer_stock_jobs[0].rows[0].price = 'FAKE_PRICE';
  const keeper2 = await page('keeper'), kAll = [].concat(...['mine', 'waiting', 'started', 'exception', 'completed'].map(g => { keeper2.pickGroup({ currentTarget: { dataset: { g } } }); return keeper2.data.list.map(x => Object.assign({ g }, x)); }));
  const kOut = kAll.find(x => x.taskType === 'order' && x.objectId === 'FAKE_ORD_OUT'), kOut2 = kAll.find(x => x.taskType === 'order' && x.objectId === 'FAKE_ORD_OUT2'), kIn = kAll.find(x => x.taskType === 'order' && x.objectId === 'FAKE_ORD_IN');
  ok(!!kOut && kOut.type === '出库单' && kOut.title === 'FAKE_HRB400E Φ20' && kOut.party === 'FAKE_COMPANY　FAKE-CK-001' && kOut.tons === '29.840' && kOut.cells.map(c => c.k).join() === '吨数,车数,日期' && kOut.cells[1].v === '2' && kOut.day === '10-09',
    '★ 1784-26 order 分支：出库单卡面 类型名/品名规格/客户·单号/吨数/车数/日期（' + JSON.stringify(kOut && { ty: kOut.type, t: kOut.title, p: kOut.party, w: kOut.tons, c: kOut.cells }) + '）');
  ok(!!kIn && kIn.type === '入库单' && kIn.icon === 'box' && kIn.steps.length === 2 && kIn.steps[0] === 'cu' && kOut.icon === 'scale' && kOut2.steps.length === 5 && kOut2.steps.filter(x => x === 'cu').length === 1 && kOut2.steps.indexOf('cu') === 1 && kOut.steps.length === 0, '★ 1784-27 order 分支：入库单画 2 段条（待采购结算＝第 1 段）、图标 box；出库单 5 段条停在「现场核实」（第 2 段）、异常的出库单不画条（' + JSON.stringify([kIn && kIn.steps, kOut2 && kOut2.steps, kOut && kOut.steps]) + '）');
  const kEx = kAll.filter(x => x.g === 'exception'), exOrd = kEx.find(x => x.objectId === 'FAKE_ORD_OUT'), exDiff = kEx.find(x => x.objectId === 'cy_FAKE_1'), exDiff3 = kEx.find(x => x.objectId === 'cy_FAKE_3');
  ok(!!exOrd && exOrd.reason === '过磅差异' && exOrd.gap === '' && !!exDiff && exDiff.reason === '超账面出库' && exDiff.gap === '0.120' && !!exDiff3 && exDiff3.reason === '车辆不匹配' && exDiff3.gap === '',
    '★ 1784-28 异常卡原因与差额：order 取 excType、diff_cases 取 kind，差额只在件里记了账面与出库两个吨数时取其差；没记的差额为空（' + JSON.stringify(kEx.map(x => [x.objectId, x.reason, x.gap])) + '）');
  ok(!JSON.stringify(keeper2.data).includes('FAKE_内部备注'), '1784-28b 自由文字备注（excNote）不下发');
  const gst = await page('guest'), gAll = [].concat(...['mine', 'waiting', 'started', 'exception', 'completed'].map(g => { gst.pickGroup({ currentTarget: { dataset: { g } } }); return gst.data.list.map(x => Object.assign({ g }, x)); }));
  const gJ = JSON.stringify(gst.data), gD1 = gAll.find(x => x.objectId === 'cy_FAKE_2' && x.g === 'exception'), gD0 = gAll.find(x => x.objectId === 'cy_FAKE_1' && x.g === 'exception'), gCs = gAll.find(x => x.taskType === 'custstock');
  ok(!!gD1 && gD1.reason === '少' && gD1.gap === '' && (!gD0 || (gD0.reason === '' && gD0.gap === '')), '★ 1784-29 客户：能看的差异类型才给原因，内部类型原因空、差额一律空（' + JSON.stringify(gAll.filter(x => x.g === 'exception').map(x => [x.objectId, x.reason, x.gap])) + '）');
  ok(!!gCs && gCs.tons === '5.000' && gCs.party === 'FAKE_COMPANY' + '　FAKE-CS-001' && !/FAKE_COST|FAKE_PRICE|FAKE_内部备注|9999|FAKE_OTHER|FAKE-CK-001|FAKE_SUP/.test(gJ) && !gAll.some(x => x.taskType === 'order'),
    '★ 1784-30 custstock 分支（客户）：只拿白名单卡面字段，不含进价 / 售价 / 内部备注、看不到出入库单（' + JSON.stringify(gCs && { t: gCs.tons, p: gCs.party }) + '）');
  // 问1123 退回一：客户任务行不得带账标 bk（集采／本部是内部账）——服务端对 guest 把 stockOwner 置空，页面层 bk 恒空；带反证
  ok(gAll.length > 0 && gAll.every(x => x.bk === ''), '★ 1784-30c 客户任务行 bk 恒空（不露账本）');
  { const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8'), pat = /stockOwner: me\.role === 'guest' \? '' : String\(doc\.stockOwner \|\| ''\)/;
    ok(pat.test(src) && !pat.test(src.replace("stockOwner: me.role === 'guest' ? '' : String(doc.stockOwner || '')", "stockOwner: String(doc.stockOwner || '')")), '★ 1784-30d 服务端任务行对 guest 不下发 stockOwner（反证：撤掉守卫即红）'); }
  const KEYS = 'key,taskType,objectId,parent,icon,tone,type,title,party,tons,day,cells,steps,reason,gap,status,btn,owner,group,bk'.split(',').sort().join();
  ok(gAll.length > 0 && gAll.every(x => Object.keys(x).filter(k => k !== 'g').sort().join() === KEYS), '1784-30b 页面每条卡只有白名单键（' + (gAll[0] && Object.keys(gAll[0]).join()) + '）');

  // 页面层反证：服务端若多下发了内部字段，页面也不能带进渲染数据
  const leaky = async () => { const d = await unwrap('guest', 'qTaskIndex', { limit: 50 }); Object.values(d.groups).forEach(g => (g.rows || []).forEach(r => { r.costPrice = 'FAKE_LEAK_COST'; r.price = 'FAKE_LEAK_PRICE'; r.companyKey = 'FAKE_LEAK_OTHER_CO'; r.excNote = 'FAKE_LEAK_NOTE'; })); return d; };
  const lk = await page('guest', async () => leaky());
  let lkJ = '', lkN = 0;
  ['mine', 'waiting', 'started', 'exception', 'completed'].forEach(g => { lk.pickGroup({ currentTarget: { dataset: { g } } }); lkJ += JSON.stringify(lk.data); lkN += lk.data.list.length; });
  ok(lk.data.ready && lkN > 0 && !/FAKE_LEAK/.test(lkJ), '★ 1784-5b 页面层：服务端多给 costPrice / price / companyKey / 备注，页面渲染数据也不带');
  const leakS = await page('sales', async () => { const d = await unwrap('sales', 'qTaskIndex', { limit: 50 }); Object.values(d.groups).forEach(g => (g.rows || []).forEach(r => { r.costPrice = 'FAKE_LEAK_COST'; })); return d; });
  let lsJ = '', lsN = 0;
  ['mine', 'waiting', 'started', 'exception', 'completed'].forEach(g => { leakS.pickGroup({ currentTarget: { dataset: { g } } }); lsJ += JSON.stringify(leakS.data); lsN += leakS.data.list.length; });
  ok(lsN > 0 && !/FAKE_LEAK/.test(lsJ), '1784-5c 页面层：业务经理页同样不带多给的进价');

  // 页面层：别家公司的卡不会被页面自己造出来——客户页的卡集合严格等于服务端回的卡集合
  const srvIds = async () => { const d = await unwrap('guest', 'qTaskIndex', { limit: 50 }); return [].concat(...Object.values(d.groups).map(g => (g.rows || []).map(r => g.rows && r.taskType + '|' + r.objectId))).sort().join(); };
  const pgIds = [].concat(...['mine', 'waiting', 'started', 'exception', 'completed'].map(g => { gst.pickGroup({ currentTarget: { dataset: { g } } }); return gst.data.list.map(x => x.key); })).sort().join();
  ok(pgIds === await srvIds() && !/FAKE_PLAN_OTHER/.test(pgIds), '★ 1784-21b 页面层：客户页的卡集合与服务端回的完全相同，没有别家公司的卡');

  // 加载更多：游标续取、切组不串、到头收起
  seed();
  S.plans = []; for (let i = 0; i < 120; i++) S.plans.push({ _id: 'FAKE_PL_' + String(i).padStart(3, '0'), _openid: 'FAKE_sales', salesOpenid: 'FAKE_sales', status: 'pending', orgUnit: '贸易分公司', schemeCode: 'FAKE-JH-' + i, customerName: 'FAKE_COMPANY', companyKey: 'FAKE_COMPANY', planDate: '2026-10-11', rows: [{ spec: 'FAKE_规格', weight: 1 }], trucks: [], logs: [] });
  const bp = await page('boss');
  const mineCnt = () => bp.data.list.length, ids = () => bp.data.list.map(x => x.key);
  ok(mineCnt() === 50 && bp.data.more === true && bp.data.headN === '120', '★ 1784-31 首批 50 条、总数 120、出「加载更多」（' + mineCnt() + ' / ' + bp.data.headN + '）');
  bp.loadMore(); await settle();
  ok(mineCnt() === 100 && bp.data.more === true && new Set(ids()).size === 100, '★ 1784-32 游标续取一批：100 条不重不漏');
  bp.loadMore(); await settle();
  ok(mineCnt() === 120 && bp.data.more === false && new Set(ids()).size === 120 && ids().slice().sort().join() === ids().join(), '★ 1784-33 续取到头：120 条、「加载更多」收起、顺序与服务端一致');
  const bp2 = await page('boss');
  bp2.loadMore(); bp2.pickGroup({ currentTarget: { dataset: { g: 'waiting' } } }); await settle();
  ok(bp2.data.cur === 'waiting' && bp2.data.list.length === 0 && bp2.data.more === false && bp2._rows.mine.length === 50, '★ 1784-34 续取在途切组：不把 mine 的卡串进 waiting，mine 缓存也不被半截覆盖');
  bp2.pickGroup({ currentTarget: { dataset: { g: 'mine' } } });
  ok(bp2.data.list.length === 50 && bp2.data.more === true, '1784-34b 切回 mine 仍是原来 50 条、续取入口还在');
  let stale = false;
  const bp3 = await page('boss', async (a, d) => { if (d && d.cursor) { stale = true; throw new Error('任务已变化，请刷新列表后重试'); } return unwrap('boss', a, d); });
  bp3.loadMore(); await settle();
  ok(stale && bp3.data.list.length === 50 && bp3.data.more === true && bp3._more === false, '1784-35 续取失败（快照已变）：保留已有 50 条，续取入口还在，可再触底重试');

  // 卡面静态：异常卡结构、降级帧、图标与类型色齐全
  const exCard = rd('pages/taskcenter/index.wxml'), wxss = rd('pages/taskcenter/index.wxss'), pjs = rd('pages/taskcenter/index.js');
  ok(/class="rs"><view class="dot e">/.test(exCard) && /差额/.test(exCard) && /class="own er"/.test(exCard) && /class="pill er s"[^>]*>[\s\S]*?处理/.test(exCard), '1784-23 异常卡结构：红点原因行、差额数格、责任岗位章、「处理」钮');
  ok(!/to-lite|backdrop/.test(pjs) && /\.lite \.gl\{[^}]*backdrop-filter:none/.test(wxss) && /\.lite \.gl\.gr\{[^}]*#F0D6CF/.test(wxss) && /\.lite \.ci\{[^}]*background:var\(--d\)/.test(wxss) && /\.lite \.pill,\.lite \.pill\.er\{[^}]*color:var\(--cel-ink\)/.test(wxss), '1784-24 降级帧：玻璃 / 红染 / 图标块 / 胶囊钮全部换不透明近似色（值同定稿图 .lite）');
  const icons = Array.from(new Set((pjs.match(/\['(truck|scale|doc|check|box|tag|pen)', '(plan|io|set|app|inv|quo)'/g) || []).concat(["['box', 'io'"]))), usedI = new Set(), usedT = new Set();
  icons.forEach(m => { const x = m.match(/'(\w+)', '(\w+)'/); if (x) { usedI.add(x[1]); usedT.add(x[2]); } });
  ok(usedI.size >= 6 && Array.from(usedI).every(i => new RegExp('\\.ic-' + i + '\\{[^}]*data:image/svg\\+xml;base64,').test(wxss)) && Array.from(usedT).every(t => new RegExp('\\.t-' + t + '\\{[^}]*--m:').test(wxss)), '1784-24b 用到的线形图标（' + Array.from(usedI).join('/') + '）与类型色（' + Array.from(usedT).join('/') + '）在 wxss 里都有定义');
  ok(!/tabbar|tab-bar|<tabbar/i.test(exCard), '1784-25 二级页不画页签条');

  console.log('\n③ 空 / 失败 / 无权限 / 刷新');
  seed(true);
  const em = await page('boss');
  ok(em.data.ready && !em.data.list.length && em.data.tiles.every(t => t.n === '0'), '★ 1784-8 空库：五格全 0、列表空');
  seed(); S.__throwOn = { plans: 'FAKE_TIMEOUT' };
  const un = await page('boss');
  ok(un.data.ready && un.data.tiles.some(t => t.n === '未知') && un.data.gstate !== undefined, '★ 1784-9 某来源读失败：对应格「未知」不写 0');
  let down = true;
  const ne = await page('boss', async () => { if (down) { const e = new Error('网络'); e.kind = 'net'; throw e; } return unwrap('boss', 'qTaskIndex', { limit: 50 }); });
  ok(ne.data.err === true, '★ 1784-10 整页读取失败：出重试');
  down = false; seed(); ne.retry(); await settle();
  ok(ne.data.err === false && ne.data.ready, '1784-11 点重试后恢复');
  const dn = await page('boss', async () => { const e = new Error('无权限或不存在'); throw e; });
  ok(dn.data.deny === true, '★ 1784-12 服务端回无权限：出无权限块');
  navs.length = 0; down = false;
  sales._left = true; S.plans = []; sales.onShow(); await settle();
  ok(sales.data.tiles.every(t => t.n === '0'), '★ 1784-13 从单据返回 onShow 静默刷新');

  console.log('\n④ 入口');
  const mj = rd('pages/mine/index.js'), mx = rd('pages/mine/index.wxml');
  // 问911（用户 11-11「全不要这几个功能了，去掉」）：「我的」页不再有任务中心入口，也不再取任务中心数
  const gone = (j, x) => !/goTaskCenter|loadTaskCenter|tcShow|tcN\b|任务中心（项）/.test(j + x);   // 问1263（用户 11-21 令，晚于问911）：任务中心并进「我的待办」五状态数格，头部格仍不要；故不再禁路由，改下面一条要求直达 goTc
  ok(gone(mj, mx), '★ 1784-14 「我的」页（问911）：任务中心入口与取数都不在');
  ok(!gone(mj + "\nloadTaskCenter(role) {}", mx), '1784-14 反证：把 loadTaskCenter 加回去 → 红');
  ok(/goTc\(e\) \{ go\('navigateTo', '\/pages\/taskcenter\/index\?g=/.test(mj) && /bindtap="goTc"/.test(mx), '★ 1784-14b 「我的」页（问1263）：五状态数格经 goTc 直达任务中心对应筛选');
  ok(!gone(mj, mx + '<view bindtap="goTaskCenter">任务中心（项）</view>'), '1784-15 反证：把任务中心格加回 wxml → 红');

  console.log('\n⑤ 差异件与卡面公司名');
  // 1784-40～42：入库单 / 出库单卡面公司名、客户差异件范围、差额只给能看内部差异的岗
  const rowsOf = async (role) => { const d = await unwrap(role, 'qTaskIndex', { limit: 50 }); return [].concat(...Object.values(d.groups).map(g => g.rows || [])); };
  const OBJ = (id, mode, extra) => Object.assign({ _id: id, mode, code: 'FAKE-' + id, date: '2026-10-08', orgUnit: '贸易分公司', items: [{ spec: 'FAKE_线材', weight: 6, truck: 'FAKE晋B1' }], logs: [] }, extra);
  S.orders = [OBJ('FAKE_IN_NONE', 'in'), OBJ('FAKE_IN_SUP', 'in', { supplier: 'FAKE_SUPPLIER_X' }), OBJ('FAKE_OUT_NONE', 'out', { exported: true, ticketNo: 'FAKE_T9' })];
  const kRows = await rowsOf('keeper'), pOf = id => { const r = kRows.find(x => x.taskType === 'order' && x.objectId === id); return r ? r.party : undefined; };
  ok(pOf('FAKE_IN_NONE') === '' && pOf('FAKE_IN_SUP') === 'FAKE_SUPPLIER_X' && pOf('FAKE_OUT_NONE') === '' && !JSON.stringify(kRows).includes('未填公司的客户'),
    '★ 1784-40 入库单无 party/supplier→空串、有 supplier→给 supplier、出库单无公司名→空串，绝不出「未填公司的客户」（' + JSON.stringify([pOf('FAKE_IN_NONE'), pOf('FAKE_IN_SUP'), pOf('FAKE_OUT_NONE')]) + '）');
  const dc = (id, kind, extra) => Object.assign({ _id: id, bizType: 'order', bizId: 'FAKE_OUT_NONE', bizCode: 'FAKE-X', kind, status: 'open', spec: 'FAKE_线材', sources: { ledgerW: 10, outW: 10.5 }, companyKey: 'FAKE_COMPANY', customerOpenid: 'FAKE_guest', events: [], rev: 1 }, extra);
  S.diff_cases = ['换批次', '批次超账面', '超账面出库', '少', '转人工'].map((k, i) => dc('cy_FAKE_G' + i, k));
  S.diff_cases[4].bizId = 'FAKE_OUT_MINE'; S.orders.push(OBJ('FAKE_OUT_MINE', 'out', { salesOpenid: 'FAKE_sales', customerName: 'FAKE_COMPANY', companyKey: 'FAKE_COMPANY', exported: true, ticketNo: 'FAKE_T8' }));
  const gIds = (await rowsOf('guest')).filter(x => x.taskType === 'diff_cases').map(x => x.objectId).filter((v, i, ar) => ar.indexOf(v) === i).sort().join();
  ok(gIds === 'cy_FAKE_G3,cy_FAKE_G4', '★ 1784-41 客户 qTaskIndex：换批次 / 批次超账面 / 超账面出库一行都不出，少、转人工照出（' + gIds + '）');
  const gapOf = async (role) => { const r = (await rowsOf(role)).find(x => x.objectId === 'cy_FAKE_G4'); return r ? r.gap : undefined; };
  const gs = await gapOf('sales'), gk = await gapOf('keeper');
  ok(gs === '' && gk === 0.5, '★ 1784-42 业务经理在本人经手单的转人工件上带 ledgerW/outW 也拿不到差额，库管照拿（业务经理=' + JSON.stringify(gs) + '，库管=' + JSON.stringify(gk) + '）');

  console.log(bad ? '\n❌ d1784 有 ' + bad + ' 处不对（共 ' + n + ' 项）' : '\n✅ d1784 全部通过（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
