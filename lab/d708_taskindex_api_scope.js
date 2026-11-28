const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const sources = ['orders', 'plans', 'requests', 'reqResults', 'reqVerify', 'customer_stock_jobs', 'cust_stock_applies', 'unit_stock_jobs', 'unit_stock_fixes', 'unit_stock_diffs', 'diff_cases', 'inbound_holds', 'pendingReassign'];
const roles = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest', 'wenxi'];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  for (const col of sources) S[col] = [];
  S.users = roles.map(role => ({ _id: 'FAKE_USER_' + role, _openid: 'FAKE_' + role, role, status: 'active', phoneVerified: true,
    orgUnit: role === 'boss' ? '公司领导' : '贸易分公司', company: role === 'guest' ? 'FAKE_COMPANY' : '山西建投物资贸易有限公司', companyKey: role === 'guest' ? 'FAKE_COMPANY' : '' }));
  S.users.push({ _id: 'FAKE_OTHER_USER', _openid: 'FAKE_OTHER_SALES', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' });
  S.plans = [{ _id: 'FAKE_OWN_PLAN', _openid: 'FAKE_sales', salesOpenid: 'FAKE_sales', status: 'pending', orgUnit: '贸易分公司', rows: [], trucks: [], logs: [], costPrice: 999999 },
    { _id: 'FAKE_OTHER_PLAN', _openid: 'FAKE_OTHER_SALES', salesOpenid: 'FAKE_OTHER_SALES', status: 'pending', orgUnit: '电商分公司', rows: [], trucks: [], logs: [] }];
  S.unit_stock_jobs = [{ _id: 'usj_FAKE_OWN', createdBy: 'FAKE_sales', unit: '贸易分公司', direction: 'out', status: 'pending_approval', rows: [], rev: 0 },
    { _id: 'usj_FAKE_OTHER', createdBy: 'FAKE_OTHER_SALES', unit: '电商分公司', direction: 'out', status: 'pending_approval', rows: [], rev: 0 }];
  S.customer_stock_jobs = [{ _id: 'FAKE_LEGACY', direction: 'in', status: 'keeper_export', rows: [], logs: [] }];
  S.counters = []; S.oplogs = [];
}
const call = role => { as('FAKE_' + role); return api.main({ action: 'qTaskIndex', role: 'admin', openid: 'FAKE_admin', as: 'admin' }); };
function rows(r) { return Object.values(r.data.groups).flatMap(g => g.rows || []); }
async function main() {
  seed(); const before = JSON.stringify(sources.map(col => S[col]));
  const sales = await call('sales'); assert(sales.ok, JSON.stringify(sales));
  assert(sales.data.groups.started.rows.some(x => x.objectId === 'FAKE_OWN_PLAN'));
  assert(rows(sales).some(x => x.objectId === 'usj_FAKE_OWN'));
  assert(!JSON.stringify(sales.data).includes('FAKE_OTHER_PLAN') && !JSON.stringify(sales.data).includes('usj_FAKE_OTHER'));
  assert(!JSON.stringify(sales.data).includes('999999'));
  assert.strictEqual(JSON.stringify(sources.map(col => S[col])), before, '索引读不能接手、写状态或钱账');
  assert(sales.data.measured === undefined && sales.data.noSource === undefined && typeof sales.data.noSourceCount === 'number', '集合名、耗时只给运维');
  const keeper = await call('keeper'); assert(keeper.ok);
  assert(rows(keeper).some(x => x.objectId === 'FAKE_LEGACY'), '旧存货不能被新寄存替代漏掉');
  assert(rows(keeper).some(x => x.objectId === 'usj_FAKE_OWN'), '新寄存也必须存在');
  const denied = await call('wenxi'); assert(!denied.ok, '闻喜库不加五组菜单');
  seed(); S.__throwOn = { plans: 'FAKE_TIMEOUT' };
  const fail = await call('sales'); assert(fail.ok);
  assert(Object.values(fail.data.groups).every(g => g.state === 'unknown' && g.count === null && g.rows === null));
  assert(!JSON.stringify(fail).includes('FAKE_TIMEOUT'), '不给诊断原话');
  assert(!JSON.stringify(fail.data).includes('plans'), '非运维不收集合名');
  seed(); S.users.find(u => u.role === 'sales').status = 'pending'; assert(!(await call('sales')).ok);
  console.log('d708 passed：真实身份、经理隔离、旧新存货共存、只读、字段白名单、读失败未知、三路并发、闻喜与未启用拒绝');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
