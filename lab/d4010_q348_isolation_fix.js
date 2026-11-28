// -*- coding: utf-8 -*-
// d4010 · 问348 返修：隔离审查查出的 5 处越权＋3 处存疑
//   1 qVehicle／qTruckHint 按车牌不泄露别家货主的趟  2 qFlow 内部业务经理入库流水按货源名单  3 resolveReconException 只处理本单位异常、拒与不存在同一句
//   4 export 逐单导出集采／本部只认本单位货主  5 集采／本部看不到自营客户存货（列表、详情、车辆趟）
//   A qSearch 逐行核货主  B qPlanDoc 休假代办分支核货主（串钉）  C myPlans 不带 owner 也按名单收窄
// 反证：逐处撤修→必须有断言变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const H = '物资贸易总部', J = '集采分公司', T = '天津分公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const tok = { [H]: 'ZZH', [J]: 'ZZJ', [T]: 'ZZT', '': 'ZZS' };
const unitOf = { [H]: H, [J]: J, [T]: T, '': '贸易分公司' };
let seq = 0; const rid = () => 'rq-d4010-' + String(++seq).padStart(8, '0');
function mk(owner, creator, tag) {
  const t = tok[owner] + (tag || '');
  const b = { _openid: creator, salesOpenid: creator, orgUnit: unitOf[owner], items: [{ spec: 'HRB400E-16', weight: 10, unitPrice: 3333, price: 3333 }], truck: 'TK' + t, customer: 'CU' + t, customerName: 'CU' + t, supplier: 'SU' + t, driverName: 'DR' + t, voided: false, date: '2026-10-20', createTime: new Date(2026, 9, 20) };
  if (owner) b.stockOwner = owner; return b;
}
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('sh', 'sales', { orgUnit: H }), U('kh', 'keeper', { orgUnit: H }), U('ph', 'purchase', { orgUnit: H }),
    U('sj', 'sales', { orgUnit: J }), U('kj', 'keeper', { orgUnit: J }), U('sb', 'sales', { orgUnit: '贸易分公司' }), U('kk', 'keeper', { orgUnit: '贸易分公司' })];
  S.ext_consignors = [];
  const plans = [], orders = [], rx = [], own = { [H]: 'o-sh', [J]: 'o-sj', [T]: 'o-st', '': 'o-sb' };
  [H, J, T, ''].forEach(ow => {
    plans.push(Object.assign(mk(ow, own[ow]), { _id: 'p' + tok[ow], schemeCode: 'PL' + tok[ow], status: 'pending', totalWeight: 10 }));
    orders.push(Object.assign(mk(ow, own[ow]), { _id: 'o' + tok[ow], mode: 'out', code: 'CK' + tok[ow], saleSettleNo: 'SN' + tok[ow], planId: 'p' + tok[ow] }));
    orders.push(Object.assign(mk(ow, 'o-pb'), { _id: 'i' + tok[ow], mode: 'in', code: 'RK' + tok[ow], salesOpenid: undefined }));
    rx.push({ _id: 'r' + tok[ow], status: 'open', dir: 'out', kind: 'diff', date: '2026-10-20', orderIds: ['o' + tok[ow]], truck: 'TK' + tok[ow] });
  });
  // 贸易分公司业务经理自己名下、货主在名单外（J）的计划和出库单
  plans.push(Object.assign(mk(J, 'o-sb', 'SBX'), { _id: 'pSBX', schemeCode: 'PLSBX', status: 'pending', totalWeight: 10, createTime: new Date(2026, 9, 21) }));
  orders.push(Object.assign(mk(J, 'o-sb', 'SBX'), { _id: 'oSBX', mode: 'out', code: 'CKSBX', saleSettleNo: 'SNSBX', planId: 'pSBX' }));
  S.plans = plans; S.orders = orders; S.recon_exceptions = rx;
  S.customer_stock_jobs = [Object.assign(mk('', 'o-g'), { _id: 'jSELF', customerOpenid: 'o-zz', company: '某自营客户CUSELF', truck: '晋A99999', driver: 'DRSELF', driverPhone: '13800138000', status: 'done', direction: 'in', rows: [{ spec: 'HRB400E-16', weight: 5, pieces: 5 }] })];
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const js = r => JSON.stringify(r);
async function server(api, ex) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const call = (who, ev) => { as(who); return api.main(Object.assign({ reqId: rid(), _fv: 2 }, ev)); };
  reset();
  // 1 车辆
  let r = await call('o-kj', { action: 'qVehicle', truck: 'TKZZT' }); ok(r.ok && !/ZZT/.test(js(r.data.trips)) && r.data.n === 0, '1a 集采库管按天津货主车牌查车辆：一趟都看不到');
  r = await call('o-kj', { action: 'qVehicle', truck: 'TKZZH' }); ok(r.ok && r.data.n === 0, '1b 集采库管按本部货主车牌：也看不到');
  r = await call('o-kj', { action: 'qVehicle', truck: 'TKZZJ' }); ok(r.ok && r.data.n >= 1, '1c 集采库管按本单位货主车牌：照常（' + (r.data && r.data.n) + '）');
  r = await call('o-ph', { action: 'qVehicle', truck: 'TKZZT' }); ok(r.ok && !/ZZT/.test(js(r.data.trips)) && r.data.n === 0, '1d 本部物采按天津货主车牌：看不到');
  r = await call('o-kj', { action: 'qTruckHint', truck: 'TKZZT' }); ok(r.ok && r.data === null, '1e qTruckHint 同：无记录（' + js(r).slice(0, 60) + '）');
  r = await call('o-sb', { action: 'qVehicle', truck: 'TKZZJSBX' }); ok(r.ok && !/ZZJ/.test(js(r.data.trips)) && r.data.n === 0, '1f 贸易分公司业务经理自己名下、货主在名单外的车：看不到');
  // 2 qFlow
  r = await call('o-sb', { action: 'qFlow', ids: ['iZZH'] }); ok(r.ok && (r.data || []).length === 0, '2a 贸易分公司业务经理按 ids 取总部入库单：空（' + (r.data || []).length + '）');
  r = await call('o-sb', { action: 'qFlow', start: '2026-01-01', end: '2026-12-31' }); ok(r.ok && !/ZZH|ZZT|ZZJ/.test(js(r)), '2b 流水列表不含名单外货主的单');
  // 3 对账异常写口
  r = await call('o-kj', { action: 'resolveReconException', id: 'rZZT', note: '试一下处理' }); const r2 = await call('o-kj', { action: 'resolveReconException', id: 'rNOPE', note: '试一下处理' });
  ok(!r.ok && !r2.ok && r.msg === r2.msg, '3a 集采库管处理天津异常：拒，与不存在同一句（' + r.msg + '）');
  r = await call('o-kj', { action: 'resolveReconException', id: 'rZZJ', note: '试一下处理' }); ok(r.ok, '3b 集采库管处理本单位异常：放行');
  r = await call('o-a', { action: 'resolveReconException', id: 'rZZT', note: '运维处理' }); ok(r.ok, '3c 运维处理任一异常：放行');
  // 4 导出
  const exc = async (who, type, id) => { as(who); try { return await ex.main({ type, orderId: id, _fv: 2, dryRun: true }); } catch (e) { return { thrown: e.message }; } };
  r = await exc('o-kj', 'outbill', 'oZZT'); const r0 = await exc('o-kj', 'outbill', 'oNOPE');
  ok(r.msg === '无权限或不存在' && r0.msg === r.msg, '4a 集采库管导天津货主出库单：拒，与不存在同一句');
  r = await exc('o-kj', 'tracks', 'oZZT'); ok(r.msg === '无权限或不存在', '4b tracks 同');
  r = await exc('o-ph', 'inbill', 'iZZT'); ok(r.msg === '无权限或不存在', '4c 本部物采导天津入库单：拒');
  r = await exc('o-kj', 'outbill', 'oZZJ'); ok(r.msg !== '无权限或不存在', '4d 集采库管导本单位出库单：不被货主闸拦（' + js(r).slice(0, 60) + '）');
  // 5 自营客户存货
  r = await call('o-kj', { action: 'custStockList' }); ok(r.ok && !/CUSELF|DRSELF|13800138000|jSELF/.test(js(r)), '5a 集采库管看客户存货列表：不含自营客户');
  r = await call('o-kj', { action: 'qCustStockDoc', id: 'jSELF' }); ok(!r.ok, '5b 集采库管读自营客户存货详情：拒');
  r = await call('o-kj', { action: 'qVehicle', truck: '晋A99999' }); ok(r.ok && !/CUSELF|DRSELF|13800138000/.test(js(r)), '5c 车辆趟不带自营客户存货');
  r = await call('o-kk', { action: 'custStockList' }); ok(r.ok && /jSELF|CUSELF/.test(js(r)), '5d 贸易分公司库管照常看自营客户存货');
  // A qSearch
  r = await call('o-sb', { action: 'qSearch', kind: 'no', q: 'CKSBX' }); ok(r.ok && !/SBX/.test(js(r.data)), 'A1 搜自己名下、货主在名单外的单号：搜不到');
  r = await call('o-sb', { action: 'qSearch', kind: 'no', q: 'PLSBX' }); ok(r.ok && !/SBX/.test(js(r.data)), 'A2 搜同类计划号：搜不到');
  // C myPlans
  r = await call('o-sb', { action: 'myPlans' }); ok(r.ok && !/PLSBX|pSBX/.test(js(r)), 'C 不带 owner 的我的计划：不列名单外货主的自有计划');
  r = await call('o-sb', { action: 'myPlans' }); ok(r.ok && /pZZS/.test(js(r)), 'C2 自营计划照常列');
  return res;
}
const API = 'cloudfunctions/api/index.js', EXP = 'cloudfunctions/export/index.js';
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
(async () => {
  let bad = 0; const pr = x => { console.log((x.c ? '  ✓ ' : '  ✗ ') + x.m); if (!x.c) bad++; };
  (await server(load(API), load(EXP))).forEach(pr);
  // B 串钉：休假代办分支也过货主核
  const q = src(API); const i = q.indexOf('async function actQPlanDoc');
  pr({ c: /if \(!\(await ownerDocOk\(me, p\)\)\) return fail\(NOPE\);/.test(q.slice(i, i + 2400)) && !/if \(ok && !\(await ownerDocOk/.test(q.slice(i, i + 2400)), m: 'B qPlanDoc 货主核不再限于 ok 分支（休假代办同过）' });
  const IM = {
    '1 撤车辆货主核': [[API, "if (!ownedByCsu(me, o) || !bookRowOk(me, o)) return;", "if (!bookRowOk(me, o)) return;"]],
    '1 撤业务经理名单核': [[API, "if (ownN && o.stockOwner && ownN.indexOf(String(o.stockOwner)) < 0) return;", '']],
    '2 撤 qFlow 货主核': [[API, "keep = function (o) { return k1(o) && (!o.stockOwner || ownN.indexOf(String(o.stockOwner)) >= 0); };", 'keep = k1;'], [API, "base = _.and([base, _.or([{ stockOwner: _.in(ownN) }, { stockOwner: '' }, { stockOwner: _.exists(false) }])]);", '']],
    '3 撤异常货主核': [[API, 'if (!mine) return fail(NOPE_MSG);', '']],
    '4 撤导出货主闸（问1226 账本闸同撤，两道叠着守同一件事）': [[EXP, "String(rCs.data.stockOwner || '') !== String(_u.data[0].orgUnit)", 'false'], [EXP, "if (oBk && (bookAllowOf(_role, _u.data[0], CSU).indexOf(oBk) < 0 ||", "if (false && (bookAllowOf(_role, _u.data[0], CSU).indexOf(oBk) < 0 ||"]],
    '5 撤 canReadCs 闸': [[API, "if (me.role !== 'guest' && String(j.stockOwner || '') !== bookOfMe(me)) return false;", '']],
    '5 撤列表闸': [[API, "return !csHiddenInternal(j) && String(j.stockOwner || '') === bookOfMe(me); }) };", "return !csHiddenInternal(j); }) };"]],
    '5 撤车辆趟闸': [[API, " && !consignUnitOf(me)) || role === 'guest') {", ") || role === 'guest') {"]],
    'A 撤搜索计划核': [[API, "|| !(await ownerDocOk(me, p)) || !searchHit", '|| !searchHit']],
    'A 撤搜索出库核': [[API, "|| !(await ownerDocOk(me, o))) continue;   // 问1192-02：按所选账；2026-10-31 问348 返修 A；", ') continue;   // ']],
    'C 撤 myPlans 收窄': [[API, "&& (!ownN || !p.stockOwner || ownN.indexOf(String(p.stockOwner)) >= 0) && (!selfOnly", "&& (!selfOnly"]]
  };
  for (const k of Object.keys(IM)) {
    const rep = IM[k];
    rep.forEach(x => { if (src(x[0]).indexOf(x[1]) < 0) { pr({ c: false, m: '反证 ' + k + '：锚点找不到' }); } });
    let m; try {
      m = await server(load(API, { replace: rep.filter(x => x[0] === API).map(x => ({ from: x[1], to: x[2] })) }), load(EXP, { replace: rep.filter(x => x[0] === EXP).map(x => ({ from: x[1], to: x[2] })) }));
    } catch (e) { pr({ c: false, m: '反证 ' + k + '：' + e.message }); continue; }
    pr({ c: m.some(x => !x.c), m: '反证 ' + k + ' → 必须有断言变红（红 ' + m.filter(x => !x.c).length + ' 条）' });
  }
  console.log(bad ? '\n❌ d4010 有 ' + bad + ' 处不对' : '\n✅ d4010 全部通过'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
