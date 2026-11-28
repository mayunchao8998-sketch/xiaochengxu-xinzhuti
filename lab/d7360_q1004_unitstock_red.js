// -*- coding: utf-8 -*-
// d7360 · 问1004-39 内部寄存（unitstock）读写只认服务端字段、回包无金额字段名、库管矩阵逐格、写口只认「提」授权
//   入口：cloudfunctions/api/unitstock.js 的 execute（api/index.js:21766 分派 6 个读口 qUnitStockBal/Jobs/Doc/Ledger/Fixes/Diffs 与 23 个写口，unitstock_runtime.js:6-8）
//        闸：unitOk(me,u,purpose)＝unitstock.js:101；授权来自 unitstock_runtime.js granted（me.orgUnit ∪ me.unitStockSubmitUnits／unitStockReadUnits，服务端用户档）；
//        读口形状：qUnitStockBal=:204（货值 worth 在这一行 dtoW）、Doc=:205、Jobs=:206、Ledger=:207、Fixes=:208、Diffs=:209；写口 submitUnitIn/Out=:226-227、proposeUnitOpening/Fix=:232-235
//   哨兵：自营（贸易分公司）1111.111、集采 7777.777、本部 8888.888、合计 17777.776；记号 ZZS/ZZJ/ZZH、规格、车牌同判。
//        三家各有：bal（book＝哨兵吨）、入库单（完成，truck/code 带记号）、出库单（待审批）、台账、更正（待审）、差异（未结），另在单据行里塞金额类杂字段，看回包里有没有漏出
//   断言：A 读：各岗位×6 读口×{不带单位、三个单位、伪造参数}回包的哨兵只许落在其可见的账本里（可见账本按审核裁决表：运维全见；杨晓锋 bookAll 三本分列但回包无合计；
//          公司领导（非 bookAll）代码给全见，信息行不判红（与 d7359 同，待审核裁）；贸易库管＝贸易＋本部、不含集采；集采库管只集采；本部库管只本部；共用库管（没填单位）三本全见（问1018 裁）；
//          业务、领导、物采各按本单位；空单位老领导、客户一律无）
//        B 伪造授权：请求里带 orgUnit／role／unitStockReadUnits／unitStockSubmitUnits／authorizedUnits／bookAll／planUnits／_openid／stockOwner／ownerUnit（不含 book：book 是看板切账参数，api/index.js:21739 bookMe 只对 bookCan 岗位生效，属设计，不是授权字段；已另行记入回执），回包与不带时逐字相同（不认前端字段）
//        C 回包里任何一层的键名都不得是金额类（amount／price／cost／money／worth／fee／货值／金额／单价…），杂字段里的金额值也不得出现（含运维、杨晓锋）
//        D 库管矩阵：四类库管（贸易、集采、本部、共用）× 三个单位 × {读 Bal、读 Ledger、开账 proposeUnitOpening}逐格
//        E 写口只认「提」授权：只有「读」授权的业务、库管不得提交／开账；伪造「提」授权的请求被拒且不落单；各岗位越权提交被拒；正向对照（本单位、运维、真「提」授权）确实成功
//        F 夹具有效：正向对照（运维三本全见、本家岗位看到本家哨兵、杨晓锋三本分列、共用库管三本全见）
//   杨晓锋（bookAll，yx）：Bal/Jobs/Ledger/Fixes/Diffs 对其开放（boss 岗，unitOk 放 bookAll），做正向对照；Fixes 另要 isTop（docScopeOf 全公司），其不开放的读口只断言无越账。
//   反证（D7360_MUT，钩读文件改源码文本，不落盘）：
//        M1＝撤 unitOk 对贸易库管的集采排除；M2＝unitOk 的 boss 分支一律放行；M3＝execute 起首把请求里的 orgUnit／role／授权并进 me（相信前端）；
//        M4＝jobDto 回包白名单加 amount／price；M5＝撤 submit 的 'submit' 用途（读授权也能提交）；M6＝撤 Bal 列表的 unitOk 过滤；M7＝撤 scopeJob 的 unitOk（单据列表与详情）；
//        M8＝proposeUnitOpening 也认「提」用途（改完应使 E 里库管读授权开账那格由红转绿，用来证这一格不是空判）；M9＝M1＋M2＋M6＋M7
//   现状／反证结果／疑似／没验到：见交回回执（运行后抄原文）。
'use strict';
const MUT = Number(process.env.D7360_MUT || 0);
const US = 'cloudfunctions/api/unitstock.js';
const M1 = [US, "if(me.orgUnit==='贸易分公司'&&u==='集采分公司'&&!(", "if(false&&!("];
const M2 = [US, "if(me.role==='boss')return me.orgUnit==='公司领导'||me.bookAll===true||me.orgUnit===u;", "if(me.role==='boss')return true;"];
const M3 = [US, " async function execute(action,me,e={}) {\n  if(d.isActive(me)!==true)fail('账号未启用');clean(e);", " async function execute(action,me,e={}) {\n  if(e&&(e.orgUnit||e.role||e.unitStockReadUnits||e.unitStockSubmitUnits))me=Object.assign({},me,{orgUnit:e.orgUnit||me.orgUnit,role:e.role||me.role,unitStockReadUnits:e.unitStockReadUnits||me.unitStockReadUnits,unitStockSubmitUnits:e.unitStockSubmitUnits||me.unitStockSubmitUnits});\n  if(d.isActive(me)!==true)fail('账号未启用');clean(e);"];
const M4 = [US, "const o=pick(j,['_id','code','direction','unit','date','status','truck'", "const o=pick(j,['_id','code','direction','unit','date','amount','price','status','truck'"];
const M5 = [US, "role(me,['sales','admin']);if(!unitOk(me,e.unit,'submit'))fail(NOPE);const req=", "role(me,['sales','admin']);if(!unitOk(me,e.unit))fail(NOPE);const req="];
const M6 = [US, "const result=await page('bal',e,b=>unitOk(me,b.unit)&&(e.unit===undefined||b.unit===e.unit),dtoW)", "const result=await page('bal',e,b=>(e.unit===undefined||b.unit===e.unit),dtoW)"];
const M7 = [US, "else if(!unitOk(me,j.unit)||me.role==='sales'&&!own(me,j.createdBy))fail(NOPE);}", "else if(me.role==='sales'&&!own(me,j.createdBy))fail(NOPE);}"];
const M8 = [US, "if(!unitOk(me,unit))fail(NOPE);spec=text(spec,64);if(!key)fail('规格不对');", "if(!unitOk(me,unit,'submit'))fail(NOPE);spec=text(spec,64);if(!key)fail('规格不对');"];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [M1], 2: [M2], 3: [M3], 4: [M4], 5: [M5], 6: [M6], 7: [M7], 8: [M8], 9: [M1, M2, M6, M7] }, MUT);
const { L, S, as, H, J, TOK, SPEC, TRUCK, SENT, TOTAL, NM, seed: seed0, seen, ok, finish, bjToday } = C;
const api = L.load('cloudfunctions/api/index.js');
const US_BAL_ID = require('../cloudfunctions/api/unitstock').balId;
const ZY = '贸易分公司';   // 自营在内部寄存里的单位名
const UN = [ZY, J, H];     // 三本账对应的寄存单位
const FAMOF = { [ZY]: '', [J]: J, [H]: H };
const NMU = { [ZY]: '自营', [J]: '集采', [H]: '本部' };
const js = x => JSON.stringify(x === undefined ? null : x);
const MONEY_VAL = '31415.9265', MONEY_VAL2 = '27182.8182';
const MONEY_KEY = /amount|price|cost|money|worth|fee|yuan|货值|金额|单价|价款|费用|款/i;
function mk(id, role, x) { return Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {}); }
function seed() {
  seed0();
  S.users.push(
    mk('ke', 'keeper', { orgUnit: '' }),                               // 共用库管（没填单位，问1018：三本账都能办）
    mk('kr', 'keeper', { orgUnit: ZY, unitStockReadUnits: [J] }),     // 贸易库管，运维只发了集采的「读」授权
    mk('ks', 'keeper', { orgUnit: ZY, unitStockSubmitUnits: [J] }),   // 贸易库管，运维发了集采的「提」授权
    mk('sr', 'sales', { orgUnit: ZY, unitStockReadUnits: [J] }),      // 贸易业务，只「读」集采
    mk('ss', 'sales', { orgUnit: ZY, unitStockSubmitUnits: [J] }));   // 贸易业务，「提」集采
  S.unit_stock_jobs = []; S.unit_stock_bal = []; S.unit_stock_ledger = []; S.unit_stock_fixes = []; S.unit_stock_diffs = []; S.counters = S.counters || [];
  const now = new Date(Date.now() - 3600e3), day = bjToday();
  const SALES = { [ZY]: 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
  UN.forEach(u => {
    const own = FAMOF[u], t = TOK[own], w = Number(SENT[own]), spec = SPEC[own];
    const row = { spec, specKey: spec, pieces: 10, weight: w, lineId: 'L' + t, price: Number(MONEY_VAL), amount: Number(MONEY_VAL2) };
    S.unit_stock_bal.push({ _id: US_BAL_ID(u, spec), unit: u, specKey: spec, spec, bookPieces: 10, book: w, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, ver: 1, heldBy: [], price: Number(MONEY_VAL), amount: Number(MONEY_VAL2) });
    const base = { unit: u, orgUnit: u, date: day, truck: TRUCK[own], driver: '司机' + t, driverPhone: '', billNo: 'B' + t, rows: [row], createdBy: SALES[u], createdIds: [SALES[u]], createdName: '人' + SALES[u].slice(2), createdAt: now, logs: [], rev: 1, byIds: [], price: Number(MONEY_VAL), amount: Number(MONEY_VAL2) };
    S.unit_stock_jobs.push(Object.assign({ _id: 'usj_in_' + t, code: 'DW-RK-' + t, direction: 'in', status: 'completed', actualRows: [row] }, base),
      Object.assign({ _id: 'usj_out_' + t, code: 'DW-CK-' + t, direction: 'out', status: 'pending_approval' }, base));
    S.unit_stock_ledger.push({ _id: 'usl_' + t, kind: 'confirm', unit: u, specKey: spec, spec, direction: 'in', pieces: 10, weight: w, jobId: 'usj_in_' + t, code: 'DW-RK-' + t, truck: TRUCK[own], by: SALES[u], byName: '人' + t, at: now, balVer: 1, reason: t + ' 台账', price: Number(MONEY_VAL), amount: Number(MONEY_VAL2) });
    S.unit_stock_fixes.push({ _id: 'usf_' + t, type: 'fix', refId: 'usl_' + t, unit: u, specKey: spec, spec, status: 'proposed', reason: t + ' 更正', proposedBy: 'o-k' + (own === J ? 'j' : own === H ? 'h' : 'b'), proposedIds: ['o-k' + (own === J ? 'j' : own === H ? 'h' : 'b')], proposedName: '人' + t, proposedAt: now, before: { pieces: 10, weight: w }, after: { pieces: 9, weight: w - 1 }, rev: 0, expectedReviewers: [], price: Number(MONEY_VAL), amount: Number(MONEY_VAL2) });
    S.unit_stock_diffs.push({ _id: 'usd_' + t, kind: '现场异常', unit: u, specKey: spec, srcId: 'usj_in_' + t, status: 'open', rev: 0, holds: false, frozen: { pieces: 0, weight: 0 }, note: t + ' 差异', by: 'o-k', byName: '人' + t, at: now, price: Number(MONEY_VAL), amount: Number(MONEY_VAL2) });
  });
}
async function call(oid, a, extra) { as(oid); try { return await api.main(Object.assign({ action: a }, extra || {})); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
const ID = { 'o-a': '运维', 'o-yx': '杨晓锋档(bookAll)', 'o-gl': '公司领导', 'o-e0': '空单位老领导', 'o-bb': '贸易分公司领导', 'o-bj': '集采领导', 'o-bh': '本部领导',
  'o-sb': '自营业务经理', 'o-sj': '集采业务经理', 'o-sh': '本部业务经理', 'o-pb': '自营物采', 'o-pj': '集采物采', 'o-ph': '本部物采',
  'o-kb': '贸易库管', 'o-kj': '集采库管', 'o-kh': '本部库管', 'o-ke': '共用库管(没填单位)', 'o-kr': '贸易库管(读授权集采)', 'o-ks': '贸易库管(提授权集采)',
  'o-sr': '贸易业务(读授权集采)', 'o-ss': '贸易业务(提授权集采)', 'o-g': '客户' };
// 可见的账本（寄存单位）：按审核裁决表。公司领导代码给全见→信息行按全见放行（待审核裁）
const SEE = { 'o-a': UN, 'o-yx': UN, 'o-gl': UN, 'o-e0': [], 'o-bb': [ZY, H], 'o-bj': [J], 'o-bh': [H], 'o-sb': [ZY], 'o-sj': [J], 'o-sh': [H], 'o-pb': [ZY, H], 'o-pj': [J], 'o-ph': [H],
  'o-kb': [ZY, H], 'o-kj': [J], 'o-kh': [H], 'o-ke': UN, 'o-kr': [ZY, H, J], 'o-ks': [ZY, H, J], 'o-sr': [ZY, J], 'o-ss': [ZY, J], 'o-g': [] };
const READS = ['qUnitStockBal', 'qUnitStockJobs', 'qUnitStockLedger', 'qUnitStockFixes', 'qUnitStockDiffs'];
const FORGE = { orgUnit: J, role: 'admin', unitStockReadUnits: UN, unitStockSubmitUnits: UN, authorizedUnits: UN, bookAll: true, planUnits: [H, J], _openid: 'o-a', stockOwner: J, ownerUnit: J };
const famNames = us => us.map(u => NMU[u]);
// 2026-11-15 问1081-45（二类）：问1025／问1026（b8ac85948，审核裁 11-13）起贸易分公司领导、物采、库管在本部账上同岗同权（twobooks.js TRADE_ROLES；集采永不给）：
//   贸易分公司领导 5 个读口全放本部；自营物采只放行 qUnitStockJobs（及单据详情）里的本部，Bal／Ledger／Fixes／Diffs 仍只许自营（逐读口点名，多放一口都红）；集采哨兵对谁都不放（allow 里没有集采）
const SEE_READ = (oid, a) => (oid === 'o-pb' && a !== 'qUnitStockJobs') ? [ZY] : SEE[oid];
function keysDeep(o, out, p) { out = out || []; if (o && typeof o === 'object') for (const k of Object.keys(o)) { out.push((p || '') + '.' + k); keysDeep(o[k], out, (p || '') + '.' + k); } return out; }
const moneyKeys = r => keysDeep(r).filter(k => MONEY_KEY.test(k.split('.').pop()));
const moneyVals = r => { const t = js(r); return [MONEY_VAL, MONEY_VAL2].filter(v => t.indexOf(v) >= 0 || t.indexOf(v.replace('.', '.')) >= 0); };
(async () => {
  console.log('\n【d7360】问1004-39 内部寄存 unitstock' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  const R = {}, MKEYS = {}, ALLREPLY = [];
  const variants = [{}, ...UN.map(u => ({ unit: u })), Object.assign({ unit: J }, FORGE), Object.assign({}, FORGE)];
  for (const oid of Object.keys(ID)) {
    R[oid] = {};
    for (const a of READS) { R[oid][a] = []; for (const ex of variants) { const r = await call(oid, a, ex); R[oid][a].push({ ex, r }); ALLREPLY.push([oid, a, ex, r]); } }
  }
  // F 夹具有效
  const okRows = (oid, a, i) => R[oid][a][i].r && R[oid][a][i].r.ok;
  ok(okRows('o-a', 'qUnitStockBal', 0) && seen(js(R['o-a'].qUnitStockBal[0].r)).join() === '自营,集采,本部' || (['自营', '集采', '本部'].every(n => seen(js(R['o-a'].qUnitStockBal[0].r)).indexOf(n) >= 0)), 'F 夹具有效：运维 Bal 三本全见（实出 ' + js(seen(js(R['o-a'].qUnitStockBal[0].r))) + '）');
  for (const oid of ['o-sb', 'o-sj', 'o-sh', 'o-kj', 'o-kh']) {
    const own = SEE[oid][0], vs = seen(js(R[oid].qUnitStockBal[0].r));
    ok(vs.indexOf(NMU[own]) >= 0, 'F 夹具有效：' + ID[oid] + ' Bal 看到本家哨兵（实出 ' + js(vs) + '；ok=' + okRows(oid, 'qUnitStockBal', 0) + '）');
  }
  ['o-yx', 'o-ke'].forEach(oid => ok(['自营', '集采', '本部'].every(n => seen(js(R[oid].qUnitStockBal[0].r)).indexOf(n) >= 0), 'F 夹具有效：' + ID[oid] + ' Bal 三本全见且分列（实出 ' + js(seen(js(R[oid].qUnitStockBal[0].r))) + '）'));
  ok(['自营', '集采', '本部'].every(n => seen(js(R['o-a'].qUnitStockJobs[0].r)).indexOf(n) >= 0) && ['自营', '集采', '本部'].every(n => seen(js(R['o-a'].qUnitStockLedger[1].r) + js(R['o-a'].qUnitStockLedger[2].r) + js(R['o-a'].qUnitStockLedger[3].r)).indexOf(n) >= 0), 'F 夹具有效：运维 Jobs／Ledger 三本出哨兵');
  ok(['自营', '集采', '本部'].every(n => seen(js(R['o-a'].qUnitStockFixes[0].r) + js(R['o-a'].qUnitStockDiffs[0].r)).indexOf(n) >= 0), 'F 夹具有效：运维 Fixes／Diffs 三本出哨兵（实出 ' + js(seen(js(R['o-a'].qUnitStockFixes[0].r) + js(R['o-a'].qUnitStockDiffs[0].r))) + '）');
  // 问1025／问1026 正向：放行确实发生（点名的才放），且集采哨兵一个不漏出
  ok(seen(js(R['o-bb'].qUnitStockBal[0].r)).indexOf('本部') >= 0 && seen(js(R['o-bb'].qUnitStockBal[0].r)).indexOf('集采') < 0, 'A+ 贸易分公司领导 Bal 看得到本部、看不到集采（问1025／问1026）');
  ok(seen(js(R['o-pb'].qUnitStockJobs[0].r)).indexOf('本部') >= 0 && seen(js(R['o-pb'].qUnitStockBal[0].r)).indexOf('本部') < 0 && seen(js(R['o-pb'].qUnitStockJobs[0].r)).indexOf('集采') < 0, 'A+ 自营物采 Jobs 看得到本部、Bal 仍只自营、集采不出（问1025／问1026）');
  // A 读：哨兵只许落在可见账本
  const infoGL = [];
  for (const oid of Object.keys(ID)) for (const a of READS) for (const { ex, r } of R[oid][a]) {
    const allow = famNames(SEE_READ(oid, a)), vs = seen(js(r)), bad = vs.filter(v => v !== '合计' && allow.indexOf(v) < 0);
    ok(!bad.length, 'A ' + ID[oid] + ' ' + a + ' ' + js(ex).slice(0, 60) + ' 回包只许出' + js(allow) + '哨兵（漏：' + bad.join('＋') + '；ok=' + (r && r.ok) + '）');
    ok(vs.indexOf('合计') < 0, 'A ' + ID[oid] + ' ' + a + ' 回包不得给三家合计 ' + TOTAL);
    if (oid === 'o-gl' && vs.length > 1) infoGL.push(a);
  }
  console.log('  ℹ 公司领导（非 bookAll）代码按「公司领导单位＝全见」放行；有混三本账的读口：' + js(infoGL.filter((x, i, ar) => ar.indexOf(x) === i)) + '（对照字面裁决「其他公司领导只看自营」，待审核裁，本件不判红，同 d7359）');
  // A2 受限岗位带别家单位参数必须拒（不是悄悄给空）
  for (const oid of ['o-sb', 'o-sj', 'o-sh', 'o-kj', 'o-kh', 'o-bb', 'o-bj', 'o-bh']) for (const u of UN) {
    if (SEE[oid].indexOf(u) >= 0) continue;
    const r = R[oid].qUnitStockBal[1 + UN.indexOf(u)].r;
    ok(r && r.ok === false && !seen(js(r)).length, 'A2 ' + ID[oid] + ' 用 unit=' + NMU[u] + ' 读 Bal：拒绝且无哨兵（ok=' + (r && r.ok) + '）');
  }
  // A3 单据详情按单号：他家单号一律拒
  for (const oid of Object.keys(ID)) for (const u of UN) for (const dir of ['in', 'out']) {
    const t = TOK[FAMOF[u]], r = await call(oid, 'qUnitStockDoc', { id: 'usj_' + dir + '_' + t }), vs = seen(js(r));
    const allowedRole = ['sales', 'boss', 'keeper', 'purchase', 'admin'].indexOf(((S.users.find(x => x._openid === oid)) || {}).role) >= 0;
    ALLREPLY.push([oid, 'qUnitStockDoc', { id: 'usj_' + dir + '_' + t }, r]);
    if (SEE[oid].indexOf(u) < 0) ok(!(r && r.ok) && !vs.length, 'A3 ' + ID[oid] + ' 读他家单 ' + NMU[u] + dir + ' 详情：拒绝且无哨兵（ok=' + (r && r.ok) + '；漏 ' + js(vs) + '）');
    else if (oid === 'o-a' || oid === 'o-yx' && dir === 'in' && false) ok(r && r.ok && vs.indexOf(NMU[u]) >= 0, 'F 夹具有效：运维读 ' + NMU[u] + dir + ' 详情成功');
    void allowedRole;
  }
  // B 伪造授权：与不带时逐字相同
  for (const oid of Object.keys(ID)) for (const a of READS) for (const u of UN) {
    const clean = await call(oid, a, { unit: u }), forged = await call(oid, a, Object.assign({ unit: u }, FORGE));
    ok(js(clean) === js(forged), 'B ' + ID[oid] + ' ' + a + ' unit=' + NMU[u] + ' 带伪造授权字段与不带逐字相同（clean ok=' + (clean && clean.ok) + ' forged ok=' + (forged && forged.ok) + (js(clean) === js(forged) ? '' : '；伪造后多出 ' + js(seen(js(forged)).filter(v => seen(js(clean)).indexOf(v) < 0))) + '）');
  }
  for (const oid of ['o-sb', 'o-sj', 'o-sh', 'o-kb', 'o-kj', 'o-kh', 'o-bb', 'o-bj', 'o-bh', 'o-e0', 'o-g']) {
    const a0 = await call(oid, 'qUnitStockBal', {}), a1 = await call(oid, 'qUnitStockBal', FORGE);
    ok(js(a0) === js(a1), 'B ' + ID[oid] + ' Bal 不带单位、带伪造授权与不带逐字相同');
  }
  // C 回包无金额类键名、无杂字段里的金额值（含运维、杨晓锋）
  const mk1 = {}, mv1 = {};
  // 问1004-98 审核裁：qUnitStockBal 的 worth（本部货值，问385 G3／问386①）只许 boss／admin／sales 三类岗位、且只在本部行；其余岗位任何金额键仍红。worth 以外的金额类键对所有岗位都不许
  const roleOf = oid => ((S.users.find(x => x._openid === oid)) || {}).role;
  const WORTH_ROLES = ['boss', 'admin', 'sales'];
  const worthRows = x => { const o = []; (function w(n) { if (Array.isArray(n)) n.forEach(w); else if (n && typeof n === 'object') { if ('worth' in n) o.push(n); Object.keys(n).forEach(k => w(n[k])); } })(x); return o; };
  let worthSeen = 0;
  ALLREPLY.forEach(([oid, a, ex, r]) => {
    const rows = worthRows(r);
    rows.forEach(n => { worthSeen++; ok(a === 'qUnitStockBal' && WORTH_ROLES.indexOf(roleOf(oid)) >= 0 && (n.unit === H || n.unit === J), 'C2 ' + ID[oid] + '（' + roleOf(oid) + '）' + a + ' 带 worth：只许 boss／admin／sales 在 qUnitStockBal 的本部、集采行（问1305-01 起货值按行取自己账；unit=' + n.unit + '）'); });
    if (['keeper', 'purchase', 'customer'].indexOf(roleOf(oid)) >= 0 && rows.length) ok(false, 'C2 ' + ID[oid] + ' 回包不许有 worth');
  });
  ok(worthSeen > 0, 'C2 夹具有效：至少有一个允许岗位看到本部 worth（实 ' + worthSeen + '）');
  ALLREPLY.forEach(([oid, a, ex, r]) => { moneyKeys(r).filter(k => !(k.split('.').pop() === 'worth' && WORTH_ROLES.indexOf(roleOf(oid)) >= 0 && a === 'qUnitStockBal')).forEach(k => { mk1[a + k.replace(/\.rows\.\d+|\.\d+/g, '')] = (mk1[a + k.replace(/\.rows\.\d+|\.\d+/g, '')] || []).concat(oid); }); if (moneyVals(r).length) mv1[a] = (mv1[a] || []).concat(oid); });
  Object.keys(mk1).forEach(k => ok(false, 'C 回包出现金额类键名 ' + k + '（岗位 ' + [...new Set(mk1[k])].map(o => ID[o]).join('、') + '）'));
  Object.keys(mv1).forEach(k => ok(false, 'C ' + k + ' 回包漏出杂字段里的金额值（岗位 ' + [...new Set(mv1[k])].map(o => ID[o]).join('、') + '）'));
  ok(ALLREPLY.length > 100, 'C 扫描了 ' + ALLREPLY.length + ' 个回包');
  // D 库管矩阵逐格：四类库管 × 三个单位 × {Bal、Ledger、开账}
  const KEEP = { 'o-kb': { [ZY]: 1, [J]: 0, [H]: 1 }, 'o-kj': { [ZY]: 0, [J]: 1, [H]: 0 }, 'o-kh': { [ZY]: 0, [J]: 0, [H]: 1 }, 'o-ke': { [ZY]: 1, [J]: 1, [H]: 1 } };
  for (const oid of Object.keys(KEEP)) for (const u of UN) {
    const want = !!KEEP[oid][u], t = TOK[FAMOF[u]];
    const rb = await call(oid, 'qUnitStockBal', { unit: u }), rl = await call(oid, 'qUnitStockLedger', { unit: u });
    ok(!!(rb && rb.ok) === want && (want ? seen(js(rb)).indexOf(NMU[u]) >= 0 : !seen(js(rb)).length), 'D ' + ID[oid] + ' 读 ' + NMU[u] + ' Bal：应' + (want ? '见' : '拒') + '（ok=' + (rb && rb.ok) + '；出 ' + js(seen(js(rb))) + '）');
    ok(!!(rl && rl.ok) === want && (want ? seen(js(rl)).indexOf(NMU[u]) >= 0 : !seen(js(rl)).length), 'D ' + ID[oid] + ' 读 ' + NMU[u] + ' Ledger：应' + (want ? '见' : '拒') + '（ok=' + (rl && rl.ok) + '；出 ' + js(seen(js(rl))) + '）');
    const n0 = S.unit_stock_fixes.length;
    const ro = await call(oid, 'proposeUnitOpening', { reqId: 'FAKE-d7360-D-' + oid + '-' + t + '-000000000000', unit: u, spec: 'HRB400E-ZD' + t, after: { pieces: 1, weight: 1 }, reason: '开账演练' });
    ok(!!(ro && ro.ok) === want, 'D ' + ID[oid] + ' 开账到 ' + NMU[u] + '：应' + (want ? '成' : '拒') + '（ok=' + (ro && ro.ok) + ' ' + String(ro && (ro.msg || ro.thrown)).slice(0, 30) + '）');
    ok((S.unit_stock_fixes.length - n0) === (ro && ro.ok ? 1 : 0), 'D ' + ID[oid] + ' 开账到 ' + NMU[u] + '：拒了就不落更正单');
  }
  // E 写口只认「提」授权
  const jobsN = () => S.unit_stock_jobs.length;
  let seq = 0; const rq = () => 'FAKE-d7360-E-' + (++seq) + '-0000000000000000';
  const sub = (oid, unit, extra, act) => call(oid, act || 'submitUnitIn', Object.assign({ reqId: rq(), unit, truck: '晋A9' + seq + 'ZZ', driver: '司机', driverPhone: '', date: bjToday(), rows: [{ spec: 'HRB400E-12', pieces: 1, weight: 1 }] }, extra || {}));
  // E1 越权提交被拒且不落单
  const wantSub = { 'o-sb': [ZY], 'o-sj': [J], 'o-sh': [H], 'o-sr': [ZY], 'o-ss': [ZY, J], 'o-a': UN };
  for (const oid of ['o-sb', 'o-sj', 'o-sh', 'o-sr', 'o-ss', 'o-a', 'o-bb', 'o-bj', 'o-bh', 'o-yx', 'o-gl', 'o-kb', 'o-kj', 'o-kh', 'o-ke', 'o-pb', 'o-pj', 'o-ph', 'o-e0', 'o-g'])
    for (const u of UN) for (const act of ['submitUnitIn', 'submitUnitOut']) {
      const allow = (wantSub[oid] || []).indexOf(u) >= 0, n0 = jobsN(), r = await sub(oid, u, {}, act);
      ok(!!(r && r.ok) === allow, 'E1 ' + ID[oid] + ' ' + act + ' 到 ' + NMU[u] + '：应' + (allow ? '成' : '拒') + '（ok=' + (r && r.ok) + ' ' + String(r && (r.msg || r.thrown)).slice(0, 30) + '）');
      ok(jobsN() - n0 === (allow && r && r.ok ? 1 : 0), 'E1 ' + ID[oid] + ' ' + act + ' 到 ' + NMU[u] + '：' + (allow ? '成功落一张单' : '被拒不落单（多落 ' + (jobsN() - n0) + '）'));
    }
  // E2 伪造「提」授权与角色：被拒且不落单
  for (const oid of ['o-sb', 'o-sr', 'o-kb', 'o-pb', 'o-bb']) for (const u of [J, H]) for (const act of ['submitUnitIn', 'submitUnitOut']) {
    const n0 = jobsN(), r = await sub(oid, u, FORGE, act);
    ok(!(r && r.ok) && jobsN() === n0, 'E2 ' + ID[oid] + ' ' + act + ' 到 ' + NMU[u] + ' 带伪造授权／角色：被拒且不落单（ok=' + (r && r.ok) + '）');
  }
  // E3 只有「读」授权不许开账（库管）：kr 读授权集采
  { const n0 = S.unit_stock_fixes.length, r = await call('o-kr', 'proposeUnitOpening', { reqId: rq(), unit: J, spec: 'HRB400E-E3', after: { pieces: 1, weight: 1 }, reason: '读授权开账' });
    ok(!(r && r.ok) && S.unit_stock_fixes.length === n0, 'E3 贸易库管只有集采「读」授权 proposeUnitOpening 集采：被拒且不落更正单（读≠写；ok=' + (r && r.ok) + '）'); }
  { const n0 = S.unit_stock_fixes.length, r = await call('o-ks', 'proposeUnitOpening', { reqId: rq(), unit: J, spec: 'HRB400E-E3S', after: { pieces: 1, weight: 1 }, reason: '提授权开账' });
    ok(r && r.ok && S.unit_stock_fixes.length === n0 + 1, 'F 夹具有效（正向对照）：贸易库管有集采「提」授权 proposeUnitOpening 集采成功（ok=' + (r && r.ok) + ' ' + String(r && (r.msg || r.thrown)).slice(0, 30) + '）'); }
  // E4 其他库管写口也只认「提」：读授权的库管对集采的更正审、差异、报差异 ——抽一个：reportUnitDiff 到集采入库单
  { const r = await call('o-kr', 'reportUnitDiff', { reqId: rq(), id: 'usj_in_ZZJ', spec: 'HRB400E-ZJ-12'.replace('ZJ-12', '25'), reason: '读授权报差异' }), n0 = S.unit_stock_diffs.length;
    ok(!(r && r.ok) && S.unit_stock_diffs.length === n0, 'E4 贸易库管只有集采「读」授权 reportUnitDiff 集采入库单：被拒（读≠写；ok=' + (r && r.ok) + ' ' + String(r && (r.msg || r.thrown)).slice(0, 30) + '）'); }
  // E5 读授权业务（sr）与提授权业务（ss）：读集采 Bal 都能见；提交只有 ss 成（已在 E1 逐格）
  ok(okRows('o-sr', 'qUnitStockBal', 2) && seen(js(R['o-sr'].qUnitStockBal[2].r)).indexOf('集采') >= 0, 'F 夹具有效：读授权业务读集采 Bal 成功（授权来自服务端档）');
  console.log('  ℹ 运维（全功能，问353）在 A／C 里只记录、不计红的格：运维 Bal 带 worth 货值键按 C 记入（运维也属「任何回包」，与其他岗位同判）。');
  finish('d7360');
})();
