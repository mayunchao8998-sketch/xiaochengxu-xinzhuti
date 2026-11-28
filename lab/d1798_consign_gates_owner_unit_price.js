// d1798 · 2026-10-15 审核裁定（寄存货收口 2～5）
//   2 planChangeRecheck 读不到计划货源：不按自营放行，走「证明不了」挂起（ovHold／待核）
//   3 单据全量点名了不在读权限内的货源：直接拒，不回别的池；有权只回该单位；不点名只回自营
//   4 寄存计划的审批单位＝货主单位（A 单位经理代录 B 单位寄存货：B 单位领导能批、A 单位领导不能批）；自营不变
//   5 寄存计划单价可不填（填了照存）；自营每行必填照旧；前端 pages/plan 校验同步放开
// 每项都有反证：用 load replace 把新逻辑换回旧写法，对应断言必须变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const SPEC = 'Φ20×12000', OWN = '物资贸易总部', TJ = '贸易分公司';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const inO = (id, w, owner) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: w, pieces: 0 }], totalWeight: w }, owner ? { stockOwner: owner, orgUnit: owner } : {});
const outO = (id, w, owner) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', date: '2026-09-02', voided: false, salesOpenid: 'o-sj', items: [{ spec: SPEC, weight: w, pieces: 0, salePrice: 3300 }], totalWeight: w }, owner ? { stockOwner: owner, orgUnit: owner } : {});
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__sent = [];
  S.users = [
    U('bt', 'boss', { name: '总领导', orgUnit: '公司领导' }),
    U('bh', 'boss', { name: '本部领导', orgUnit: OWN }),
    U('bj', 'boss', { name: '贸易领导', orgUnit: TJ }),
    U('sj', 'sales', { name: '贸易业务', orgUnit: TJ, unitStockSubmitUnits: [OWN], unitStockReadUnits: [OWN] }),
    U('sn', 'sales', { name: '集采无权业务', orgUnit: '集采分公司' }),   // 问1081-26：另一家寄存账单位（集采）的业务经理，对本部账没有读权；贸易分公司业务经理按问1025 本来就能读本部，不能再当「无权」
    U('a', 'admin', { name: '运维' })
  ];
  S.orders = [inO('in-self', 30), inO('in-hd', 10, OWN)];
  const CK = require('../cloudfunctions/api/arcalc').ckNorm('演练客户');
  S.cust_books = [{ _id: 'cb1798', ownerUnit: OWN, customerKey: CK, customerName: '演练客户', limitFen: 1e12, mgrOpenid: 'o-sj' }];   // 问1004-46：贸易分公司业务经理做本部业务，客户须是本部账里指定给他的名下客户
  S.cust_pays = [{ _id: 'cp1798', ownerUnit: OWN, customerKey: CK, customerName: '演练客户', amountFen: 1e12, payDate: '2026-11-01', reqId: 'd1798' }];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = [];
}
const say = r => !r ? 'undefined' : r.ok ? 'ok' : (r.verify ? '等运维核实' : '拒：' + r.msg);
const planEv = (w, owner, price, extra) => Object.assign({ action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self',
  truckNo: '晋A2' + String(Math.floor(Math.random() * 9000) + 1000), rows: [Object.assign({ cat: '螺纹钢', spec: SPEC, weight: w }, price === null ? {} : { quotePrice: price === undefined ? 3300 : price })] },
  owner ? { stockOwner: owner, payTerm: 'cash' } : {}, extra || {});
(async () => {
  console.log('\n【d1798】寄存货收口 2～5');
  const api = load('cloudfunctions/api/index.js');
  const call = (who, ev) => { as(who); return api.main(ev); };

  // ── 2 planChangeRecheck 货源读不到＝证明不了 ──
  console.log('— 2 货源读不到不放行');
  const rec = async (ap, inject, withOwner) => {
    reset();
    S.plans = [{ _id: 'P1', status: 'approved', stockOwner: OWN, rev: 1, schemeCode: 'JH-1', rows: [{ spec: SPEC, weight: 8 }] }];
    const me = S.users.find(u => u._openid === 'o-bt');
    const undo = Object.assign({ code: 'CK-1', orderId: 'o1', specs: [SPEC], schemeCode: 'JH-1' }, withOwner ? { owner: OWN } : {});
    if (inject) S.__throwNth = { col: 'plans', doc: true, when: w => w._id === 'P1' };
    const r = await ap._t.planChangeRecheck(me, { _id: 'R1' }, 'R1', 'P1', [{ spec: SPEC, weight: 8 }], undo);
    S.__throwNth = null;
    return { r: r, hold: !!(S.plans[0] && S.plans[0].ovHold) };
  };
  // 自营 30 吨、寄存只有 10 吨；改后 8 吨对寄存也不超，所以「读得到」时放行是对的；读不到时若按自营算也放行——但那是拿错了池
  // 为了让「按自营放行」看得见，把寄存货压到 5 吨：寄存 5 吨 < 改后 8 吨，只有拿自营 30 吨才会放行
  const rec2 = async (ap, inject, withOwner) => {
    reset(); S.orders = [inO('in-self', 30), inO('in-hd', 5, OWN), outO('o1', 8, OWN)];
    S.plans = [{ _id: 'P1', status: 'approved', stockOwner: OWN, rev: 1, schemeCode: 'JH-1', rows: [{ spec: SPEC, weight: 8 }] }];
    const me = S.users.find(u => u._openid === 'o-bt');
    const undo = Object.assign({ code: 'CK-1', orderId: 'o1', specs: [SPEC], schemeCode: 'JH-1' }, withOwner ? { owner: OWN } : {});
    if (inject) S.__throwNth = { col: 'plans', doc: true, when: w => w._id === 'P1' };
    let r; try { r = await ap._t.planChangeRecheck(me, { _id: 'R1' }, 'R1', 'P1', [{ spec: SPEC, weight: 8 }], undo); } catch (e) { r = { threw: e.message }; }
    S.__throwNth = null;
    return { r: r, hold: !!(S.plans[0] && S.plans[0].ovHold) };
  };
  void rec;
  const a1 = await rec2(api, true, false);
  ok(a1.r && a1.r.ok === false && a1.hold, '1 老申请（undo 没带货源）重读计划失败：不放行，计划挂 ovHold 等运维核实（' + say(a1.r) + '；ovHold=' + a1.hold + '）');
  const a2 = await rec2(api, false, false);
  ok(a2.r && a2.r.ok === false, '2 对照：读得到货源（寄存 5 吨 < 改后 8 吨）→ 照常判超（' + say(a2.r) + '）');
  const a3 = await rec2(api, true, true);
  ok(a3.r && a3.r.ok === false, '3 undo 已带货源（批准当时事务内读到的）：不重读计划，仍按寄存判超；读故障对它没影响（' + say(a3.r) + '）');
  reset(); S.orders = [inO('in-self', 30), inO('in-hd', 10, OWN), outO('o1', 8, OWN)];
  S.plans = [{ _id: 'P1', status: 'approved', stockOwner: OWN, rev: 1, schemeCode: 'JH-1', rows: [{ spec: SPEC, weight: 8 }] }];
  { const me = S.users.find(u => u._openid === 'o-bt');
    const r = await api._t.planChangeRecheck(me, { _id: 'R1' }, 'R1', 'P1', [{ spec: SPEC, weight: 8 }], { code: 'CK-1', orderId: 'o1', specs: [SPEC], schemeCode: 'JH-1', owner: OWN });
    ok(r === null, '4 寄存 10 吨、改后 8 吨、undo 带货源：正常放行（返回 null）（' + say(r) + '）'); }
  const apiOld = load('cloudfunctions/api/index.js', { replace: [{ from: 'catch (e) { planOwner = null; } }', to: "catch (e) { planOwner = ''; } }" }] });
  const b1 = await rec2(apiOld, true, false);
  ok(b1.r === null, '5 反证：读不到改回按自营算，拿自营 30 吨余量放行（返回 ' + say(b1.r) + '）→ 断言 1 会红');

  // ── 3 单据全量点名货源 ──
  console.log('— 3 qOrders 点名货源');
  reset(); S.orders = [inO('in-self', 30), inO('in-hd', 10, OWN), outO('o-s', 3), outO('o-h', 2, OWN)];
  let r = await call('o-sn', { action: 'qOrders', stockOwner: OWN });
  ok(r.ok === false && r.msg === '无权限或不存在', '6 无权点名本部：直接拒，同「无权限或不存在」（' + say(r) + '）');
  r = await call('o-sj', { action: 'qOrders', stockOwner: OWN });
  ok(r.ok && r.data.length === 2 && r.data.every(o => o.stockOwner === OWN) && r.data.filter(o => o.mode === 'in').length === 1 && r.data.filter(o => o.mode === 'out').length === 1, '7 有权点名本部：只回本部寄存的单（本单位寄存入库 1 张＋出库 1 张，10-29 本单位业务经理可看本单位寄存入库；实得 ' + (r.ok && r.data.length) + ' 张）');
  r = await call('o-sj', { action: 'qOrders' });
  // 问1081-26：贸易分公司是自营单位（FULL_UNITS），其业务经理看自营入库（salesSeesInbound），所以不点名回自营 入库 1＋出库 1＝2 张，仍一张寄存单都不带
  ok(r.ok && r.data.length === 2 && r.data.every(o => !o.stockOwner) && r.data.filter(o => o.mode === 'in').length === 1 && r.data.filter(o => o.mode === 'out').length === 1, '8 不点名：只回自营（入库 1＋出库 1，共 ' + (r.ok && r.data.length) + ' 张，一张寄存单都不带）');
  r = await call('o-sn', { action: 'qOrders' });
  ok(r.ok && r.data.every(o => !o.stockOwner), '9 无权的人不点名：照旧只回自营');
  const apiN3 = load('cloudfunctions/api/index.js', { drop: ["if (!extWantQ) { if (wantOwnerQ && !ownerReadOk(me, wantOwnerQ)) return fail(NOPE_MSG); }"] });
  r = await (async () => { reset(); as('o-sn'); return apiN3.main({ action: 'qOrders', stockOwner: OWN }); })();
  ok(r.ok === true && r.data.every(o => !o.stockOwner), '10 反证：去掉拒绝那句，无权点名退回自营单据（旧行为，调用方会把自营当成本部的货）→ 断言 6 会红');

  // ── 4 寄存计划的审批单位 ──
  console.log('— 4 审批单位＝货主单位');
  reset();
  r = await call('o-sj', planEv(5, OWN));
  ok(r.ok === true, '11 贸易业务经理代录本部寄存货计划 5 吨（' + say(r) + '）');
  const pC = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  ok(pC && pC.stockOwner === OWN && pC.orgUnit === TJ, '12 计划：货源＝本部，录入人单位＝贸易（orgUnit 不动）');
  const sentTxt = JSON.stringify(S.__sent || []);
  ok(sentTxt.indexOf('o-bh') >= 0 && sentTxt.indexOf('o-bt') >= 0 && sentTxt.indexOf('o-bj') < 0, '13 待审批通知：本部领导和公司领导收到，贸易领导没有（通知与审批同判据）');
  r = await call('o-bj', { action: 'reviewPlan', id: String(pC._id), pass: true });
  ok(r.ok === false && r.msg === '无权限或不存在' && S.plans.find(p => p._id === pC._id).status === 'pending', '14 贸易领导（录入人所在单位）批不了（' + say(r) + '）');
  r = await call('o-bh', { action: 'qPlans', status: 'pending' });
  ok(r.ok && r.data.some(p => String(p._id) === String(pC._id)), '15 本部领导的待审批列表里有这张');
  r = await call('o-bj', { action: 'qPlans', status: 'pending' });
  ok(r.ok && !r.data.some(p => String(p._id) === String(pC._id)), '16 贸易领导的待审批列表里没有这张');
  r = await call('o-bh', { action: 'reviewPlan', id: String(pC._id), pass: true });
  ok(r.ok === true && S.plans.find(p => p._id === pC._id).status === 'approved', '17 本部领导（货主单位）能批（' + say(r) + '）');
  r = await call('o-sj', planEv(2, OWN));
  const pC2 = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  r = await call('o-bt', { action: 'reviewPlan', id: String(pC2._id), pass: true });
  ok(r.ok === true, '18 公司领导照样能批寄存计划（' + say(r) + '）');
  // 自营不变
  S.orders = [inO('in-self', 30), inO('in-hd', 10, OWN)];
  r = await call('o-sj', planEv(3));
  const pS = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  ok(pS && !pS.stockOwner && pS.orgUnit === TJ, '19 贸易业务经理提自营计划：orgUnit＝贸易');
  r = await call('o-bh', { action: 'reviewPlan', id: String(pS._id), pass: true });
  ok(r.ok === false && r.msg === '无权限或不存在', '20 自营计划：本部领导批不了（自营不变）（' + say(r) + '）');
  r = await call('o-bj', { action: 'reviewPlan', id: String(pS._id), pass: true });
  ok(r.ok === true, '21 自营计划：贸易领导批得了（自营不变）（' + say(r) + '）');
  const apiN4 = load('cloudfunctions/api/index.js', { replace: [{ from: 'if (!internal && !viaExt && !inPlanUnit(me, plan)) return fail(NOPE_MSG);', to: 'if (!internal && !viaExt && !inUnit(me, plan)) return fail(NOPE_MSG);' }] });
  reset(); as('o-sj'); r = await apiN4.main(planEv(5, OWN)); const pX = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  as('o-bj'); const rj = await apiN4.main({ action: 'reviewPlan', id: String(pX._id), pass: true });
  as('o-bh'); const rh = await apiN4.main({ action: 'reviewPlan', id: String(pX._id), pass: true });
  ok(rj.ok === true || rh.ok === false, '22 反证：审批判据改回 inUnit（按录入人单位），贸易领导批得了（' + say(rj) + '）、本部领导批不了（' + say(rh) + '）→ 断言 14／17 会红');

  // ── 5 寄存计划单价（问698-2 起：集采、本部＝带付款方式且不去钱的单位，寄存计划同自营每行必填；原 10-15「寄存可不填」只剩外部寄存／noMoney 单位，三家里已无）──
  console.log('— 5 单价');
  reset();
  r = await call('o-sj', planEv(4, OWN, null));
  ok(r.ok === false && /有 1 行没填单价/.test(r.msg || '') && !S.plans.length, '23 本部寄存计划不填单价：被拦，不落计划（' + say(r) + '）');
  r = await call('o-sj', planEv(1, OWN, 3300));
  const pP = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  ok(r.ok === true && pP && pP.rows[0].quotePrice === 3300, '24 寄存计划填了单价：照存 3300');
  r = await call('o-sj', planEv(2, '', null));
  ok(r.ok === false && /销售单价/.test(r.msg || ''), '25 自营计划不填单价：照旧被拦（' + say(r) + '）');
  // 老数据里已有没价的寄存计划（问698-2 之前提的）：批准建单同样被拦，不替他估价
  reset(); S.plans = [{ _id: 'PN', status: 'pending', stockOwner: OWN, rev: 1, orgUnit: TJ, salesOpenid: 'o-sj', customerName: '演练客户', mode: 'single', delivery: 'self', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 4 }] }];
  r = await call('o-bh', { action: 'reviewPlan', id: 'PN', pass: true });
  ok(r.ok === false && S.plans.find(p => p._id === 'PN').status === 'pending', '26 没价的老寄存计划批不了、仍待审批（' + say(r) + '）');
  // 反证：把闸放回「寄存可不填」（旧写法），对应断言必须变红
  const apiN5 = load('cloudfunctions/api/index.js', { replace: [{ from: "const npAll = e.lockMode === true ? '' : planPriceMsg(stockOwner, ", to: "const npAll = e.lockMode === true ? '' : (stockOwner ? () => '' : missingSalePrice)(" }] });
  reset(); as('o-sj'); r = await apiN5.main(planEv(4, OWN, null));
  ok(r.ok === true, '27 反证：提交闸放回「寄存可不填」，本部寄存不填价被放行（' + say(r) + '）→ 断言 23 会红');
  const apiN5b = load('cloudfunctions/api/index.js', { replace: [{ from: "const noPricePlan = qtyOnlyLock ? '' : planPriceMsg(plan.stockOwner, ", to: "const noPricePlan = qtyOnlyLock ? '' : (plan.stockOwner ? () => '' : missingSalePrice)(" }] });
  reset(); S.plans = [{ _id: 'PN', status: 'pending', stockOwner: OWN, rev: 1, orgUnit: TJ, salesOpenid: 'o-sj', customerName: '演练客户', mode: 'single', delivery: 'self', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 4 }] }];
  as('o-bh'); r = await apiN5b.main({ action: 'reviewPlan', id: 'PN', pass: true });
  ok(!(r.ok === false && S.plans.find(p => p._id === 'PN').status === 'pending'), '28 反证：审批建单闸放回「寄存可不填」，没价的寄存计划不再被拦（' + say(r) + '）→ 断言 26 会红');

  // ── 6 已撤单位反例（问1085：只剩集采、本部、贸易分公司）：不得被当有效货源放行 ──
  console.log('— 6 已撤单位当货源必拒');
  for (const ru of ['华东分公司', '天津分公司', '电商分公司']) {
    reset(); S.orders = [inO('in-self', 30), inO('in-r', 10, ru), outO('o-r', 2, ru)];
    r = await call('o-sj', { action: 'qOrders', stockOwner: ru });
    ok(r.ok === false && r.msg === '无权限或不存在', '35 已撤单位 ' + ru + ' 当货源点名查单：同「无权限或不存在」，不回任何单（' + say(r) + '）');
    r = await call('o-a', { action: 'qOrders', stockOwner: ru });
    ok(r.ok === false || !(r.data || []).some(o => o.stockOwner === ru), '36 运维点名 ' + ru + ' 也不把它当有效货源回单（' + say(r) + '）');
    reset(); r = await call('o-sj', planEv(5, ru));
    ok(r.ok === false && !S.plans.length, '37 以已撤单位 ' + ru + ' 当货源提寄存计划：被拒、不落计划（' + say(r) + '）');
  }

  // 前端 pages/plan 校验
  console.log('— 5b 前端计划页');
  const mk = (owners, ownerIdx, price, extra, ext) => {
    const calls = [];
    const pg = mkPage('pages/plan/index.js', { call: async (a, d) => { calls.push([a, d]); return []; }, askNotice: async () => true, alert: () => {}, me: { _openid: 'o_sales', role: 'sales' } });
    pg._showSummary = function () { calls.push(['summary']); };
    if (ext) pg._extConsign = true;
    pg.setData(Object.assign({ isStaff: true, isAdmin: false, customerName: '某客户', salesManager: '业务', projectName: '项目', addrRegion: ['山西省', '运城市', '盐湖区'], mode: 'single',
      owners: owners, ownerIdx: ownerIdx,
      cars: [{ prov: '晋', plateBody: 'A12345', driver: '王', driverPhone: '13800000000', driverIdNo: '140000000000000000', rows: [{ ok: true, cat: '螺纹钢', spec: SPEC, dia: 20, weight: 5, pieces: 0, quotePrice: price }] }] }, extra || {}));
    pg.submit();
    return { pg: pg, calls: calls };
  };
  const OW = [{ name: '', label: '自营' }, { name: OWN, label: OWN + '寄存' }];
  // 问1081-36：本部、集采寄存计划（带付款方式、不去钱）页面也拦，话术与服务端 23 一字不差（原 29「放行」是问698-2 之前的口径，已过期）
  reset(); const srvR = await call('o-sj', planEv(4, OWN, null));
  let f = mk(OW, 1, 0);
  ok(!!srvR.msg && f.pg.data.perr === srvR.msg && !f.calls.some(c => c[0] === 'summary'), '29 选了本部寄存、单价没填：页面拦住、不进核对摘要，话术与服务端拒绝句一字不差（页面「' + f.pg.data.perr + '」｜服务端「' + srvR.msg + '」）');
  f = mk([{ name: '', label: '自营' }, { name: '集采分公司', label: '集采分公司寄存' }], 1, 0);
  ok(f.pg.data.perr === '有 1 行没填单价，没单价不能出单' && !f.calls.some(c => c[0] === 'summary'), '29b 选了集采寄存、单价没填：同样拦、同一句（perr="' + f.pg.data.perr + '"）');
  f = mk(OW, 1, 3300);
  ok(!f.pg.data.perr && f.calls.some(c => c[0] === 'summary'), '29c 选了本部寄存、填了单价：放行进核对摘要');
  f = mk([{ name: '', label: '自营' }, { name: '甲建司', label: '甲建司寄存' }], 1, 0);
  ok(!f.pg.data.perr && f.calls.some(c => c[0] === 'summary'), '29d 选了不带付款方式的外部寄存单位、单价没填：页面放行（外部寄存仍可不填，2026-10-15）');
  f = mk(OW, 0, 0, null, true);
  ok(!/没填单价/.test(f.pg.data.perr || ''), '29e 外部单位寄存入口（_extConsign）单价没填：页面放行');
  f = mk(OW, 0, 0);
  ok(/没填单价/.test(f.pg.data.perr || ''), '30 自营、单价没填：页面照旧拦（perr="' + f.pg.data.perr + '"）');
  f = mk(OW, 0, 3300);
  ok(!f.pg.data.perr && f.calls.some(c => c[0] === 'summary'), '31 自营填了单价：照旧放行');
  f = mk(OW, 0, 0, { editPlanId: 'P9', editStockOwner: OWN, editMode: 'change' });
  ok(f.pg.data.perr === srvR.msg, '32 改一张本部寄存计划：单价没填也拦、同一句（perr="' + f.pg.data.perr + '"）');
  f = mk(OW, 1, 0, { editPlanId: 'P9', editStockOwner: '', editMode: 'change' });
  ok(/没填单价/.test(f.pg.data.perr || ''), '33 改一张自营计划（下拉停在寄存也不算）：单价没填照旧拦（perr="' + f.pg.data.perr + '"）');
  const fs = require('fs');
  const srcP = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/index.js'), 'utf8');
  const origRead = fs.readFileSync;
  const mutRun = (from, to, fn) => { fs.readFileSync = function (p, enc) { const t = origRead.apply(this, arguments); if (/pages[\\/]plan[\\/]index\.js$/.test(String(p)) && typeof t === 'string') return t.replace(from, to); return t; }; try { return fn(); } finally { fs.readFileSync = origRead; } };
  const NQ = "if (own && OUF.unitPayTerm(own)) {";
  const fbad = mutRun("const nq = consignPlan ? [] : good.filter", "const nq = good.filter", () => mk(OW, 1, 0, null, true));
  ok(srcP.indexOf("consignPlan ? [] : good.filter") > 0 && /没填单价/.test(fbad.pg.data.perr || ''), '34 反证：页面校验改回一律必填，外部寄存不填价被拦（perr="' + fbad.pg.data.perr + '"）→ 断言 29e 会红');
  const fbad2 = mutRun(NQ, "if (false) {", () => mk(OW, 1, 0));
  ok(srcP.indexOf(NQ) > 0 && !fbad2.pg.data.perr && fbad2.calls.some(c => c[0] === 'summary'), '34b 反证：撤掉问1081-36 的页面拦截，本部寄存不填价又放行进摘要 → 断言 29／32 会红');
  const fbad3 = mutRun("perr: '有 ' + nq2 + ' 行没填单价，没单价不能出单'", "perr: '有 ' + nq2 + ' 行没填价'", () => mk(OW, 1, 0));
  ok(srcP.indexOf("perr: '有 ' + nq2 + ' 行没填单价，没单价不能出单'") > 0 && fbad3.pg.data.perr !== srvR.msg, '34c 反证：页面话术改一个字，与服务端不再一字不差 → 断言 29 会红');

  console.log(bad ? '\n❌ d1798 有 ' + bad + ' 处不对' : '\n✅ d1798 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
