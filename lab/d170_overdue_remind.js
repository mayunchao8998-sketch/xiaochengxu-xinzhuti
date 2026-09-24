// d170 · 待办 4.2 超时提醒（2026-09-23，D10：24 小时按工作日算，再超到共 48 小时升级领导 / 运维）
// 定时器（api 每小时那个）按统一状态扫：超 24 个工作小时推给当前处理人，超 48 推领导（按单位）+ 运维；每步只各推一次；
// 状态变了重新计；周末、夜里不发；刚进这一步的不推。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bj = s => Date.parse(s + '+08:00');
const sweep = async now => { S.__sent = []; as(''); const r = await api.main({ Type: 'Timer', now: now }); return r.data && r.data.overdue; };
const to = () => (S.__sent || []).map(x => x.arg && x.arg.touser);

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-bT', _openid: 'o-bT', name: '天津领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '天津分公司' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true }
  ];
  S.orders = []; S.requests = []; S.oplogs = []; S.customer_stock_jobs = []; S.counters = [];
  // 一张待审批的计划：周一 9 点进这一步；一张待导出的：周二 10 点进；一张刚进的
  S.plans = [
    { _id: 'p1', status: 'pending', schemeCode: 'JH-1', customerName: '山西立昂钢铁有限公司', orgUnit: '电商分公司', salesOpenid: 'o-s', rows: [], totalWeight: 1, stCode: 'pending_approval', stAt: new Date(bj('2026-09-21T09:00:00')), createTime: new Date(bj('2026-09-21T09:00:00')), logs: [] },
    { _id: 'p2', status: 'approved', exported: false, schemeCode: 'JH-2', customerName: '山西立昂钢铁有限公司', orgUnit: '电商分公司', salesOpenid: 'o-s', rows: [], totalWeight: 1, stCode: 'keeper_export', stAt: new Date(bj('2026-09-22T10:00:00')), createTime: new Date(bj('2026-09-22T09:00:00')), logs: [] },
    { _id: 'p3', status: 'pending', schemeCode: 'JH-3', customerName: '山西立昂钢铁有限公司', orgUnit: '电商分公司', salesOpenid: 'o-s', rows: [], totalWeight: 1, stCode: 'pending_approval', stAt: new Date(bj('2026-09-23T09:00:00')), createTime: new Date(bj('2026-09-23T09:00:00')), logs: [] }
  ];
  console.log('\n【d170】超时提醒');
  const NOW = bj('2026-09-23T10:00:00');   // 周三 10 点

  console.log('\n① 周三 10 点扫一遍');
  let r = await sweep(NOW);
  const t1 = to();
  // p1：周一 9 点 → 周三 10 点 = 49 个工作小时（>48：提醒 + 升级）；p2：周二 10 点 → 24 小时整（不超）；p3：刚进
  ok(t1.filter(x => x === 'o-bE' || x === 'o-b').length >= 2 && S.plans[0].odRemind === 'pending_approval', 'p1 超 24：提醒当前处理人（电商分公司领导 + 公司领导）');
  ok(S.plans[0].odEscalate === 'pending_approval' && t1.indexOf('o-a') >= 0, 'p1 超 48：升级到领导 + 运维');
  ok(t1.indexOf('o-bT') < 0, '别单位领导不收');
  ok(!S.plans[1].odRemind && !S.plans[2].odRemind, 'p2 刚好 24、p3 刚进：不推');
  ok(r && r.reminded === 1 && r.escalated === 1, '本次提醒 1、升级 1（' + JSON.stringify(r) + '）');

  console.log('\n② 一小时后再扫：不重复');
  r = await sweep(NOW + 3600000);
  ok(!to().some(x => x === 'o-bE') && S.plans[1].odRemind === 'keeper_export' && to().indexOf('o-k') >= 0, 'p1 不再推；p2 这时过了 24：推给库管');

  console.log('\n③ 状态变了重新计');
  Object.assign(S.plans[0], { status: 'approved', exported: false, stCode: 'keeper_export', stAt: new Date(bj('2026-09-21T09:00:00')) });
  r = await sweep(NOW + 7200000);
  ok(S.plans[0].odRemind === 'keeper_export' && to().indexOf('o-k') >= 0, '到了「待库管导出」这一步又停了 >24：重新提醒库管');

  console.log('\n④ 周末、夜里不发');
  S.plans[2].stAt = new Date(bj('2026-09-14T09:00:00')); S.plans[2].odRemind = ''; S.plans[2].odEscalate = '';
  r = await sweep(bj('2026-09-26T10:00:00'));
  ok(r && r.skipped && !(S.__sent || []).length, '周六：不发（' + JSON.stringify(r) + '）');
  r = await sweep(bj('2026-09-23T22:00:00'));
  ok(r && r.skipped && !(S.__sent || []).length, '周三夜里 10 点：不发');
  r = await sweep(bj('2026-09-24T09:00:00'));
  ok(S.plans[2].odRemind === 'pending_approval', '周四早 9 点：补发');

  console.log('\n⑤ 客户端调不到');
  as('o-s'); const x = await api.main({ Type: 'Timer', now: NOW });
  ok(!(x && x.data && x.data.overdue), '带 OPENID 的调用不走定时器分支');

  console.log(bad ? ('\n❌ d170 有 ' + bad + ' 处不对') : '\n✅ d170 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
