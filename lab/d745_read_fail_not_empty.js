// d745 · O4 读失败不假空（任务书乙节 O4：查询失败不假空；loading / ready / empty / error 分别验）——服务端读接口这一层
// qTodo 主函数不在这里（交 Codex V1-4）。这里核现有版本里「读库失败被吞成空」的其他读接口：
//   qSealable（领导/运维「关掉待办」列表）、qMyIntents（换设备顶条）、myProfileReq（补资料提示/弹窗）、
//   qMillStock（建龙厂库存，doc 取不到≠读失败）、qReconExceptions（库房对账异常列表）。
// 每个接口三态：ready（有数据）、empty（真没有→ok 且空）、error（读库失败→不 ok，不能回空/0）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const E = '电商分公司';

function seed(withData) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__sent = [];
  S.users = [
    { _id: 'bT', _openid: 'o-bTop', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导', company: '演练公司' },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    // 资料缺单位的业务经理：myProfileReq 会继续去读「最近被驳回」那条
    { _id: 'sX', _openid: 'o-sX', name: '缺单位业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '' }
  ];
  S.orders = []; S.requests = []; S.bizIntents = []; S.millstock = []; S.recon_exceptions = []; S.oplogs = []; S.counters = [];
  if (withData) {
    S.orders.push({ _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: '2026-09-01', party: '演练厂', totalWeight: 30, orgUnit: E });
    S.bizIntents.push({ _id: 'it1', openid: 'o-p', kind: 'fund', state: 'done', activeReqId: 'rq1', atMs: Date.now() - 1000, date: '2026-10-04', amount: 5000 });
    S.requests.push({ _id: 'pr1', kind: 'profile', type: 'org', _openid: 'o-sX', status: 'pending', diffs: [], createTime: new Date() });
    S.millstock.push({ _id: 'LATEST', asOf: '2026-10-04', rows: [{ name: 'Φ14×9米', a: 1 }], byName: '物采' });
    S.recon_exceptions.push({ _id: 'rx1', status: 'open', dir: 'out', kind: 'diff', date: '2026-10-01', ledgerW: 10, systemW: 9 });
  }
}

// [名称, 谁, 事件, 读失败打哪个集合, ready 判定, empty 判定]
const CASES = [
  ['qSealable', 'o-bTop', { action: 'qSealable', kind: 'all' }, 'orders',
    d => d && d.rows && d.rows.length === 1, d => d && d.rows && d.rows.length === 0],
  ['qMyIntents', 'o-p', { action: 'qMyIntents', kind: 'fund' }, 'bizIntents',
    d => d && d.list && d.list.length === 1, d => d && d.list && d.list.length === 0],
  ['myProfileReq', 'o-sX', { action: 'myProfileReq' }, 'requests',
    d => d && d.req && d.req._id === 'pr1', d => d && d.req === null && d.rejected === null],
  ['qMillStock', 'o-p', { action: 'qMillStock' }, 'millstock',
    d => d && d.rows && d.rows.length === 1, d => d && d.rows && d.rows.length === 0 && d.asOf === ''],
  ['qReconExceptions', 'o-k', { action: 'qReconExceptions' }, 'recon_exceptions',
    d => Array.isArray(d) && d.length === 1, d => Array.isArray(d) && d.length === 0]
];

(async function () {
  console.log('\n【d745】O4 读失败不假空（服务端读接口）');
  for (const [nm, who, ev, coll, isReady, isEmpty] of CASES) {
    console.log('\n· ' + nm);
    seed(true);
    let r = await call(who, ev);
    ok(r.ok && isReady(r.data), 'ready：有数据照回' + (r.ok ? '' : '：' + r.msg));
    seed(false);
    r = await call(who, ev);
    ok(r.ok && isEmpty(r.data), 'empty：真没有→ok 且空' + (r.ok ? '' : '：' + r.msg));
    seed(true);
    S.__throwOn = { [coll]: 'database request timeout (d745)' };
    r = await call(who, ev);
    S.__throwOn = null;
    ok(!r.ok, 'error：读 ' + coll + ' 失败→不 ok，不回空' + (r.ok ? '（却回了 ' + JSON.stringify(r.data).slice(0, 80) + '）' : '：' + r.msg));
    ok(!r.ok && !/timeout|database|stub/i.test(String(r.msg || '')), 'error 话术不带库里原始报错');
  }

  console.log('\n· myProfileReq 第一读（待审那条）单独失败：不能当「没有待审」再催一遍');
  seed(true);
  S.__throwNth = { col: 'requests', skip: 0 };
  let r0 = await call('o-sX', { action: 'myProfileReq' });
  S.__throwNth = null;
  ok(!r0.ok, '待审那条读失败→不 ok' + (r0.ok ? '（却回了 req=' + JSON.stringify(r0.data && r0.data.req) + '）' : ''));

  console.log('\n· myProfileReq 第二读（最近被驳回那条）失败也不能当「没有驳回」');
  seed(false);
  S.__throwNth = { col: 'requests', skip: 1 };   // 第一读（待审）照常，第二读（驳回）失败
  let r = await call('o-sX', { action: 'myProfileReq' });
  S.__throwNth = null;
  ok(!r.ok, '驳回那条读失败→不 ok' + (r.ok ? '（却回了 rejected=' + JSON.stringify(r.data && r.data.rejected) + '）' : ''));

  console.log('\n【d745】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
