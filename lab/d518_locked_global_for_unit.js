// d518 · 2026-10-03 V1-3 甲③：分公司 / 科室领导看「已锁」是全库汇总（吨、件），可售量按全库真实占用，不是本单位的已锁
//   a 单位领导 qBoot.locked ＝ 全库各规格已锁吨、件（本单位 + 别单位同合）　b 只给「规格→{w,p}」，不带别单位的人、订单、批次、计划号
//   c 与公司领导看到的 locked 逐字相同　d 只算 locked：待批 / 直发不进汇总　e 单位领导提计划的库存闸（planStockBlockMsg）按全库占用拦
//   反证（子进程）：M1 单位领导 locked 换成空 → a 红；M2 locked 夹带明细 → b 红
'use strict';
const fs = require('fs'), cp = require('child_process');
const MUT = process.env.D518_MUT ? JSON.parse(process.env.D518_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file) || f.indexOf('/_tmp/') >= 0) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
const { load, S, as } = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
// 问1085：电商/天津已撤，现行单位里集采、本部领导走各自寄存账（不看全库），公司领导、贸易分公司领导（FULL_UNITS）看全库。
// 夹具：两个贸易分公司领导各拿一单位的计划（E＝贸易分公司，T＝物资贸易总部只作计划的 orgUnit，不挂 stockOwner），locked 仍须是全库汇总。
const E = '贸易分公司', T = '物资贸易总部';
const A = 'Φ16×9000', B = 'Φ20×9000';
const U = {
  bT: { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '贸易分公司领导甲', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  bT2: { _id: 'bT2', _openid: 'o-bT2', name: '贸易分公司领导乙', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E }
};
const CT = new Date('2026-09-01T00:00:00Z');
const plan = (id, unit, status, rows, extra) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: status, orgUnit: unit, customerName: '客户' + id, salesOpenid: 'o-s', createTime: CT, mode: 'lock',
  rows: rows.map(r => ({ cat: '螺纹钢', spec: r[0], weight: r[1], pieces: r[2], quotePrice: 4000 })), totalWeight: rows.reduce((a, r) => a + r[1], 0) }, extra || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [{ _id: 'i1', code: 'RK-1', mode: 'in', voided: false, date: today, party: '甲', createTime: CT, items: [{ spec: A, weight: 100, pieces: 10, settled: true, costPrice: 3000, costAmount: 300000 }, { spec: B, weight: 50, pieces: 5, settled: true, costPrice: 3100, costAmount: 155000 }] }];
  S.plans = [
    plan('pE', E, 'locked', [[A, 20, 3]]),
    plan('pT', T, 'locked', [[A, 10, 2]]),
    plan('pT2', T, 'locked', [[B, 5, 1]]),
    plan('pP', T, 'pending', [[A, 40, 4]]),
    plan('pD', T, 'locked', [[A, 7, 1]], { mode: 'direct' })
  ];
  S.prices = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [] }];
  ['requests', 'counters', 'oplogs', 'exports', 'uc_week_snap'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const call = async (who, a, d) => { as(U[who]._openid); return await api.main(Object.assign({ action: a, _fv: 2 }, d || {})); };
const BOOT = { start: '', end: '', today: today };
async function main() {
  seed();
  const nE = await call('bE', 'qBoot', BOOT), nT = await call('bT', 'qBoot', BOOT), nT2 = await call('bT2', 'qBoot', BOOT);
  const L = r => (r && r.ok && r.data && r.data.locked) || null;
  const want = { [A]: { w: 30, p: 5 }, [B]: { w: 5, p: 1 } };
  console.log('a 全库汇总');
  ok('a1', JSON.stringify(L(nE)) === JSON.stringify(want), '贸易分公司领导甲看到 ' + JSON.stringify(L(nE)) + '（全库：本单位 20 吨 + 本部单位 10 吨）');
  ok('a2', JSON.stringify(L(nT2)) === JSON.stringify(want), '贸易分公司领导乙同一份 ' + JSON.stringify(L(nT2)));
  console.log('b 只给规格汇总');
  const lk = L(nE) || {};
  ok('b1', Object.keys(lk).every(k => Object.keys(lk[k]).sort().join() === 'p,w') && !/客户|JH-|pE|pT|o-s|贸易分公司|物资贸易总部/.test(JSON.stringify(lk)), 'locked 只有 规格→{w,p}，无人、单、计划号、单位');
  console.log('c 与公司领导相同');
  ok('c1', JSON.stringify(L(nE)) === JSON.stringify(L(nT)), '单位领导与公司领导 locked 逐字相同');
  console.log('d 只算已锁');
  ok('d1', lk[A] && lk[A].w === 30, '待批 40 吨、直发 7 吨不进汇总（' + (lk[A] && lk[A].w) + '）');
  console.log('e 提计划闸按全库占用');
  // 结存 A 100 吨：全库已锁 30 → 可用 70；若按本单位已锁 20 算会是 80。贸易分公司领导甲批一张 75 吨的待批计划必须被拦
  S.plans.push(plan('pQ', E, 'pending', [[A, 75, 8]]));
  const rv = await call('bE', 'reviewPlan', { id: 'pQ', pass: true, rows: [{ cat: '螺纹钢', spec: A, weight: 75, pieces: 8 }] });
  const after = S.plans.find(p => p._id === 'pQ');
  ok('e1', rv && rv.ok === false && /库存不足/.test(String(rv.msg)) && after.status === 'pending', '75 吨批不过（可用 70＝100−全库已锁 30；按本单位算会放过）：' + JSON.stringify(rv));
  S.plans.push(plan('pQ2', E, 'pending', [[A, 65, 7]]));
  const rv2 = await call('bE', 'reviewPlan', { id: 'pQ2', pass: true, rows: [{ cat: '螺纹钢', spec: A, weight: 65, pieces: 7, quotePrice: 4000 }] });
  ok('e2', rv2 && rv2.ok === true, '65 吨在可用 70 内能批（对照，证明 e1 拦的是数量不是别的）：' + JSON.stringify(rv2).slice(0, 120));
  if (MUT || bad) process.exit(bad ? 1 : 0);
  console.log('反证（子进程）');
  const muts = [
    { id: 'M1', file: 'cloudfunctions/api/index.js', from: 'await livePlanReservedBySpec(undefined, consignUnitOf(me) || undefined)', to: 'await Promise.resolve({})', expect: ['a1', 'a2'] },
    { id: 'M2', file: 'cloudfunctions/api/index.js', from: 'config: config.data, locked: locked', to: "config: config.data, locked: Object.assign({}, locked, { plans: 'JH-pT 物资贸易总部 客户pT' })", expect: ['b1'] },
    { id: 'M3', file: 'cloudfunctions/api/stockagg.js', from: "{ mode: _.neq('direct') },", to: "{ mode: _.neq('direct'), orgUnit: '贸易分公司' },", expect: ['a1', 'e1'] }
  ];
  let mbad = 0;
  for (const m of muts) {
    const res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D518_MUT: JSON.stringify(m) }), encoding: 'utf8', timeout: 120000 });
    const out = (res.stdout || '') + (res.stderr || '');
    const reds = (out.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
    const good = res.status !== 3 && m.expect.every(x => reds.indexOf(x) >= 0);
    console.log((good ? '  ✅ ' : '  ❌ ') + m.id + ' 改坏后红了 ' + (reds.join(',') || '（没红）') + '，应含 ' + m.expect.join(','));
    if (!good) mbad++;
  }
  console.log(mbad ? '❌ d518 反证有 ' + mbad + ' 项没红' : '✅ d518 全部通过（含反证）');
  process.exit(mbad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
