// d721b · 运维代录不指定业务经理：服务端 submitPlan 现已拦（问217-1）；其他岗位 salesManager 仍必填（d721 末尾调用本文件）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const E = '电商分公司';
const ROW = [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 10, pieces: 4, quotePrice: 3100 }];
const ev = x => Object.assign({ action: 'submitPlan', customerName: '演练客户', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW }, x);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' }
  ];
  S.orders = [{ _id: 'in-stock', code: 'RK-0', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: 'Φ14×9000', weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
}
(async () => {
  seed();
  let r = await call('o-a', ev({}));
  ok(!r.ok && /要选在职的业务经理/.test(r.msg || '') && !S.plans.length, '问217-1：运维不指定（无 salesUid、无姓名）：拦');
  r = await call('o-a', ev({ salesManager: '   ', customerName: '客户乙' }));
  ok(!r.ok && /要选在职的业务经理/.test(r.msg || '') && !S.plans.length, '问217-1：运维不指定（姓名全空白）：拦');
  r = await call('o-a', ev({ salesUid: 'sE', salesManager: '电商业务', customerName: '客户丙' }));
  ok(r.ok && S.plans.length === 1 && S.plans[0].salesOpenid === 'o-sE', '运维选了人：照常，计划归选中的业务经理');
  r = await call('o-sE', ev({}));
  ok(!r.ok && /业务经理/.test(r.msg || ''), '业务经理自己不填姓名：仍拦（' + r.msg + '）');
  console.log(bad ? 'FAIL ' + bad : 'PASS');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
