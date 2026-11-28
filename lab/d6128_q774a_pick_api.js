// 演练 d6128（问774a 步3＋4）：qPlanPick 只读接口、qPlanDoc 挂 pick／decision、权限、三本账隔离、decision 三段落库、两案都亏走 G08
//   样本：山晋账四批 RK-A001（27 天前 25 吨 3,310）、RK-A004（9 天前 20 吨 3,320）、RK-A002（11 天前 30 吨 3,385）、RK-A003（5 天前 25 吨 3,452）；
//   计划 60 吨报价 3,450、运费 45 元/吨、日息 0.45 元/吨/天。盈利案净 3,916.00、保本案净 2,899.00、先进先出净 2,927.50（手算，与接口约定示例一致）。
// 每项带反证：撤掉对应修法（load 的文字替换）后断言必须变红。只用演示数。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', JC = '集采分公司', BB = '物资贸易总部';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const mkCall = api => async (who, a) => { as(who); return api.main(a); };
const IN = (id, code, date, w, pr, x) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] }, x || {});
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'bt', _openid: 'o-bt', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'kk', _openid: 'o-kk', name: '本单位库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'pu', _openid: 'o-pu', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 's2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const BATCH = () => [IN('A', 'RK-A001', ago(27), 25, 3310), IN('B', 'RK-A002', ago(11), 30, 3385), IN('C', 'RK-A003', ago(5), 25, 3452), IN('E', 'RK-A004', ago(9), 20, 3320)];
const rowsOf = (w, pr) => [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
const plan = (id, w, pr, x) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '贸易分公司', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY,
  delivery: 'ship', freight: 45, payMode: 'credit', rows: rowsOf(w, pr), totalWeight: w, logs: [], createTime: new Date(Date.parse('2026-10-15T01:00:00Z')) }, x || {});
const seed = (orders, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans || [];
  S.prices = [{ diameter: 20, category: '螺纹钢', date: TODAY, mill: 3553, spread: 103 }]; S.requests = []; S.counters = []; S.oplogs = [];
};
const API = 'cloudfunctions/api/index.js';
const api = load(API), call = mkCall(api);
const codes = p => p.allocs.map(a => a.code + ':' + a.milli).join('|');
const pickOf = async (who, id, ap) => { const r = await (ap || call)(who, { action: 'qPlanPick', planId: id }); return r.ok ? r.data : { err: r.msg, raw: r }; };

(async () => {
  console.log('\n【d6128】① 两案数与手算一致');
  seed(BATCH(), [plan('P', 60, 3450)]);
  let d = await pickOf('o-b', 'P'), sp = d.specs && d.specs[0];
  ok(!!sp && sp.verdict === 'ok' && sp.needLossConfirm === false && d.outDate === TODAY && d.freightFen === 4500 && d.freightAssumed === false && d.rateFen === 45, '公司领导取：结论 ok、出库日＝计划日、运费 45.00 元、日息 0.45 元（' + JSON.stringify(d).slice(0, 60) + '）');
  ok(sp && codes(sp.profit) === 'RK-A001:25000|RK-A004:20000|RK-A002:15000' && sp.profit.netFen === 391600, '盈利案取批 A001 25／A004 20／A002 15 吨，净 3,916.00');
  ok(sp && codes(sp.breakeven) === 'RK-A002:30000|RK-A004:20000|RK-A001:10000' && sp.breakeven.netFen === 289900, '保本案取批 A002 30／A004 20／A001 10 吨，净 2,899.00');
  ok(sp && codes(sp.fifo) === 'RK-A001:25000|RK-A002:30000|RK-A004:5000' && sp.fifo.netFen === 292750, '先进先出（账本口径）取批 A001 25／A002 30／A004 5 吨，净 2,927.50');
  ok(sp && sp.same === false && sp.firstBatch && sp.firstBatch.code === 'RK-A001' && d.totals.profitNetFen === 391600 && d.totals.breakevenNetFen === 289900 && d.totals.fifoNetFen === 292750, '不同取法 same:false；firstBatch 是先进先出第一批 A001；合计与分规格一致');
  ok(sp && sp.profit.allocs[0].netText === '2,071.25' && sp.profit.allocs[0].breakevenText === '3,367.15' && sp.profit.allocs[0].marginText === '82.85' && sp.profit.allocs[0].tier === 'profit', '展示串：A001 净 2,071.25、保本线 3,367.15、余量 82.85、tier＝profit');
  { const dump = JSON.stringify(d); ok(!/avg|average|均价|加权/.test(dump), '全页不下发任何均价字段（只有逐批 unitFen、breakevenFen）'); }
  // 草稿路径：同样的数
  seed(BATCH(), []);
  { const r = await call('o-b', { action: 'qPlanPick', draft: { rows: [{ spec: SPEC, weight: 60, quotePrice: 3450 }], delivery: 'ship', freight: 45 } });
    ok(r.ok && r.data.specs[0].profit.netFen === 391600 && r.data.specs[0].breakeven.netFen === 289900, '草稿（提计划前）取：与已提交计划同一组数'); }
  seed(BATCH(), [plan('P', 60, 3450)]);
  { const r = await call('o-b', { action: 'qPlanPick' }); ok(r.ok === false, '既无计划号也无草稿：拒绝，不编数'); }

  console.log('\n【d6128】② 运费、出库日取法');
  seed(BATCH(), [plan('P0', 60, 3450, { freight: 0 })]);
  d = await pickOf('o-b', 'P0');
  ok(d.freightFen === 9300 && d.freightAssumed === true && d.specs[0].profit.freightFen === 558000, '计划没填运费：按 93 元/吨估，freightAssumed:true（实 ' + d.freightFen + '）');
  seed(BATCH(), [plan('P1', 60, 3450, { planDate: ago(-3) })]);
  d = await pickOf('o-b', 'P1');
  ok(d.outDate === ago(-3) && d.specs[0].profit.allocs[0].days === 30, '计划有提货日（3 天后）：出库日取提货日，A001 压 30 天（实 ' + d.outDate + '／' + d.specs[0].profit.allocs[0].days + '）');

  console.log('\n【d6128】③ 暂估层不参与');
  seed(BATCH().concat([IN('Z', 'RK-Z', ago(3), 10, 0, { items: [{ spec: SPEC, weight: 10, settled: false }] })]), [plan('P', 60, 3450)]);
  d = await pickOf('o-b', 'P'); sp = d.specs[0];
  ok(sp.excludedMilli === 10000 && sp.verdict === 'pending' && !sp.profit.allocs.concat(sp.breakeven.allocs).some(a => a.code === 'RK-Z'), '含 10 吨未结算（暂估）入库：excludedMilli 10,000、结论待核、两案都没用它');

  console.log('\n【d6128】④ 排在前面的计划先占批');
  seed(BATCH(), [plan('Q', 25, 3450, { createTime: new Date(Date.parse('2026-10-14T01:00:00Z')) }), plan('P', 60, 3450), plan('R', 30, 3450, { createTime: new Date(Date.parse('2026-10-16T01:00:00Z')) })]);
  d = await pickOf('o-b', 'P'); sp = d.specs[0];
  ok(!sp.fifo.allocs.some(a => a.code === 'RK-A001') && !sp.profit.allocs.some(a => a.code === 'RK-A001' && a.milli > 0 && false) && sp.shortMilli === 0, '先提交的 Q（25 吨）按先进先出占走 A001：本计划 fifo 从后面的批取（实 ' + codes(sp.fifo) + '）');
  ok(sp.profit.allocs.concat(sp.breakeven.allocs).reduce((n, a) => n + (a.code === 'RK-A001' ? a.milli : 0), 0) === 0, '两案的层清单都是扣掉 Q 之后的剩余层（A001 已无余量）；后提交的 R、本计划自己都不扣');
  { const rv = load(API, { replace: [{ from: 'if (selfId && String(pend[i]._id) === selfId) break;', to: '' }] });
    const dd = await pickOf('o-b', 'P', mkCall(rv));
    ok(dd.specs && (dd.specs[0].shortMilli > 0 || dd.specs[0].verdict !== 'ok'), '反证：撤掉「到自己为止」，把自己和后面的计划也扣掉 → 缺货／待核，变红（实 缺 ' + (dd.specs && dd.specs[0].shortMilli) + '）'); }

  console.log('\n【d6128】⑤ 权限分层');
  seed(BATCH(), [plan('P', 60, 3450)]);
  for (const [w, nm] of [['o-b', '公司领导'], ['o-a', '运维'], ['o-bt', '贸易分公司领导'], ['o-s', '本人名下计划的业务经理']]) {
    const r = await pickOf(w, 'P'); ok(!!r.specs && r.specs[0].profit.netFen === 391600, nm + ' 能取');
  }
  for (const [w, nm] of [['o-s2', '别人名下计划的业务经理'], ['o-be', '电商分公司领导（原口径不给逐批进价）'], ['o-k', '库管'], ['o-pu', '物采'], ['o-g', '客户']]) {
    const r = await pickOf(w, 'P'); ok(!r.specs && !!r.err && !/unitFen|breakeven|netFen/.test(JSON.stringify(r.raw)), nm + ' 不能取，回话里没有任何成本数（' + r.err + '）');
  }
  { const dr = { action: 'qPlanPick', draft: { rows: [{ spec: SPEC, weight: 60, quotePrice: 3450 }], delivery: 'ship', freight: 45 } };
    for (const w of ['o-k', 'o-pu', 'o-be']) { const x = await call(w, dr); ok(x.ok === false && !/netFen/.test(JSON.stringify(x)), '草稿路径也不放行：' + w); }
    const rv = load(API, { replace: [{ from: "if (!pickRoleOk(me)) return fail(NOPE_MSG);\n  let plan, rows;", to: 'let plan, rows;' }] });
    const x = await mkCall(rv)('o-k', dr); ok(x.ok === true && /netFen/.test(JSON.stringify(x)), '反证：撤掉岗位闸，库管用草稿取到了逐批成本 → 变红'); }

  console.log('\n【d6128】⑥ qPlanDoc 只对有权看成本的人挂 pick／decision');
  seed(BATCH(), [plan('P', 60, 3450, { decision: { v: 1, book: '山晋', offered: { at: 1, specs: [] }, chosen: null } })]);
  const docOf = async (w, ap, id) => { const r = await (ap || call)(w, { action: 'qPlanDoc', id: id || 'P' }); return r; };
  for (const [w, nm] of [['o-b', '公司领导'], ['o-s', '本人名下的业务经理'], ['o-a', '运维']]) {
    const r = await docOf(w); ok(r.ok && !!r.data.plan.pick && !!r.data.plan.decision && r.data.plan.pick.specs[0].profit.netFen === 391600, nm + '：plan.pick 与 plan.decision 都有');
  }
  for (const [w, nm] of [['o-g', '客户'], ['o-k', '库管'], ['o-pu', '物采'], ['o-be', '电商分公司领导'], ['o-s2', '别的业务经理']]) {
    const r = await docOf(w); const dump = JSON.stringify(r);
    ok(!/"pick"|"decision"|breakevenFen|unitFen|finalAllocs|"offered"/.test(dump), nm + '：读计划详情，没有 pick／decision／任何逐批成本（' + (r.ok ? 'ok' : r.msg) + '）');
  }
  seed(BATCH(), [plan('PE', 60, 3450, { orgUnit: '贸易分公司', decision: { v: 1, offered: { at: 1 } } })]);
  { const r0 = await docOf('o-kk', null, 'PE');  ok(r0.ok && !/"pick"|"decision"|breakevenFen/.test(JSON.stringify(r0)), '本单位的库管能读计划，但没有 pick／decision');
    const rv = load(API, { replace: [{ from: 'if (pickRoleOk(me) && !cov) {', to: 'if (!cov) {' }, { from: 'PII.piiScrub(me, keeperPlanCut(me, out), { fk: \'plan\' }) });', to: 'out });' }] });   // 库管另有库管裁剪、字段登记 only 两层兜底，一并撤掉才露出本层
    const r = await docOf('o-kk', mkCall(rv), 'PE'); ok(/breakevenFen|"decision"/.test(JSON.stringify(r)), '反证：撤掉本层岗位判断（并撤掉库管通用裁剪），库管读详情拿到了两案／decision → 变红'); }

  console.log('\n【d6128】⑦ 三本账各自一本，不跨单位挑批');
  const JB = [IN('J1', 'RK-J001', ago(30), 200, 3000, { stockOwner: JC }), IN('H1', 'RK-H001', ago(30), 200, 3100, { stockOwner: BB })];
  seed(BATCH().concat(JB), [plan('PS', 60, 3450), plan('PJ', 60, 3450, { stockOwner: JC }), plan('PH', 60, 3450, { stockOwner: BB })]);
  const bookCodes = async (id, ap) => { const x = await pickOf('o-a', id, ap); return x.specs ? x.specs[0].fifo.allocs.concat(x.specs[0].profit.allocs, x.specs[0].breakeven.allocs).map(a => a.code) : ['ERR ' + x.err]; };
  { const s1 = await bookCodes('PS'), s2 = await bookCodes('PJ'), s3 = await bookCodes('PH');
    ok(s1.every(c => /^RK-A/.test(c)) && s2.every(c => c === 'RK-J001') && s3.every(c => c === 'RK-H001'), '山晋只用 A 批、集采只用 J001、本部只用 H001（' + [s1, s2, s3].map(x => Array.from(new Set(x)).join('/')).join('；') + '）');
    const dd = await pickOf('o-a', 'PJ'); ok(dd.book === '集采' && dd.specs[0].profit.allocs[0].unitFen === 300000, '集采那本账：book＝集采、进价 3,000.00（不是山晋的价）');
    const rv = load(API, { replace: [{ from: "const inBook = function (x) { return ow ? String((x && x.stockOwner) || '') === ow : !(x && x.stockOwner); };", to: 'const inBook = function () { return true; };' }, { from: 'PRICE.stockLayers(bookOrd, prices, today, ow)', to: 'PRICE.stockLayers(bookOrd, prices, today)' }] });   // 问1184-03：问1201 起库层函数自己也按账本再滤一道（bookOnly），反证须两层一并撤才露出本层，不松判据
    const r2 = await bookCodes('PJ', mkCall(rv)); ok(r2.some(c => /^RK-A/.test(c) || c === 'RK-H001'), '反证：撤掉按账本过滤，集采计划混进了别家的批 → 变红'); }

  console.log('\n【d6128】⑧ decision 三段：提交写 offered、批准写 chosen、结算写 finalAllocs／diff');
  seed(BATCH(), []);
  const SUB = { action: 'submitPlan', salesManager: '业务甲', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'ship', freight: 45, planDate: TODAY, payMode: 'prepay',
    trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '140101199001010011', rows: rowsOf(60, 3450) }] };
  let r = await call('o-s', SUB);
  ok(r.ok === true, '业务经理提交计划成功（' + (r.msg || 'ok') + '）');
  let pl = S.plans[0];
  ok(pl && pl.decision && pl.decision.v === 1 && pl.decision.book === '山晋' && pl.decision.offered && pl.decision.offered.status === 'ok' && pl.decision.chosen === null, '提交后 decision.offered 已写，chosen＝null，book＝山晋');
  const off0 = pl.decision && pl.decision.offered, os0 = off0 && off0.specs[0];
  ok(os0 && os0.profit.netFen === 391600 && os0.breakeven.netFen === 289900 && os0.fifo.netFen === 292750 && off0.freightFen === 4500 && off0.rateFen === 45, 'offered 里两案＋先进先出净盈亏与手算一致');
  const offSnap = JSON.stringify(off0);
  const rvNo = await call('o-b', { action: 'reviewPlan', id: pl._id, pass: true });
  ok(rvNo.ok && S.plans[0].decision.chosen === null, '批准时没带所选方案：chosen 保持 null，不替领导选');
  seed(BATCH(), []); r = await call('o-s', SUB); pl = S.plans[0];
  const offSnap2 = JSON.stringify(pl.decision.offered);
  const rvY = await call('o-b', { action: 'reviewPlan', id: pl._id, pass: true, chosen: 'breakeven' });
  const dec = S.plans[0].decision;
  ok(rvY.ok && dec.chosen === 'breakeven' && dec.chosenBy === '公司领导' && dec.chosenByRole === 'boss' && dec.chosenAt > 0, '领导批准带 chosen:breakeven：写 chosen／chosenBy／chosenByRole／chosenAt');
    ok(JSON.stringify(dec.offered) === offSnap2, '批准后 offered 一字未动（提交时的两案不被覆盖）');
  { seed(BATCH(), []); await call('o-s', SUB); const p2 = S.plans[0]._id;
    const bad1 = await call('o-b', { action: 'reviewPlan', id: p2, pass: true, chosen: 'luan' });
    ok(bad1.ok === false && S.plans[0].status === 'pending', '所选方案写错（不是 profit／breakeven／fifo）：不批准，计划仍待审');
    const bad2 = await call('o-s', { action: 'reviewPlan', id: p2, pass: true, chosen: 'profit' });
    ok(bad2.ok === false && S.plans[0].status === 'pending' && !(S.plans[0].decision && S.plans[0].decision.chosen), '业务经理自带 chosen 去批：越权，不批、不写 chosen'); }
  // 结算：批准建出库单后，闻喜库填数少 5 吨，业务经理结算 → 回写 finalAllocs／diff
  seed(BATCH(), []); await call('o-s', SUB); const pid = S.plans[0]._id; const offSnap3 = JSON.stringify(S.plans[0].decision.offered);
  await call('o-b', { action: 'reviewPlan', id: pid, pass: true, chosen: 'profit' });
  const outO = S.orders.find(o => o.mode === 'out' && String(o.planId) === String(pid));
  ok(!!outO, '批准后建出了该计划的出库单');
  if (outO) {
    outO.items.forEach(i => { i.weight = 55; i.pieces = Math.min(i.pieces || 10, 10); });
    outO.totalWeight = 55; outO.wbRequired = false; outO.wxStatus = 'done';   // 问1081-05：闻喜库已填数才计入 FIFO／亏损闸，演练补上「已填」状态
    const st = await call('o-s', { action: 'settleSale', id: outO._id, settleNo: 'XS-1', prices: [{ spec: SPEC, price: 3450 }] });
    const fd = (S.plans.find(p => String(p._id) === String(pid)) || {}).decision || {};
    ok(st.ok && fd.finalAllocs && fd.finalAllocs.basis === 'actualQty' && fd.finalAllocs.orderIds.indexOf(String(outO._id)) >= 0 && fd.finalAllocs.specs[0].qtyMilli === 55000 && fd.finalAllocs.specs[0].kind === 'profit', '结算后 finalAllocs 按单据实发 55 吨、取所选的盈利案回写（' + (st.msg || 'ok') + '）');
    ok(fd.diff && fd.diff.specs[0].deltaMilli === -5000 && fd.diff.specs[0].deltaNetFen !== 0 && JSON.stringify(fd.offered) === offSnap3, 'diff 记差 -5.000 吨与净盈亏差；offered 仍不动');
    const rv = load(API, { replace: [{ from: 'if (!plan || !plan.decision || !plan.decision.offered) continue;', to: 'continue;' }] });
    seed(BATCH(), []); await mkCall(rv)('o-s', SUB); const p3 = S.plans[0]._id; await mkCall(rv)('o-b', { action: 'reviewPlan', id: p3, pass: true, chosen: 'profit' });
    const o3 = S.orders.find(o => o.mode === 'out' && String(o.planId) === String(p3)); o3.items.forEach(i => { i.weight = 55; }); o3.totalWeight = 55; o3.wbRequired = false; o3.wxStatus = 'done';
    await mkCall(rv)('o-s', { action: 'settleSale', id: o3._id, settleNo: 'XS-2', prices: [{ spec: SPEC, price: 3450 }] });
    ok(!(S.plans[0].decision && S.plans[0].decision.finalAllocs), '反证：撤掉回写，结算后没有 finalAllocs → 变红');
  }

  console.log('\n【d6128】⑨ 两案都亏：批准要走 G08 确认，留痕 basis:bothLoss');
  seed(BATCH(), [plan('PL', 60, 3300)]);
  d = await pickOf('o-b', 'PL');
  ok(d.specs[0].verdict === 'bothLoss' && d.specs[0].needLossConfirm === true && d.specs[0].profit.netFen < 0 && d.specs[0].breakeven.netFen < 0, '报价 3,300 低于所有保本线：两案都亏，verdict＝bothLoss、needLossConfirm＝true');
  r = await call('o-b', { action: 'reviewPlan', id: 'PL', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && S.plans[0].status === 'pending', '领导直接批：被拦，要先确认（' + (r.msg || '') + '）');
  const lossFen = r.loss && r.loss.bookFen;
  ok(Number.isSafeInteger(lossFen) && lossFen < 0, '确认卡给出亏的数 ' + lossFen + ' 分');
  r = await call('o-b', { action: 'reviewPlan', id: 'PL', pass: true, confirmLossFen: lossFen });
  ok(r.ok && S.plans[0].status !== 'pending' && S.plans[0].lossConfirm && S.plans[0].lossConfirm.basis === 'bothLoss' && S.plans[0].lossConfirm.bookFen === lossFen, '带对数确认后批准，lossConfirm.basis＝bothLoss');
  seed(BATCH(), [plan('PL', 60, 3300)]);
  r = await call('o-s', { action: 'reviewPlan', id: 'PL', pass: true, confirmLossFen: -1 });
  ok(r.ok === false && S.plans[0].status === 'pending', '业务经理自带确认数去批：越权，不批');
  seed(BATCH(), [plan('PL', 60, 3300)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'PL', pass: true, confirmLossFen: -1 });
  ok(r.ok === false && r.lossChanged === true && S.plans[0].status === 'pending', '确认的数不对：不放行');
  seed(BATCH(), [plan('PG', 60, 3450)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'PG', pass: true });
  ok(r.ok && !S.plans[0].lossConfirm, '对照：正常报价的计划直接批，不拦、不留确认记');
  // 只有「两案都亏」触发的样本：报价 3,380 先进先出毛利 +1,900 元（原老闸不拦），但两案扣运费、利息后都亏
  seed(BATCH(), [plan('PB', 60, 3380)]);
  d = await pickOf('o-b', 'PB');
  ok(d.specs[0].verdict === 'bothLoss' && d.specs[0].fifo.grossFen > 0, '报价 3,380：先进先出毛利 ' + d.specs[0].fifo.grossFen + ' 分 > 0（原老闸不拦），两案净 ' + d.specs[0].profit.netFen + '／' + d.specs[0].breakeven.netFen + ' 分都亏');
  r = await call('o-b', { action: 'reviewPlan', id: 'PB', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && S.plans[0].status === 'pending', '只靠新触发拦住：领导直接批被拦');
  { const rv = load(API, { replace: [{ from: "pk.specs.some(function (s) { return s.verdict === 'bothLoss'; })", to: 'false' }] });
    seed(BATCH(), [plan('PB', 60, 3380)]);
    const rr = await mkCall(rv)('o-b', { action: 'reviewPlan', id: 'PB', pass: true }); ok(rr.ok === true, '反证：撤掉「两案都亏」触发，这张计划直接批过 → 变红'); }

  console.log(bad ? '\n❌ d6128：' + bad + ' 红' : '\n✅ d6128：全绿');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
