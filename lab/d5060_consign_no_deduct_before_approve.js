'use strict';
// -*- coding: utf-8 -*-
// d5060 · 寄存货「审批前不核减」单独反证（问361 收尾，补 d3995 header 写明的缺口）
//   口径（B4，用户定）：库存在领导审批完才核减；提了计划（pending）不建出库单、不占用、不预留。
//   本部、集采各走一遍：导入 30 吨 → 提 4 吨计划（pending）→ 库存页出库吨不变、库里没有出库单、
//     另一张 28 吨计划仍能提（说明 4 吨没被预留）、31 吨的计划被拦（提交闸仍在）→ 领导批准 → 出库单出现、出库吨 +4、
//     再提 28 吨被拦（批后可用只剩 26）。
//   反证：D5060_MUT=序号 把云函数源码对应一行换掉再整条重跑，必须红（退出码 1）。
//     M0 提计划时就顺手建出库单（提前核减）；M1 把 pending 计划算进占用（提前预留）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5060_consign_no_deduct_before_approve.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, sentReset, finish, as } = C;
const L = require('./load');

const MUTS = [
  ['M0 提计划时就建出库单（提前核减）', 'api', 'const r = await db.collection(PLANS).add({ data: newRev(data) });',
    "const r = await db.collection(PLANS).add({ data: newRev(data) }); await db.collection(ORDERS).add({ data: { mode: 'out', voided: false, date: '2026-10-31', stockOwner: data.stockOwner || '', items: (data.rows || []).map(x => ({ spec: x.spec, grade: x.grade, weight: x.weight, pieces: x.pieces })), totalWeight: data.totalWeight, planId: String(r._id) } });"],
  ['M1 pending 计划算进占用（提前预留）', 'api', 'async function livePlanReservedBySpec(excludePlanId, owner) { return SA.reservedBySpec(db, excludePlanId, owner); }',
    "async function livePlanReservedBySpec(excludePlanId, owner) { const o = await SA.reservedBySpec(db, excludePlanId, owner); const pr = await db.collection(PLANS).where({ status: 'pending' }).limit(1000).get(); (pr.data || []).forEach(p => { if (String(p._id) === String(excludePlanId)) return; (p.rows || []).forEach(x => { const k = SA.key(x.spec); o[k] = o[k] || { w: 0, p: 0 }; o[k].w += Number(x.weight || 0); }); }); return o; }"]
];
const MI = process.env.D5060_MUT === undefined ? -1 : Number(process.env.D5060_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? [{ from: MUTS[MI][2], to: MUTS[MI][3] }] : [];
const api = L.load('cloudfunctions/api/index.js', { replace: repl('api') });
const settle = L.load('cloudfunctions/settle/index.js', {});
const call = async (who, ev) => { as(who); return api.main(ev); };
const st = async (who, ev) => { as(who); return settle.main(ev); };

const SPEC = 'Φ16×12000';
const JC = '集采分公司', BB = '物资贸易总部';
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const row = (tk, truck, w, pcs) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: pcs, weight: w, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
let seq = 0;
async function sub(who, w, pcs, owner) {
  const ev = { action: 'submitPlan', payTerm: 'cash', salesManager: C.NAME_OF[who], customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_项目' + (++seq), address: '山西省运城市', stockOwner: owner,
    trucks: [{ truckNo: 'FAKE_车P' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: pcs, weight: w, quotePrice: 3300 }] }] };
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true }));
  return r;
}
const outW = async who => {
  const x = await call(who, { action: 'qStock', start: '2026-01-01', end: '2026-12-31' });
  const a = ((x && x.data && x.data.specAgg) || []).find(y => y._id === SPEC);
  return r3(a ? a.outW : 0);
};
const outOrders = owner => S.orders.filter(o => o.mode === 'out' && !o.voided && String(o.stockOwner || '') === owner).length;

(async () => {
  console.log('\n【d5060】寄存货审批前不核减' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  const UNITS = [{ key: 'BB', unit: BB, nm: '本部' }, { key: 'JC', unit: JC, nm: '集采' }];
  seed(function (X) {
    X.orders = [];
    let i = 0;
    for (const u of UNITS) for (const [suf, role] of [['s', 'sales'], ['p', 'purchase'], ['k', 'keeper'], ['b', 'boss']]) {
      const oid = 'FAKE_' + u.key + suf;
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: u.unit });
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    // 2026-11-07 问716：问597 后集采、本部业务经理只能给名下客户提单、过客户账本闸；夹具补客户档（指定负责业务经理）与足额打款，断言不动
    X.cust_books = (X.cust_books || []).concat(UNITS.map(u => ({ _id: 'cb_d5060_' + u.key, ownerUnit: u.unit, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', limitFen: 1e9, mgrOpenid: 'FAKE_' + u.key + 's' })));
    X.cust_pays = (X.cust_pays || []).concat(UNITS.map(u => ({ _id: 'cp_d5060_' + u.key, ownerUnit: u.unit, customerKey: 'FAKE_客户甲有限公司', customerName: 'FAKE_客户甲有限公司', amountFen: 1e9, payDate: '2026-11-01', reqId: 'd5060' + u.key })));
  });
  sentReset();
  for (const u of UNITS) {
    const N = u.nm, who = s => 'FAKE_' + u.key + s;
    console.log('\n── ' + N + ' ──');
    let r = await st(who('p'), { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: u.unit, rows: [row('FH-D5060-' + u.key, 'FAKE_车' + u.key, 30, 15)] });
    ok(r.ok === true, N + ' 入库 30 吨　' + msg(r));
    const o0 = await outW(who('k')), n0 = outOrders(u.unit);
    r = await sub(who('s'), 4, 2, u.unit);
    ok(r.ok === true, N + ' 提 4 吨计划成功　' + msg(r));
    const pidA = r.data && r.data.id;
    ok(S.plans.find(p => String(p._id) === String(pidA)).status === 'pending', N + ' 计划待审批（pending）');
    ok(await outW(who('k')) === o0, N + ' 批前 库存页出库吨不变（实际 ' + (await outW(who('k'))) + '，原 ' + o0 + '）');
    ok(outOrders(u.unit) === n0, N + ' 批前 库里没有新出库单（实际 ' + outOrders(u.unit) + '，原 ' + n0 + '）');
    r = await sub(who('s'), 28, 14, u.unit);
    ok(r.ok === true, N + ' 批前 4 吨没被预留：再提 28 吨成功（30 吨在库）　' + msg(r));
    const pidB = r.data && r.data.id;
    r = await sub(who('s'), 31, 15, u.unit);
    ok(r.ok === false, N + ' 批前 提交闸仍在：提 31 吨超在库被拦　' + msg(r));
    r = await call(who('b'), { action: 'reviewPlan', id: pidA, pass: true });
    ok(r.ok === true, N + ' 本单位领导批准 4 吨计划　' + msg(r));
    // 问363（用户：出库最后必须以闻喜库为准）：批准只占用、不核减；库存页出库吨要等闻喜库填完才 +4（审批前不核减的口径更严：批后、填前仍须 +0）
    ok(r3((await outW(who('k'))) - o0) === 0, N + ' 批后闻喜库没填：出库吨仍 +0（只占用不核减）（实际 +' + r3((await outW(who('k'))) - o0) + '）');
    ok(outOrders(u.unit) === n0 + 1, N + ' 批后 出库单 +1（实际 ' + (outOrders(u.unit) - n0) + '）');
    S.orders.filter(o => o.mode === 'out' && !o.voided && String(o.stockOwner || '') === u.unit).forEach(o => { o.wxStatus = 'done'; o.wbConfirmed = true; });
    ok(r3((await outW(who('k'))) - o0) === 4, N + ' 闻喜库填完后 出库吨 +4（实际 +' + r3((await outW(who('k'))) - o0) + '）');
    r = await call(who('b'), { action: 'reviewPlan', id: pidB, pass: true });
    ok(r.ok === false, N + ' 批后 可用只剩 26 吨：批 28 吨那张被拦　' + msg(r));
  }
  finish('d5060');
})().catch(e => { console.error('演练异常', e); process.exit(2); });
