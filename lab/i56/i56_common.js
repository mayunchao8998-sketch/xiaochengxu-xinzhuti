// 隔离审查 56/55 公用：桩、种子、钩子（只在 lab 桩内存里跑）
const path = require('path'), crypto = require('crypto');
process.env.NODE_PATH = [path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..', 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('../load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const RID = s => 'r' + crypto.createHash('sha1').update('iso56-' + s + Math.random()).digest('hex').slice(0, 32);
const SPEC = 'Φ14×9000', PT = 2.603;
const car = (t, p) => ({ truck: t, driver: '司机' + t.slice(-1), driverPhone: '1380000000' + t.slice(-1), rows: [{ spec: SPEC, pieces: p, weight: Number((p * PT).toFixed(3)) }] });
const APP = (a, b) => ({ direction: 'out', trucks: [car(a || '晋测A0001', 10), car(b || '晋测A0002', 10)] });
const ACTIVE = ['pending_approval', 'keeper_export', 'wenxi_pending', 'keeper_confirm'];
const realNow = Date.now; const clock = { skew: 0 }; Date.now = () => realNow() + clock.skew;
const P = Object.getPrototypeOf(stub.database().collection('x'));
const H = { beforeAdd: null, beforeUpd: null };
const add0 = P.add; P.add = async function (o) { if (H.beforeAdd) await H.beforeAdd(this.name, o && o.data); return add0.call(this, o); };
const upd0 = P.update; P.update = async function (o) { if (H.beforeUpd) await H.beforeUpd(this.name, o && o.data, this.w); return upd0.call(this, o); };
const sent = [];
stub.openapi = new Proxy({}, { get(_t, ns) { return new Proxy({}, { get(_t2, fn) { return (arg) => { sent.push({ api: String(ns) + '.' + String(fn), arg: arg }); return Promise.resolve({ errCode: 0 }); }; } }); } });
function seed(extraUsers) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('a2', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('g2', 'guest', { company: A, companyKey: A, companyRole: 'member' }),
    U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner' })].concat(extraUsers || []);
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SPEC, pieces: 40, weight: 104.12 }];
  S.customer_stock_jobs = []; S.cust_stock_applies = []; S.reqVerify = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
  S.__crashAfterWrite = null; S.__throwOn = null; S.__missing = []; S.__throwNth = null; S.__hold = null;
  sent.length = 0; H.beforeAdd = null; H.beforeUpd = null; clock.skew = 0;
}
const call = async (who, ev) => { as(who); return api.main(ev); };
const carsOf = k => S.customer_stock_jobs.filter(j => j.reqId === k);
const mst = k => (S.cust_stock_applies || []).find(x => x._id === 'csa_' + k) || null;
const rec = k => S.reqResults.find(x => x._id === k) || {};
const say = r => r.ok ? ('ok ' + JSON.stringify(r.data && { applyCode: r.data.applyCode, code: r.data.code, cars: r.data.cars, ids: (r.data.ids || []).length })) : (r.unknown ? '结果未明「' + r.msg + '」' : r.pending ? '正在处理' : ('拒「' + r.msg + '」'));
const gate = () => { let open; const p = new Promise(r => { open = r; }); return { p, open }; };
const tick = (k) => new Promise(r => setTimeout(r, k || 5));
// 递归找键
function keysDeep(o, acc, pre) { acc = acc || new Set(); pre = pre || ''; if (o && typeof o === 'object') { for (const k of Object.keys(o)) { acc.add(k); keysDeep(o[k], acc, k); } } return acc; }
function valsDeep(o, acc) { acc = acc || []; if (o && typeof o === 'object') { for (const k of Object.keys(o)) valsDeep(o[k], acc); } else acc.push(String(o)); return acc; }
module.exports = { api, S, as, stub, ok, A, B, U, RID, SPEC, PT, car, APP, ACTIVE, clock, H, sent, seed, call, carsOf, mst, rec, say, gate, tick, keysDeep, valsDeep, fin: (name) => { console.log('\n[' + name + '] 共 ' + n + ' 条，' + (n - bad) + ' 过 ' + bad + ' 红'); process.exit(0); } };
