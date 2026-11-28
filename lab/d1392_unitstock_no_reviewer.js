// d1392 · 10-10 E4路：总清单「九、权限与隔离」第三条（现有人员能登录、审批负责人可用）里「无审批人」一格
//   本单位没有在岗领导时：出库申请照收（回 needsReviewer），单停在待审批，不自动放行；
//   运维（不带代办对象／带别单位领导）、公司领导、别单位领导、提交人本人都批不了，批不了的单与库逐字不变；
//   不困死：提交人能撤单；补上一位本单位领导后，他能批（出口＝运维在人员管理里给该单位配领导）。
//   不断言：无审批人时有没有提醒、提醒给谁（规格没写，列待审核定）
// 反证（内存里改源码再跑）：M1 去掉无审批人的拦截与身份核对（服务层与契约层两处闸门一并去，自动放行；问1081-45-07 起由「单元级」两条在 M1 下变红钉住）；M2 审批人名单不看单位（别单位领导顶上）
// 用法：node lab/d1392_unitstock_no_reviewer.js     （D1392_MUT=1|2 为反证模式）
const fs = require('fs'), path = require('path');
const MUT = Number(process.env.D1392_MUT || 0);
const MUTS = { 1: ['cloudfunctions/api/unitstock.js', [["if(!reviewers.length&&me.role!=='admin')fail('无授权审批人，挂待办');", ''], ["(d.canReviewUnit(me,j.unit)!==true||!reviewers.some(id=>own(me,id)))", "(false)"]]],
  3: ['cloudfunctions/api/unitstock-contract.js', [["if (!current.length) fail('无授权审批人，挂待办');", ''], ["if (d.canReviewUnit(me,j.unit) !== true || !identity(me).some(x => current.includes(x))) {", "if (false) {"], ["typeof e.actingFor === 'string' && current.includes(e.actingFor) ? e.actingFor : ''", "String(e.actingFor || '')"]]],
  2: ['cloudfunctions/api/index.js', [["(topOnly ? (OU.isConsignUnit(unit) ? bookReviewerOk(u, unit) : OU.isFullUnit(u.orgUnit)) : u.orgUnit === unit)", "(topOnly ? (OU.isConsignUnit(unit) ? bookReviewerOk(u, unit) : OU.isFullUnit(u.orgUnit)) : true)"], ["if (!topOnly) where.orgUnit = unit;", ""]]] };
if (MUT) {
  const SETS = { 1: [1, 3], 2: [2] };   // M1：服务层与契约层两处闸门一并去掉（两处各自都拦，只去一处看不出红）
  const mut = (f, code) => {
    const hit = (SETS[MUT] || []).map(k => MUTS[k]).find(([fl]) => typeof f === 'string' && f.replace(/\\/g, '/').endsWith(fl));
    if (!hit) return code;
    const pairs = hit[1]; if(process.env.DBG)console.log('MUT hit',f.slice(-30));
    let t = String(code);
    if (t.indexOf('/*D1392*/') >= 0) return code;
    for (const [from, to] of pairs) { if (t.indexOf(from) < 0) { console.log('反证锚点没找到 M' + MUT); process.exit(3); } t = t.split(from).join(to); }
    return t + '\n/*D1392*/';
  };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) { const s = orig.apply(fs, arguments); const u = mut(f, s); return u === s ? s : (enc ? u : Buffer.from(u)); };
  const Module = require('module'), oc = Module.prototype._compile;
  Module.prototype._compile = function (content, filename) { return oc.call(this, mut(filename, content), filename); };
}
const C = require('./v15chain');
const { S, ok, call, seed, finish, UNIT } = C;
const SPEC = 'Φ20×9000'; const US = require('../cloudfunctions/api/unitstock.js'), { specKey } = require('../cloudfunctions/api/speckey'); let n = 0; const rq = () => 'FAKE-d1392-' + (++n) + '-000000000000000000';
const base = { unit: UNIT, date: '2026-10-04', driver: 'FAKE_司机', driverPhone: '', truck: 'FAKE_车A' };
const U = oid => S.users.find(u => u._openid === oid);
const said = r => r.ok ? '放行' : r.msg;
(async () => {
  console.log('\n【d1392】本单位无在岗领导：不自动放行、不困死' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed(s => { s.unit_stock_bal = [{ _id: US.balId(UNIT, specKey(SPEC)), unit: UNIT, specKey: specKey(SPEC), spec: SPEC, bookPieces: 100, book: 100, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, ver: 1, heldBy: [] }]; s.unit_stock_ledger = []; s.notices = []; s.switches = [{ _id: 'newGate', open: true }]; });
  // 问199 丁3／问1004-11（集采、本部本单位没有领导时兜底落公司级，不留无人可批）：共用夹具 UNIT 已是集采（问1081-39），
  //   所以先钉兜底这一格——只停本单位领导，申请不报「无审批人」，别单位领导、提交人仍批不了；再把公司级也停掉，才进入下面原来的「彻底无人」那一格
  U('FAKE_bossU').status = 'disabled';
  {
    const s0 = await call('FAKE_sales', Object.assign({ action: 'submitUnitOut', reqId: rq(), rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base));
    ok(s0.ok && s0.data.needsReviewer === false, '兜底：本单位领导全停，落公司级审批人（问199 丁3），不报无审批人：' + JSON.stringify(s0.ok ? s0.data : s0.msg));
    const id0 = s0.data && s0.data.id, j0 = () => S.unit_stock_jobs.find(j => j._id === id0);
    const b0 = JSON.stringify([S.unit_stock_jobs, S.unit_stock_bal, S.unit_stock_ledger]);
    for (const [nm, who] of [['别单位领导', 'FAKE_bossX'], ['提交人本人', 'FAKE_sales']]) {
      const rv0 = await call(who, { action: 'reviewUnitOut', reqId: rq(), id: id0, rev: (await call(who, { action: 'qUnitStockDoc', id: id0 })).data && (await call(who, { action: 'qUnitStockDoc', id: id0 })).data.rev, approve: true });
      ok(!rv0.ok && j0().status === 'pending_approval' && JSON.stringify([S.unit_stock_jobs, S.unit_stock_bal, S.unit_stock_ledger]) === b0, '兜底：' + nm + ' 仍批不了，单与库不变：' + said(rv0));
    }
    const c0 = await call('FAKE_sales', { action: 'cancelUnitOut', reqId: rq(), id: id0, rev: (await call('FAKE_sales', { action: 'qUnitStockDoc', id: id0 })).data.rev });
    ok(c0.ok && j0().status === 'canceled', '兜底：提交人撤掉这张，库存回原位：' + said(c0));
  }
  U('FAKE_boss').orgUnit = '贸易分公司';   // 公司级也没人：「公司领导」换成贸易分公司领导（问1004-11：不再按公司级收进集采审批名单）——账号仍启用、能登录，才碰得到审批闸；这才是「彻底没有审批人」
  const sub = await call('FAKE_sales', Object.assign({ action: 'submitUnitOut', reqId: rq(), rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base));
  ok(sub.ok && sub.data.needsReviewer === true, '申请照收，回 needsReviewer：' + JSON.stringify(sub.ok ? sub.data : sub.msg));
  const id = sub.data && sub.data.id, job = () => S.unit_stock_jobs.find(j => j._id === id);
  const rev = async who => { const r = await call(who, { action: 'qUnitStockDoc', id }); return r.ok ? r.data.rev : null; };
  ok(job() && job().status === 'pending_approval', '单停在待审批');
  const before = JSON.stringify([S.unit_stock_jobs, S.unit_stock_bal, S.unit_stock_ledger]);
  const rv = async (who, extra) => call(who, Object.assign({ action: 'reviewUnitOut', reqId: rq(), id, rev: await rev(who), approve: true }, extra || {}));
  // 问349（d1cdf1f41）：运维全功能，没名单也能直办——原三格「运维批不了」改到末尾「运维直办」逐张验（各用一张新单，批了就离开待审批）
  const tries = [['贸易分公司领导（原公司领导，不再算集采审批人）', 'FAKE_boss', {}], ['别单位领导', 'FAKE_bossX', {}], ['提交人本人', 'FAKE_sales', {}]];
  for (const [name, who, extra] of tries) {
    const r = await rv(who, extra);
    ok(!r.ok && job().status === 'pending_approval' && JSON.stringify([S.unit_stock_jobs, S.unit_stock_bal, S.unit_stock_ledger]) === before, name + ' 批不了，单与库不变：' + said(r));
  }
  console.log('\n出口');
  const sub2 = await call('FAKE_sales', Object.assign({ action: 'submitUnitOut', reqId: rq(), rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base));
  const id2 = sub2.data && sub2.data.id;
  const c = await call('FAKE_sales', { action: 'cancelUnitOut', reqId: rq(), id: id2, rev: (await call('FAKE_sales', { action: 'qUnitStockDoc', id: id2 })).data.rev });
  ok(c.ok && S.unit_stock_jobs.find(j => j._id === id2).status === 'canceled', '提交人能撤单：' + said(c));
  U('FAKE_bossU').status = 'active';
  const r = await rv('FAKE_bossU', { approve: false, reviewNote: 'FAKE_退回' });
  ok(r.ok && job().status === 'rejected', '补上（恢复）本单位领导后他能审（退回），单离开待审批：' + said(r));
  console.log('\n运维直办（问349：没有审批人也能办，代办只记不拦）');
  U('FAKE_bossU').status = 'disabled';
  for (const [name, extra] of [['运维（不带代办对象）', {}], ['运维代别单位领导', { actingFor: 'FAKE_bossX' }], ['运维代停用的本单位领导', { actingFor: 'FAKE_bossU' }]]) {
    const s3 = await call('FAKE_sales', Object.assign({ action: 'submitUnitOut', reqId: rq(), rows: [{ spec: SPEC, pieces: 1, weight: 1 }] }, base));
    const i3 = s3.data && s3.data.id;
    ok(s3.ok && s3.data.needsReviewer === true, name + '：无审批人时单照收、停在待审批');
    const r3 = await call('FAKE_admin', Object.assign({ action: 'reviewUnitOut', reqId: rq(), id: i3, rev: (await call('FAKE_admin', { action: 'qUnitStockDoc', id: i3 })).data.rev, approve: false, reviewNote: 'FAKE_运维退回' }, extra));
    const j3 = S.unit_stock_jobs.find(j => j._id === i3);
    ok(r3.ok && j3.status === 'rejected' && !j3.actingFor, name + ' 能直办（退回），单离开待审批，actingFor 不记不存在的原审批人：' + said(r3));
  }
  // 问1081-45-07：单元级夹具——直接调服务层，名单为空、且「能不能审这个单位」放成 true，让前面的单位闸（canReviewUnit）不挡，
  //   只剩「无授权审批人」这道闸在把关；M1 撤掉这道闸（及契约层同款）后，领导批得过去，下面两条必须变红。
  console.log('\n单元级（服务层直调：名单空＋单位闸放开，只剩无审批人闸）');
  {
    const D = require('./d660-unitstock');
    const mk = (ids) => D.setup({ createService: deps => US.createService(Object.assign({}, deps, { reviewersForUnit: async () => ids, canReviewUnit: () => true })) });
    const jb = (db, id) => db.dump()['unit_stock_jobs/' + id];
    const rowX = { spec: 'Φ50×6', pieces: 4, weight: 1 };
    const ent = { reqId: 'fixture-d1392-u', unit: '贸易分公司', date: '2026-10-04', truck: '人工车牌', driver: '人工司机', driverPhone: '人工手机号', rows: [rowX] };
    const inUp = async (svc) => { const rows = [{ spec: 'Φ50×6', pieces: 10, weight: 2 }]; const j = await svc.execute('submitUnitIn', { role: 'sales', orgUnit: '贸易分公司', _openid: 'fixture-sales', name: '人工业务甲' }, Object.assign({}, ent, { reqId: 'fixture-d1392-in', rows })); await svc.execute('checkUnitIn', { role: 'purchase', _openid: 'fixture-purchase', name: '人工采购乙' }, { id: j.id, rev: 0 }); await svc.execute('confirmUnitIn', { role: 'keeper', _openid: 'fixture-keeper', name: '人工库管丙' }, { id: j.id, rev: 1, actualRows: rows }); };
    const BOSS = { role: 'boss', orgUnit: '公司领导', _openid: 'fixture-boss', name: '人工领导' }, SALES = { role: 'sales', orgUnit: '贸易分公司', _openid: 'fixture-sales', name: '人工业务甲' };
    {   // 名单空：领导批不过去，单不动
      const { svc, db } = mk([]); await inUp(svc);
      const sj = await svc.execute('submitUnitOut', SALES, ent);
      let err = null; try { await svc.execute('reviewUnitOut', BOSS, { id: sj.id, rev: 0, approve: true }); } catch (e) { err = e; }
      ok(err && /无授权审批人/.test(String(err.message || err)) && jb(db, sj.id).status === 'pending_approval', '单元级：名单空、单位闸放开，领导审批被「无授权审批人」拦住，单仍待审批：' + String(err && err.message));
    }
    {   // 对照：名单里有他，同一夹具同一动作批得过去（闸门不是一刀切）
      const { svc, db } = mk(['fixture-boss']); await inUp(svc);
      const sj = await svc.execute('submitUnitOut', SALES, ent);
      let err = null; try { await svc.execute('reviewUnitOut', BOSS, { id: sj.id, rev: 0, approve: true }); } catch (e) { err = e; }
      ok(!err && jb(db, sj.id).status !== 'pending_approval', '单元级对照：名单里有他，同一夹具能批，单离开待审批：' + String(err && err.message));
    }
  }
  finish('d1392');
})().catch(e => { console.error(e); process.exit(2); });
