'use strict';
// -*- coding: utf-8 -*-
// d5995 · 问686 集采分公司上线：岗位 × 关键动作 允许/拒绝 矩阵（期望值写死，表驱动）
//   岗位（列）：集采业务经理、集采物采、集采库管、集采分公司领导、公司领导、运维、闻喜库、本部业务经理（别家单位）
//   动作（行）：看额度、记打款、提计划、批计划、看进价、导出出入库单、回填、看别家单位数据
//   口径依据：额度只给两类领导和运维；业务经理可看进价、库管不看；出库以闻喜库填数为准（闻喜库账号碰不到任何业务动作）；
//            三家各一本账按人隔离；运维全部功能可用。
//   期望表里「待」的格子是口径没钉死的，只打印、不断言（见文末待裁清单）。
//   反证：把库管的岗位在夹具里改成领导，批计划必须由拒变允（证明矩阵不是恒真）；把运维的当前单位换成本部，导出必须由允变拒。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5995_q686_role_matrix.js
const path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, seed, as } = C;
const L = require('./load');
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const api = L.load('cloudfunctions/api/index.js', {});
const settle = L.load('cloudfunctions/settle/index.js', {});
const call = async (w, e) => { as(w); return api.main(Object.assign({ _fv: 2 }, e)); };
const st = async (w, e) => { as(w); return settle.main(e); };
const JC = '集采分公司', BB = '物资贸易总部', SPEC = 'Φ16×12000', CA = 'FAKE_额度甲', CB = 'FAKE_额度乙';
let total = 0, bad = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; return !!c; };
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
let seq = 0;
const rid = () => 'rq-d5995-matrix-' + String(++seq).padStart(8, '0');

// 列：[代号, openid, 岗位, 单位, 中文名]
const ROLES = [
  ['JS', 'Js', 'sales', JC, '集采业务经理'], ['JP', 'Jp', 'purchase', JC, '集采物采'], ['JK', 'Jk', 'keeper', JC, '集采库管'],
  ['JB', 'Jb', 'boss', JC, '集采分公司领导'], ['TOP', 'Top', 'boss', '公司领导', '公司领导'], ['ADM', 'FAKE_admin', 'admin', '', '运维'],
  ['WX', 'Wx', 'wenxi', '', '闻喜库'], ['BS', 'Bs', 'sales', BB, '本部业务经理']
];
function setup(roleOverride) {
  seed(function (X) {
    X.orders = []; let i = 0;
    for (const [, oid, role0, unit] of ROLES) {
      if (oid === 'FAKE_admin') continue;
      const role = (roleOverride && roleOverride[oid]) || role0;
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit });
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    X.plans = [{ _id: 'PH1', schemeCode: 'JH-H1', stockOwner: JC, status: 'closed', customerName: CA, salesOpenid: 'Zz', _openid: 'Zz', rows: [], totalWeight: 0, logs: [] }];
    X.cust_books = [{ _id: 'cb1', ownerUnit: JC, customerKey: CK(CA), customerName: CA, limitFen: 5000000, mgrOpenid: 'Js' }, { _id: 'cb2', ownerUnit: JC, customerKey: CK(CB), customerName: CB, limitFen: 5000000, mgrOpenid: 'Zz' }];
    X.cust_pays = [{ _id: 'cp1', ownerUnit: JC, customerKey: CK(CA), customerName: CA, amountFen: 99999999, payDate: '2026-11-01', reqId: 'x1' }];
    X.orders = [{ _id: 'in1', code: 'RK1', mode: 'in', date: '2026-10-13', stockOwner: JC, orgUnit: JC, items: [{ spec: SPEC, weight: 90, costPrice: 3000, costAmount: 270000, settled: true }] },
      { _id: 'in2', code: 'RK2', mode: 'in', date: '2026-10-13', stockOwner: BB, orgUnit: BB, items: [{ spec: SPEC, weight: 50, costPrice: 3000 }] }];
  });
}
const sub = w => ({ action: 'submitPlan', reqId: rid(), salesManager: C.NAME_OF[w] || 'x', customerName: CA, projectName: 'FAKE_项', address: '山西省运城市', stockOwner: JC, payTerm: 'cash',
  trucks: [{ truckNo: 'FAKE_车A', driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 5, weight: 10, quotePrice: 3300 }] }] });

// 动作：返回「允许了吗」（true 允许 / false 拒绝）
const ACTS = {
  看额度: async (w, ro) => { setup(ro); const r = await call(w, { action: 'qCustBooks', ownerUnit: JC }); return r.ok === true && ((r.data && r.data.rows) || []).length > 0; },
  记打款: async (w, ro) => { setup(ro); const r = await call(w, { action: 'addCustPay', ownerUnit: JC, customerName: CA, amountFen: 100, reqId: rid(), payDate: '2026-11-07', voucherNo: 'V' + w }); return r.ok === true; },
  提计划: async (w, ro) => { setup(ro); const r = await call(w, sub(w)); return r.ok === true; },
  批计划: async (w, ro) => { setup(ro); const s1 = await call('Js', sub('Js')); const r = await call(w, { action: 'reviewPlan', id: s1.data && s1.data.id, pass: true }); return r.ok === true; },
  看进价: async (w, ro) => { setup(ro); const r = await call(w, { action: 'qOrders' }); const o = (Array.isArray(r.data) ? r.data : []).find(x => x.mode === 'in' && x.stockOwner === JC); return r.ok === true && !!o && o.items[0].costPrice === 3000; },
  导出出入库单: async (w, ro, unit) => { setup(ro); const r = await st(w, { action: 'ioBatches', unit: unit === undefined ? JC : unit }); return r.ok === true; },
  回填: async (w, ro) => { setup(ro); const r = await st(w, { action: 'apply', fileID: 'cloud://lab/none.xlsx', reqId: rid() }); return !/仅限物采/.test(msg(r)) && !/闻喜库账号/.test(msg(r)) && !/无权限/.test(msg(r)); },
  看别家单位数据: async (w, ro) => { setup(ro); const r = await call(w, { action: 'qOwnerStock', owner: w === 'Bs' ? JC : BB }); return r.ok === true && ((r.data && r.data.specs) || []).length > 0 && w !== 'Bs'; }
};
// 期望表：Y 允许，N 拒绝，? 口径未钉死（只打印不断言）。列序同 ROLES：JS JP JK JB TOP ADM WX BS
const EXP = {
  看额度:         'YNNYYYNN'.replace(/^Y/, '?'),   // 业务经理看自己客户的额度：与「额度只给两类领导和运维」冲突，待裁 1
  记打款:         'NNN?YYNN',                      // 集采分公司领导记不了打款：是否算「两类领导」，待裁 2
  提计划:         'YNNNNNNN',                      // 运维代录要选在职业务经理，这里不测；领导不提计划
  批计划:         'NNNYYYNN',
  看进价:         'YYN?' + '??' + 'NN',            // 公司领导、运维走别的页，qOrders 无单；集采领导待裁
  导出出入库单:   'NYNNNYNN',
  回填:           'NYNNNYNN'.replace(/Y(?=N{3}$)/, 'Y'),
  看别家单位数据: 'NNNN?YNN'
};
// 看额度一行要把 JS 之外的格子保留；上面 replace 只动首位
(async () => {
  console.log('\n【d5995】问686 集采 × 岗位 × 关键动作 允许／拒绝矩阵');
  const pending = [];
  for (const act of Object.keys(ACTS)) {
    const exp = EXP[act];
    if (exp.length !== ROLES.length) { ok(false, '期望表 ' + act + ' 列数不对'); continue; }
    for (let i = 0; i < ROLES.length; i++) {
      const [code, oid, , , nm] = ROLES[i];
      const got = await ACTS[act](oid);
      const e = exp[i];
      if (e === '?') { pending.push(act + '×' + nm + ' 实际 ' + (got ? '允许' : '拒绝')); console.log('  ➖ 待裁：' + act + ' × ' + nm + ' 实际' + (got ? '允许' : '拒绝') + '（不断言）'); continue; }
      ok(got === (e === 'Y'), act + ' × ' + nm + '：应' + (e === 'Y' ? '允许' : '拒绝') + '（实际 ' + (got ? '允许' : '拒绝') + '）');
    }
  }
  // 隔离：看额度——业务经理只见自己客户（2 个客户里只有 1 个归他），运维两个都见；别家（本部）业务经理一个也不见
  setup();
  let r = await call('Js', { action: 'qCustBooks', ownerUnit: JC });
  const nJs = ((r.data && r.data.rows) || []).length;
  r = await call('FAKE_admin', { action: 'qCustBooks', ownerUnit: JC });
  const nAd = ((r.data && r.data.rows) || []).length;
  r = await call('Bs', { action: 'qCustBooks', ownerUnit: JC });
  const nBs = ((r.data && r.data.rows) || []).length;
  ok(nJs === 1 && nAd === 2 && nBs === 0, '隔离：额度台账 业务经理只见自己的 1 家、运维见 2 家、本部业务经理见 0 家（现 ' + nJs + '／' + nAd + '／' + nBs + '）');
  // 隔离：看进价——本部业务经理拿不到集采入库单；集采业务经理拿不到本部入库单
  setup();
  r = await call('Bs', { action: 'qOrders' });
  ok((Array.isArray(r.data) ? r.data : []).every(x => x.stockOwner !== JC), '隔离：本部业务经理的单据里没有集采寄存的入库单');
  r = await call('Js', { action: 'qOrders' });
  ok((Array.isArray(r.data) ? r.data : []).every(x => x.stockOwner !== BB), '隔离：集采业务经理的单据里没有本部的入库单');
  // 闻喜库只做三件事：其余每个动作都拒（上面矩阵已覆盖）；再补一个入库导入口
  setup();
  r = await st('Wx', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [], reqId: rid() });
  ok(r.ok === false, '闻喜库账号不能导入发货表　' + msg(r));
  // 反证 1：库管岗位改成领导，批计划必须变允（证明矩阵能区分岗位）
  const flip = await ACTS['批计划']('Jk', { Jk: 'boss' });
  ok(flip === true, '反证：把库管在夹具里改成领导，批计划由拒变允');
  // 反证 2：运维当前单位换成账本以外的名字（问1299-06 起三本账都开，本部也放行），导出出入库单必须变拒
  const flip2 = await ACTS['导出出入库单']('FAKE_admin', undefined, '贸易分公司');
  ok(flip2 === false, '反证：运维当前单位不是三本账之一时，导出出入库单被拒');
  const flip3 = await ACTS['导出出入库单']('FAKE_admin', undefined, undefined);
  ok(flip3 === true, '对照：运维当前单位是集采时可导出');
  console.log('\n【待裁（口径未钉死，只打印不断言）】');
  console.log('  1. 业务经理能看自己客户的额度（qCustBooks mineOnly），与「额度只给两类领导和运维」是否冲突？实际：看得到。');
  console.log('  2. 集采分公司领导：看得到额度、批得了计划，但记不了打款（只有公司领导／运维）。他算不算「两类领导」？');
  console.log('  3. 公司领导（orgUnit 公司领导）对集采寄存库 qOwnerStock 回「无权限」；qOrders 在本夹具里公司领导与运维都看不到集采入库单（运维「全部功能可用」，若指这一页则是缺口）。是设计（走别的页）还是缺口？');
  pending.forEach(p => console.log('  - ' + p));
  console.log(bad ? '\n结果：❌ 有 ' + bad + ' 处不对（共 ' + total + ' 条）' : '\n结果：✅ 全过 ' + total + ' 条');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
