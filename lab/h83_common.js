// h83 · 2026-09-27 代码：第 83 条（规格-83 暂关三个写入口）d349～d356 共用的造数、快照、开关设定。不是演练本身（runall 只跑 d*.js）
const path = require('path'), crypto = require('crypto');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const A = '山西测试甲钢铁有限公司', B = '山西测试乙钢铁有限公司';
const SPEC = 'Φ14×9000', PT = 2.603;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const RID = s => 'r' + crypto.createHash('sha1').update('h83-' + s).digest('hex').slice(0, 32);
const car = (t, p) => ({ truck: t, driver: '司机' + t.slice(-1), driverPhone: '1380000000' + t.slice(-1), rows: [{ spec: SPEC, pieces: p, weight: Number((p * PT).toFixed(3)) }] });
const APP = () => ({ direction: 'out', trucks: [car('晋测A0001', 10), car('晋测A0002', 10)] });
// 上传桩：数次数（快照「零副作用」要 uploadFile 0 次）
let uploads = 0;
const up0 = stub.uploadFile;
stub.uploadFile = async function (o) { uploads++; return up0(o); };
// 开关：'absent' 不建文档；'open' / 'closed' 三项全开 / 全关；对象按字段写
function setGate(g) {
  S.__writeOpenManual = true;
  S.switches = (S.switches || []).filter(x => x && x._id !== 'writeOpen');
  if (g === 'absent') return;
  const v = g === 'open' ? { multiCar: true, mergeNotice: true, repairLedger: true } : g === 'closed' ? { multiCar: false, mergeNotice: false, repairLedger: false } : g;
  S.switches.push(Object.assign({ _id: 'writeOpen', rev: 1, custOut: true, retake: true }, v));   // 2026-09-27 T5：83 这组只测前三项，T5 两把新开关默认开（要测按字段写）
}
function seed(gate) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'), U('s', 'sales', { orgUnit: '公司领导' }),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_ledger = [{ _id: 'L0', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SPEC, pieces: 80, weight: 208.24 }];
  S.customer_stock_jobs = []; S.cust_stock_applies = []; S.reqVerify = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = [];
  S.reqResults = []; S.diff_cases = []; S.exports = []; S.switches = [{ _id: 'newGate', open: true }];
  S.__crashAfterWrite = null; S.__throwOn = null; S.__missing = []; S.__hold = null; S.__throwNth = null;
  stub.__clearSent();
  setGate(gate === undefined ? 'closed' : gate);
  as('o-a');   // 先跑一遍 load 的造数默认（补单位、手机号核验），不然第一次调用时补的字段会被算成副作用
}
// 快照口径（规格 §五）：这些集合全量内容 + 通知条数 + uploadFile 次数；「零副作用」＝全部相等、两次数不变
const SNAP_COLS = ['customer_stock_jobs', 'cust_stock_applies', 'customer_stock_ledger', 'diff_cases', 'counters', 'reqResults', 'oplogs', 'exports', 'users', 'switches'];
function snap() { return JSON.stringify(SNAP_COLS.map(c => S[c] || null)) + '|sent=' + stub.__sent().length + '|up=' + uploads; }
const call = async (who, ev) => { as(who); return api.main(ev); };
const exp = async (who, ev) => { as(who); return ex.main(ev); };
const say = r => !r ? 'undefined' : r.ok ? ('ok ' + ((r.data && (r.data.applyCode || r.data.code)) || '')) : (r.unknown ? '结果未明' : ('拒：' + r.msg));
function mkOk() {
  let bad = 0, n = 0;
  const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  ok.end = name => { console.log(bad ? '❌ ' + name + ' 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ ' + name + ' 全部通过（' + n + ' 条）'); process.exit(bad ? 1 : 0); };
  return ok;
}
module.exports = { api, ex, S, as, stub, A, B, SPEC, PT, U, RID, car, APP, seed, setGate, snap, call, exp, say, mkOk, uploads: () => uploads };
