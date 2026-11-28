const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const roles = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest', 'wenxi'];
const states = ['customer_submitted', 'pending', 'approved', 'locked', 'rejected', 'canceled'];
let count = 0;
function check(c, message) { assert(c, message); console.log('PASS ' + (++count) + ' ' + message); }
function seed(status) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null; S.__throwOn = null;
  S.users = roles.map(role => ({ _id: 'FAKE_USER_' + role, _openid: 'FAKE_' + role, role, status: 'active', phoneVerified: true,
    company: role === 'guest' ? 'FAKE_COMPANY' : '山西建投物资贸易有限公司', companyKey: role === 'guest' ? 'FAKE_COMPANY' : '', orgUnit: role === 'boss' ? '公司领导' : '贸易分公司' }));
  S.plans = [{ _id: 'FAKE_PLAN', _openid: 'FAKE_guest', salesOpenid: 'FAKE_sales', companyKey: 'FAKE_COMPANY', customerName: 'FAKE_COMPANY',
    orgUnit: '贸易分公司', status, totalWeight: 0, rows: [], trucks: [], logs: [], rev: 1 }];
  S.orders = []; S.reqResults = []; S.oplogs = []; S.counters = []; S.requests = [];
}
async function main() {
  for (const state of states) for (const role of roles) {
    seed(state); as('FAKE_' + role);
    const r = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'FAKE_PLAN', role: 'admin', openid: 'FAKE_admin' });
    const allowed = !['purchase', 'wenxi'].includes(role);
    check(allowed ? r.ok && r.data.ok : !r.ok || !r.data.ok, role + ' × ' + state + '，客户端伪造岗位不改变授权');
    check(!r.ok || Object.keys(r.data).sort().join(',') === 'currentId,ok,parent,reason', '只下发路由契约，不下发成本及业务正文');
  }
  seed('pending'); S.users.push({ _id: 'FAKE_OTHER_USER', _openid: 'FAKE_OTHER_SALES', role: 'sales', status: 'active', phoneVerified: true });
  as('FAKE_OTHER_SALES');
  const other = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'FAKE_PLAN' });
  const absent = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'FAKE_ABSENT' });
  check(JSON.stringify(other) === JSON.stringify(absent), '别的经理与不存在逐字同回包');
  seed('pending'); as('FAKE_boss');
  const before = JSON.stringify(S.plans);
  const r = await api.main({ action: 'resolveBiz', bizType: 'plan', bizId: 'FAKE_PLAN' });
  check(r.ok && r.data.ok && JSON.stringify(S.plans) === before, '只读 resolver 不补写业务状态或时间线');
  console.log('d701 passed ' + count);
}
main().catch(e => { console.error(e); process.exitCode = 1; });
