// -*- coding: utf-8 -*-
// d3992 · 问217-1／问221：运维代录必绑在册业务经理——计划、客户计划确认、出库、直发，不选人服务端直接拦，不落空 salesOpenid 的无主单。
// 前端三处提交页同拦。变异：服务端拿掉 proxyNoPick → 本演练变红。
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
if (process.argv[2] === '--child') {
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  const ROW = [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 10, pieces: 4, quotePrice: 3100 }];
  const call = async (who, ev) => { as(who); return api.main(ev); };
  const seed = () => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.__sent = [];
    S.users = [
      { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
      { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
      { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', company: '演练客户公司', companyKey: '演练客户公司' }
    ];
    S.orders = [{ _id: 'in-stock', code: 'RK-0', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: 'Φ14×9000', weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }];
    S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  };
  const out = [];
  const t = (c, m) => out.push([!!c, m]);
  const planEv = x => Object.assign({ action: 'submitPlan', salesManager: '随手写的名字', customerName: '演练客户', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW }, x);
  const ordEv = (mode, truck, x) => ({ action: 'addOrder', order: Object.assign({ mode: mode, truck: truck, date: '2026-09-20', party: '演练客户', items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] }, x || {}) });
  (async () => {
    seed();
    let r = await call('o-a', planEv({}));
    t(!r.ok && !S.plans.length, '提计划：运维不选人被拦，没落单（' + (r.msg || '') + '）');
    r = await call('o-a', planEv({ salesUid: '   ' }));
    t(!r.ok && !S.plans.length, '提计划：salesUid 全空白也拦');
    r = await call('o-a', planEv({ salesUid: 'sE' }));
    t(r.ok && S.plans.length === 1 && S.plans[0].salesOpenid === 'o-sE' && S.plans[0].salesManager === '电商业务', '提计划：选了在册业务经理 → 归他（openid、名字都落）');
    seed();
    r = await call('o-g', { action: 'submitPlan', salesManager: '电商业务', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW });
    const gp = S.plans.find(p => p._id === (r.data && r.data.id));
    r = await call('o-a', { action: 'confirmPlan', planId: gp._id, projectName: '项目', address: '演练地点', salesManager: '随手写的名字', rows: ROW });
    t(!r.ok && S.plans.find(p => p._id === gp._id).status === 'customer_submitted', '代确认客户计划：不选人被拦，计划仍在认领池');
    r = await call('o-a', { action: 'confirmPlan', planId: gp._id, projectName: '项目', address: '演练地点', salesManager: '电商业务', salesUid: 'sE', rows: ROW });
    t(r.ok && S.plans.find(p => p._id === gp._id).salesOpenid === 'o-sE', '代确认客户计划：选了人 → 归他');
    seed();
    const n0 = S.orders.length;
    r = await call('o-a', ordEv('out', '测A00001'));
    t(!r.ok && S.orders.length === n0, '代录出库：不选人被拦');
    r = await call('o-a', ordEv('direct', '测A00002'));
    t(!r.ok && S.orders.length === n0, '代录直发：不选人被拦');
    r = await call('o-a', ordEv('out', '测A00003', { salesUid: 'sE' }));
    const o = S.orders.find(x => x._id === (r.data && (r.data.id || r.data._id)));
    t(r.ok && o && o.salesOpenid === 'o-sE', '代录出库：选了人 → 归他');
    r = await call('o-a', ordEv('in', '测A00004', { stockOwner: '' }));
    t(r.ok, '入库不涉业务经理：运维照常录');
    r = await call('o-sE', planEv({}));
    t(r.ok && S.plans.find(p => p._id === r.data.id).salesOpenid === 'o-sE', '业务经理自己提计划：照旧归本人');
    // 批准闸：无归属计划不让批，驳回照旧；补上归属后可批
    seed();
    r = await call('o-sE', planEv({}));
    const pid = r.data.id;
    S.plans.find(p => p._id === pid).salesOpenid = '';
    r = await call('o-a', { action: 'reviewPlan', id: pid, pass: true });
    t(!r.ok && /没有归属业务经理/.test(r.msg || '') && S.plans.find(p => p._id === pid).status === 'pending', '批准：无归属计划被拦，仍待批（' + (r.msg || '') + '）');
    S.plans.find(p => p._id === pid).salesOpenid = 'o-sE';
    r = await call('o-a', { action: 'reviewPlan', id: pid, pass: true });
    t(!/没有归属业务经理/.test(r.msg || ''), '批准：补上归属后不再被这道闸拦');
    console.log(JSON.stringify(out));
  })().catch(e => { console.log(JSON.stringify([[false, '子进程异常 ' + (e && e.message)]])); });
  return;
}
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function run(mutate) {
  const env = Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1', D3992_MUT: mutate ? '1' : '' });
  const r = cp.spawnSync(process.execPath, ['-r', path.join(__dirname, 'd3992_hook.js'), __filename, '--child'], { env: env, encoding: 'utf8', timeout: 120000 });
  const line = (r.stdout || '').split('\n').filter(l => l.charAt(0) === '[').pop();
  try { return JSON.parse(line); } catch (e) { return [[false, '子进程没出结果：' + String(r.stderr || '').slice(0, 200)]]; }
}
console.log('\n【d3992】问217-1／221 运维代录必绑业务经理');
const base = run(false);
base.forEach(x => ok(x[0], x[1]));
const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
const calls = (src.match(/await proxySalesOwner\(me, e\)/g) || []).length;
const guards = (src.match(/if \(proxyNoPick\(px\)\) return fail/g) || []).length;
ok(calls >= 3 && guards >= 3, '静态：代录读口 proxySalesOwner 的三处（计划、确认、出库／直发）后面都跟 proxyNoPick 拦截（' + calls + '／' + guards + '）');
const rd = f => fs.readFileSync(path.join(ROOT, 'miniprogram/pages', f), 'utf8');
ok(/d\.isAdmin && d\.mode !== 'in' && !d\.salesUid\) \{ HAPTIC\.heavy\(\); wx\.showToast\(\{ title: '请选择业务经理'/.test(rd('add/index.js')), '前端：出入库页运维出库／直发不选人，提交前拦');
ok(/d\.isAdmin && d\.mode !== 'in' && !d\.salesUid\) \{ HAPTIC\.heavy\(\); wx\.showToast\(\{ title: '请选择业务经理'/.test(rd('add-tool/logic.js')), '前端：add-tool 出入库同拦');
ok(/this\.data\.isAdmin && !this\.data\.salesUid\) \{ this\.setData\(\{ perr: '请选择业务经理'/.test(rd('plan/index.js')), '前端：提计划页运维不选人，提交前拦');
ok(/this\.data\.isAdmin && !this\.data\.salesUid\) \{ this\.setData\(\{ perr: '请选择业务经理'/.test(rd('add-tool/logic-plan.js')), '前端：add-tool 提计划同拦');
const mut = run(true);
const reds = mut.filter(x => !x[0]).length;
ok(reds >= 4, '变异：服务端拿掉 proxyNoPick → 本演练服务端部分变红（红 ' + reds + ' 处，要求 ≥4）');
console.log(bad ? '\n❌ d3992 有 ' + bad + ' 处不对' : '\n✅ d3992 全部通过');
process.exit(bad ? 1 : 0);
