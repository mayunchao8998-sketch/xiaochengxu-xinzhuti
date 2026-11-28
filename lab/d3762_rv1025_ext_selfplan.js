// -*- coding: utf-8 -*-
// d3762 · 2026-10-25 隔离审查必修 1 · 外部货主账号不带 consign:true 不得下自营计划（云端桩）
// 钉住：① 外部货主账号（guest＋extConsignor）submitPlan 不带 consign:true，999 吨：ok:false、文案＝「无权限或不存在」、不含「可用」（不泄露自营库存）
//       ② 同账号 1 吨：不建计划，S.plans 不增
//       ③ consign:true 的外部正常寄存计划仍能提
//       ④ 普通客户（无 extConsignor）999 吨走原库存闸，行为不变（仍报库存不足）
// 反证：去掉新加那一行，演练必须变红；锚点找不到算失败
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const H = '物资贸易总部', X1 = '外部甲货栈', SPEC = 'Φ20×12000', NOPE = '无权限或不存在';
// 问1081-45：普通客户 gp 没写所属单位时现按本部账算（问1004-74）、本部账没货只回「当前无库存」；本条要核的是自营账库存闸的「库存不足」原话，故 gp 归贸易分公司
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0;
const rid = () => 'rq-d3762-' + String(++seq).padStart(8, '0');
const js = x => JSON.stringify(x) || '';

function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { name: '总领导', orgUnit: '公司领导' }),
    U('s1', 'guest', { name: '甲业务', company: '甲公司', companyKey: 'k1', extConsignor: 'ext1', extRole: 'sales' }),
    U('gp', 'guest', { name: '普通客户', company: '某客户', companyKey: 'kP', orgUnit: '贸易分公司' })];
  S.ext_consignors = [{ _id: 'ext1', name: X1, short: '甲', hostUnit: H, status: 'active', rates: [], rev: 1, logs: [] }];
  const inO = (id, w, owner, host) => ({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: w, pieces: 0 }], totalWeight: w, stockOwner: owner, orgUnit: host, stockHost: host });
  S.orders = [inO('in-self', 45, '', H), inO('in-x1', 30, X1, H)];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
let tn = 0;
const sub = (api, who, w, extra) => { as(who); return api.main(Object.assign({ reqId: rid(), action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self',
  truckNo: '晋A2' + String(1000 + (++tn)), rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] }, extra || {})); };

async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  reset();
  let r = await sub(api, 'o-s1', 999);
  ok(!r.ok && r.msg === NOPE && !/可用/.test(js(r)), '1 外部账号不带 consign 提 999 吨：拒、文案＝无权限或不存在、不含「可用」（' + js(r).slice(0, 160) + '）');
  let n0 = S.plans.length;
  r = await sub(api, 'o-s1', 1);
  ok(!r.ok && r.msg === NOPE && S.plans.length === n0 && n0 === 0, '2 外部账号不带 consign 提 1 吨：不建计划（plans＝' + S.plans.length + '，' + js(r).slice(0, 120) + '）');
  r = await sub(api, 'o-s1', 1, { consign: false });
  ok(!r.ok && r.msg === NOPE && S.plans.length === 0, '3 consign:false 同样拒');
  r = await sub(api, 'o-s1', 1, { consign: 'true' });
  ok(!r.ok && r.msg === NOPE && S.plans.length === 0, '4 consign 传字符串 "true" 同样拒（只认布尔 true）');
  r = await sub(api, 'o-s1', 5, { consign: true });
  const pid = r.ok && (r.data.id || r.data.planId);
  const pl = pid && S.plans.find(p => String(p._id) === String(pid));
  ok(r.ok && pl && pl.stockOwner === X1 && S.plans.length === 1, '5 带 consign:true 的外部正常寄存计划仍能提，货主＝外部甲货栈（' + (r.msg || '') + '）');
  r = await sub(api, 'o-gp', 999);
  ok(!r.ok && /库存不足/.test(r.msg || ''), '6 普通客户 999 吨仍走原库存闸（' + (r.msg || '') + '）');
  return res;
}

const IM = { ext_self_gate: ['if (me.extConsignor && !(e.consign === true)) return fail(NOPE_MSG);', ''] };
(async () => {
  console.log('\n【d3762】隔离审查必修 1：外部货主账号不得下自营计划');
  let bad = 0;
  const base = await run(load('cloudfunctions/api/index.js'));
  base.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  for (const k of Object.keys(IM)) {
    let m;
    try { m = await run(load('cloudfunctions/api/index.js', { replace: [{ from: IM[k][0], to: IM[k][1] }] })); } catch (e) { console.log('  ❌ 反证 ' + k + '：' + e.message); bad++; continue; }
    const red = m.filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红'));
    if (!red) bad++;
  }
  console.log(bad ? '\n❌ d3762 有 ' + bad + ' 处不对' : '\n✅ d3762 全部通过');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
