// -*- coding: utf-8 -*-
// d4008 · 问348 补：按单号直读的详情（提计划单、出入库单）读出来后再核货主在本人货源名单内；qReconExceptions 按单位收窄
// 钉住：业务经理读名单外货主的单→拒（同一句无权，不泄露）；名单内、自营照常；运维全看；集采/本部库管只看涉及本单位寄存单的对账异常，公司级与运维全看
// 反证：撤详情货主核→变红；撤异常收窄→变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const H = '物资贸易总部', T = '天津分公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0; const rid = () => 'rq-d4008-' + String(++seq).padStart(8, '0');
const P = (id, owner) => Object.assign({ _id: id, _openid: 'o-sh', salesOpenid: 'o-sh', schemeCode: id, status: 'pending', totalWeight: 1, createTime: new Date(2026, 9, 20), items: [] }, owner ? { stockOwner: owner } : {});
const O = (id, owner) => Object.assign({ _id: id, _openid: 'o-sh', salesOpenid: 'o-sh', mode: 'out', code: id, date: '2026-10-20', items: [], voided: false }, owner ? { stockOwner: owner } : {});
const RX = (id, oids) => ({ _id: id, status: 'open', dir: 'out', kind: 'diff', date: '2026-10-20', orderIds: oids });
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('sb', 'sales', { orgUnit: '贸易分公司' }), U('sh', 'sales', { orgUnit: H }), U('kh', 'keeper', { orgUnit: H }), U('boss', 'boss', { orgUnit: '公司领导' })];
  S.ext_consignors = [];
  S.plans = [P('pH', H), P('pT', T), P('pS', ''), Object.assign(P('pSB', ''), { _openid: 'o-sb', salesOpenid: 'o-sb' }), Object.assign(P('pTB', T), { _openid: 'o-sb', salesOpenid: 'o-sb' })];
  S.orders = [Object.assign(O('oTB', T), { _openid: 'o-sb', salesOpenid: 'o-sb', saleSettleNo: 'SN1' }), O('oH', H), O('oT', T), O('oS', '')];
  S.recon_exceptions = [RX('rH', ['oH']), RX('rT', ['oT']), RX('rN', [])];
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
async function server(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const call = (who, ev) => { as(who); return api.main(Object.assign({ reqId: rid() }, ev)); };
  reset();
  let r = await call('o-sh', { action: 'qPlanDoc', id: 'pH' }); ok(r.ok, '1 H 业务经理读 H 寄存计划：放行');
  r = await call('o-sb', { action: 'qPlanDoc', id: 'pSB' }); ok(r.ok, '2 贸易分公司业务经理读自己的自营计划：放行');
  r = await call('o-sh', { action: 'qPlanDoc', id: 'pT' }); ok(!r.ok && !/天津/.test(JSON.stringify(r)), '3 H 业务经理读 T 货主计划：拒且不泄露（' + (r.msg || '') + '）');
  r = await call('o-sb', { action: 'qPlanDoc', id: 'pTB' }); ok(!r.ok && !/天津/.test(JSON.stringify(r)), '3b 贸易分公司业务经理读名单外货主 T 的自有计划：只被货主核拦下（' + (r.msg || '') + '）');
  r = await call('o-sb', { action: 'qOrderDoc', id: 'oTB' }); ok(!r.ok && !/天津/.test(JSON.stringify(r)), '5b 同上出库单（' + (r.msg || '') + '）');
  r = await call('o-sb', { action: 'qSettleDoc', no: 'SN1' }); ok(!r.ok && !/天津/.test(JSON.stringify(r)), '5c 结算单行货主在名单外：拒（' + (r.msg || '') + '）');
  r = await call('o-sh', { action: 'qOrderDoc', id: 'oH' }); ok(r.ok, '4 H 货主出库单：放行');
  r = await call('o-sh', { action: 'qOrderDoc', id: 'oT' }); ok(!r.ok && !/天津/.test(JSON.stringify(r)), '5 T 货主出库单：拒（' + (r.msg || '') + '）');
  r = await call('o-a', { action: 'qPlanDoc', id: 'pT' }); ok(r.ok, '6 运维读 T 计划：全看');
  r = await call('o-a', { action: 'qOrderDoc', id: 'oT' }); ok(r.ok, '7 运维读 T 出库单：全看');
  // 对账异常：本部库管、运维、公司领导
  S.users.push(U('kt', 'keeper', { orgUnit: H }));
  r = await call('o-kh', { action: 'qReconExceptions' });
  const idsOf = x => (x.ok ? (x.data || []).map(i => i._id).sort().join(',') : 'ERR');
  ok(idsOf(r) === 'rH', '8 本部库管只看涉及本单位寄存单的异常（' + idsOf(r) + '）');
  r = await call('o-a', { action: 'qReconExceptions' }); ok(idsOf(r) === 'rH,rN,rT', '9 运维全看（' + idsOf(r) + '）');
  r = await call('o-boss', { action: 'qReconExceptions' }); ok(idsOf(r) === 'rH,rN,rT', '10 公司领导全看（' + idsOf(r) + '）');
  return res;
}
const API = 'cloudfunctions/api/index.js';
(async () => {
  let bad = 0; const pr = x => { console.log((x.c ? '  ✓ ' : '  ✗ ') + x.m); if (!x.c) bad++; };
  (await server(load(API))).forEach(pr);
  const IM = {
    '撤详情货主核': ["if (!so || !me || me.role !== 'sales' || !isInternal(me)) return true;", 'return true;'],
    '撤异常收窄': ['if (csu) {\n    const ids = [];', 'if (false) {\n    const ids = [];']
  };
  for (const k of Object.keys(IM)) {
    let m; try { m = await server(load(API, { replace: [{ from: IM[k][0], to: IM[k][1] }] })); } catch (e) { pr({ c: false, m: '反证 ' + k + '：' + e.message }); continue; }
    pr({ c: m.some(x => !x.c), m: '反证 ' + k + ' → 必须有断言变红（红 ' + m.filter(x => !x.c).length + ' 条）' });
  }
  console.log(bad ? '\n❌ d4008 有 ' + bad + ' 处不对' : '\n✅ d4008 全部通过'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
