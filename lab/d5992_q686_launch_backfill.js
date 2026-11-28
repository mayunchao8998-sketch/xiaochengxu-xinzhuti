// -*- coding: utf-8 -*-
'use strict';
// d5992 · 问686-5④：集采上线当天由运维执行的数据补登（docs/部署-集采上线当天数据补登-20261107.md）在演练桩上跑通
//   ① 杨晓锋（公司领导档：贸易分公司 boss、bookAll、planUnits 贸易＋本部）按文档里的控制台语句只补登 unitStockReadUnits（语句在桩库原样执行，更新条数必须为 1）；
//      planUnits 不加集采（问534：杨晓锋计划只批贸易和本部；审核裁 问686-续）。补登后：planUnits 仍恰为贸易＋本部、不含集采；待批计划仍只有贸易＋本部、批不了集采计划；
//      库存仍看得到集采（bookAll）、授权表 granted(read) 恰为 贸易＋集采＋本部（本部来自贸易两账天然读权，补登前已在）；仍看不到别家（电商分公司）；其余字段（bookAll、岗位、单位）不丢
//   ② setCustMgr 逐客户指定后：业务经理只见本人客户（逐人数客户数对得上）；指定前一个都看不到；业务经理自己不能指定
//   反证（子进程各跑一遍，必须变红）：D5992_SKIP=plan 误把集采写进 planUnits；=stock 不补 unitStockReadUnits；=mgr 不指定业务经理；=guard 语句不带保护条件（误改别人档案）
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5992_q686_launch_backfill.js
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, seed, call, stub } = C;
const SKIP = process.env.D5992_SKIP || '';
const JC = '集采分公司', BB = '物资贸易总部', TR = '贸易分公司', DS = '电商分公司';
let bad = 0;
const ok = (c, m) => { if (SKIP) { if (!c) { bad++; console.log('  ❌ ' + m); } return !!c; } return C.ok(c, m); };
const SPEC = 'Φ16×12000';
const RT = require('../cloudfunctions/api/unitstock_runtime.js');
const YID = 'U_FAKE_Yang';

// —— 控制台语句：与文档第二节逐字同构（db.collection('users').where({ _id, role, bookAll }).update({ data })）——
async function consoleUpdate(db, userId, newPlan, newRead) {
  const data = {};
  if (newPlan) data.planUnits = newPlan;   // 只在反证 SKIP=plan（误把集采写进 planUnits）时传入；文档语句不带 planUnits
  if (newRead) data.unitStockReadUnits = newRead;
  const where = SKIP === 'guard' ? {} : { _id: userId, role: 'boss', bookAll: true };
  return db.collection('users').where(where).update({ data: data });
}
const uniq = a => a.filter((x, i) => a.indexOf(x) === i);

(async () => {
  if (!SKIP) console.log('\n【d5992】问686-5④ 集采上线当天数据补登：杨晓锋范围、setCustMgr 逐客户指定');
  const mk = (id, o) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: 'pending', customerName: 'FAKE_客户', createTime: new Date(), rows: [{ spec: 'Φ25', grade: 'HRB400E', pieces: 10, weight: 20, quotePrice: 3300 }], totalWeight: 20, logs: [] }, o);
  seed(function (X) {
    const U = (oid, role, unit, ex) => { X.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + X.users.length), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }, ex || {})); C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name; };
    U('FAKE_Yang', 'boss', TR, { planUnits: [TR, BB], bookAll: true });
    U('FAKE_Other', 'boss', TR, { planUnits: [TR, BB] });   // 另一位无 bookAll 的贸易领导：语句保护条件不许误改他
    U('FAKE_Js', 'sales', JC); U('FAKE_Js2', 'sales', JC); U('FAKE_Bs', 'sales', BB);
    X.plans = (X.plans || []).concat([
      mk('PJ', { stockOwner: JC, orgUnit: JC }), mk('PB', { stockOwner: BB, orgUnit: BB }), mk('PS', { orgUnit: TR }), mk('PD', { stockOwner: DS, orgUnit: DS }),
      // 集采客户档（有过往来的客户才能指定）：甲乙归 Js，丙归 Js2，丁暂不指定
      ...['FAKE_集采客户甲', 'FAKE_集采客户乙', 'FAKE_集采客户丙', 'FAKE_集采客户丁'].map((c, i) => mk('PC' + i, { stockOwner: JC, orgUnit: JC, status: 'closed', customerName: c, salesOpenid: 'FAKE_Js', _openid: 'FAKE_Js', totalWeight: 0, rows: [] }))
    ]);
    X.requests = (X.requests || []).concat([{ _id: 'RQ_J', kind: 'plan', status: 'pending', orgUnit: JC, targetId: 'PJ', applicant: 'FAKE_sales', signers: [], createTime: new Date() }]);
    const bal = (unit, book) => ({ _id: 'usb_FAKE_' + unit, unit, specKey: SPEC, spec: SPEC, bookPieces: book, book, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, ver: 0, heldBy: [] });
    X.unit_stock_bal = [bal(JC, 40), bal(BB, 25), bal(DS, 7)];
  });
  const planIds = async who => { const r = await call(who, { action: 'qPlans', status: 'pending' }); const ls = (r && r.ok && r.data && (r.data.list || r.data.plans || r.data)) || []; return Array.isArray(ls) ? ls.map(p => String(p._id)) : []; };
  const stockUnits = async who => { const r = await call(who, { action: 'qUnitStockBal', _fv: 2 }); const rs = (r && r.data && (r.data.rows || r.data.list)) || []; return uniq(rs.map(x => x.unit)); };

  // ===== 补登前 =====
  let ids = await planIds('FAKE_Yang'), su = await stockUnits('FAKE_Yang');
  ok(ids.includes('PS') && ids.includes('PB') && !ids.includes('PJ'), '补登前：杨晓锋待批计划只有贸易＋本部、没有集采（实 ' + ids.sort().join(',') + '）');
  // 库存页：杨晓锋是 bookAll 领导，补登前后都看全部寄存单位（ownerReadOk 走 bookCanOf，不看 unitStockReadUnits）——这里只钉「没因补登变少」，不当判据
  ok(su.includes(JC), '补登前：杨晓锋 bookAll 本来就读得到集采库存（实 ' + su.join('、') + '）；unitStockReadUnits 对他无实效，见文档');
  ok(!RT.granted(S.users.find(u => u._id === YID), 'read').includes(JC), '补登前：授权表 granted(read) 不含集采（unitStockReadUnits 空）');
  { const g0 = RT.granted(S.users.find(u => u._id === YID), 'read');   // 问1025（b8ac85948）贸易两账：贸易四岗天然另有本部读权（api/unitstock_runtime.js tradeTwo），补登前就在，不是补登所得
    ok(g0.includes(BB) && !g0.includes(JC) && !g0.includes(DS), '补登前：授权表 granted(read) 已含本部（贸易两账天然读权）、不含集采与别家（实 ' + g0.join('、') + '）'); }
  const before = JSON.stringify(S.users.find(u => u._id === 'U_FAKE_Other'));

  // ===== ① 运维在控制台执行补登（先读后写：新数组＝旧数组∪集采分公司）=====
  const db = stub.database();
  const cur = (await db.collection('users').doc(YID).get()).data;
  ok(Array.isArray(cur.planUnits) && cur.planUnits.length === 2 && !cur.unitStockReadUnits, '① 执行前读到杨晓锋档：planUnits＝' + JSON.stringify(cur.planUnits) + '，unitStockReadUnits 无');
  const newPlan = SKIP === 'plan' ? uniq((cur.planUnits || []).concat([JC])) : null;   // 反证：误加集采
  const newRead = SKIP === 'stock' ? null : uniq((cur.unitStockReadUnits || []).concat([JC]));
  const ur = await consoleUpdate(db, YID, newPlan, newRead);
  const upd = ur && ur.stats && ur.stats.updated !== undefined ? ur.stats.updated : (ur && ur.updated);
  ok(upd === 1, '① 控制台语句更新条数必须为 1（实 ' + upd + '）');
  const after = S.users.find(u => u._id === YID);
  ok(after.bookAll === true && after.role === 'boss' && after.orgUnit === TR && [TR, BB].every(x => (after.planUnits || []).includes(x)), '① 原有字段不丢：bookAll、岗位、单位、原 planUnits 贸易＋本部都在');
  ok(JSON.stringify((after.planUnits || []).slice().sort()) === JSON.stringify([TR, BB].sort()) && !(after.planUnits || []).includes(JC), '① 补登后：杨晓锋 planUnits 不含集采分公司、仍恰是贸易＋本部（问534）（实 ' + JSON.stringify(after.planUnits) + '）');
  ok(JSON.stringify(S.users.find(u => u._id === 'U_FAKE_Other')) === before, '① 别人的档案一个字没动（保护条件挡住）');

  ids = await planIds('FAKE_Yang'); su = await stockUnits('FAKE_Yang');
  ok(!ids.includes('PJ') && ids.includes('PS') && ids.includes('PB'), '① 补登后：杨晓锋待批计划仍只有贸易＋本部、没有集采（实 ' + ids.sort().join(',') + '）');
  const dj = await call('FAKE_Yang', { action: 'qPlanDoc', id: 'PJ' });
  ok(dj.ok === true, '① 补登后：杨晓锋能打开集采计划详情（问746：看集采全部，bookAll 同公司领导）' + (dj.ok ? '' : '　' + dj.msg));
  const rj = await call('FAKE_Yang', { action: 'reviewPlan', id: 'PJ', pass: false, note: 'FAKE_驳回', reqId: 'r' + require('crypto').randomBytes(16).toString('hex') });
  ok(rj.ok === false, '① 补登后：杨晓锋仍批不了集采计划（问746：看与批分口径）' + (rj.ok ? '' : '　' + rj.msg));
  ok(su.includes(JC), '① 补登后：杨晓锋仍看得到集采库存（实 ' + su.join('、') + '）');
  const gr = RT.granted(after, 'read');
  // 精确集合：恰为 贸易＋集采＋本部（本部来自贸易两账天然读权，不是补登所得；补登只多出集采）、不含别家（电商）与已撤单位
  ok(JSON.stringify(gr.slice().sort()) === JSON.stringify([TR, JC, BB].sort()) && !gr.includes(DS), '① 补登后：授权表 granted(read) 恰为 贸易＋集采＋本部、不含别家（实 ' + gr.join('、') + '）；本部读权来自贸易两账天然读权，不是补登所得');
  ok(!ids.includes('PD'), '① 补登后：杨晓锋看不到别家（电商分公司）的计划（实 ' + ids.sort().join(',') + '）');
  const o2 = await planIds('FAKE_Other');
  ok(!o2.includes('PJ'), '① 没补登的另一位贸易领导仍看不到集采计划');

  // ===== ② setCustMgr 逐客户指定 =====
  const books = async who => { const r = await call(who, { action: 'qCustBooks', ownerUnit: JC }); return r.ok ? (r.data.rows || []).map(x => x.customerName).sort() : ['ERR:' + r.msg]; };
  ok((await books('FAKE_Js')).length === 0, '② 指定前：集采业务经理看不到任何客户（实 ' + (await books('FAKE_Js')).length + ' 个）');
  const assign = [['FAKE_集采客户甲', 'U_FAKE_Js'], ['FAKE_集采客户乙', 'U_FAKE_Js'], ['FAKE_集采客户丙', 'U_FAKE_Js2']];
  if (SKIP !== 'mgr') for (const [c, u] of assign) {
    const r = await call('FAKE_admin', { action: 'setCustMgr', ownerUnit: JC, customerName: c, mgrUid: u });
    ok(r.ok === true, '② 运维指定 ' + c + ' → ' + u + (r.ok ? '' : '　' + r.msg));
  }
  const rb = await call('FAKE_Js', { action: 'setCustMgr', ownerUnit: JC, customerName: 'FAKE_集采客户丁', mgrUid: 'U_FAKE_Js' });
  ok(rb.ok === false, '② 业务经理自己不能指定：拒');
  const b1 = await books('FAKE_Js'), b2 = await books('FAKE_Js2'), bB = await books('FAKE_Bs');
  ok(b1.length === 2 && b1.join() === ['FAKE_集采客户乙', 'FAKE_集采客户甲'].sort().join(), '② 业务经理 Js 只见本人 2 个客户（甲、乙）（实 ' + b1.length + '：' + b1.join('、') + '）');
  ok(b2.length === 1 && b2[0] === 'FAKE_集采客户丙', '② 业务经理 Js2 只见本人 1 个客户（丙）（实 ' + b2.length + '）');
  ok(bB.length === 0 || bB[0].indexOf('ERR:') === 0, '② 本部业务经理看不到集采客户');
  const dd = await call('FAKE_Js', { action: 'qCustBookOf', ownerUnit: JC, customerName: 'FAKE_集采客户丙' });
  ok(dd.ok === false, '② Js 读不了 Js2 的客户丙');
  const cnt = (S.cust_books || []).filter(b => b.ownerUnit === JC && b.mgrOpenid).length;
  ok(cnt === 3, '② 核对法：cust_books 里集采已指定负责人的客户数＝名单数 3（实 ' + cnt + '）；丁未指定，不在其中');
  const rl = await call('FAKE_admin', { action: 'qCustBooks', ownerUnit: JC });
  ok(rl.ok && (rl.data.rows || []).length >= 3, '② 运维看集采客户列表（有额度／打款／指定记录的客户在列；丁没有记录，不在列表，但可按名字单查）');
  const rd = await call('FAKE_admin', { action: 'qCustBookOf', ownerUnit: JC, customerName: 'FAKE_集采客户丁' });
  ok(rd.ok === true, '② 运维可按名字单查未指定的丁（' + (rd.ok ? '空账' : rd.msg) + '）');

  if (SKIP) { process.exit(bad ? 1 : 0); }
  for (const k of ['plan', 'stock', 'mgr', 'guard']) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5992_SKIP: k }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 「' + { plan: '误把集采写进 planUnits', stock: '不补 unitStockReadUnits', mgr: '不指定业务经理', guard: '语句不带保护条件' }[k] + '」：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 70) : ''));
  }
  C.finish('d5992');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
