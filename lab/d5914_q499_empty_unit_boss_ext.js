// -*- coding: utf-8 -*-
// d5914 · 问499 修补四：没填单位的领导不拿自营库存；贸易无 bookAll 领导与空单位领导不碰集采外部货主名册、账单（EXT_CONSIGN_OPEN=1）
//   人：空单位领导、贸易分公司领导（无 bookAll）、集采分公司领导（外部货主的对接单位）、公司领导、运维
//   应得：空单位领导 qBoot 不白屏但无库存数、qLedger／qUnitCost 拒、AI 取数层（unitScope／inUnit／scopedOrders）什么都不归；
//         名册、账单读口和四个写口：空单位、贸易无 bookAll 一律拒（无外部货主名出现）；集采本家照过；公司领导、运维照过
// 修补五：空单位领导 qStock 无数、AI stock／runout／holding／priority／breakeven／guidePrice 固定句拒、aitrade scan 空且 denied；profit／auth 空单位不当全公司（行为层）
// 反证：D5914_MUT=1 撤 topBoss 同源；2 撤 hostBoss 同源；3 撤 qLedger 拦；4 撤 qUnitCost 拦；5 撤 qBoot 置空；6 撤 ai unitScope 同源；7 撤 order_scan 入口空单位拦；8 撤 auth 空串加严；9 撤 profit 空串加严；10 撤 qStock 拦；11 撤 AI 入口拦
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.EXT_CONSIGN_OPEN = '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D5914_MUT || 0);
const F = { api: 'cloudfunctions/api/index.js', ext: 'cloudfunctions/api/extconsign.js', dt: 'cloudfunctions/ai/data.js', as: 'cloudfunctions/ai/assistant.js', op: 'cloudfunctions/aitrade/order_scan.js', pf: 'cloudfunctions/aitrade/profit.js', au: 'cloudfunctions/aitrade/auth.js' };
Object.keys(F).forEach(k => { F[k] = path.join(ROOT, F[k]); });
const BAK = {}; Object.keys(F).forEach(k => { BAK[k] = fs.readFileSync(F[k], 'utf8'); });
process.on('exit', () => { if (MUT) Object.keys(F).forEach(k => fs.writeFileSync(F[k], BAK[k])); });
function swap(k, a, b) { if (BAK[k].indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(2); } fs.writeFileSync(F[k], BAK[k].replace(a, b)); }
if (MUT === 1) swap('ext', "me.role === 'boss' && require('./orgdoc.js').bookCanUser(me); };", "me.role === 'boss' && OU.isFullUnit(me.orgUnit); };");
if (MUT === 2) swap('ext', "me.role === 'boss' && require('./orgdoc.js').docScopeOf(me) === String(host); };", "me.role === 'boss' && !OU.isFullUnit(me.orgUnit) && String(me.orgUnit) === String(host); };");
if (MUT === 3) swap('api', "  if (emptyUnitBoss(me)) return fail(NOPE_MSG);   // 2026-11-03 问499 修补四 4：空单位领导不给自营台账\n", '');
if (MUT === 4) swap('api', ' || emptyUnitBoss(me)) return fail(NOPE_MSG);', ') return fail(NOPE_MSG);');
// M5 只撤 qBoot 这一行置空时仍是绿的：同一人下面还有两层各自拦（inUnit 对哨兵返 false、实物壳子对哨兵返 []），单撤一层是等价变体。
//   所以 M5 三层同撤（置空＋inUnit 哨兵＋壳子）——这样「空单位领导 qBoot 看不到自营数」只靠这三处，撤光必红（问1104-33 第 5 项）。
function swapMany(k, pairs) { let s = BAK[k]; pairs.forEach(p => { if (s.indexOf(p[0]) < 0) { console.log('撤修锚点没找到：' + p[0].slice(0, 40)); process.exit(2); } s = s.replace(p[0], p[1]); }); fs.writeFileSync(F[k], s); }
if (MUT === 5) swapMany('api', [['if (emptyUnitBoss(me)) { stock = done(blankData', 'if (false) { stock = done(blankData'], ["  if (sc === OD.EMPTY_SCOPE) return false;", "  if (false) return false;"], ["  if (unitScope(me) === OD.EMPTY_SCOPE) return [];", "  if (false) return [];"]]);
if (MUT === 6) swap('dt', "return require('./orgdoc.js').docScopeOf(me);", "return require('./orgunits.js').isFullUnit(String(me.orgUnit || '')) ? null : String(me.orgUnit || '');");
if (MUT === 7) swap('op', "  if (me.role === 'boss' && !String(me.orgUnit || '')) return { items: [], denied: true };", '');
if (MUT === 8) swap('au', "isFullUnit(u.orgUnit) && u.orgUnit !== ''", 'isFullUnit(u.orgUnit)');
if (MUT === 9) swap('pf', "isFullUnit(a.orgUnit) && a.orgUnit !== ''", 'isFullUnit(a.orgUnit)');
if (MUT === 10) swap('api', "  if (emptyUnitBoss(me)) return done(blankData({ specAgg: [], specs: [], list: [], total: {} }));", '');
if (MUT === 11) swap('as', "require('./orgdoc.js').docScopeOf(me) === require('./orgdoc.js').EMPTY_SCOPE) return { text: require('./tools239.js').REFUSE", "false) return { text: require('./tools239.js').REFUSE");
// 2026-11-03 问499 审核退回：反证 M12 撤 fundSeeOk 的 orgUnit 非空判定（空单位领导会重新拿到额度）
if (MUT === 12) swap('api', "(String(me.orgUnit || '') !== '' && OU.isFullUnit(String(me.orgUnit || '')))", "OU.isFullUnit(String(me.orgUnit || ''))");
const Q = require('./q452_fixture');
const { L, S, J, FAM, reset, leak, hasOwn, ok, finish, call } = Q;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const XN = '外部甲货栈';
const api = L.load('cloudfunctions/api/index.js', {});
(async () => {
  console.log('\n【d5914】问499 修补四 空单位领导与集采外部名册' + (MUT ? '（反证 M' + MUT + '）' : ''));
  reset();
  S.users.push(U('be', 'boss', { orgUnit: '' }), U('bt', 'boss', { orgUnit: '贸易分公司' }), U('btop', 'boss', { orgUnit: '公司领导' }));
  S.ext_consignors = [{ _id: 'ext1', name: XN, short: '甲', hostUnit: J, status: 'active', rates: [{ from: '2026-09-01', fen: 50 }], rev: 1, logs: [] },
    { _id: 'ext2', name: '外部丙货栈', short: '丙', hostUnit: '贸易分公司', status: 'active', rates: [], rev: 1, logs: [] }];
  S.ext_fee_bills = [{ _id: 'efb_ext1_202609_v1', consignorId: 'ext1', consignorName: XN, hostUnit: J, month: '2026-09', status: 'draft', amountFen: 14940, tonDays: 228, v: 1, rev: 1 },
    { _id: 'efb_ext2_202609_v1', consignorId: 'ext2', consignorName: '外部丙货栈', hostUnit: '贸易分公司', month: '2026-09', status: 'draft', amountFen: 7700, tonDays: 100, v: 1, rev: 1 }];
  // ① 空单位领导 × 自营库存三口
  let r = await call(api, 'o-be', { action: 'qBoot' });
  ok(r && r.ok === true, '空单位领导 qBoot 不白屏（ok）' + (r && r.ok ? '' : '　' + (r && r.msg)));
  ok(!hasOwn(r, ''), '空单位领导 qBoot 回包不含自营库存、订单记号（规格 HRB400E-12／单号 ZZS）');
  const sa = r && r.data && r.data.stock && r.data.stock.specAgg;
  ok(Array.isArray(sa) && sa.length === 0 && (r.data.orders || []).length === 0, '空单位领导 qBoot 库存各规格、订单均空');
  r = await call(api, 'o-be', { action: 'qLedger', start: '2026-10-01', end: '2026-10-31' });
  ok(r && r.ok === false, '空单位领导 qLedger 拒（' + ((r && r.msg) || '放行了') + '）');
  r = await call(api, 'o-be', { action: 'qUnitCost' });
  ok(r && r.ok === false, '空单位领导 qUnitCost 拒（' + ((r && r.msg) || '放行了') + '）');
  r = await call(api, 'o-bt', { action: 'qLedger', start: '2026-10-01', end: '2026-10-31' });
  ok(r && r.ok === true, '对照：贸易分公司领导 qLedger 照常');
  // ② AI 取数层
  const dataM = require(path.join(ROOT, 'cloudfunctions/ai/data.js'));
  const OD = require(path.join(ROOT, 'cloudfunctions/ai/orgdoc.js'));
  const rows = S.orders.slice(), beMe = { role: 'boss', orgUnit: '' };
  ok(dataM.unitScope(beMe) === OD.EMPTY_SCOPE, 'AI unitScope(空单位领导)＝哨兵，不是全公司（null）');
  ok(rows.every(o => dataM.inUnit(beMe, o) === false), 'AI inUnit(空单位领导) 对每张单都 false');
  ok((await dataM.scopedOrders(beMe, rows)).length === 0, 'AI scopedOrders(空单位领导) 为空');
  ok(dataM.unitScope({ role: 'boss', orgUnit: '公司领导' }) === null, '对照：AI 公司领导仍是全公司');
  const btOrds = await dataM.scopedOrders({ role: 'boss', orgUnit: '贸易分公司' }, rows);
  ok(btOrds.length > 0 && btOrds.every(o => o.mode !== 'in'), '对照：AI 贸易分公司领导（无 bookAll）只得自营出库、无入库单');
  // ③ aitrade 三处空串加严（静态）
  const src = k => fs.readFileSync(F[k], 'utf8');
  ok(/isFullUnit\(a\.orgUnit\) && a\.orgUnit !== ''/.test(src('pf')), 'aitrade profit：空串不当全公司（静态）');
  ok(/isFullUnit\(u\.orgUnit\) && u\.orgUnit !== ''/.test(src('au')), 'aitrade auth：空串不当全公司（静态）');
  // 修补五 2：行为层
  { const OS = require(path.join(ROOT, 'cloudfunctions/aitrade/order_scan.js'));
    const s0 = OS.scan({ role: 'boss', status: 'active', orgUnit: '' }, {}, { now: Date.now() });
    ok(s0 && s0.denied === true && s0.items.length === 0, 'aitrade scan(空单位领导) 空且 denied（实 ' + JSON.stringify(s0) + '）'); }
  // 修补五 1：qStock 与 AI
  { const q = await call(api, 'o-be', { action: 'qStock', start: '2026-10-01', end: '2026-10-31' });
    ok(q && q.ok === true && !hasOwn(q, ''), '空单位领导 qStock 无自营吨数（ok 且不含自营规格）');
    const qs = JSON.stringify(q && q.data); ok(!/HRB400E/.test(qs), '空单位领导 qStock 回包不含规格 HRB400E');
    const qt = await call(api, 'o-bt', { action: 'qStock', start: '2026-10-01', end: '2026-10-31' });
    ok(qt && qt.ok === true, '对照：贸易分公司领导 qStock 照常'); }
  { const asst = require(path.join(ROOT, 'cloudfunctions/ai/assistant.js')), beMe2 = { role: 'boss', orgUnit: '', status: 'active', _id: 'u-be', name: '人be' };
    const rowsA = S.orders.slice(), envA = { orders: async () => rowsA, ordersAll: async () => rowsA, ownOrders: () => dataM.scopedOrders(beMe2, rowsA), plans: async () => [], prices: async () => [] };
    for (const it of ['stock', 'runout', 'holding', 'priority', 'breakeven', 'guidePrice']) {
      let ra2; try { ra2 = await asst.answer(beMe2, it, {}, '2026-10-20', envA); } catch (e) { ra2 = { text: 'THROW ' + e.message }; }
      ok(ra2 && ra2.refused === true && !/\d+\.\d{3}\s*吨/.test(String(ra2.text)), 'AI ' + it + ' 空单位领导固定句拒、无吨数（' + String(ra2 && ra2.text).slice(0, 30) + '）'); } }
  // ④ 集采外部货主名册、账单：读口和写口
  const reads = [{ action: 'qExtConsignors' }, { action: 'qExtFeeBills' }, { action: 'qExtFeeBill', id: 'efb_ext1_202609_v1' }, { action: 'qExtFeePreview', consignorId: 'ext1', month: '2026-09' }];
  const writes = [{ action: 'saveExtConsignor', name: '外部乙货栈', hostUnit: J, short: '乙' }, { action: 'setExtFeeRate', consignorId: 'ext1', from: '2026-10-01', fen: 90 }, { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-09' }, { action: 'issueExtFeeBill', id: 'efb_ext1_202609_v1' }];
  for (const [who, nm] of [['o-be', '空单位领导'], ['o-bt', '贸易分公司领导（无 bookAll）']]) {
    for (const ev of reads) { const x = await call(api, who, ev); const s = JSON.stringify(x); ok(s.indexOf(XN) < 0 && s.indexOf('14940') < 0, nm + ' ' + ev.action + ' 回包不带外部货主名、账单金额（' + ((x && x.msg) || (x && x.ok ? '空或放行' : '')) + '）'); }
    for (const ev of writes) { const x = await call(api, who, Object.assign({ reqId: 'rq-d5914-' + ev.action + who }, ev)); ok(x && x.ok === false, nm + ' ' + ev.action + ' 拒（' + ((x && x.msg) || '放行了') + '）'); }
  }
  const hs = await call(api, 'o-bj', { action: 'qExtConsignors' });
  ok(hs && hs.ok === true && JSON.stringify(hs).indexOf(XN) >= 0, '集采领导本家 qExtConsignors 照过、见外部甲货栈');
  const hb = await call(api, 'o-bt', { action: 'qExtConsignors' });
  ok(hb && hb.ok === true && JSON.stringify(hb).indexOf('外部丙货栈') >= 0 && JSON.stringify(hb).indexOf(XN) < 0, '贸易分公司领导只见对接单位是贸易分公司的外部丙货栈、不见集采那家');
  const hbb = await call(api, 'o-bt', { action: 'qExtFeeBill', id: 'efb_ext2_202609_v1' });
  ok(hbb && hbb.ok === true, '贸易分公司领导看对接单位是贸易分公司的外部丙货栈账单 照过（hostBoss 同源）');
  for (const [who, nm] of [['o-btop', '公司领导'], ['o-a', '运维']]) {
    const x = await call(api, who, { action: 'qExtConsignors' });
    ok(x && x.ok === true && JSON.stringify(x).indexOf(XN) >= 0, nm + ' qExtConsignors 照过');
  }
  // 2026-11-03 问499 审核退回：额度只给公司领导单位、贸易分公司领导和运维，没填单位的领导不给（服务端为准）
  { const fb = async (who, amt) => { const x = await call(api, who, { action: 'addFundBatch', date: '2026-09-25', amount: amt }); if (!(x && x.ok === true)) console.log('    addFundBatch 拒：' + who + ' ' + (x && x.msg)); return !!(x && x.ok === true); };
    ok(await fb('o-be', 11) === false, '额度：空单位领导 addFundBatch 被拒');
    ok(await fb('o-btop', 12) === true, '额度：公司领导 addFundBatch 照过');
    ok(await fb('o-bt', 13) === true, '额度：贸易分公司领导（无 bookAll）addFundBatch 照过');
    ok(await fb('o-a', 14) === true, '额度：运维 addFundBatch 照过'); }
  { const AF = require('./aitrade/fixtures'); AF.fresh();
    AF.S.users.push({ _id: 'U-BE', _openid: 'oT-BE', role: 'boss', status: 'active', orgUnit: '', phoneVerified: true });
    const ra = await require(path.join(ROOT, 'cloudfunctions/aitrade/auth.js')).resolveActor('oT-BE');
    ok(ra && ra.actor ? ra.actor.scopeKey !== 'role:boss' : true, 'aitrade auth：空单位领导 scopeKey 不是 role:boss（实 ' + (ra && ra.actor && ra.actor.scopeKey) + '）');
    const pr = await require(path.join(ROOT, 'cloudfunctions/aitrade/profit.js')).actual({ businessRefs: ['o1'], asOf: '2026-10-03', scope: 'role:boss' }, { sources: { orders: { complete: true, stable: true, rows: [] }, prices: { complete: true, stable: true, rows: [] } }, actor: { role: 'boss', orgUnit: '' } });
    ok(pr && /SCOPE_UNRESOLVED/.test(JSON.stringify(pr)), 'aitrade profit：空单位领导按 role:boss 口径算不出（SCOPE_UNRESOLVED，实 ' + JSON.stringify(pr).slice(0, 100) + '）'); }
  finish('d5914 问499 修补四');
})();
