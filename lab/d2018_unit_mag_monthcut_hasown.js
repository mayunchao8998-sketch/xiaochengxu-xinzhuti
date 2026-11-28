// d2018 · 2026-10-16 两审补口：
//   1 G10 的 mag 在分公司／科室领导下置 0（不然 mag÷吨数＋门槛能反推每吨先进先出毛利）；站内 qPlanDoc 端到端 + ai／api／aitrade 三份同口径
//   2 aitrade 推送生产者给分公司领导算 G16 时做月初截断（月初头 7 天只看到上月末，同站内 remindFor）
//   3 patchCfg 校验键名只认自有键（constructor／toString 这类原型链名不收）
// 撤修反证（文件内做）：g10 去掉 unit 置 0；remind_scan 不截日期；patchCfg 改回 DEFS[k] 直取
'use strict';
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const F = require('./aitrade/fixtures');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ROOT = path.join(__dirname, '..');
const CFG = { lowProfit: 50, off: {} };
const PL = { status: 'ok', fifoGrossFen: -30000 }, G6 = { status: 'ok', wholeFen: 15600 };   // 30 吨：账面 −10/吨、整体 5.2/吨
const E = '仓储物流分公司', SPEC = 'Φ20×12000';

function pure(file, replace) {
  const m = load(file, replace ? { replace } : undefined);
  const u = m.g10(PL, G6, 30, CFG, { unit: true }), t = m.g10(PL, G6, 30, CFG, { unit: false });
  return { u, t };
}
async function planDoc(replace) {   // 站内端到端：仓储物流分公司领导、公司领导各开同一张待审计划
  const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10), ago = d => bj(Date.now() - d * 86400e3);
  const IN = (id, date, w, pr) => ({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'be', _openid: 'o-be', name: '仓储领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E }];
  S.orders = [IN('A', ago(30), 40, 1000), IN('B', ago(20), 25, 900), IN('C', ago(10), 60, 1010)];
  const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 30, quotePrice: 990 }];
  S.plans = [{ _id: 'P1', schemeCode: 'FA-P1', status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: E, customerName: '演练客户', projectName: '项目',
    address: '山西省运城市', planDate: bj(Date.now()), delivery: 'self', payMode: 'credit', rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }],
    totalWeight: 30, logs: [], createTime: new Date(Date.parse('2026-10-15T01:00:00Z')) }];
  S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
  const api = load('cloudfunctions/api/index.js', replace ? { replace } : undefined);
  const g = async who => { as(who); const r = await api.main({ action: 'qPlanDoc', id: 'P1' }); return r.ok ? (((r.data.plan.review || {}).remind || []).find(x => x.id === 'g10') || null) : { err: r.msg }; };
  return { be: await g('o-be'), b: await g('o-b') };
}
// —— 月初截断：用推送生产者看单位池进了哪些单 ——
const NOW1 = Date.parse('2026-10-03T02:00:00Z'), NOW2 = Date.parse('2026-10-12T01:00:00Z');
function loadScan(from, to) {
  const p = path.join(F.FN_DIR, 'remind_scan.js');
  if (!from) return require(p);
  let src = fs.readFileSync(p, 'utf8'); if (src.indexOf(from) < 0) throw new Error('反证没改到代码');
  src = src.replace(from, to);
  const tmp = path.join(F.FN_DIR, '__rev_remind_scan.js'); fs.writeFileSync(tmp, src);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
function seenIds(now, scan) {
  F.fresh();
  const R = require(path.join(F.FN_DIR, 'runtime', 'remind_stock.js'));
  const seen = [], orig = R.liveSpecs; R.liveSpecs = (os) => { (os || []).forEach(o => seen.push(o._id)); return null; };
  try {
    const O = (id, date, unit) => ({ _id: id, code: id, mode: 'out', date, voided: false, orgUnit: unit, items: [] });
    S.orders = [O('o-0930', '2026-09-30', E), O('o-1001', '2026-10-01', E), O('o-1002', '2026-10-02', E), O('o-other', '2026-09-29', '物流分公司')];
    S.users.forEach(u => { if (u._id === 'U-B3') u.orgUnit = E; });   // 夹具 B3 现为集采（寄存单位，不进库存提醒池）；本测要的是普通分公司领导，改成在用的仓储物流分公司
    S.plans = []; S.prices = [];
    (scan ? loadScan(scan[0], scan[1]) : loadScan()).plan({ orders: S.orders, plans: S.plans, prices: S.prices, users: S.users.filter(u => u._id === 'U-B3') }, now);
  } finally { R.liveSpecs = orig; }
  return seen.sort();
}
(async () => {
  console.log('\n【d2018】1 G10 mag 单位置 0');
  ['cloudfunctions/ai/remind_order.js', 'cloudfunctions/api/remind_order.js', 'cloudfunctions/aitrade/runtime/remind_order.js'].forEach(f => {
    const r = pure(f);
    ok(r.u && r.u.mag === 0 && r.u.impactFen === null && r.u.bookTon === null && r.u.wholeTon === null, f.split('/').slice(1).join('/') + '：分公司领导 g10 的 mag 为 0，impactFen／bookTon／wholeTon 均 null');
    ok(r.t && r.t.mag === Math.round((50 + 10) * 30 * 100) && r.t.bookTon === -10, f.split('/').slice(1).join('/') + '：公司领导 mag＝(门槛−账面)×吨×100＝' + (r.t && r.t.mag) + '、仍给 bookTon');
  });
  const e = await planDoc();
  ok(e.be && e.be.id === 'g10' && e.be.mag === 0 && e.be.bookTon === null && e.be.impactFen === null, '站内 qPlanDoc（o-be，P1 30 吨）：mag＝' + (e.be && e.be.mag) + '，无法反推每吨毛利');
  ok(e.b && e.b.mag > 0 && e.b.bookTon === -10, '站内 qPlanDoc（公司领导 o-b）：mag＝' + (e.b && e.b.mag) + '、bookTon＝' + (e.b && e.b.bookTon) + '（对照，非空转）');
  console.log('\n【d2018】2 aitrade 单位领导月初截断');
  const a = seenIds(NOW1), c = seenIds(NOW2);
  ok(a.join() === 'o-0930', '10-03（头 7 天）：进池的只有上月末前、本单位的 o-0930；实得 ' + a.join('、'));
  ok(c.join() === 'o-0930,o-1001,o-1002', '10-12（对照）：不截，本单位三单都进池；实得 ' + c.join('、'));
  console.log('\n【d2018】3 patchCfg 只认自有键');
  const m = load('cloudfunctions/ai/remind_order.js'), cur = {};
  ['cloudfunctions/ai/remind_order.js', 'cloudfunctions/api/remind_order.js', 'cloudfunctions/aitrade/runtime/remind_order.js'].forEach(f => {
    const mm = load(f);
    ok(mm.patchCfg(cur, { off: { constructor: true } }).ok === false && mm.patchCfg(cur, { off: { toString: true } }).ok === false && mm.patchCfg(cur, { constructor: 5 }).ok === false && mm.patchCfg(cur, { off: { lowProfit: true } }).ok === true,
      f.split('/').slice(1).join('/') + '：off.constructor／off.toString／顶层 constructor 都拒，off.lowProfit 照收');
  });
  console.log('\n── 撤修反证（应当出现 ❌）──');
  const lines = [], lg = console.log; console.log = x => lines.push(x);
  const r1 = pure('cloudfunctions/ai/remind_order.js', [{ from: 'mag: unit ? 0 : Math.round(', to: 'mag: Math.round(' }]);
  const s1 = seenIds(NOW1, ['const cut = t1 === asOf ? orders : orders.filter(', 'const cut = true ? orders : orders.filter(']);
  const m2 = load('cloudfunctions/ai/remind_order.js', { replace: [{ from: 'if (!Object.prototype.hasOwnProperty.call(DEFS, nk[j]) ||', to: 'if (!DEFS[nk[j]] ||' }] });
  console.log = lg;
  ok(r1.u.mag !== 0, '反证 1a：不置 0，分公司领导 mag＝' + r1.u.mag + '（应不为 0）');
  ok(s1.join() === 'o-0930,o-1001,o-1002', '反证 2：不截日期，头 7 天进池 ' + s1.join('、') + '（应含 o-1001、o-1002）');
  ok(m2.patchCfg(cur, { off: { constructor: true } }).ok === true, '反证 3：撤回后 off.constructor 混进来（应收下）');
  console.log(bad ? 'd2018：' + bad + ' 红' : 'd2018：全绿'); process.exit(bad ? 1 : 0);
})();
