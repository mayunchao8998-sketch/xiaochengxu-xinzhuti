// -*- coding: utf-8 -*-
// d7423 · 问1192-06：qWeeklyReport、qPlanSuggest 按所选账收窄（同 bookRowOk 口径）
//   A qPlanSuggest：运维选集采／本部只出该账单据里的客户与司机；选自营只出无货主单据；不带 book 原样
//   B qWeeklyReport：点名别家账（本部领导点集采）一律拒；运维点集采读到的是 unit:集采分公司 那本账，不是自营
// 反证（D7423_MUT=1）：撤去 qPlanSuggest 的 bookRowOk、撤去周报入口的账本闸 → 必有断言变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const H = '物资贸易总部', J = '集采分公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
let seq = 0; const rid = () => 'rq-d7423-' + String(++seq).padStart(8, '0');
function mkPlan(owner, tag) {
  const b = { _id: 'p' + tag, _openid: 'o-sb', salesOpenid: 'o-sb', orgUnit: owner || '贸易分公司', status: 'pending', totalWeight: 10, schemeCode: 'PL' + tag, createTime: new Date(2026, 10, 1),
    customerName: '客户' + tag, truckNo: '晋A' + tag, driver: '司机' + tag, driverPhone: '13800138000', items: [{ spec: 'HRB400E-16', weight: 10 }] };
  if (owner) b.stockOwner = owner; return b;
}
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bh', 'boss', { orgUnit: H }), U('bj', 'boss', { orgUnit: J })];
  S.plans = [mkPlan('', 'SELF1'), mkPlan(J, 'JC1'), mkPlan(H, 'HQ1')];
  S.orders = []; S.ext_consignors = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const js = r => JSON.stringify(r);
async function main() {
  const api = load('cloudfunctions/api/index.js');
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const call = (who, ev) => { as(who); return api.main(Object.assign({ reqId: rid(), _fv: 2 }, ev)); };
  reset();
  let r = await call('o-a', { action: 'qPlanSuggest' });
  ok(r.ok && /SELF1/.test(js(r.data.customers)) && /JC1/.test(js(r.data.customers)) && /HQ1/.test(js(r.data.customers)), 'A0 不带 book：三本都在（原样）' + js(r.data && r.data.customers));
  r = await call('o-a', { action: 'qPlanSuggest', book: J });
  ok(r.ok && r.data.customers.length === 1 && /JC1/.test(js(r.data.customers)) && !/SELF1|HQ1/.test(js(r.data)), 'A1 运维选集采：只出集采账客户司机' + js(r.data && r.data.customers));
  r = await call('o-a', { action: 'qPlanSuggest', book: H });
  ok(r.ok && r.data.customers.length === 1 && /HQ1/.test(js(r.data.customers)) && !/SELF1|JC1/.test(js(r.data)), 'A2 运维选本部：只出本部账');
  r = await call('o-a', { action: 'qPlanSuggest', book: 'self' });
  ok(r.ok && r.data.customers.length === 1 && /SELF1/.test(js(r.data.customers)) && !/JC1|HQ1/.test(js(r.data)), 'A3 运维选自营：只出无货主单据' + js(r.data && r.data.customers));
  // B 周报
  r = await call('o-bh', { action: 'qWeeklyReport', book: J });
  ok(!r.ok, 'B1 本部领导点集采账周报：拒（' + (r.msg || '') + '）');
  r = await call('o-bj', { action: 'qWeeklyReport', book: H });
  ok(!r.ok, 'B2 集采领导点本部账周报：拒');
  const rep = await call('o-a', { action: 'qWeeklyReport', book: J });
  const rep0 = await call('o-a', { action: 'qWeeklyReport' });
  ok(rep.ok && rep.data && rep.data.ready === false && rep.data.code === 'WEEK_NOT_SEALED', 'B3 运维点集采账、该账没封存：回「没封存」，不回落读自营那份（code=' + (rep.data && rep.data.code) + '）');
  ok(rep0.ok && rep0.data && rep0.data.ready === true && rep0.data.scopeKey === 'role:boss', 'B4 不带 book 的老调用：照旧读自营（scopeKey=' + (rep0.data && rep0.data.scopeKey) + '）');
  const repH = await call('o-a', { action: 'qWeeklyReport', book: H });
  ok(repH.ok && repH.data && repH.data.ready === false && repH.data.code === 'WEEK_NOT_SEALED', 'B5 运维点本部账：同样不回落');
  const repS = await call('o-a', { action: 'qWeeklyReport', book: 'self' });
  ok(repS.ok && repS.data && repS.data.scopeKey === 'role:boss', 'B6 运维点自营：读自营');
  const bad = res.filter(x => !x.c);
  res.forEach(x => console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m));
  console.log(bad.length ? '❌ d7423 ' + bad.length + ' 项不过' : '✅ d7423 全过（' + res.length + ' 项）');
  process.exit(bad.length ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
