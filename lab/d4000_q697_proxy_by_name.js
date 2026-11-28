// -*- coding: utf-8 -*-
// d4000 · 问697 热修：运维在业务经理视图提交、不带 salesUid 时，服务端按 salesManager 名字找唯一在职业务经理；同名、停用、非业务经理、空名一律拦。
// 变异：删掉按名字找的新分支 → 第一条变红。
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
      { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
      { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
      { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户公司', companyKey: '演练客户公司' }
    ];
    S.orders = [{ _id: 'in-stock', code: 'RK-0', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: 'Φ14×9000', weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }];
    S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  };
  const out = [];
  const t = (c, m) => out.push([!!c, m]);
  const planEv = x => Object.assign({ action: 'submitPlan', salesManager: '电商业务', customerName: '演练客户', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW }, x);
  const U = (id, name, role, status) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: status, phoneVerified: true, orgUnit: '电商分公司' });
  (async () => {
    seed();
    let r = await call('o-a', planEv({}));
    t(r.ok && S.plans.length === 1 && S.plans[0].salesOpenid === 'o-sE' && S.plans[0].salesManager === '电商业务', '不带 uid、名字唯一在职：放行，单子 salesOpenid 是这个人（' + (r.msg || '') + '）');
    seed(); S.users.push(U('sE2', '电商业务', 'sales', 'active'));
    r = await call('o-a', planEv({}));
    t(!r.ok && !S.plans.length && /在职的业务经理/.test(r.msg || ''), '同名两人：拦，报原句（' + (r.msg || '') + '）');
    seed(); S.users[0].status = 'retired';
    r = await call('o-a', planEv({}));
    t(!r.ok && !S.plans.length, '名字是停用的人：拦');
    seed(); S.users[0].role = 'keeper';
    r = await call('o-a', planEv({}));
    t(!r.ok && !S.plans.length, '名字是非 sales 角色：拦');
    seed();
    r = await call('o-a', planEv({ salesManager: '   ' }));
    t(!r.ok && !S.plans.length && /在职的业务经理/.test(r.msg || ''), '名字为空白：拦，原报错不变（' + (r.msg || '') + '）');
    r = await call('o-a', planEv({ salesManager: undefined }));
    t(!r.ok && !S.plans.length, '没带名字：拦');
    seed(); S.users.push(U('sX', '另一个人', 'sales', 'active'));
    r = await call('o-a', planEv({ salesUid: 'sX' }));
    t(r.ok && S.plans[0].salesOpenid === 'o-sX' && S.plans[0].salesManager === '另一个人', '带 uid：按 uid 归人，不看 salesManager 名字（与改前一致）');
    seed();
    r = await call('o-a', planEv({ salesUid: 'nobody' }));
    t(!r.ok && !S.plans.length, '带不存在的 uid：仍拦，不回落到名字');
    seed();
    r = await call('o-a', planEv({ salesUid: { x: 1 } }));
    t(!r.ok && /代录要选业务经理/.test(r.msg || ''), '带对象 uid：类型校验照旧');
    console.log(JSON.stringify(out));
  })().catch(e => { console.log(JSON.stringify([[false, '子进程异常 ' + (e && e.message)]])); });
  return;
}
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function run(mutate) {
  const env = Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1', D4000_MUT: mutate ? '1' : '' });
  const r = cp.spawnSync(process.execPath, ['-r', path.join(__dirname, 'd4000_hook.js'), __filename, '--child'], { env: env, encoding: 'utf8', timeout: 120000 });
  const line = (r.stdout || '').split('\n').filter(l => l.charAt(0) === '[').pop();
  try { return JSON.parse(line); } catch (e) { return [[false, '子进程没出结果：' + String(r.stderr || '').slice(0, 200)]]; }
}
console.log('\n【d4000】问697 运维不带 uid 按名字找唯一在职业务经理');
const base = run(false);
base.forEach(x => ok(x[0], x[1]));
ok(base.length === 9, '用例数 9（' + base.length + '）');
const mut = run(true);
ok(mut.length > 0 && mut[0][0] === false, '变异：删掉新分支 → 第一条变红');
console.log(bad ? '\n❌ d4000 有 ' + bad + ' 处不对' : '\n✅ d4000 全部通过');
process.exit(bad ? 1 : 0);
