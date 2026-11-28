// -*- coding: utf-8 -*-
// d6031 · 问634 · @ 引用候选（refList plan）按岗位可见范围取：领导取待批的、库管取待出库的、其余岗位仍取本人提的
//   断言：①领导（公司领导）候选里有别人提、待批的单，没有已批的、没有自己已批的；②库管有已批未导出的，没有待批、没有已导出；③业务经理只见自己的；
//         ④按人按单位按三本账隔开：分公司领导只见本单位，集采领导只见集采寄存计划，自营领导看不到集采／本部的单；跨单位库管同理；⑤客户页（cust）照旧只取本人名下
//   反证：撤掉岗位取数（planPool）、撤掉 index 传全范围、撤掉待批筛选，各自必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6031_q634_reflist_scope.js
const L = require('./lib_d313x');
const XF = 'cloudfunctions/ai/x088_cd.js', IF = 'cloudfunctions/ai/index.js';
L.mutate({
  pool: [XF, "return role === 'boss' || role === 'admin' || role === 'keeper' ? out : (Array.isArray(mine) ? mine : []);", "return Array.isArray(mine) ? mine : [];"],
  hookall: [IF, "if (k === 'plan' && ['boss', 'admin', 'keeper'].indexOf(me.role) >= 0) { try { sc = await envLazy(me).plans(); } catch (x) { sc = []; } }", ""],
  pend: [XF, "if (p && p.status === 'pending') out.push(p);", "if (p) out.push(p);"],
  consign: ['cloudfunctions/ai/data.js', "rows = rows.filter(p => extHostOf(p) === null && ((allUnits === true && me.role === 'admin') || !require('./orgunits.js').isConsignUnit(p && p.stockOwner)));", "rows = rows.filter(p => extHostOf(p) === null);"],
  // 问1029-01/03 运维看全部单位只限 allUnits（待审批计划一处）：把「须 allUnits」撤成运维一律放开 → 运维的 refList 候选混进集采单，必须红
  allunits: ['cloudfunctions/ai/data.js', "((allUnits === true && me.role === 'admin') || !require('./orgunits.js').isConsignUnit(p && p.stockOwner))", "(me.role === 'admin' || !require('./orgunits.js').isConsignUnit(p && p.stockOwner))"],
  ledger: ['cloudfunctions/ai/data.js', "if (lu) return rows.filter(p => String((p && p.stockOwner) || '') === lu &&", "if (lu) return rows.filter(p => true &&"],
  unit: ['cloudfunctions/ai/data.js', "return me.role === 'boss' ? rows.filter(p => inPlanUnit(me, p)) : rows;", "return rows;"],
  mine: ['cloudfunctions/ai/assistant.js', "(p._openid === me._openid ||", "(true ||"],
  guestcust: [XF, "if (me && me.role === 'guest') return [];", ""],
  keep: [XF, "p.status === 'approved' && p.exported !== true", "p.status === 'approved'"]
});
const { load, S, as } = require('./load');
const ai = load('cloudfunctions/ai/index.js');
const YM = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 7);
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, seenYm: YM }, x || {});
const P = (id, code, status, by, x) => Object.assign({ _id: id, _openid: 'o-' + by, salesOpenid: 'o-' + by, schemeCode: code, status: status, customerName: '客户甲', orgUnit: '公司领导', rows: [{ spec: 'Φ16×9000', weight: 5 }], totalWeight: 5, createTime: new Date() }, x || {});
const TOP = '公司领导', JC = '集采分公司', BU = '物资贸易总部', HD = '华东分公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: TOP }), U('bh', 'boss', { orgUnit: HD }), U('bj', 'boss', { orgUnit: JC }), U('k', 'keeper', { orgUnit: TOP }), U('kj', 'keeper', { orgUnit: JC }),
    U('s1', 'sales', { orgUnit: TOP }), U('s2', 'sales', { orgUnit: TOP }), U('a', 'admin', { orgUnit: TOP }), U('sj', 'sales', { orgUnit: JC }), U('bb', 'boss', { orgUnit: BU }), U('kb', 'keeper', { orgUnit: BU }), U('pu', 'purchase', { orgUnit: TOP }),
    U('g1', 'guest', { company: '甲公司', companyKey: '甲公司' }), U('g2', 'guest', { company: '乙公司', companyKey: '乙公司' })];
  S.orders = [];
  S.plans = [
    P('p1', 'JH-202611-001', 'pending', 's1'),                       // 别人提、待批（自营）
    P('p2', 'JH-202611-002', 'pending', 's2'),
    P('p3', 'JH-202611-003', 'approved', 's1'),                      // 已批待出库（自营）
    P('p4', 'JH-202611-004', 'approved', 's2', { exported: true }),  // 已导出，不再待出库
    P('p5', 'JH-202611-005', 'pending', 's1', { orgUnit: HD }),      // 华东分公司单
    P('p6', 'JH-202611-006', 'pending', 'sj', { orgUnit: JC, stockOwner: JC }),   // 集采寄存计划
    P('p7', 'JH-202611-007', 'approved', 'sj', { orgUnit: JC, stockOwner: JC }),
    P('p8', 'JH-202611-008', 'pending', 's1', { orgUnit: BU, stockOwner: BU }),   // 本部寄存计划
    P('p9', 'JH-202611-009', 'approved', 's1', { orgUnit: BU, stockOwner: BU }),
    // 客户岗：甲公司 g1 自己提的、同公司另一客户 g1b 提的、乙公司 g2 提的（都停在客户已提交）
    P('g1', 'JH-202611-021', 'customer_submitted', 'g1', { orgUnit: undefined, customerName: '甲公司', companyKey: '甲公司' }),
    P('g1b', 'JH-202611-022', 'customer_submitted', 'g1b', { orgUnit: undefined, customerName: '甲公司', companyKey: '甲公司' }),
    P('g2', 'JH-202611-023', 'customer_submitted', 'g2', { orgUnit: undefined, customerName: '乙公司', companyKey: '乙公司' })
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [] }];
}
let bad = 0; const ok = (c, m) => L.ok(c, m);
const ids = async (openid, kind) => { as(openid); const r = await ai.main({ action: 'refList', kind: kind || 'plan' }); return r && r.ok ? ((r.data && r.data.list) || []).map(x => x.id).sort() : ['ERR:' + JSON.stringify(r).slice(0, 80)]; };
(async () => {
  seed();
  let r = await ids('o-b');
  ok(r.join() === 'JH-202611-001,JH-202611-002,JH-202611-005', '1 公司领导：候选＝别人提、待批的自营计划（001、002、005），无已批、无集采／本部：' + r.join());
  r = await ids('o-bh');
  ok(r.join() === 'JH-202611-005', '2 华东分公司领导：只见本单位待批（005），看不到公司领导单位的 001／002：' + r.join());
  r = await ids('o-bj');
  ok(r.join() === 'JH-202611-006', '3 集采领导：只见集采寄存计划待批（006），看不到自营和本部：' + r.join());
  r = await ids('o-k');
  ok(r.join() === 'JH-202611-003', '4 库管：候选＝已批待出库（003），无待批、无已导出（004）、无集采（007）：' + r.join());
  r = await ids('o-kj');
  ok(r.join() === 'JH-202611-007', '5 集采库管：只见集采待出库（007），看不到自营 003：' + r.join());
  r = await ids('o-s1');
  ok(r.join() === 'JH-202611-001,JH-202611-003,JH-202611-005', '6 业务经理：仍只取本人提的自营计划（s1 的 001、003、005；本部寄存的 008 不进自营账）：' + r.join());
  r = await ids('o-s2');
  ok(r.join() === 'JH-202611-002,JH-202611-004' && r.indexOf('JH-202611-001') < 0, '7 另一位业务经理：只见自己的，看不到 s1 的待批：' + r.join());
  r = await ids('o-a');
  ok(r.indexOf('JH-202611-001') >= 0 && r.indexOf('JH-202611-003') >= 0 && r.indexOf('JH-202611-004') < 0 && r.indexOf('JH-202611-006') < 0 && r.indexOf('JH-202611-007') < 0, '8 运维：待批＋待出库两类（自营），不含已导出、不含集采：' + r.join());
  r = await ids('o-b', 'cust');
  ok(r.join() === '' , '9 领导的客户页（cust）仍取本人名下，本人没提计划则空（不因领导岗放宽）：' + r.join());
  // 问634 审核补：隔离反例（每条撤掉对应隔离必须变红）
  const has = (a, xs) => xs.some(x => a.indexOf('JH-202611-' + x) >= 0);
  const R = {}; for (const u of ['b', 'k', 'a', 'bj', 'kj', 'bb', 'kb', 'bh']) R[u] = await ids('o-' + u);
  ok(!has(R.b, ['006', '007', '008', '009']) && !has(R.k, ['006', '007', '008', '009']) && !has(R.a, ['006', '007', '008', '009']), '11 ①自营的领导、库管、运维候选里没有集采／本部寄存账的待批、待出库单（006～009）：' + [R.b, R.k, R.a].map(x => x.length).join('/'));
  ok(!has(R.bj, ['001', '002', '003', '004', '005', '007', '008', '009']) && !has(R.kj, ['001', '002', '003', '004', '005', '006', '008', '009']), '12 ①集采领导、库管候选里没有自营和本部的单');
  ok(R.bb.join() === 'JH-202611-008' && R.kb.join() === 'JH-202611-009', '13 ①本部领导只见本部待批（008）、本部库管只见本部待出库（009）：' + R.bb.join() + ' | ' + R.kb.join());
  ok(!has(R.bh, ['001', '002', '003', '006', '008']), '14 ②华东分公司领导批不了的单位（公司领导、集采、本部）的单不进候选');
  { S.users.push(U('be', 'boss', { orgUnit: '' })); const e = await ids('o-be'); ok(e.length === 0, '15 ②单位为空的领导什么单都不归，候选为空：' + e.join()); }
  r = await ids('o-pu');
  ok(r.length === 0, '16 ④采购岗不是领导／库管，别人（含业务经理）的单不进候选：' + r.join());
  r = await ids('o-s1');
  ok(!has(r, ['002', '004']), '17 ④业务经理 s1 候选里没有 s2 的单（002、004）');
  r = await ids('o-g1');
  ok(r.join() === 'JH-202611-021', '18 ③客户岗候选只有本人提的（021），没有同公司另一客户（022）、别公司（023）、任何内部单：' + r.join());
  r = await ids('o-g1', 'cust');
  ok(r.length === 0, '19 ③客户岗客户页恒空（不列客户名）：' + r.join());
  r = await ids('o-g2');
  ok(r.join() === 'JH-202611-023', '20 ③乙公司客户只见自己的（023）：' + r.join());
  ok(!has(R.b, ['021', '022', '023']) && !has(R.k, ['021', '022', '023']) && !has(R.a, ['021', '022', '023']), '21 ③客户已提交（未转待批）的计划不进领导、库管、运维候选');
  // index 挂钩（load 沙盒不吃加载期补丁，这条用静态断言，撤修走 L.src）
  ok(/k === 'plan' && \['boss', 'admin', 'keeper'\]\.indexOf\(me\.role\) >= 0\) \{ try \{ sc = await envLazy\(me\)\.plans\(\)/.test(L.src(IF)), '9b refList 对领导、运维、库管传入 scopedPlans 全范围（envLazy.plans，已按人按单位隔开）');
  // 不写库
  seed(); const snap = JSON.stringify(S.plans); await ids('o-b'); ok(JSON.stringify(S.plans) === snap, '10 只读，不改计划');
  L.done(__filename, { consign: 1, allunits: 1, ledger: 1, unit: 1, mine: 1, guestcust: 1, pool: 1, hookall: 1, pend: 1, keep: 1 });
})();
