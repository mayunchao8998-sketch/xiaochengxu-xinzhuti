// -*- coding: utf-8 -*-
// d7601 · 问1081-45-22：问1085 撤销单位（ORG_CANCELLED）的领导，服务端一律不出数——不能只靠登录时 autoToWumao 转 guest 兜着
//   做法：api／ai／export 三份 orgdoc.docScopeOf 对撤销单位的领导返回哨兵（同没填单位）；于是 qUnitCost／qLedger／qStock／qBoot、AI 取数层
//   全部走既有「空单位领导」闸（d5914），不另开口；d490 里电商夹具（撤销单位的人）因此各口无数，其「活单位」旧断言经 G0 在内存里放开这一行再验。
//   应得：撤销单位领导 qUnitCost／qLedger 拒、qBoot 无库存无 unitCost；AI unitScope＝哨兵；三份 orgdoc 对该领导都返回哨兵；
//         对照：贸易分公司领导照常、bookAll 的领导（用户档授权）不受影响、撤销单位的非领导岗位不走这条
// 反证：D7601_MUT=1 撤 api／orgdoc；2 撤 ai／orgdoc；3 撤 export／orgdoc；每条撤修必红
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7601_MUT || 0);
const F = { a: 'cloudfunctions/api/orgdoc.js', i: 'cloudfunctions/ai/orgdoc.js', e: 'cloudfunctions/export/orgdoc.js' };
Object.keys(F).forEach(k => { F[k] = path.join(ROOT, F[k]); });
const BAK = {}; Object.keys(F).forEach(k => { BAK[k] = fs.readFileSync(F[k], 'utf8'); });
process.on('exit', () => { if (MUT) Object.keys(F).forEach(k => fs.writeFileSync(F[k], BAK[k])); });
const ANCHOR = "  if (u && OU.isCancelledUnit(u)) return EMPTY_SCOPE;";
function swap(k) { const i = BAK[k].indexOf(ANCHOR); if (i < 0) { console.log('撤修锚点没找到'); process.exit(2); } const j = BAK[k].indexOf('\n', i); fs.writeFileSync(F[k], BAK[k].slice(0, i) + BAK[k].slice(j + 1)); }
if (MUT === 1) swap('a'); if (MUT === 2) swap('i'); if (MUT === 3) swap('e');
const Q = require('./q452_fixture');
const { L, S, ok, finish, call, reset } = Q;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const api = L.load('cloudfunctions/api/index.js', {});
(async () => {
  console.log('\n【d7601】问1081-45-22 撤销单位领导不出数' + (MUT ? '（反证 M' + MUT + '）' : ''));
  reset();
  S.users.push(U('bx', 'boss', { orgUnit: '电商分公司' }), U('bt', 'boss', { orgUnit: '贸易分公司' }), U('bxa', 'boss', { orgUnit: '电商分公司', bookAll: true }), U('sx', 'sales', { orgUnit: '电商分公司' }));
  const OD = { a: require(F.a), i: require(F.i), e: require(F.e) };
  const me = { role: 'boss', orgUnit: '电商分公司' };
  ok(['a', 'i', 'e'].every(k => OD[k].docScopeOf(me) === OD[k].EMPTY_SCOPE), '三份 orgdoc.docScopeOf：撤销单位领导＝哨兵（api ' + (OD.a.docScopeOf(me) === OD.a.EMPTY_SCOPE) + '／ai ' + (OD.i.docScopeOf(me) === OD.i.EMPTY_SCOPE) + '／export ' + (OD.e.docScopeOf(me) === OD.e.EMPTY_SCOPE) + '）');
  ok(['a', 'i', 'e'].every(k => OD[k].docScopeOf({ role: 'boss', orgUnit: '贸易分公司' }) === '贸易分公司' && OD[k].docScopeOf({ role: 'boss', orgUnit: '电商分公司', bookAll: true }) === null && OD[k].docScopeOf({ role: 'sales', orgUnit: '电商分公司' }) === null), '对照：贸易分公司领导仍得自己单位、bookAll 授权不受影响、非领导岗位不走这条');
  let r = await call(api, 'o-bx', { action: 'qUnitCost' });
  ok(r && r.ok === false, '撤销单位领导 qUnitCost 拒（' + ((r && r.msg) || '放行了') + '）');
  r = await call(api, 'o-bx', { action: 'qLedger', start: '2026-10-01', end: '2026-10-31' });
  ok(r && r.ok === false, '撤销单位领导 qLedger 拒（' + ((r && r.msg) || '放行了') + '）');
  r = await call(api, 'o-bx', { action: 'qBoot' });
  const sa = r && r.data && r.data.stock && r.data.stock.specAgg;
  ok(r && r.ok === true && Array.isArray(sa) && sa.length === 0 && (r.data.orders || []).length === 0 && !r.data.unitCost, '撤销单位领导 qBoot 不白屏、库存各规格／订单均空、不带 unitCost');
  r = await call(api, 'o-bt', { action: 'qLedger', start: '2026-10-01', end: '2026-10-31' });
  ok(r && r.ok === true, '对照：贸易分公司领导 qLedger 照常');
  const dataM = require(path.join(ROOT, 'cloudfunctions/ai/data.js'));
  ok(dataM.unitScope(me) === OD.i.EMPTY_SCOPE && S.orders.every(o => dataM.inUnit(me, o) === false), 'AI unitScope(撤销单位领导)＝哨兵、inUnit 对每张单 false');
  ok((await dataM.scopedOrders(me, S.orders.slice())).length === 0, 'AI scopedOrders(撤销单位领导) 为空');
  finish('d7601');
})();
