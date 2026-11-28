// 锁价库存专项核查 · 公共桩（隔离审查员 2026-09-26，只在快照里跑）
const { load, S, as } = require('../load');
const api = load('cloudfunctions/api/index.js');
const stub = require('wx-server-sdk');
const DB = stub.database();
const SPEC = 'Φ20×12000';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
function reset(stock) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  ['__throwOn', '__throwNth', '__hold'].forEach(k => { delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: stock, pieces: 0 }], totalWeight: stock }];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = [];
}
const truck = (w, drv, no) => ({ truckNo: drv ? (no || '晋A12345') : '', driver: drv ? '司机' : '', driverPhone: drv ? '13000000000' : '', driverIdNo: drv ? '000000000000000000' : '', rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] });
const sub = (w, extra) => call('o-s', Object.assign({ action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23',
  trucks: [truck(w, !(extra && extra.lockMode), '晋A' + String(Math.round(w * 1000)).padStart(5, '0'))] }, extra || {}));
const num = (m, re) => { const x = re.exec(m || ''); return x ? Number(x[1]) : null; };
let probeN = 0;
// 三处 + 已锁显示 + 实物结存
async function probe() {
  const o = {};
  as('o-g'); const g = await api.main({ action: 'qGuestStock' });
  const gs = ((g.data && g.data.specs) || []).find(x => x.spec === SPEC);
  o.guest = gs ? gs.left : 0;
  o.guestLocked = (((g.data && g.data.locked) || []).find(x => x.spec === SPEC) || {}).weight || 0;
  // 提计划闸：提 999 吨必拦，读「可用 X 吨」
  const r1 = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23', trucks: [truck(999, true, '晋P' + (++probeN))] });
  o.submit = r1.ok ? 'PASSED?' : (/当前无库存/.test(r1.msg) ? 0 : num(r1.msg, /可用 ([\d.\-]+) 吨/));
  if (r1.ok) { const p = S.plans.find(x => x._id === r1.data.id); if (p) p.status = 'canceled'; }
  // 审批复核：塞一张 999 吨待批探针，批准必拦
  const pid = 'probe' + probeN;
  S.plans.push({ _id: pid, status: 'pending', mode: 'out', schemeCode: 'PB' + probeN, customerName: '演练客户', orgUnit: '公司领导', salesOpenid: 'o-s', rev: 0, planDate: '2026-09-23',
    rows: [{ cat: '螺纹钢', spec: SPEC, weight: 999, quotePrice: 3300 }], trucks: [truck(999, true, '晋Q' + probeN)] });
  const r2 = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  o.review = r2.ok ? 'PASSED?' : (/当前无库存/.test(r2.msg) ? 0 : num(r2.msg, /可用 ([\d.\-]+) 吨/));
  const r3 = await call('o-b', { action: 'qPlanDoc', id: pid });
  o.docShort = r3.ok ? num(JSON.stringify(r3.data || {}), /可用 ([\d.\-]+) 吨/) : ('ERR ' + r3.msg);
  S.plans = S.plans.filter(x => x._id !== pid);
  const rb = await call('o-b', { action: 'qBoot', start: '2026-09-01', end: '2026-09-30' });
  o.bootLocked = rb.ok ? (((rb.data.locked || {})[SPEC] || {}).w || 0) : ('ERR ' + rb.msg);
  let inW = 0, outW = 0; S.orders.filter(x => !x.voided).forEach(x => (x.items || []).forEach(it => { if (it.spec !== SPEC) return; if (x.mode === 'in') inW += Number(it.weight || 0); if (x.mode === 'out') outW += Number(it.weight || 0); }));
  o.physical = Number((inW - outW).toFixed(3));
  return o;
}
const fmt = o => `实物结存 ${o.physical}｜客户现货 ${o.guest}（已锁 ${o.guestLocked}）｜提计划闸可用 ${o.submit}｜审批复核可用 ${o.review}｜详情缺口可用 ${o.docShort}｜看板已锁 ${o.bootLocked}`;
function near(a, b) { return typeof a === 'number' && Math.abs(a - b) < 0.0006; }
function allAvail(o, v) { return near(o.guest, v) && near(o.submit, v) && near(o.review, v); }
module.exports = { api, S, as, DB, SPEC, ok, call, reset, sub, truck, probe, fmt, near, allAvail, stub, get bad() { return bad; } };
