// d207 · 2026-09-24 E8 入口开关（完整版 api，同 _E8止血包）：switches.entry 关着时写入口回「系统维护中，稍后再试」，读照常；不存在＝不停；改了当场生效
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
(async () => {
  console.log('\n【d207】入口开关');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('g', 'guest', { company: '甲公司有限', companyKey: '甲公司有限' }), U('k', 'keeper'), U('a', 'admin'), U('b', 'boss')];
  S.orders = []; S.plans = []; S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.requests = [];
  S.switches = [{ _id: 'entry', paused: true }];
  const M = '系统维护中，稍后再试';
  for (const [a, who] of [['submitPlan', 'o-g'], ['submitCustStock', 'o-g'], ['addOrder', 'o-k'], ['setUserRole', 'o-a'], ['register', 'o-new']]) {
    as(who); const r = await api.main({ action: a }); ok(!r.ok && r.msg === M, a + '：全停 →「' + r.msg + '」');
  }
  for (const [a, who] of [['myPlans', 'o-g'], ['custStockList', 'o-g'], ['qTodo', 'o-k'], ['activeUsers', 'o-b']]) {
    as(who); const r = await api.main({ action: a }); ok(r.msg !== M, a + '：读照常');
  }
  S.switches = [{ _id: 'entry', pause: { submitCustStock: true } }];
  as('o-g'); let r = await api.main({ action: 'submitCustStock' }); ok(r.msg === M, '单停 submitCustStock：它停');
  as('o-k'); r = await api.main({ action: 'addOrder' }); ok(r.msg !== M, '　addOrder 照常');
  S.switches = [{ _id: 'entry', paused: false }];
  as('o-g'); r = await api.main({ action: 'submitCustStock' }); ok(r.msg !== M, '改成开：当场生效（不缓存）');
  delete S.switches; S.__missing = ['switches'];
  as('o-g'); r = await api.main({ action: 'submitPlan' }); ok(r.msg !== M, 'switches 集合不存在：当不停'); S.__missing = [];
  S.switches = [{ _id: 'entry', pause: { issueSaleBill: true } }];
  S.users.push(U('s', 'sales'));
  as('o-s'); r = await api.main({ action: 'issueSaleBill' }); ok(r.msg === M, 'issueSaleBill 可停');
  S.switches = [{ _id: 'guestRead', open: false }];
  for (const [a, who, blocked] of [['myPlans', 'o-g', true], ['custStockList', 'o-g', true], ['qGuestStock', 'o-g', true], ['qTodo', 'o-k', false], ['activeUsers', 'o-b', false]]) {
    as(who); const y = await api.main({ action: a }); ok((y.msg === M) === blocked, '客户读开关关着：' + a + (blocked ? ' 停' : '（内部岗）照常'));
  }
  S.switches = [];
  as('o-g'); r = await api.main({ action: 'myPlans' }); ok(r.msg !== M, 'guestRead 文档不存在＝开');
  // 2026-09-24 审核：完整版 api「开关读取出错就按停」（隔离审查 5，同止血包 contract.js）——超时、没权限都按停；内部岗读照常
  for (const why of ['database request timeout', 'permission denied']) {
    S.switches = []; S.__throwOn = { switches: why };
    as('o-g'); r = await api.main({ action: 'submitPlan' }); ok(!r.ok && r.msg === M, '开关读出错（' + why + '）：写按停');
    as('o-g'); r = await api.main({ action: 'myPlans' }); ok(!r.ok && r.msg === M, '开关读出错（' + why + '）：客户读也按停');
    as('o-k'); r = await api.main({ action: 'qTodo' }); ok(r.msg !== M, '　内部岗读照常');
    as('o-k'); r = await api.main({ action: 'addOrder' }); ok(r.msg === M, '　可停的写入口（addOrder）内部岗也按停');
  }
  S.__throwOn = null;
  console.log(bad ? ('\n❌ d207 有 ' + bad + ' 处不对') : '\n✅ d207 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
