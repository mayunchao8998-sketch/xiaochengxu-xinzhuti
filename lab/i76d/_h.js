// 隔离审查 53 共用：只在 lab 桩里跑，不碰线上
const { load, S, as, stub } = require('../load');
const api = load('cloudfunctions/api/index.js');
let pass = 0, bad = 0; const reds = [];
function ok(c, m, extra) { if (c) { pass++; console.log('  PASS ' + m); } else { bad++; reds.push(m); console.log('  FAIL ' + m + (extra ? '\n       ' + extra : '')); } }
const call = async (o, ev) => { as(o); return api.main(ev); };
const callP = (o, ev) => { as(o); return api.main(ev); };
const oid = tag => ('o' + tag + 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXX').slice(0, 28);
const J = x => JSON.stringify(x === undefined ? null : x);
const U = id => S.users.find(u => u._id === id);
const PHONE = {};
const origOpen = stub.openapi;
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async a => { if (!PHONE[a.code]) throw new Error('invalid code'); return { phoneInfo: { purePhoneNumber: PHONE[a.code] } }; } };
  return origOpen[ns];
} });
const ADM = oid('admin'), BOSS = oid('boss'), KP = oid('keeper'), BB = oid('branchboss'), SA = oid('sales'), GA = oid('guestA'), GB = oid('guestB'), WX = oid('wenxi');
function base(extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'adm', _openid: ADM, name: '运维甲', role: 'admin', status: 'active', phone: '13000000000', phoneVerified: true },
    { _id: 'boss', _openid: BOSS, name: '领导甲', role: 'boss', status: 'active', phone: '13000000001', phoneVerified: true },
    { _id: 'bb', _openid: BB, name: '分领导乙', role: 'boss', orgUnit: '闻喜分公司', status: 'active', phone: '13000000003', phoneVerified: true },
    { _id: 'kp', _openid: KP, name: '库管甲', role: 'keeper', status: 'active', phone: '13000000002', phoneVerified: true },
    { _id: 'sa', _openid: SA, name: '业务甲', role: 'sales', status: 'active', phone: '13000000004', phoneVerified: true },
    { _id: 'ga', _openid: GA, name: '客户甲', role: 'guest', company: '甲钢铁有限公司', companyKey: '甲钢铁', companyRole: 'owner', status: 'active', phone: '13000000005', phoneVerified: true },
    { _id: 'gb', _openid: GB, name: '客户乙', role: 'guest', company: '乙钢铁有限公司', companyKey: '乙钢铁', companyRole: 'owner', status: 'active', phone: '13000000006', phoneVerified: true },
    { _id: 'wx', _openid: WX, name: '闻喜库', role: 'wenxi', status: 'active', phone: '13000000007', phoneVerified: true }
  ].concat(extra || []);
  S.orders = []; S.plans = []; S.requests = []; S.prices = []; S.oplogs = []; S.counters = []; S.customer_stock_jobs = []; S.switches = []; S.reqResults = [];
}
const MIG = (id, o) => Object.assign({ _id: id, _openid: '', oldOpenid: 'old-' + id + 'YYYYYYYYYYYYYYYYYYYYYY', status: 'active' }, o);
function end(name) {
  console.log('\n' + name + ' 断言 ' + (pass + bad) + '：过 ' + pass + '，红 ' + bad);
  reds.forEach((m, i) => console.log('  红' + (i + 1) + '. ' + m));
  process.exit(bad ? 1 : 0);
}
module.exports = { api, S, as, stub, ok, call, callP, oid, J, U, PHONE, base, MIG, end, ADM, BOSS, KP, BB, SA, GA, GB, WX, load };
