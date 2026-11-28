'use strict';
// -*- coding: utf-8 -*-
// d6002 · 问597 集采／本部业务经理只能给「名下客户」（cust_books.mgrOpenid）提计划（index.js actSubmitPlan ＋ custbook.js salesMayFor）
//   ① 名下客户能提；别人名下、无人负责的客户服务端拒；别单位的账本里同名客户也不算名下
//   ② 领导（公司领导、运维）不受名下闸，照旧能提；贸易业务经理不走这条
//   反证：D6002_MUT=序号 撤掉某条修复整条重跑，必须红；无参数运行时逐个子进程跑一遍
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6002_q597_sales_own_customer.js
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');

const MUTS = [
  ['M1 名下闸整段撤掉', 'index', [["if (!may) return fail('这个客户不在你名下，不能提计划');", ""]]],
  ['M2 名下闸不管业务经理', 'index', [["if (!asCustomer && me.role === 'sales') {\n    let may", "if (false) {\n    let may"]]],
  ['M4 改单换客户不核名下', 'index', [["if (!may) return fail('这个客户不在你名下，不能提计划');\n    }\n    if (pc.rows ||", "}\n    if (pc.rows ||"]]],
  ['M5 空客户名放行', 'custbook', [["const ck = C.ckNorm(customerName); if (!ck) return false;", "const ck = C.ckNorm(customerName); if (!ck) return true;"]]],
  ['M6 档案核对只认原写法', 'custbook', [["if (await same('plans', { stockOwner: unit }, 'customerName')) return true;", ""], ["if (await same('orders', { stockOwner: unit, mode: 'out' }, 'party')) return true;", ""]]],
  ['M3 核对恒通过', 'custbook', [["return !sc.err && sc.unit === s_(unit) && !!sc.mine && sc.mine.has(ck);", "return true;"]]]
];
const MI = process.env.D6002_MUT === undefined ? -1 : Number(process.env.D6002_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
const ok2 = (c, m) => (MI >= 0 ? (c ? true : (ok(false, m), false)) : ok(c, m));
const ABS = path.join(L.ROOT, 'cloudfunctions/api/custbook.js');
const cbMod = L.load('cloudfunctions/api/custbook.js', { replace: repl('custbook') });
{ const mm = new Module(ABS, null); mm.filename = ABS; mm.exports = cbMod; mm.loaded = true; require.cache[ABS] = mm; }
const api = L.load('cloudfunctions/api/index.js', { replace: repl('index') });
const settle = L.load('cloudfunctions/settle/index.js', {});
const st = async (who, ev) => { as(who); return settle.main(ev); };
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const SPEC = 'Φ16×12000', JC = '集采分公司', BB = '物资贸易总部';
const CJ1 = 'FAKE_集采甲客户', CJ2 = 'FAKE_集采乙客户', CJ0 = 'FAKE_集采无人客户', CB1 = 'FAKE_本部甲客户';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
let seq = 0;
const rid = () => 'rq-d6002-' + String(++seq).padStart(8, '0');
async function sub(who, cust, owner, x) {
  const ev = Object.assign({ action: 'submitPlan', reqId: rid(), salesManager: C.NAME_OF[who], customerName: cust, projectName: 'FAKE_项目' + seq, address: '山西省运城市', stockOwner: owner, payTerm: 'cash',
    trucks: [{ truckNo: 'FAKE_车Y' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 1, quotePrice: 3300 }] }] }, x || {});
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true, reqId: rid() }));
  return r;
}
const NOT_MINE = /不在你名下/;

(async () => {
  if (MI < 0) console.log('\n【d6002】问597 集采／本部业务经理只能给名下客户提计划：服务端拦，领导、运维不受限');
  seed(function (X) {
    X.orders = [];
    let i = 0;
    for (const [oid, role, unit] of [['FAKE_Js', 'sales', JC], ['FAKE_Js2', 'sales', JC], ['FAKE_Jb', 'boss', JC], ['FAKE_Bs', 'sales', BB], ['FAKE_Jp', 'purchase', JC], ['FAKE_Bp', 'purchase', BB]]) {
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit });
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    // 客户档：历史计划让客户进「本单位客户档」，才指定得了负责业务经理
    X.plans = (X.plans || []).concat([[JC, CJ1], [JC, CJ2], [JC, CJ0], [BB, CB1], [BB, CJ1], [JC, 'FAKE_集采 丙客户'], [JC, 'ＦＡＫＥ_集采丁客户']].map(([u, c], k) => ({ _id: 'PH6002' + k, schemeCode: 'JH-H6002-' + k, stockOwner: u, status: 'closed', customerName: c, salesOpenid: u === JC ? 'FAKE_Js' : 'FAKE_Bs', _openid: u === JC ? 'FAKE_Js' : 'FAKE_Bs', rows: [], totalWeight: 0, logs: [], createdAt: new Date('2026-10-01') })));
  });
  const row = (tk, w) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: Math.round(w / 2), weight: w, truck: 'FAKE_车' + tk, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
  let r = await st('FAKE_Jp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [row('FH-D6002-J', 90)] });
  ok2(r.ok === true, '前置：集采入库 90 吨　' + msg(r));
  r = await st('FAKE_Bp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: BB, rows: [row('FH-D6002-B', 30)] });
  ok2(r.ok === true, '前置：本部入库 30 吨　' + msg(r));
  for (const [u, c] of [[JC, CJ1], [JC, CJ2], [JC, CJ0], [BB, CB1], [BB, CJ1]]) {
    r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: u, customerName: c, amountFen: 100000000, reqId: rid(), payDate: '2026-11-01' });
    ok2(r.ok === true, '前置：运维给 ' + u + ' 的「' + c + '」记一笔大额打款（让预付够用，只验名下闸）　' + msg(r));
  }
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: JC, customerName: CJ1, mgrUid: 'U_FAKE_Js' });
  ok2(r.ok === true, '前置：公司领导指定集采「甲客户」归 FAKE_Js　' + msg(r));
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: JC, customerName: CJ2, mgrUid: 'U_FAKE_Js2' });
  ok2(r.ok === true, '前置：公司领导指定集采「乙客户」归 FAKE_Js2　' + msg(r));
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: BB, customerName: CB1, mgrUid: 'U_FAKE_Bs' });
  ok2(r.ok === true, '前置：公司领导指定本部「甲客户」归 FAKE_Bs　' + msg(r));
  const n0 = () => S.plans.length;

  let n = n0();
  r = await sub('FAKE_Js', CJ1, JC);
  ok2(r.ok === true && n0() === n + 1, '① 集采业务经理给自己名下客户提计划：收　' + msg(r));
  n = n0();
  r = await sub('FAKE_Js', CJ2, JC);
  ok2(r.ok === false && NOT_MINE.test(msg(r)) && n0() === n, '① 集采业务经理给别人名下客户提计划：拒、没写　' + msg(r));
  r = await sub('FAKE_Js2', CJ1, JC);
  ok2(r.ok === false && NOT_MINE.test(msg(r)) && n0() === n, '① 集采另一位业务经理给 FAKE_Js 的客户提计划：拒、没写　' + msg(r));
  r = await sub('FAKE_Js', CJ0, JC);
  ok2(r.ok === false && NOT_MINE.test(msg(r)) && n0() === n, '① 集采业务经理给无人负责的客户提计划：拒、没写　' + msg(r));
  r = await sub('FAKE_Js2', CJ2, JC);
  ok2(r.ok === true && n0() === n + 1, '① 集采另一位业务经理给自己名下客户提计划：收　' + msg(r));
  n = n0();
  r = await sub('FAKE_Bs', CB1, BB);
  ok2(r.ok === true && n0() === n + 1, '① 本部业务经理给自己名下客户提计划：收　' + msg(r));
  n = n0();
  r = await sub('FAKE_Bs', CJ1, BB);
  ok2(r.ok === false && NOT_MINE.test(msg(r)) && n0() === n, '① 本部业务经理给本部账里无人负责的同名客户提计划（集采里是别人的）：拒、没写　' + msg(r));
  r = await sub('FAKE_Js', CB1, JC);
  ok2(r.ok === false && NOT_MINE.test(msg(r)) && n0() === n, '① 集采业务经理给本部名下的客户提到集采：拒、没写　' + msg(r));
  r = await sub('FAKE_Js', CJ1, BB);
  ok2(r.ok === false && n0() === n, '① 集采业务经理把本部当出库单位提计划：拒、没写　' + msg(r));

  n = n0();
  r = await sub('FAKE_admin', CJ2, JC, { salesUid: 'U_FAKE_Js2' });
  ok2(r.ok === true && n0() === n + 1, '② 运维代录别人名下客户的计划：照旧收　' + msg(r));
  n = n0();
  r = await sub('FAKE_admin', CJ0, JC, { salesUid: 'U_FAKE_Js' });
  ok2(r.ok === true && n0() === n + 1, '② 运维代录无人负责客户的计划：照旧收　' + msg(r));
  r = await sub('FAKE_boss', CJ1, JC);
  ok2(r.ok === false && !NOT_MINE.test(msg(r)), '② 公司领导本就不能提计划（原口径）：拒，且不是名下闸拦的　' + msg(r));

  n = n0();
  r = await sub('FAKE_Js', '', JC);
  ok2(r.ok === false && n0() === n, '① 集采业务经理不填客户名提计划：拒、没写（空名在别处已拦，名下闸不必再管）　' + msg(r));
  // ③ 问703（隔离审查）：已收的待审计划，业务经理申请把客户改成别人名下的：拒、没生成改单申请
  n = n0();
  r = await sub('FAKE_Js', CJ1, JC);
  const pl = S.plans[S.plans.length - 1], nq = (S.requests || []).length;
  ok2(r.ok === true, '③ 前置：集采业务经理给自己名下客户提计划　' + msg(r));
  r = await call('FAKE_Js', { action: 'applyPlanChange', reqId: rid(), planId: String(pl._id), type: 'edit', reason: '改客户', changes: { head: { customerName: CJ2 } } });
  ok2(r.ok === false && NOT_MINE.test(msg(r)) && (S.requests || []).length === nq, '③ 申请把计划客户改成别人名下的客户：拒、没生成申请　' + msg(r));
  r = await call('FAKE_Js', { action: 'applyPlanChange', reqId: rid(), planId: String(pl._id), type: 'edit', reason: '改客户', changes: { head: { customerName: CJ0 } } });
  ok2(r.ok === false && NOT_MINE.test(msg(r)) && (S.requests || []).length === nq, '③ 申请把计划客户改成无人负责的客户：拒、没生成申请　' + msg(r));
  r = await call('FAKE_Js', { action: 'applyPlanChange', reqId: rid(), planId: String(pl._id), type: 'edit', reason: '改项目名', changes: { head: { projectName: 'FAKE_新项目' } } });
  ok2(r.ok === true, '③ 反面：只改项目名（不换客户）照旧收　' + msg(r));

  // ④ 问698-9：空名（只有空白）业务经理提计划：名下闸拒；档案核对按 ck 统一比（计划里存的是带空格、全角的写法，换写法也认）
  // 提计划入口会把空客户名补成业务经理名字，到不了名下闸；所以直接对核对函数验：空名（含全角空白、零宽字符）对集采／本部业务经理一律不放行
  {
    const cb0 = cbMod.create({ db: require('wx-server-sdk').database(), ownUnit: () => '', canEdit: () => false, canPay: () => false, findSales: async () => null });
    const me0 = { role: 'sales', status: 'active', _openid: 'FAKE_Js' };
    for (const nm of ['', ' 　 ', '\u200b', null, undefined]) {
      ok2(await cb0.salesMayFor(me0, JC, nm) === false && await cb0.salesMayFor(me0, BB, nm) === false, '④ 业务经理核对「' + JSON.stringify(nm) + '」当客户名：集采、本部都不放行');
    }
    ok2(await cb0.salesMayFor(me0, '贸易分公司', '') === true, '④ 反面：贸易分公司不走名下闸，空名照旧放行（原口径）');
    ok2(await cb0.salesMayFor({ role: 'boss' }, JC, '') === true, '④ 反面：领导不走名下闸');
  }
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: JC, customerName: 'FAKE_集采丙客户', mgrUid: 'U_FAKE_Js' });
  ok2(r.ok === true, '④ 档案里只有带空格写法的客户，换成无空格写法指定负责人：认得　' + msg(r));
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: JC, customerName: 'FAKE_集采丁客户', mgrUid: 'U_FAKE_Js' });
  ok2(r.ok === true, '④ 档案里只有全角写法的客户，换成半角写法指定负责人：认得　' + msg(r));
  r = await call('FAKE_boss', { action: 'setCustMgr', ownerUnit: JC, customerName: 'FAKE_集采根本没有', mgrUid: 'U_FAKE_Js' });
  ok2(r.ok === false, '④ 反面：档案里没有的客户照旧拒　' + msg(r));

  if (MI >= 0 || process.env.D6002_ONLY) C.finish(MI >= 0 ? 'd6002〔反证 ' + MUTS[MI][0] + '〕' : 'd6002');
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D6002_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  C.finish('d6002');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
