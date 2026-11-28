// -*- coding: utf-8 -*-
// d4004 · 问348 寄存货出库跳提计划按寄存单位收窄（服务端硬拦）
// 钉住：带 owner 只回该寄存单位的计划；换别家单位名拒；本人自营销售计划不混入；不带 owner 照旧；前端两份提计划页带 owner
// 反证：撤掉服务端名单校验／撤掉 stockOwner 过滤，对应断言必须变红
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const H = '物资贸易总部', T = '天津分公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0; const rid = () => 'rq-d4004-' + String(++seq).padStart(8, '0');
const P = (id, oid, owner, x) => Object.assign({ _id: id, _openid: oid, schemeCode: id, status: 'pending', totalWeight: 1, createTime: new Date(2026, 9, 20 + (++seq % 9)), items: [] }, owner ? { stockOwner: owner } : {}, x || {});
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('sh', 'sales', { orgUnit: H }), U('st', 'sales', { orgUnit: T }), U('g', 'guest', { company: '某客户', companyKey: 'kP' })];
  S.ext_consignors = [];
  S.plans = [P('pH', 'o-a', H), P('pT', 'o-a', T), P('pSelf', 'o-a', ''), P('pH2', 'o-sh', H), P('pSelfSh', 'o-sh', '')];
  S.orders = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const ids = r => (r.ok ? (r.data || []).map(x => x._id).sort().join(',') : 'ERR');
async function server(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const call = (who, ev) => { as(who); return api.main(Object.assign({ reqId: rid() }, ev)); };
  reset();
  let r = await call('o-a', { action: 'myPlans' });
  ok(ids(r) === 'pH,pSelf,pT', '1 不带 owner：运维照旧看到自己的全部（' + ids(r) + '）');
  r = await call('o-a', { action: 'myPlans', owner: H });
  ok(ids(r) === 'pH', '2 运维带 owner=H：只回 H 的寄存计划，没有 T 的、没有本人自营计划（' + ids(r) + '）');
  r = await call('o-sh', { action: 'myPlans', owner: H });
  ok(ids(r) === 'pH2', '3 H 业务经理带 owner=H：只回自己的 H 寄存计划，自营销售计划不混入（' + ids(r) + '）');
  r = await call('o-sh', { action: 'myPlans', owner: T });
  ok(!r.ok && !/pT|天津/.test(JSON.stringify(r)), '4 H 业务经理换成 T：拒且不泄露（' + JSON.stringify(r).slice(0, 100) + '）');
  r = await call('o-g', { action: 'myPlans', owner: H });
  ok(!r.ok, '5 客户带 owner 拒');
  return res;
}
const API = 'cloudfunctions/api/index.js';
(async () => {
  let bad = 0; const pr = x => { console.log((x.c ? '  ✓ ' : '  ✗ ') + x.m); if (!x.c) bad++; };
  (await server(load(API))).forEach(pr);
  const IM = {
    '撤 stockOwner 过滤': ['_.and([base, { stockOwner: wantOwner }]) : base', 'base : base'],
    '撤名单校验': ["if (names.indexOf(wantOwner) < 0) return fail(NOPE_MSG);", ""]
  };
  for (const k of Object.keys(IM)) {
    let m; try { m = await server(load(API, { replace: [{ from: IM[k][0], to: IM[k][1] }] })); } catch (e) { pr({ c: false, m: '反证 ' + k + '：' + e.message }); continue; }
    pr({ c: m.some(x => !x.c), m: '反证 ' + k + ' → 必须有断言变红（红 ' + m.filter(x => !x.c).length + ' 条）' });
  }
  ['miniprogram/pages/plan/index.js', 'miniprogram/pages/add-tool/logic-plan.js'].forEach(f =>
    pr({ c: /call\('myPlans', this\._plansArg\(\)\)/.test(rd(f)) && /_plansArg\(\) \{[^}]*return \{ owner: this\.ownUnit\(\), scoped: true \};\s*return this\._wantOwner \? \{ owner: this\._wantOwner \} : undefined;/.test(rd(f)), m: '6 ' + f + ' 带 owner 读计划（2026-11-22 问1293-02：随问1174 改走 _plansArg，货源名单回来按所选单位、没回来仍沿用入口 _wantOwner；两条都要在）' }));
  console.log(bad ? '\n❌ d4004 有 ' + bad + ' 处不对' : '\n✅ d4004 全部通过'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
