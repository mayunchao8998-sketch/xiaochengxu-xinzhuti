// d880 · 2026-10-04 用户定（待用户统一定 10-04 第 1 条「要」）：分公司/科室领导（unitScope 有值的 boss）「今天」设防
//   ① 月初头 7 天（1～7 日）：分公司领导看板本月进出（qStock monAgg）给上月整月；qBoot 看板本月利润 / 周转（unitCost.kpi）截到上月末
//   ② 8 日起照常给本月
//   ③ 越权反证（问1081-27，问1025 口径：贸易分公司领导没有 bookAll 就同其他分公司领导设防，带 bookAll 的杨晓锋档才同公司领导）：公司领导、带 bookAll 的贸易分公司领导同一天同一调用拿本月（不受影响）；同一个人改单位成公司领导即恢复本月；换岗位成业务经理不受此闸
//   变异（子进程现场改一刀）：M1 ucMonthAsOf 原样返回 → a 组红；M2 看板本月进出（qStock）不接闸 → a1/a3 红；M3 本月利润（unitCostCalc kpi）不接闸 → a2 红
//   审核退回补口（10-04）：同一设防函数接到「凡能从月汇总差推单日进价的口」——qStock 按规格结存（specAgg）、在库走势、最近几车，qOrders，qLedger，
//   qUnitCost 各时点，AI（assistant 各意图读单、本月窗口、对比期，ai 云函数日报本周经营、快捷按钮），周报（分公司领导只给封存上周，本月段要不到）。
//   每个口：10-03 分公司领导设防、公司领导（及贸易分公司领导）不设防；每个口一处变异 M4～M16 证明能变红
'use strict';
const fs = require('fs'), cp = require('child_process'), path = require('path');
const MUT = process.env.D880_MUT ? JSON.parse(process.env.D880_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    let u = String(s);
    for (const m of (MUT.edits || [MUT])) {
      if (u.indexOf(m.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
      u = u.split(m.from).join(m.to);
    }
    return enc ? u : Buffer.from(u);
  };
}
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const E = '贸易分公司';
const CT = new Date('2026-09-01T00:00:00Z');
const U = {
  bT: { _id: 'bT', _openid: 'o-FAKE_bT', name: 'FAKE_总', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-FAKE_bE', name: 'FAKE_电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  bR: { _id: 'bR', _openid: 'o-FAKE_bR', name: 'FAKE_贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  bY: { _id: 'bY', _openid: 'o-FAKE_bY', name: 'FAKE_贸易领导杨晓锋档', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', bookAll: true },   // 问1081-27：服务端名单 bookAll 才是公司领导档，不设防
  sE: { _id: 'sE', _openid: 'o-FAKE_sE', name: 'FAKE_电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E }
};
const inn = (id, date, w, cp0) => ({ _id: id, code: 'RK-' + id, mode: 'in', voided: false, date: date, party: 'FAKE_供应商', truck: 'FAKE_T' + id, totalWeight: w, createTime: CT,
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, settled: true, costPrice: cp0, costAmount: Math.round(w * cp0 * 100) / 100 }] });
const out = (id, date, w, sp) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', wxStatus: 'done', voided: false, date: date, party: 'FAKE_客户' + id, customerName: 'FAKE_客户' + id, truck: 'FAKE_C' + id,
  salesOpenid: 'o-FAKE_sE', orgUnit: E, exported: true, payStatus: 'paid', totalWeight: w, totalSale: Math.round(w * sp * 100) / 100, wenxiBills: [], logs: [], createTime: CT,
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, salePrice: sp, saleAmount: Math.round(w * sp * 100) / 100 }] });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [inn('i1', '2026-08-20', 200, 3000), inn('i2', '2026-09-15', 100, 3100), out('o1', '2026-09-20', 30, 4000),
    inn('i3', '2026-10-02', 7, 3200), out('o2', '2026-10-02', 5, 4100)];
  S.prices = [{ _id: 'p1', date: '2026-08-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 3500, price: 3500 }], createTime: CT }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [] }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'uc_week_snap'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const realNow = Date.now;
const at = d => { Date.now = () => Date.parse(d + 'T04:00:00Z'); };
const call = async (who, a, d) => { as(U[who]._openid); return api.main(Object.assign({ action: a }, d || {})); };
// 本地桩的聚合不认嵌套 _id（{mode,truck}），按窗口里进 + 出总吨核：9 月 100+30=130，10 月 7+5=12，8 月 200
const monW = r => Math.round((r && r.ok ? (r.data.monAgg || []) : []).reduce((s, x) => s + Number(x.w || 0), 0) * 1000) / 1000;
const qs = (who, d) => call(who, 'qStock', { start: d.slice(0, 8) + '01', end: d });

(async () => {
  seed();
  // a 组：10-03（头 7 天）分公司领导本月停在上月末
  at('2026-10-03');
  let r = await qs('bE', '2026-10-03');
  ok(r.ok && monW(r) === 130, 'a1 分公司领导 10-03 本月进出给 9 月整月（进出 130 吨）：' + monW(r) + (r.ok ? '' : ' ' + r.msg));
  r = await call('bE', 'qBoot', { start: '2026-10-01', end: '2026-10-03', today: '2026-10-03', _fv: 2 });
  const k3 = r.ok && r.data.unitCost && r.data.unitCost.kpi;
  ok(k3 && k3.days === 30 && k3.outW === 30, 'a2 分公司领导 10-03 看板本月利润截到 9-30（天数 30、出库 30 吨）：' + (k3 ? 'days ' + k3.days + ' outW ' + k3.outW : (r.ok ? '无 kpi' : r.msg)));
  at('2026-10-07');
  r = await qs('bE', '2026-10-07');
  ok(r.ok && monW(r) === 130, 'a3 10-07（第 7 天）仍停在 9 月：' + monW(r));
  // b 组：8 日起照常
  at('2026-10-08');
  r = await qs('bE', '2026-10-08');
  ok(r.ok && monW(r) === 12, 'b1 10-08 分公司领导拿本月（进出 12 吨）：' + monW(r));
  r = await call('bE', 'qBoot', { start: '2026-10-01', end: '2026-10-08', today: '2026-10-08', _fv: 2 });
  const k8 = r.ok && r.data.unitCost && r.data.unitCost.kpi;
  ok(k8 && k8.days === 8 && k8.outW === 5, 'b2 10-08 看板本月利润到今天（天数 8、出库 5 吨）：' + (k8 ? 'days ' + k8.days + ' outW ' + k8.outW : (r.ok ? '无 kpi' : r.msg)));
  // c 组：越权反证——同一天换人、换单位、换岗位
  at('2026-10-03');
  r = await qs('bT', '2026-10-03');
  ok(r.ok && monW(r) === 12, 'c1 公司领导 10-03 照常拿本月：' + monW(r));
  r = await call('bT', 'qBoot', { start: '2026-10-01', end: '2026-10-03', today: '2026-10-03', _fv: 2 });
  ok(r.ok && !r.data.unitCost, 'c2 公司领导 qBoot 不走单位成本份（不受影响）');
  r = await qs('bR', '2026-10-03');
  ok(r.ok && monW(r) === 130, 'c3 贸易分公司领导（无 bookAll）同分公司领导设防，10-03 本月进出给 9 月整月（130 吨）：' + monW(r));
  r = await qs('bY', '2026-10-03');
  ok(r.ok && monW(r) === 12, 'c3b 贸易分公司领导带 bookAll（杨晓锋档）＝公司领导，10-03 拿本月：' + monW(r));
  r = await qs('sE', '2026-10-03');
  ok(r.ok && monW(r) === 12, 'c4 换岗位：同单位业务经理不走领导闸，拿本月：' + monW(r));
  S.users.find(u => u._id === 'bE').orgUnit = '公司领导';
  r = await qs('bE', '2026-10-03');
  ok(r.ok && monW(r) === 12, 'c5 换单位：同一人改到公司领导即拿本月：' + monW(r));
  S.users.find(u => u._id === 'bE').orgUnit = E;
  // 传上月以前的区间不被改写（只截「本月」窗口）
  r = await call('bE', 'qStock', { start: '2026-08-01', end: '2026-08-31' });
  ok(r.ok && monW(r) === 200, 'd1 10-03 分公司领导要 8 月整月照给 8 月：' + monW(r));

  // e 组（审核退回补口）：api 各读口——10-03 分公司领导停在 9-30（10-02 那车 7 吨入库看不到），公司领导、贸易分公司领导照常；10-08 分公司领导恢复
  const inW = r => Math.round(((r && r.ok ? r.data.specAgg : []) || []).reduce((s, x) => s + Number(x.inW || 0), 0) * 1000) / 1000;
  const lastPt = r => { const t = (r && r.ok ? r.data.trend : []) || []; return t.length ? t[t.length - 1] : {}; };
  const has7 = list => (list || []).some(o => Math.abs(Number(o.totalWeight || 0) - 7) < 1e-9);
  const ledIn = r => Math.round(((r && r.ok ? (r.data.pre || []).concat(r.data.cur || []) : [])).reduce((s, x) => s + Number(x.inW || 0), 0) * 1000) / 1000;
  const view = async (who, d) => {
    at(d);
    const st = await qs(who, d), od = await call(who, 'qOrders', {}), lg = await call(who, 'qLedger', { start: d.slice(0, 8) + '01', end: d });
    return { st: st, od: od, lg: lg };
  };
  const vE3 = await view('bE', '2026-10-03'), vT3 = await view('bT', '2026-10-03'), vR3 = await view('bR', '2026-10-03'), vY3 = await view('bY', '2026-10-03'), vE8 = await view('bE', '2026-10-08');
  ok(inW(vE3.st) === 300 && inW(vT3.st) === 307 && inW(vR3.st) === 300 && inW(vY3.st) === 307 && inW(vE8.st) === 307,
    'e1 qStock 按规格结存：分公司领导 10-03 入库累计 300（停在 9-30），公司领导 / 贸易 307，分公司 10-08 恢复 307：' + [inW(vE3.st), inW(vT3.st), inW(vR3.st), inW(vY3.st), inW(vE8.st)].join(' / '));
  ok(lastPt(vE3.st).date === '2026-09-30' && lastPt(vE3.st).tons === 270 && lastPt(vT3.st).tons === 272 && lastPt(vR3.st).date === '2026-09-30' && lastPt(vR3.st).tons === 270 && lastPt(vY3.st).tons === 272 && lastPt(vE8.st).date === '2026-10-08' && lastPt(vE8.st).tons === 272,
    'e2 qStock 在库走势：分公司领导 10-03 末点 9-30 / 270 吨，公司领导 / 贸易末点 272，分公司 10-08 末点 10-08 / 272：' + [vE3, vT3, vR3, vY3, vE8].map(v => lastPt(v.st).date + '/' + lastPt(v.st).tons).join(' '));
  const rec = v => (v.st.ok ? v.st.data.recent : []) || [];
  ok(!has7(rec(vE3)) && rec(vE3).some(o => Number(o.totalWeight) === 5) && has7(rec(vT3)) && !has7(rec(vR3)) && has7(rec(vY3)) && has7(rec(vE8)),
    'e3 qStock 最近几车：分公司领导 10-03 不见 10-02 那车入库（本单位 10-02 出库照见），公司领导 / 贸易见，10-08 恢复');
  const odl = v => (v.od.ok ? v.od.data : []) || [];
  ok(!has7(odl(vE3)) && odl(vE3).some(o => Number(o.totalWeight) === 5) && has7(odl(vT3)) && !has7(odl(vR3)) && has7(odl(vY3)) && has7(odl(vE8)),
    'e4 qOrders：分公司领导 10-03 拿不到 10-02 入库（本单位单照给），公司领导 / 贸易拿得到，10-08 恢复：' + [vE3, vT3, vR3, vY3, vE8].map(v => odl(v).length).join(' / '));
  ok(ledIn(vE3.lg) === 300 && vE3.lg.data.end === '2026-09-30' && ledIn(vT3.lg) === 307 && ledIn(vR3.lg) === 300 && vR3.lg.data.end === '2026-09-30' && ledIn(vY3.lg) === 307 && ledIn(vE8.lg) === 307,
    'e5 qLedger：分公司领导 10-03 止日 9-30、入库合计 300，公司领导 / 贸易 307，10-08 恢复 307：' + [vE3, vT3, vR3, vY3, vE8].map(v => ledIn(v.lg) + '@' + (v.lg.ok ? v.lg.data.end : v.lg.msg)).join(' '));
  at('2026-10-03');
  r = await call('bE', 'qUnitCost', { dates: ['2026-10-03'] });
  const sn3 = r.ok && r.data.snap && r.data.snap.dates ? r.data.snap.dates['2026-10-03'] : '';
  const rT = await call('bT', 'qUnitCost', { dates: ['2026-10-03'] });
  at('2026-10-08');
  const r8 = await call('bE', 'qUnitCost', { dates: ['2026-10-08'] });
  const sn8 = r8.ok && r8.data.snap && r8.data.snap.dates ? r8.data.snap.dates['2026-10-08'] : '';
  ok(sn3 === '2026-09-30' && sn8 === '2026-10-08' && !rT.ok,
    'e6 qUnitCost 时点：分公司领导 10-03 要今天给 9-30，10-08 给 10-08；公司领导本来就不走这口：' + sn3 + ' / ' + sn8 + ' / ' + (rT.ok ? '公司领导拿到了' : '公司领导拒'));
  at('2026-10-03');
  r = await call('bE', 'qBoot', { start: '2026-10-01', end: '2026-10-03', today: '2026-10-03', _fv: 2 });
  const okW = r.ok && r.data.unitCost && r.data.unitCost.kpi && r.data.unitCost.kpi.days === 30;
  ok(okW, 'e7 qBoot 单位成本份同口径（本月利润截到 9-30）');

  // f 组：AI——assistant 各意图、ai 云函数日报与快捷按钮
  process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
  require('module').Module._initPaths();
  const ROOTP = path.join(__dirname, '..');
  const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
  const aiX = load('cloudfunctions/ai/index.js');
  const dataX = require(path.join(ROOTP, 'cloudfunctions/ai/data.js'));
  const envOf = me => ({ asOf: () => '', orders: () => dataX.orders(), ownOrders: () => dataX.scopedOrders(me), prices: () => dataX.prices(), plans: () => dataX.scopedPlans(me) });
  const ask = async (who, intent, args, d) => { at(d); as(U[who]._openid); return asst.answer(Object.assign({}, U[who]), intent, args, d, envOf(U[who])); };
  const tx = x => String((x && x.text) || '');
  const A = {};
  for (const [who, d] of [['bE', '2026-10-03'], ['bT', '2026-10-03'], ['bR', '2026-10-03'], ['bY', '2026-10-03'], ['bE', '2026-10-08']]) {
    const k = who + d.slice(8);
    A[k] = { st: await ask(who, 'stock', {}, d), ho: await ask(who, 'holding', {}, d), bz: await ask(who, 'bizSummary', { period: 'month' }, d),
      mg: await ask(who, 'margin', { groupBy: 'spec', from: '2026-10-01', to: d }, d) };
  }
  const hoW = x => Math.round(((x && x.table) || []).reduce((s, y) => s + Number(y['在库吨'] || 0), 0) * 1000) / 1000;
  ok(/^截至 2026-09-30，全部规格在库 270\.000 吨/.test(tx(A.bE03.st)) && /^全部规格在库 272\.000 吨/.test(tx(A.bT03.st)) && /^截至 2026-09-30，全部规格在库 270\.000 吨/.test(tx(A.bR03.st)) && /^全部规格在库 272\.000 吨/.test(tx(A.bY03.st)) && /^全部规格在库 272\.000 吨/.test(tx(A.bE08.st)),
    'f1 AI 库存：分公司领导 10-03「截至 9-30 在库 270 吨」，公司领导 / 贸易 272，10-08 恢复：' + ['bE03', 'bT03', 'bR03', 'bY03', 'bE08'].map(k => tx(A[k].st).slice(0, 26)).join(' | '));
  ok(hoW(A.bE03.ho) === 270 && hoW(A.bT03.ho) === 272 && hoW(A.bR03.ho) === 270 && hoW(A.bY03.ho) === 272 && hoW(A.bE08.ho) === 272,
    'f2 AI 在库压款（各意图读单只到上月末）：在库吨 ' + ['bE03', 'bT03', 'bR03', 'bY03', 'bE08'].map(k => hoW(A[k].ho)).join(' / '));
  ok(/^2026-09-01 至 2026-09-30。.*销售 30\.000 吨/.test(tx(A.bE03.bz)) && /^本月（2026-10-01 至 2026-10-03）.*销售 5\.000 吨/.test(tx(A.bT03.bz)) && /^2026-09-01 至 2026-09-30。/.test(tx(A.bR03.bz)) && /^本月（2026-10-01 至 2026-10-03）/.test(tx(A.bY03.bz)) && /^本月（2026-10-01 至 2026-10-08）/.test(tx(A.bE08.bz)),
    'f3 AI 本月经营：分公司领导 10-03 给 9 月整月，公司领导 / 贸易给 10-01～10-03，10-08 恢复本月');
  console.log('DBGMG', JSON.stringify(['bE03','bT03','bR03','bY03','bE08'].map(k=>tx(A[k].mg).slice(0,40))));
  ok(/2026-09-01 至 2026-09-30：销售 30\.000 吨/.test(tx(A.bE03.mg)) && /^2026-10-01 至 2026-10-03：销售 5\.000 吨/.test(tx(A.bT03.mg)) && /^贸易分公司2026-09-01 至 2026-09-30：销售 30\.000 吨/.test(tx(A.bR03.mg)) && /^2026-10-01 至 2026-10-03：销售 5\.000 吨/.test(tx(A.bY03.mg)) && /2026-10-01 至 2026-10-08：销售 5\.000 吨/.test(tx(A.bE08.mg)),
    'f4 AI 毛利（本月 1 日到今天）：分公司领导 10-03 给 9 月整月，公司领导 / 贸易给本月，10-08 恢复');
  // ai 云函数：日报给分公司领导的「本周经营」、快捷按钮（本月经营）
  ['ailogs', 'aichecks', 'aipredicts', 'aidocs'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
  const daily = async (who, d) => { at(d); S.aidaily = [{ _id: d, day: d, status: 'done', aiOk: true, bands: [], advices: [], fund: {}, oldest: {}, market: '行情' }]; as(U[who]._openid); return aiX.main({ action: 'qDaily' }); };
  const quick = async (who, d) => { at(d); as(U[who]._openid); const q = await aiX.main({ action: 'quickList' }); return ((q.ok && q.data.quicks) || []).filter(x => x.key === 'month').map(x => x.label)[0] || ''; };
  // 10-05（周一）：原来本周窗口就是今天一天，月初设防后给 9 月整月
  const nE = await daily('bE', '2026-10-05'), nE8 = await daily('bE', '2026-10-13');
  const nT = await daily('bT', '2026-10-05');
  const ne = (nE.ok && nE.data.unitNote) || '', ne8 = (nE8.ok && nE8.data.unitNote) || '';
  ok(/^贸易分公司2026-09-01 至 2026-09-30销售 30\.000 吨/.test(ne) && /^贸易分公司本周销售 0\.000 吨/.test(ne8) && nT.ok && !nT.data.unitNote,
    'f5 AI 日报本周经营：分公司领导 10-05 给 9 月整月，10-13 恢复本周；公司领导不出单位那句：「' + ne + '」「' + ne8 + '」');
  const qE = await quick('bE', '2026-10-03'), qT = await quick('bT', '2026-10-03'), qR = await quick('bR', '2026-10-03'), qY = await quick('bY', '2026-10-03'), qE8 = await quick('bE', '2026-10-08');
  ok(qE === '9-01～9-30 经营' && qR === qE && qT === qY && qT && qT !== qE && qE8 === qT,
    'f6 AI 快捷按钮「本月经营」：分公司领导 10-03 写 9 月起止，公司领导 / 贸易原样，10-08 恢复：' + [qE, qT, qR, qY, qE8].join(' / '));

  // g 组：周报——分公司领导只给封存上一完整自然周，要本月段要不到；公司领导要本月照算
  const WR = require(path.join(ROOTP, 'cloudfunctions/api/weeklyreport.js'));
  // 问1081-34：周报闸改白名单，已撤的电商分公司领导必拒；周报这一组换现行集采分公司领导（a～f 组是看板／问答的隔离守卫，不经周报闸，仍用 E 样本）
  const WU = Object.assign({}, U.bE, { orgUnit: '集采分公司' });
  const wdeps = { today: '2026-10-03', asOfMs: Date.parse('2026-10-03T04:00:00Z'), readSnapshot: async () => null, loadSources: async () => { throw new Error('LOAD_SOURCES'); } };
  let wE = null; try { wE = await WR.serve(Object.assign({ status: 'active' }, WU), { period: { kind: 'month' } }, wdeps); } catch (e) { wE = { thrown: e.message }; }
  let wT = null; try { wT = await WR.serve(Object.assign({ status: 'active' }, U.bT), { period: { kind: 'month' } }, wdeps); } catch (e) { wT = { thrown: e.message }; }
  let wR = null; try { wR = await WR.serve(Object.assign({ status: 'active' }, U.bR), { period: { kind: 'month' } }, wdeps); } catch (e) { wR = { thrown: e.message }; }
  // 问094-6-13（用户定 A，不隐藏页签）：分公司领导本月不再只回上一完整周，而是读本单位实时现算（同公司级走 loadSources，按 orgUnit 隔开）；上周仍只读封存；自选一律拒
  let wL = null; try { wL = await WR.serve(Object.assign({ status: 'active' }, WU), { period: { kind: 'lastWeek' } }, wdeps); } catch (e) { wL = { thrown: e.message }; }
  let wC = null; try { wC = await WR.serve(Object.assign({ status: 'active' }, WU), { period: { kind: 'custom', start: '2026-10-01', end: '2026-10-03' } }, wdeps); } catch (e) { wC = { thrown: e.message }; }
  ok(wL && wL.code === 'WEEK_NOT_SEALED' && wL.period && wL.period.kind === 'lastWeek' && wL.period.current.join('～') === '2026-09-21～2026-09-27' && wC && wC.code === 'NO_PERMISSION',
    'g1 周报：分公司领导要上周只回封存的上一完整周（' + (wL && wL.period ? wL.period.kind + ' ' + wL.period.current.join('～') : JSON.stringify(wL)) + '），自选区间拒');
  ok(wE && wE.thrown === 'LOAD_SOURCES' && wT && wT.thrown === 'LOAD_SOURCES' && wR && wR.thrown === 'LOAD_SOURCES',
    'g1b 周报：本月三类领导都去实时现算（分公司领导按本单位隔开，不再只回上周）');
  // 问1081-34 反例：已撤的电商分公司领导取周报（上周、本月）一律 NO_PERMISSION，不读库、不出数
  let wG1 = null, wG2 = null;
  try { wG1 = await WR.serve(Object.assign({ status: 'active' }, U.bE, { orgUnit: '电商分公司' }), { period: { kind: 'lastWeek' } }, wdeps); } catch (e) { wG1 = { thrown: e.message }; }
  try { wG2 = await WR.serve(Object.assign({ status: 'active' }, U.bE, { orgUnit: '电商分公司' }), { period: { kind: 'month' } }, wdeps); } catch (e) { wG2 = { thrown: e.message }; }
  ok(wG1 && wG1.code === 'NO_PERMISSION' && !wG1.summary && wG2 && wG2.code === 'NO_PERMISSION' && !wG2.summary, 'g1c 周报：已撤的电商分公司领导上周／本月都 NO_PERMISSION、不出数');
  Date.now = realNow;

  if (!MUT) {
    const F = 'cloudfunctions/api/index.js';
    const muts = [
      ['M1 ucMonthAsOf 原样返回', { file: F, from: "return Number(d.slice(8, 10)) <= 7 ? ucShift(d.slice(0, 8) + '01', -1) : d;", to: 'return d;' }],
      ['M2 看板本月进出不接闸', { file: F, from: "if (asOf !== uTodayA && end >= uTodayA.slice(0, 8) + '01')", to: "if (false)" }],
      ['M3 本月利润、qUnitCost 时点（unitCostCalc 今天）不接闸', { file: F, from: "const today = week ? today0 : ucMonthAsOf(me, today0);", to: "const today = today0;" }],
      ['M4 qStock 按规格结存不截', { file: F, from: "}, uCut))\n      .match(notFutureDay(stDay))\n      .match(_.and([SA.ownerQ(_, ownS)].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程：看板库存只算自营，寄存货不混进来\n      .unwind('$items')", to: "}, {}))\n      .match(_.and([SA.ownerQ(_, ownS)].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程：看板库存只算自营，寄存货不混进来\n      .unwind('$items')" }],   // 2026-10-10 G2：按规格结存那条聚合在 uCut 之后多了「未来单不算在库」一道截止，变异把两道一起拿掉
      ['M5 qStock 在库走势取点到今天', { file: F, edits: [{ from: "ucYmdOk(d) && d <= uAsOf;", to: "ucYmdOk(d) && d <= uTodayA;" }, { from: "if (ucPointOk(d, uAsOf)) pts.push", to: "if (ucPointOk(d, uTodayA)) pts.push" }] }],
      ['M6 qStock 最近几车不截', { file: F, from: "&& !(uCut.date && !inUnit(me, o) && String(o.date || '') > uAsOf)", to: "" }],
      ['M7 qOrders 不截', { file: F, from: "if (uAsOf) rows = rows.filter(function (o) { return inUnit(me, o) || String(o.date || '') <= uAsOf; });", to: "" }],
      ['M8 qLedger 按今天吸附', { file: F, from: "const uAsOf = ucMonthAsOf(me, beijingToday());   // 10-04", to: "const uAsOf = beijingToday();   // 10-04" }],
      ['M9 AI ucMonthAsOf（tools2 镜像）原样返回', { file: 'cloudfunctions/ai/tools2.js', from: "return Number(d.slice(8, 10)) <= 7 ? core.ymdAdd(d.slice(0, 8) + '01', -1) : d;", to: 'return d;' }],
      ['M10 AI 各意图读单不截', { file: 'cloudfunctions/ai/assistant.js', from: "const t1 = unitBoss(me) ? T2.ucMonthAsOf(me, today) : today;", to: "const t1 = today;" }],
      ['M11 AI 库存时点按今天吸附', { file: 'cloudfunctions/ai/assistant.js', from: "if (UB) asOf = snapPt(asOf, T2.ucMonthAsOf(me, today));", to: "if (UB) asOf = snapPt(asOf, today);" }],
      ['M12 AI 经营期间按今天吸附', { file: 'cloudfunctions/ai/assistant.js', from: "const w = T2.unitSpan(r[0], r[1], T2.ucMonthAsOf(me, today));", to: "const w = T2.unitSpan(r[0], r[1], today);" }],
      ['M13 AI 毛利窗口按今天吸附', { file: 'cloudfunctions/ai/tools2.js', from: "[a, b] = unitSpan(a, b, ucMonthAsOf(me, today));", to: "[a, b] = unitSpan(a, b, today);" }],
      ['M14 AI 日报本周经营按今天吸附', { file: 'cloudfunctions/ai/index.js', from: "T2.unitSpan(core.ymdAdd(t0, -dow), t0, T2.ucMonthAsOf(me, t0))", to: "T2.unitSpan(core.ymdAdd(t0, -dow), t0, t0)" }],
      ['M15 AI 快捷按钮按今天吸附', { file: 'cloudfunctions/ai/index.js', from: "w = T2.unitSpan(a0, t0, T2.ucMonthAsOf(me, t0));", to: "w = T2.unitSpan(a0, t0, t0);" }],
      ['M17 AI 起日在设防后今天之后不退上月整月', { file: 'cloudfunctions/ai/tools2.js', from: "if (a > today) return [today.slice(0, 8) + '01', today];", to: "" }],
      ['M16 周报分公司领导不走封存周', { file: 'cloudfunctions/api/weeklyreport.js', from: "if (a.role === 'boss' && !OU.isFullUnit(ouC)) {", to: "if (false) {" }]
    ];
    for (const [name, m] of muts) {
      const c = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D880_MUT: JSON.stringify(m) }), encoding: 'utf8' });
      const red = c.status !== 0 && c.status !== 3;
      ok(red, '变异 ' + name + ' → ' + (red ? '变红（' + ((c.stdout.match(/❌ [a-g]\d(?= )/g) || []).join(' ')) + '）' : '没变红 status=' + c.status));
    }
  }
  console.log(bad ? '❌ d880 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d880 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('💥', e && e.stack); process.exit(1); });
