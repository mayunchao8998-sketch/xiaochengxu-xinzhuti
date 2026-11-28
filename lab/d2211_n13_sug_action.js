// d2211 N13-v4 qApproveSug 动作：只公司 / 分公司领导和运维能取；闻喜库、库管、物采、业务经理、客户一律拒；分公司领导只看本单位；
//   不带单价 / 号码 / openid；读失败照抛不出半张。反证：改源码撤某道闸，对应断言必须变红
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const NOPE = '无权限或不存在';
// 钉死时钟到周四中午（北京时间）：「本周」口径下，3 天前的计划在周一、周二跑时会落到上周，断言随星期几漂
const NOW = Date.UTC(2026, 9, 22, 4, 0, 0);
Date.now = () => NOW;
// 2026-11-21 问1169 分诊：电商分公司已按问1085／问1081-45-22 撤销（领导按没填单位算、什么单都不归），单位领导样本改用在用的集采分公司；断言原样不变（本单位 1 计划、1 资料修改、不见别家等出库）
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('top', 'boss', { orgUnit: '公司领导' }), U('br', 'boss', { orgUnit: '集采分公司' }), U('k', 'keeper'), U('p', 'purchase'), U('s', 'sales'), U('w', 'wenxi'), U('g', 'guest', { company: '甲公司' }), U('pend', 'boss', { status: 'pending' })];
  const now = new Date(NOW), old = new Date(NOW - 3 * 86400000);
  S.plans = [
    { _id: 'a1', status: 'approved', reviewTime: now, totalWeight: 10, customerName: '甲客户', orgUnit: '集采分公司', orderIds: ['o1'], trucks: [{}, {}], phone: '13800001111', price: 3999 },
    { _id: 'a2', status: 'approved', reviewTime: now, totalWeight: 20, customerName: '乙客户', orgUnit: '公司领导' },
    { _id: 'r1', status: 'rejected', reviewTime: now, totalWeight: 5, customerName: '乙客户', orgUnit: '公司领导' },
    { _id: 'w1', status: 'approved', reviewTime: old, totalWeight: 8.5, customerName: '丙客户', orgUnit: '公司领导', orderIds: ['o2'] }
  ];
  S.requests = [{ _id: 'q1', kind: 'order', status: 'approved', reviewTime: now, orgUnit: '公司领导' }, { _id: 'q2', kind: 'profile', status: 'approved', reviewTime: now, orgUnit: '集采分公司' }];
  S.orders = [{ _id: 'o1', wbConfirmed: true, orgUnit: '集采分公司' }, { _id: 'o2', orgUnit: '公司领导' }];
  ['counters', 'oplogs'].forEach(c => { S[c] = []; });
};
(async () => {
  const api = load('cloudfunctions/api/index.js');
  seed();
  as('o-top'); let r = await api.main({ action: 'qApproveSug' });
  ok(r.ok && r.data.approved === 5 && r.data.rejected === 1 && r.data.tons === 38.5 && r.data.types.plan === 3 && r.data.types.out === 1 && r.data.types.data === 1, '1 公司领导取到：已批 5（计划 3＋出库修改 1＋资料修改 1）、驳回 1、计划吨数 38.5（实得 ' + JSON.stringify(r.data) + '）');
  ok(r.data.wait && r.data.wait.customer === '丙客户' && r.data.wait.tons === 8.5 && r.data.wait.days === 3 && r.data.wait.cars === 1, '2 最久没出库的是丙客户 8.500 吨、已等 3 天、1 车（o2 未确认；a1 的 o1 已确认不算）');
  ok(!/13800001111|3999|o-top|openid/i.test(JSON.stringify(r)), '3 不带单价 / 号码 / openid');
  as('o-a'); r = await api.main({ action: 'qApproveSug' });
  ok(r.ok && r.data.approved === 5, '4 运维照取（实得 ' + JSON.stringify(r) + '）');
  as('o-br'); r = await api.main({ action: 'qApproveSug' });
  ok(r.ok && r.data.types.plan === 1 && r.data.types.data === 1 && r.data.types.out === 0 && r.data.wait === null, '5 分公司领导只看本单位：计划 1（a1）、资料修改 1、无别家的等出库（实得 ' + JSON.stringify(r.data && r.data.types) + '）');
  for (const [who, nm] of [['o-w', '闻喜库'], ['o-k', '库管'], ['o-p', '物采'], ['o-s', '业务经理'], ['o-g', '客户'], ['o-pend', '未启用的领导']]) {
    as(who); r = await api.main({ action: 'qApproveSug' });
    ok(!r.ok && !r.data, '6 ' + nm + ' 拒（' + r.msg + '）');
  }
  console.log('--- 反证 ---');
  const SRC = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const from = "if (!isActive(me) || !isBoss(me)) return fail(NOPE_MSG);\n  const SUG";
  ok('反证前提：闸在源里', SRC.indexOf(from) >= 0);
  const tmp = path.join(ROOT, 'cloudfunctions/api/index.js');
  fs.writeFileSync(tmp, SRC.replace(from, "if (!isActive(me)) return fail(NOPE_MSG);\n  const SUG"));
  try {
    const api2 = load('cloudfunctions/api/index.js', { fresh: true });
    seed(); as('o-k'); const x = await api2.main({ action: 'qApproveSug' });
    ok(x.ok === true, '反证：撤掉岗位闸 → 库管能取到，检查变红（实得 ' + (x.ok ? '放行' : x.msg) + '）');
  } finally { fs.writeFileSync(tmp, SRC); }
  console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
  process.exit(bad ? 1 : 0);
})();
