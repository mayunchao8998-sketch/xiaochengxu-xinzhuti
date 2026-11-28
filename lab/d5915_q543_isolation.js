// -*- coding: utf-8 -*-
// d5915 · 问543 修补六：①锁只放自己的 ②老申请按真计划判 ③AI 扫单与 planscope 同一份 ④库管等员工按单位隔开 ⑤认领池按单位隔开 ⑨额度判据去 _fullView
//   ⑥亏损闸见 d5916，⑦⑧日报见 d5917。
// 反证：D5915_MUT=1 锁释放不认主人；2 reqPlanSee 改回替身判；3 order_scan 改回内联口径；4 planscope 员工改回全看；5 认领池撤 inPlanUnit；6 唯一库管改回只看本单位（问543-④补）；9 额度判据放回 _fullView。
//   不带 MUT 跑时自己逐个起子进程跑六个反证，每个都必须红。末行「结果：…」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D5915_MUT || 0);
const F = { ar: path.join(ROOT, 'cloudfunctions/api/arbook.js'), idx: path.join(ROOT, 'cloudfunctions/api/index.js'), os: path.join(ROOT, 'cloudfunctions/aitrade/order_scan.js'), ps: path.join(ROOT, 'cloudfunctions/api/planscope.js') };
const BAK = {}; Object.keys(F).forEach(k => { BAK[F[k]] = fs.readFileSync(F[k], 'utf8'); });
process.on('exit', () => { if (MUT) Object.keys(BAK).forEach(f => fs.writeFileSync(f, BAK[f])); });
function swap(f, a, b, all) { const s = fs.readFileSync(f, 'utf8'); if (s.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 50)); process.exit(2); } fs.writeFileSync(f, all ? s.split(a).join(b) : s.replace(a, b)); }
if (MUT === 1) swap(F.ar, 'db.collection(T).where({ _id: id, owner: tok }).update({ data: { until: 0 } })', 'db.collection(T).doc(id).update({ data: { until: 0 } })');
if (MUT === 2) swap(F.idx, "return PS.planSeeOk(me, String(q.orgUnit || ''), reqPlanOf(q));", "const u = String(q.orgUnit || ''); return PS.planSeeOk(me, u, { stockOwner: OU.isConsignUnit(u) ? u : '' });");
if (MUT === 3) swap(F.os, 'const planSeeOwn = (me, p) => PS.planSeeOk(me, planUnitOf(p), p);', "const planSeeOwn = (me, p) => { const ps = planUnitsOf(me); if (!ps) return true; const u = String((p && p.orgUnit) || OU.TOP_UNIT); return ps.indexOf(u) >= 0 || ps.indexOf('贸易分公司') >= 0; };");
if (MUT === 4) swap(F.ps, 'if (STAFF.indexOf(me.role) >= 0) {', 'if (false) {');
if (MUT === 5) swap(F.idx, 'poolUnitOk(me, p) && inPlanUnit(me, p)', 'poolUnitOk(me, p)', true);
if (MUT === 6) swap(F.ps, "      if (su !== SELF_BOOK_UNIT) { const eo", '      if (false) { const eo');   // 问1083-03：锚点跟现行写法（共用库管＝非贸易单位的非寄存库管看三家）
if (MUT === 7) swap(F.ps, "addTo(ku, me.unitStockSubmitUnits);\n      return ku;", 'addTo(ku, me.unitStockSubmitUnits);\n      return null;');   // 问1083-06：无条件 return null——注册到贸易分公司的库管看全三家，集采不过的格必须红（寄存单位分支在此行之前 return，不受影响）
if (MUT === 9) swap(F.idx, "if (me.role !== 'boss' || me._fullView) return false;", "if (me.role !== 'boss') return false; if (me._fullView) return true;");

if (!MUT && !process.env.D5915_CHILD) {
  // 反证：每个撤修各起一个子进程，必须出现 ❌
  const want = { 1: '①', 2: '②', 3: '③', 4: '④', 5: '⑤', 6: '④补', 7: '④补', 9: '⑨' };
  let mbad = 0;
  const reds = {};
  for (const m of Object.keys(want)) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5915_MUT: m, D5915_CHILD: '1' }), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const ls = (r.stdout || '').split('\n').filter(l => /❌/.test(l));
    const hit = ls.filter(l => l.indexOf(want[m]) >= 0);
    reds[m] = { n: ls.length, hit: hit.length, miss: /撤修锚点没找到/.test(r.stdout || '') };
    if (!hit.length || reds[m].miss) mbad++;
  }
  process.env.D5915_REDS = JSON.stringify(reds);
  process.env.D5915_MBAD = String(mbad);
}

let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BB = '物资贸易总部', TR = '贸易分公司', EX = '仓储物流分公司';
(async () => {
  console.log('\n【d5915】问543 修补六 隔离与锁' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const C = require('./v15chain');
  const { call, seed, S } = C;
  const T = require('../cloudfunctions/api/index.js')._t;

  // ① 锁：fn 执行期间锁被别人接手（过期后原子接手），本次 finally 不许把别人的锁放掉
  {
    const AR = require('../cloudfunctions/api/arbook.js').create({ db: C.stub.database(), granted: me => [me.orgUnit] });
    const db = C.stub.database();
    const FAR = Date.now() + 3600e3;
    await AR._withLock(JC, 'FAKE_客户', async () => {
      const r = await db.collection('ar_terms').where({ lock: true }).get();
      const lk = (r.data || [])[0];
      if (lk) await db.collection('ar_terms').doc(lk._id).update({ data: { until: FAR, owner: 'FAKE_别人' } });
    });
    const r2 = await db.collection('ar_terms').where({ lock: true }).get();
    const lk2 = (r2.data || [])[0] || {};
    ok(lk2.owner === 'FAKE_别人' && Number(lk2.until) === FAR, '① 锁被别人接手后，原持有者释放不动别人的锁（until ' + (lk2.until === FAR ? '仍是别人的' : lk2.until) + '）');
    let ran = 0;
    await AR._withLock(BB, 'FAKE_客户乙', async () => { ran++; });
    const r3 = await db.collection('ar_terms').where({ lock: true }).get();
    const mine = (r3.data || []).filter(x => x.owner !== 'FAKE_别人');
    ok(ran === 1 && mine.length === 1 && Number(mine[0].until) === 0, '① 自己的锁照常释放（until 归 0）');
  }

  // ③ AI 扫单的计划判据就是 planscope（不另写一份）
  {
    const OS = require('../cloudfunctions/aitrade/order_scan.js');
    const PSR = require('../cloudfunctions/aitrade/runtime/planscope.js');
    const b = (u, x) => Object.assign({ role: 'boss', status: 'active', orgUnit: u }, x || {});
    const MES = [b(TR), b(JC), b(BB), b(EX), b('公司领导'), b(TR, { planUnits: [TR, BB] }), b(''), { role: 'admin', status: 'active' }];
    const PLS = [{ _id: 'S1', orgUnit: TR }, { _id: 'H1', orgUnit: EX, stockHost: EX }, { _id: 'J1', orgUnit: JC }, { _id: 'N1' }, { _id: 'I1', orgUnit: TR, stockOwner: '山西建投物资贸易有限公司' }];
    let diff = [];
    MES.forEach(me => PLS.forEach(p => { const u = String(p.stockHost || p.stockOwner || p.orgUnit || '公司领导'); if (OS._planSeeOwn(me, p) !== PSR.planSeeOk(me, u, p)) diff.push((me.orgUnit || me.role) + '/' + p._id); }));
    ok(diff.length === 0, '③ order_scan 计划判据与 planscope 逐格相同（8 人 × 5 张，不同 ' + (diff.join('、') || '无') + '）');
    ok(OS._planSeeOwn(b(TR), PLS[1]) === false, '③ 贸易分公司领导看不到对接单位是别家的计划（AI 提醒不发给他）');
    const a = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/planscope.js'), 'utf8'), c = fs.readFileSync(path.join(ROOT, 'cloudfunctions/aitrade/runtime/planscope.js'), 'utf8');
    const hd = c.split('\n')[0], body = c.slice(hd.length + 1);
    const sha = require('crypto').createHash('sha256').update(a).digest('hex');
    ok(/^\/\/ 生成文件/.test(hd) && hd.indexOf(sha) >= 0 && body === a, '③ aitrade 运行副本 planscope 去掉生成头后与 api 正本逐字相同，头里 SHA 对得上');
  }

  // ⑨ 额度判据：只给两类领导和运维，_fullView／_bookView 视图不过；与 ai/fundgate.js 同口径
  {
    const FG = require('../cloudfunctions/ai/fundgate.js');
    ok(T.fundSeeOk({ role: 'boss', orgUnit: TR, _fullView: true }) === false, '⑨ 员工本单位利润视图（_fullView）过不了额度判据');
    ok(T.fundSeeOk({ role: 'boss', orgUnit: JC, _bookView: true }) === false, '⑨ 切账视图（_bookView）过不了额度判据');
    const MES = [{ role: 'boss', orgUnit: '公司领导' }, { role: 'boss', orgUnit: TR }, { role: 'boss', orgUnit: JC }, { role: 'boss', orgUnit: BB }, { role: 'boss', orgUnit: EX }, { role: 'boss', orgUnit: '' }, { role: 'boss' }, { role: 'admin' }, { role: 'admin', orgUnit: JC }, { role: 'sales', orgUnit: TR }, { role: 'keeper', orgUnit: TR }, { role: 'purchase', orgUnit: '公司领导' }, { role: 'guest' }, null];
    const diff = MES.filter(me => T.fundSeeOk(me) !== FG.fundSeeOk(me)).map(me => me ? me.role + '/' + (me.orgUnit || '空') : 'null');
    ok(diff.length === 0, '⑨ api fundSeeOk 与 ai/fundgate.js 逐格同口径（14 种人，不同 ' + (diff.join('、') || '无') + '）');
  }

  // ②④⑤ 走真云函数
  const WHO = [['TRb', 'boss', TR, {}], ['EXb', 'boss', EX, {}], ['JCk', 'keeper', JC, {}], ['TRk', 'keeper', TR, {}], ['BBk', 'keeper', BB, {}], ['TRs', 'sales', TR, {}], ['JCs', 'sales', JC, {}], ['ADM', 'admin', '', {}]];
  seed(s => {
    WHO.forEach((d, i) => { const oid = 'FAKE_' + d[0];
      s.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (80 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2] }, d[3]));
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (80 + i); });
    const mk = (id, o) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: 'pending', customerName: 'FAKE_客户', createTime: new Date(), rows: [{ spec: 'Φ25', grade: 'HRB400E', pieces: 10, weight: 20, quotePrice: 3300 }], totalWeight: 20, rev: 1, byRole: 'sales', _openid: 'FAKE_guest' }, o);
    s.plans.push(mk('PJ', { stockOwner: JC, orgUnit: JC }), mk('PB', { stockOwner: BB, orgUnit: BB }), mk('PS', { orgUnit: TR }),
      mk('PX', { stockOwner: 'FAKE_外部钢厂', stockHost: EX, orgUnit: EX }),
      mk('QJ', { status: 'customer_submitted', stockOwner: JC }), mk('QS', { status: 'customer_submitted', orgUnit: TR }),
      mk('QH', { status: 'customer_submitted', stockHost: EX }));   // 没 orgUnit 的老认领单，对接单位是仓储物流：poolUnitOk 放过，要靠 planscope 拦
    // 老申请：没有 planStockHost／planStockOwner 快照（问543-2 之前建的）
    s.requests.push({ _id: 'RQ_X', kind: 'plan', type: 'withdraw', status: 'pending', orgUnit: EX, planId: 'PX', targetId: 'PX', applicant: 'FAKE_sales', signers: [], createTime: new Date() },
      { _id: 'RQ_S', kind: 'plan', type: 'withdraw', status: 'pending', orgUnit: TR, planId: 'PS', targetId: 'PS', applicant: 'FAKE_sales', signers: [], createTime: new Date() });
  });
  const ids = r => ((r && r.data && (r.data.list || r.data.items || r.data)) || []);
  const reqIds = r => { const ls = ids(r); return (Array.isArray(ls) ? ls : []).map(q => String(q._id)).filter(x => /^RQ_/.test(x)).sort(); };
  // ② listRequests
  let r = await call('FAKE_TRb', { action: 'listRequests', status: 'pending' });
  ok(r.ok && reqIds(r).indexOf('RQ_X') < 0 && reqIds(r).indexOf('RQ_S') >= 0, '② 外部寄存计划（对接单位是别家）的老申请，贸易分公司领导收不到；自营的照收（实 ' + reqIds(r).join(',') + '）');
  r = await call('FAKE_EXb', { action: 'listRequests', status: 'pending' });
  ok(r.ok && reqIds(r).length === 0, '② 问1085：仓储物流已撤，原对接单位领导（已撤单位）什么申请都收不到（原「照常收到」判据作废，改成更严的一条空；实 ' + reqIds(r).join(',') + '）');
  const TRb = S.users.find(u => u._openid === 'FAKE_TRb'), EXb = S.users.find(u => u._openid === 'FAKE_EXb');
  ok(T.reqPlanSee(TRb, { kind: 'plan', orgUnit: EX, planStockHost: EX, planStockOwner: 'FAKE_外部钢厂' }) === false, '② 新申请带快照：贸易分公司领导判不可见');
  ok(T.reqPlanSee(TRb, { kind: 'plan', orgUnit: EX }) === false, '② 没快照也没预读到真计划：不当自营');
  ok(T.reqPlanSee(EXb, { kind: 'plan', orgUnit: EX }) === true, '② 没快照时按单位照常给对接单位领导');
  const rqx = [{ kind: 'plan', orgUnit: EX, planId: 'PX' }]; await T.reqPlanPrefill(rqx);
  ok(T.reqPlanSee(TRb, rqx[0]) === false && Object.keys(rqx[0]).indexOf('_planSnap') < 0, '② 预读真计划后仍判不可见，预读挂的字段不出参');
  // ④ 库管：搜索、单张
  // 问543-④补：TRk 原钉 ['PS','QS']（只看本单位）是钉错的口径——问452 用户原话「库管用的一个」，寄存单位以外的唯一库管看三家；
  //   集采、本部库管仍只看本单位（JCk、BBk 不动），业务经理、物采的隔离断言不动
  const KW = { JCk: ['PJ', 'QJ'], BBk: ['PB'], TRk: ['PB', 'PS', 'PX', 'QS', 'QH'] };   // 问1083-03：问1004-68（问1018 口径）起注册到贸易分公司的库管碰自营＋本部、不碰集采（PJ／QJ 是集采计划），判据收严不放宽
  const KMUST = { TRk: ['PB', 'PS'] };   // 贸易库管必须搜得到本部、自营的已批计划；集采那本不给（见 KW）
  {
    const PSA = require('../cloudfunctions/api/planscope.js');
    const k = (u) => ({ role: 'keeper', status: 'active', orgUnit: u });
    ok(PSA.planUnitsOf(k('')) === null, '④补 没填单位的老库管 planUnitsOf 为全看（问1085：本次不动）');
    ok(JSON.stringify(PSA.planUnitsOf(k(EX))) === JSON.stringify([TR]) && PSA.planUnitsOf(k('山晋国际贸易（海南）有限公司')) !== null && JSON.stringify(PSA.planUnitsOf(k('山晋国际贸易（海南）有限公司'))) === JSON.stringify(PSA.planUnitsOf(k(TR))), '④补 问1085：已撤单位（仓储物流）的库管只剩自营，不再全看；海南山晋与贸易分公司同判');
    { const tu = PSA.planUnitsOf(k(TR)); ok(Array.isArray(tu) && tu.indexOf(TR) >= 0 && tu.indexOf(BB) >= 0 && tu.indexOf(JC) < 0, '④补 贸易分公司库管 planUnitsOf＝自营＋本部、不含集采（问1004-68）'); }
    ok(JSON.stringify(PSA.planUnitsOf(k(JC))) === JSON.stringify([JC]) && JSON.stringify(PSA.planUnitsOf(k(BB))) === JSON.stringify([BB]), '④ 寄存单位库管仍只看本单位');
    const sa = PSA.planUnitsOf({ role: 'sales', orgUnit: TR }), pu = PSA.planUnitsOf({ role: 'purchase', orgUnit: TR });
    ok(Array.isArray(sa) && sa.indexOf(JC) < 0 && sa.indexOf(BB) < 0 && Array.isArray(pu) && pu.indexOf(JC) < 0 && pu.indexOf(BB) < 0, '④ 贸易分公司业务经理、物采仍不看集采、本部（隔离不变）');
    ok(!PSA.planSeeOk(k(EX), JC, { stockOwner: JC }) && !PSA.planSeeOk(k(EX), BB, { stockOwner: BB }) && PSA.planSeeOk(k(EX), TR, {}), '④补 问1085：已撤单位库管单张判据只过自营、集采本部都不过（改前「三家都过」是旧口径）');
    {   // 问1083-06：授权对照——运维明发寄存授权（unitStockReadUnits）后贸易库管才看得到集采；撤掉授权又看不到
      const g = Object.assign(k(TR), { unitStockReadUnits: [JC] }), rv = Object.assign(k(TR), { unitStockReadUnits: [] });
      ok(PSA.planSeeOk(g, JC, { stockOwner: JC }) === true, '④补 授权对照：贸易库管被明发集采寄存授权后看得到集采');
      ok(PSA.planSeeOk(rv, JC, { stockOwner: JC }) === false, '④补 授权对照：撤掉授权后集采又不过');
    }
    ok(!PSA.planSeeOk(k(TR), JC, { stockOwner: JC }) && PSA.planSeeOk(k(TR), BB, { stockOwner: BB }) && PSA.planSeeOk(k(TR), TR, {}), '④补 贸易库管单张判据：集采不过、本部和自营过');
  }
  for (const w of Object.keys(KW)) {
    r = await call('FAKE_' + w, { action: 'qSearch', kind: 'cust', q: 'FAKE_客户' });
    const hs = ((r && r.data && r.data.rows) || []).filter(h => h && h.bizType === 'plan').map(h => String(h.bizId));
    const got = ['PJ', 'PB', 'PS', 'PX', 'QJ', 'QS', 'QH'].filter(id => hs.some(x => x === id || x === 'JH-' + id));
    const bads = got.filter(x => KW[w].indexOf(x) < 0);
    ok(r.ok && bads.length === 0, '④ ' + w + ' 搜索不越界（越界 ' + (bads.join(',') || '无') + '，实 ' + got.join(',') + '）');
    if (w === 'TRk') ok(r.ok && ['PJ', 'QJ'].every(x => got.indexOf(x) < 0), '④补 TRk 搜索里集采计划 PJ／QJ 必不出现（实 ' + got.join(',') + '）');
    if (KMUST[w]) { const lack = KMUST[w].filter(x => got.indexOf(x) < 0); ok(r.ok && lack.length === 0, '④补 ' + w + ' 搜索搜得到三家计划（缺 ' + (lack.join(',') || '无') + '，实 ' + got.join(',') + '）'); }
    for (const id of ['PJ', 'PB', 'PS']) {
      const d = await call('FAKE_' + w, { action: 'qPlanDoc', id: id });
      const want = KW[w].indexOf(id) >= 0;
      ok(!!d.ok === want, (KMUST[w] ? '④补 ' : '④ ') + w + (want ? ' 看得到 ' : ' 看不到 ') + id + '（实 ' + (d.ok ? '读到' : '拒') + '）');
    }
  }
  // ⑤ 业务经理认领池
  for (const [w, see, nosee] of [['TRs', 'QS', 'QJ'], ['TRs', 'QS', 'QH'], ['JCs', 'QJ', 'QS'], ['JCs', 'QJ', 'QH']]) {
    let d = await call('FAKE_' + w, { action: 'qPlanDoc', id: see });
    ok(!!d.ok, '⑤ ' + w + ' 认领池里本单位的 ' + see + ' 看得到（' + (d.ok ? '读到' : d.msg) + '）');
    d = await call('FAKE_' + w, { action: 'qPlanDoc', id: nosee });
    ok(!d.ok, '⑤ ' + w + ' 认领池里别单位的 ' + nosee + ' 看不到（' + (d.ok ? '读到' : '拒') + '）');
    r = await call('FAKE_' + w, { action: 'qSearch', kind: 'cust', q: 'FAKE_客户' });
    const hs = ((r && r.data && r.data.rows) || []).filter(h => h && h.bizType === 'plan').map(h => String(h.bizId));
    ok(r.ok && !hs.some(x => x === nosee || x === 'JH-' + nosee), '⑤ ' + w + ' 搜索搜不到别单位认领池的 ' + nosee + '（实 ' + hs.join(',') + '）');
  }
  r = await call('FAKE_ADM', { action: 'qPlanDoc', id: 'QJ' });
  ok(!!r.ok, '④⑤ 运维照旧全看');

  if (!MUT && process.env.D5915_REDS) {
    console.log('══ 反证 ══');
    const reds = JSON.parse(process.env.D5915_REDS);
    const tag = { 1: '①锁释放不认主人', 2: '②reqPlanSee 改回替身', 3: '③order_scan 改回内联', 4: '④员工改回全看', 5: '⑤认领池撤单位', 6: '④补唯一库管改回只看本单位', 7: '④补贸易库管无条件全看（集采不过那格）', 9: '⑨额度放回 _fullView' };
    Object.keys(tag).forEach(m => { const x = reds[m]; ok(x && !x.miss && x.hit > 0, '反证 M' + m + ' ' + tag[m] + '：' + (x ? (x.miss ? '锚点没找到' : x.n + ' 格红（对得上 ' + x.hit + '）') : '没跑')); });
  }
  console.log('结果：' + (bad ? '❌ ' + bad + ' / ' + n + ' 项不对' : '✅ 全部通过（共 ' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 演练崩了：' + (e && e.stack || e)); process.exit(1); });
