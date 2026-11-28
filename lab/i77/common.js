const path = require('path');
const SNAP = require('path').join(__dirname, '../..');   // 2026-09-26 77b：收进 lab 时改成本仓库
const LAB = path.join(SNAP, 'lab');
process.env.NODE_PATH = [path.join(LAB, 'node_modules'), path.join(LAB, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require(path.join(LAB, 'load.js'));
const api = load('cloudfunctions/api/index.js');
const aiData = load('cloudfunctions/ai/data.js');
const assistant = load('cloudfunctions/ai/assistant.js');
const SPECS = ['Φ12×9000', 'Φ16×12000', 'Φ18×12000', 'Φ20×12000', 'Φ22×12000', 'Φ25×12000'];
const EDGE = 'Φ28×12000';   // only on boundary plans
let bad = 0, okn = 0;
const ok = (c, m) => { if (c) okn++; else bad++; console.log((c ? '  PASS ' : '  FAIL ') + m); };
const call = async (who, ev) => { as(who); return api.main(ev); };
function rnd(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  ['__throwNth', '__hold', '__throwOn'].forEach(k => { S[k] = null; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '仓储物流分公司' },
    { _id: 'g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司', companyKey: '甲公司' },
    { _id: 'g2', _openid: 'o-g2', name: '客户乙', role: 'guest', status: 'active', phoneVerified: true, company: '乙公司', companyKey: '乙公司' }];
  S.orders = []; S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = [];
}
// seed: NL locked, NI issuing(pending, no orderId), plus noise interleaved
function seed(NL, NI, opts) {
  opts = opts || {};
  reset();
  const r = rnd(NL * 7 + NI * 13 + 1);
  const exp = {};
  const add = (spec, w) => { exp[spec] = Number(((exp[spec] || 0) + w).toFixed(3)); };
  let li = 0, ii = 0, k = 0;
  const edgeIdx = new Set([0, 998, 999, 1000, 1001, 1998, 1999, 2000, 2001, 4999, 5000]);
  const mk = (kind, idx) => {
    const cust = (idx % 2) ? '乙公司' : '甲公司';
    const nrows = 1 + (idx % 3);
    const rows = [];
    for (let j = 0; j < nrows; j++) rows.push({ spec: SPECS[Math.floor(r() * SPECS.length)], weight: Number((0.1 + r() * 3).toFixed(3)), pieces: Math.floor(r() * 5) });
    if (edgeIdx.has(idx)) rows.push({ spec: EDGE, weight: 1 + idx / 10000, pieces: 1 });
    const p = { _id: 'p' + String(k++).padStart(6, '0'), schemeCode: 'JH-' + kind + idx, mode: 'lock', customerName: cust, companyKey: cust, orgUnit: '仓储物流分公司', rows, createTime: new Date() };
    if (kind === 'L') p.status = 'locked'; else Object.assign(p, { status: 'pending', issuing: true, issuingAt: Date.now() });
    return p;
  };
  const noise = [];
  const total = NL + NI;
  while (li < NL || ii < NI) {
    if (li < NL && (ii >= NI || r() < NL / Math.max(1, total))) { const p = mk('L', li++); S.plans.push(p); p.rows.forEach(x => add(x.spec, x.weight)); }
    else if (ii < NI) { const p = mk('I', ii++); S.plans.push(p); p.rows.forEach(x => add(x.spec, x.weight)); }
    if (!opts.noNoise && r() < 0.1) {
      const t = Math.floor(r() * 4);
      const p = { _id: 'n' + String(k++).padStart(6, '0'), mode: t === 0 ? 'direct' : 'lock', rows: [{ spec: SPECS[0], weight: 99 }] };
      if (t === 0) p.status = 'locked';                                  // direct locked: not occupying
      else if (t === 1) Object.assign(p, { status: 'approved', issuing: true, orderId: 'o' + k });  // stale issuing flag
      else if (t === 2) p.status = 'approved';
      else p.status = 'pending';
      S.plans.push(p);
    }
  }
  const inItems = SPECS.concat([EDGE]).map((s, i) => ({ spec: s, weight: Number(((exp[s] || 0) + 40 + i * 7.5).toFixed(3)), pieces: 100000 }));
  S.orders.push({ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: inItems, totalWeight: 1 });
  const avail = {}; inItems.forEach(it => { avail[it.spec] = Number((it.weight - (exp[it.spec] || 0)).toFixed(3)); });
  return { exp, avail };
}
const sub = (spec, w) => call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '甲公司', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-26',
  trucks: [{ truckNo: '晋A00001', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec, weight: w, quotePrice: 3300 }] }] });
function OPof(o) { const s = o && typeof o === 'object' ? Object.getOwnPropertySymbols(o)[0] : null; return s ? o[s] : null; }
const isLkRead = w => w && w.status && OPof(w.status) === 'in' && JSON.stringify(w.status.v) === '["locked"]';
const isIsgRead = w => w && w.issuing === true && !w.status;
// deep scan for keys / values
function scan(obj, fn, p) { p = p || '$'; if (obj && typeof obj === 'object') { Object.keys(obj).forEach(k => { fn(k, obj[k], p + '.' + k); scan(obj[k], fn, p + '.' + k); }); } }
module.exports = { S, as, stub, api, aiData, assistant, call, ok, seed, reset, sub, SPECS, EDGE, isLkRead, isIsgRead, scan, done: () => { console.log('\nPASS ' + okn + ' / FAIL ' + bad); return bad; } };
