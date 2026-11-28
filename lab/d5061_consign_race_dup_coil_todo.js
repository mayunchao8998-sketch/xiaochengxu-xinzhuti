'use strict';
// -*- coding: utf-8 -*-
// d5061 · 寄存货补演练（问325，用户原话「寄存货必须不能出问题，因为前期就要有大量的工作要做」）
//   本部、集采各走一遍，四件事：
//   ① 两张寄存计划同时批抢同一余量：只一张成功，出库总吨不超在库，池不为负；刷新再批另一张得「库存不足」
//   ② 提计划、发货表导入同一业务键连点两次只记一次
//   ③ 盘螺在寄存新流程上：不设件数（计划、出库单件数 0，读口不出件数）；±1% 内算够、超 1% 记磅差
//   ④ 待办角标按单位过滤（戊9）：本单位领导只见本单位寄存计划，不含自营、不含别的寄存单位
//   反证：D5061_MUT=序号 把云函数源码对应处换掉再整条重跑，必须红（退出码 1）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5061_consign_race_dup_coil_todo.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, sentReset, finish, as } = C;
const L = require('./load');

const PRE = "  // 多车按整批加总（n.rows 已是全部车拼平）。直发不走库存，跳过库存闸。\n  if (planMode !== 'direct') {\n    const stockMsg = await planStockBlockMsg(n.rows, null, id, plan.stockOwner);\n    if (stockMsg) return fail(stockMsg);\n  }";
const MUTS = [
  ['M0 去批后余量复核（并发两张都批过）', 'api', null, null],
  ['M1 前后两道余量复核都去（顺序再批也过）', 'api', null, null],
  ['M2 去提计划近似防重', 'api', 'if (sim && e.dupOk !== true) {', 'if (false) {'],
  ['M3 去发货表导入查重（findDup 与 claimTicket 两层都去）', 'settle', null, null],
  ['M4 去待办按单位过滤（戊9）', 'api', 'if (csuT) { orders = orders.filter(', 'if (false) { orders = orders.filter('],
];
const MI = process.env.D5061_MUT === undefined ? -1 : Number(process.env.D5061_MUT);
const repl = f => {
  if (MI < 0) return [];
  const POST = [{ from: 'if (ovm.msg) { const u = await undoOverSold(', to: 'if (false) { const u = await undoOverSold(' }, { from: 'if (ovs.msg) { const u = await undoOverSold(', to: 'if (false) { const u = await undoOverSold(' }];
  if (MI === 0) return f === 'api' ? POST : [];
  if (MI === 1) return f === 'api' ? POST.concat([{ from: PRE, to: "  if (planMode !== 'direct') { }" }]) : [];
  if (MI === 3) return f === 'settle' ? [{ from: 'const dup = await findDup(rows.map(r => r.ticketNo));', to: 'const dup = {};' }, { from: 'try { cl = await claimTicket(h.ticketNo, oid); }', to: 'try { cl = { claimed: true }; }' }] : [];
  return MUTS[MI][1] === f ? [{ from: MUTS[MI][2], to: MUTS[MI][3] }] : [];
};
const api = L.load('cloudfunctions/api/index.js', { replace: repl('api') });
const settle = L.load('cloudfunctions/settle/index.js', { replace: repl('settle') });
const call = async (who, ev) => { as(who); return api.main(ev); };
const st = async (who, ev) => { as(who); return settle.main(ev); };

const SPEC = 'Φ16×12000';
const JC = '集采分公司', BB = '物资贸易总部';
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const row = (tk, spec, w, pcs) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: spec, pieces: pcs, weight: w, truck: 'FAKE_车' + tk, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
let seq = 0;
const planEv = (who, w, pcs, owner, spec, cat, proj) => ({ action: 'submitPlan', payTerm: 'cash', salesManager: C.NAME_OF[who], customerName: 'FAKE_客户甲有限公司', projectName: proj || ('FAKE_项目' + (++seq)), address: '山西省运城市', stockOwner: owner,
  trucks: [{ truckNo: 'FAKE_车P' + (++seq), driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: cat || '螺纹钢', spec: spec || SPEC, pieces: pcs, weight: w, quotePrice: 3300 }] }] });
async function sub(who, w, pcs, owner, spec, cat) {
  const ev = planEv(who, w, pcs, owner, spec, cat);
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true }));
  return r;
}
const statusOf = id => (S.plans.find(p => String(p._id) === String(id)) || {}).status;
const outOrdersOf = (owner, spec) => S.orders.filter(o => o.mode === 'out' && !o.voided && String(o.stockOwner || '') === owner && (o.items || []).some(i => i.spec === spec));
const sumW = os => r3(os.reduce((a, o) => a + (o.items || []).reduce((b, i) => b + Number(i.weight || 0), 0), 0));
const specRow = async (who, spec) => {
  const x = await call(who, { action: 'qStock', start: '2026-01-01', end: '2026-12-31' });
  return ((x && x.data && x.data.specAgg) || []).find(y => y._id === spec) || null;
};

(async () => {
  console.log('\n【d5061】寄存货补演练' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  const UNITS = [{ key: 'BB', unit: BB, nm: '本部' }, { key: 'JC', unit: JC, nm: '集采' }];
  seed(function (X) {
    X.orders = [];
    let i = 0;
    for (const u of UNITS) for (const [suf, role] of [['s', 'sales'], ['p', 'purchase'], ['k', 'keeper'], ['b', 'boss']]) {
      const oid = 'FAKE_' + u.key + suf;
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (70 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: u.unit });
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    // 2026-11-07 问716：问597 后集采、本部业务经理只能给名下客户提单、过客户账本闸；夹具补客户档（指定负责业务经理）与足额打款，断言不动
    X.cust_books = (X.cust_books || []).concat(UNITS.map(u => ({ _id: 'cb_d5061_' + u.key, ownerUnit: u.unit, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', limitFen: 1e9, mgrOpenid: 'FAKE_' + u.key + 's' })));
    X.cust_pays = (X.cust_pays || []).concat(UNITS.map(u => ({ _id: 'cp_d5061_' + u.key, ownerUnit: u.unit, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', amountFen: 1e9, payDate: '2026-11-01', reqId: 'd5061' + u.key })));
  });
  sentReset();
  for (const u of UNITS) {
    const N = u.nm, who = s => 'FAKE_' + u.key + s;
    console.log('\n── ' + N + ' ① 两张计划同时批抢同一余量 ──');
    let r = await st(who('p'), { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: u.unit, rows: [row('FH-D5061-' + u.key, SPEC, 30, 15)] });
    ok(r.ok === true, N + ' 入库 30 吨　' + msg(r));
    const rA = await sub(who('s'), 20, 10, u.unit), rB = await sub(who('s'), 20, 10, u.unit);
    ok(rA.ok === true && rB.ok === true, N + ' 批前两张 20 吨计划都能提（pending 不占用）　' + msg(rA) + '／' + msg(rB));
    const idA = rA.data && rA.data.id, idB = rB.data && rB.data.id;
    const rs = await Promise.all([call(who('b'), { action: 'reviewPlan', id: idA, pass: true }), call(who('b'), { action: 'reviewPlan', id: idB, pass: true })]);
    const okN = rs.filter(x => x && x.ok === true).length;
    ok(okN <= 1, N + ' 同时批：最多一张成功（实际 ' + okN + ' 张）　' + rs.map(msg).join('／'));
    ok(sumW(outOrdersOf(u.unit, SPEC)) <= 20.0005, N + ' 同时批：出库总吨不超 20（实际 ' + sumW(outOrdersOf(u.unit, SPEC)) + '）');
    let sr = await specRow(who('k'), SPEC);
    ok(sr && Number(sr.left) >= -0.0005, N + ' 同时批：库存不为负（结存 ' + (sr && sr.left) + '）');
    const losers = [idA, idB].filter(id => statusOf(id) === 'pending');
    ok(losers.length >= 1, N + ' 同时批：至少一张留在待审批（实际待审批 ' + losers.length + ' 张）');
    let retry = [];
    for (const id of losers) retry.push(await call(who('b'), { action: 'reviewPlan', id, pass: true }));
    const finalOk = okN + retry.filter(x => x && x.ok === true).length;
    ok(finalOk === 1, N + ' 刷新再批：全程恰一张成功（实际 ' + finalOk + ' 张）　' + retry.map(msg).join('／'));
    // 问363 起批准即占用，同时批可能两张都被退回（okN 为 0），刷新后逐张再批：成功的总数仍恰为 1，其余每张都得「库存不足」类拦截
    ok(retry.filter(x => !(x && x.ok === true)).every(x => x.ok === false && /库存不足|不够|不足/.test(msg(x))), N + ' 刷新再批：没成功的那张得「库存不足」类拦截　' + retry.map(msg).join('／'));
    ok(retry.length - retry.filter(x => x && x.ok === true).length >= 1, N + ' 刷新再批：至少一张被拦（实际被拦 ' + (retry.length - retry.filter(x => x && x.ok === true).length) + ' 张）');
    ok(sumW(outOrdersOf(u.unit, SPEC)) === 20, N + ' 终态：出库总吨恰 20（实际 ' + sumW(outOrdersOf(u.unit, SPEC)) + '）');

    console.log('\n── ' + N + ' ② 连点两次只记一次 ──');
    const rowsD = [row('FH-D5061-DUP-' + u.key, SPEC, 6, 3)];
    const imp = await Promise.all([1, 2].map(() => st(who('p'), { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: u.unit, rows: rowsD })));
    const impAgain = await st(who('p'), { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: u.unit, rows: rowsD });
    const dupN = S.orders.filter(o => o.ticketNo === 'FH-D5061-DUP-' + u.key).length;
    ok(dupN === 1, N + ' 发货表导入同票号并发两次＋再点一次：只记 1 张（实际 ' + dupN + '）　' + imp.map(x => x.ok + ':' + (x.msg || x.created)).join('／') + '／' + msg(impAgain));
    const before = S.plans.length;
    // 2026-11-11 问954：问64 起「手抖连点」＝同一次提交（同编号 reqId→同一意图）并发两下；30 分钟近似只提示不硬拦，挡的是随后另起一次的同内容（新编号→新意图）
    const evD = Object.assign(planEv(who('s'), 2, 1, u.unit, SPEC, '螺纹钢', 'FAKE_连点项目' + u.key), { reqId: 'r' + require('crypto').createHash('md5').update('D5061a' + u.key).digest('hex') });
    const subs = await Promise.all([1, 2].map(() => call(who('s'), evD)));
    const subAgain = await call(who('s'), Object.assign({}, evD, { reqId: 'r' + require('crypto').createHash('md5').update('D5061b' + u.key).digest('hex') }));
    ok(S.plans.length - before === 1, N + ' 提计划同内容并发两次＋再点一次（未确认重复）：只记 1 张（实际 +' + (S.plans.length - before) + '）　' + subs.map(msg).join('／') + '／' + msg(subAgain));
    ok(subAgain.ok === false, N + ' 再点一次被拦　' + msg(subAgain));

    console.log('\n── ' + N + ' ③ 盘螺不设件数、±1% ──');
    const COIL1 = '盘螺Φ8', COIL2 = '盘螺Φ10';
    r = await st(who('p'), { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: u.unit, rows: [row('FH-D5061-C1-' + u.key, COIL1, 10, 5), row('FH-D5061-C2-' + u.key, COIL2, 10, 5)] });
    ok(r.ok === true, N + ' 盘螺入库 2×10 吨　' + msg(r));
    for (const [spec, pound, inTol] of [[COIL1, 10.005, true], [COIL2, 10.15, false]]) {   // 问973：容差 1‰，入 10 吨容差 0.010；原 10.02（2‰）在旧 1% 内、现超 1‰，改 10.005（0.5‰）
      const p = await sub(who('s'), 10, 3, u.unit, spec, '盘螺');
      ok(p.ok === true, N + ' ' + spec + ' 提 10 吨计划（填件数 3）　' + msg(p));
      const pl = S.plans.find(x => String(x._id) === String(p.data && p.data.id));
      const planPcs = pl ? (pl.trucks || []).reduce((a, t) => a + (t.rows || []).reduce((b, y) => b + Number(y.pieces || 0), 0), 0) : -1;
      ok(planPcs === 0, N + ' ' + spec + ' 计划里件数记 0（实际 ' + planPcs + '）');
      const rv = await call(who('b'), { action: 'reviewPlan', id: p.data && p.data.id, pass: true });
      ok(rv.ok === true, N + ' ' + spec + ' 领导批准　' + msg(rv));
      const oid = rv.data && (rv.data.orderId || (rv.data.orderIds || [])[0]);
      const ord = () => S.orders.find(o => String(o._id) === String(oid));
      ok(ord() && (ord().items || []).every(i => Number(i.pieces || 0) === 0), N + ' ' + spec + ' 出库单件数 0');
      let x = await call(who('k'), { action: 'markPlanExported', id: oid });
      ok(x.ok === true, N + ' ' + spec + ' 导出　' + msg(x));
      x = await call('FAKE_wenxi', { action: 'uploadWenxiBill', id: oid, truck: ord().truck, bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], weights: [{ spec, weight: pound }] });
      ok(x.ok === true, N + ' ' + spec + ' 闻喜库填过磅 ' + pound + ' 吨　' + msg(x));
      x = await call(who('k'), { action: 'keeperConfirmBill', id: oid });
      ok(x.ok === true, N + ' ' + spec + ' 库管确认　' + msg(x));
      ok(ord() && r3(sumW([ord()])) === pound, N + ' ' + spec + ' 出库以闻喜库填数为准：' + pound + ' 吨（实际 ' + (ord() && sumW([ord()])) + '）');
      const sp = await specRow(who('k'), spec);
      ok(sp && (sp.pcs === null || sp.pcs === undefined) && !(Number(sp.outP) > 0), N + ' ' + spec + ' 读口不出件数（pcs ' + (sp && sp.pcs) + '，outP ' + (sp && sp.outP) + '）');
      if (inTol) ok(sp && Math.abs(Number(sp.left)) < 0.0005 && Math.abs(Number(sp.poundDiff || 0)) < 0.0005, N + ' ' + spec + ' 过磅 ' + pound + ' 吨在 1‰ 内：结存 0、磅差 0（实际 ' + (sp && sp.left) + '，磅差 ' + (sp && sp.poundDiff) + '）');
      else ok(sp && Math.abs(Number(sp.poundDiff || 0)) > 0.0005, N + ' ' + spec + ' 过磅 ' + pound + ' 吨超 1‰：记磅差（实际 ' + (sp && sp.poundDiff) + '，结存 ' + (sp && sp.left) + '）');
    }

    console.log('\n── ' + N + ' ④ 待办角标按单位过滤 ──');
    const other = u.unit === BB ? JC : BB;
    const mk = (code, owner) => ({ _id: 'PLAN_' + code, schemeCode: code, status: 'pending', stockOwner: owner, orgUnit: u.unit, totalWeight: 5, createTime: new Date(), date: '2026-10-31', rows: [{ spec: SPEC, weight: 5, pieces: 0 }], trucks: [] });
    S.plans.push(mk('SELF-' + u.key, ''), mk('OTH-' + u.key, other));
    const own = await call(who('s'), planEv(who('s'), 1, 1, u.unit, SPEC, '螺纹钢', 'FAKE_待办项目' + u.key));
    const codesOf = async w => {
      const t = await call(w, { action: 'qTodo' });
      return ((t && t.data && t.data.mine) || []).concat((t && t.data && t.data.others) || []).reduce((a, g) => a.concat((g.items || []).map(i => i.code)), []);
    };
    for (const [suf, nm] of [['b', '领导'], ['k', '库管'], ['p', '物采'], ['s', '业务经理']]) {
      const codes = await codesOf(who(suf));
      if (suf === 'b') ok(codes.indexOf(own.data && own.data.schemeCode) >= 0, N + ' 待办里有本单位寄存计划 ' + (own.data && own.data.schemeCode) + '（codes ' + codes.join(',') + '）');
      ok(codes.indexOf('SELF-' + u.key) < 0, N + nm + ' 待办里没有自营计划');
      ok(codes.indexOf('OTH-' + u.key) < 0, N + nm + ' 待办里没有别的寄存单位的计划');
    }
  }
  finish('d5061');
})().catch(e => { console.error('演练异常', e); process.exit(2); });
