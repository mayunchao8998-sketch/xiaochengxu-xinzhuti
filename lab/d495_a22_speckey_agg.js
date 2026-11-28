// d495 · 2026-10-03 V1-1 A2-2（Codex 任务书 §2 A2-2，审核 10-03）：结存 / 占用聚合按共享规格键合并，异字形不再失配
// 样本：同一规格五种写法入库（Φ/Ф、×/x/х、全角、空格＋mm）、负吨订正、出库用另一种写法、锁货计划用第三种写法；另一规格超卖（负库存）；1000 组上限。
// 核：客户现货（api qGuestStock、AI guestStockStrict 同一份）、提计划库存闸、闻喜库看库存、看板「已锁」旧形状。
// 反证（子进程，内存里改 stockagg.js）：K1 键退回原串 → 红；K2 guestView 按原串查占用 → 红；K3 组数上限不报错 → 红。
// 用法：node lab/d495_a22_speckey_agg.js        （D495_CHILD=1 不跑反证）
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
if (process.env.D495_PATCH) {   // 反证：只在内存里改 stockagg.js（api、ai 两份同改）
  const P = JSON.parse(process.env.D495_PATCH), rd = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = rd.apply(fs, arguments);
    if (/[\\/]stockagg\.js$/.test(String(f))) { const t = String(s); if (t.indexOf(P[0]) < 0) throw new Error('反证找不到原文'); return t.split(P[0]).join(P[1]); }
    return s;
  };
}
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const aiData = load('cloudfunctions/ai/data.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };

function seed(extraSpecs) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'w', _openid: 'o-w', name: '闻喜', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
  S.orders = [
    { _id: 'i1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ20×12000', weight: 100, pieces: 40 }] },
    { _id: 'i2', mode: 'in', date: '2026-09-02', items: [{ spec: 'Ф20х12000', weight: 50, pieces: 20 }] },          // 西里尔 Ф、х
    { _id: 'i3', mode: 'in', date: '2026-09-03', items: [{ spec: 'Φ２０×１２０００', weight: 10, pieces: 4 }] },      // 全角
    { _id: 'i4', mode: 'in', date: '2026-09-04', items: [{ spec: 'Φ20 × 12000mm', weight: 5, pieces: 2 }] },        // 空格、mm
    { _id: 'i5', mode: 'in', date: '2026-09-05', items: [{ spec: 'Φ20×12000', weight: -5, pieces: -2 }] },          // 负吨订正
    { _id: 'o1', mode: 'out', date: '2026-09-06', items: [{ spec: 'Φ20x12000', weight: 30, pieces: 12 }] },         // 拉丁 x
    { _id: 'v1', mode: 'in', date: '2026-09-06', voided: true, items: [{ spec: 'Φ20×12000', weight: 999 }] },
    { _id: 'd1', mode: 'direct', date: '2026-09-06', items: [{ spec: 'Φ20×12000', weight: 77 }] },
    // 超卖：Φ25 入 10、出 15（出库写 Ф25х12000）
    { _id: 'i6', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ25×12000', weight: 10, pieces: 3 }] },
    { _id: 'o2', mode: 'out', date: '2026-09-07', items: [{ spec: 'Ф25х12000', weight: 15, pieces: 5 }] },
    // Φ18：吨数最大的写法是西里尔 Ф18х9000（显示串 ≠ 规格键 Φ18×9000），锁货写 Φ18×9000 20 吨 → 可用 40
    { _id: 'i7', mode: 'in', date: '2026-09-01', items: [{ spec: 'Ф18х9000', weight: 50, pieces: 20 }] },
    { _id: 'i8', mode: 'in', date: '2026-09-02', items: [{ spec: 'Φ18×9000', weight: 10, pieces: 4 }] }];
  (extraSpecs || []).forEach((sp, i) => S.orders.push({ _id: 'x' + i, mode: 'in', date: '2026-09-01', items: [{ spec: sp, weight: 1 }] }));
  // 锁货计划写第三种：Ф20х12000 40 吨
  S.plans = [{ _id: 'pl1', schemeCode: 'JH1', mode: 'lock', status: 'locked', customerName: '演练客户', companyKey: '演练客户', rows: [{ spec: 'Ф20х12000', weight: 40, pieces: 16 }], createTime: new Date() },
    { _id: 'pl2', schemeCode: 'JH2', mode: 'lock', status: 'locked', customerName: '演练客户', companyKey: '演练客户', rows: [{ spec: 'Φ18×9000', weight: 20, pieces: 8 }], createTime: new Date() }];
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = [];
}
const sub = (spec, w) => call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-10-03',
  trucks: [{ truckNo: '晋A00001', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: spec, weight: w, quotePrice: 3300 }] }] });

(async () => {
  console.log('\n【d495】A2-2 结存 / 占用按规格键合并');
  // 手算 Φ20：入 100+50+10+5−5=160，出 30 → 结存 130；锁 40 → 客户可用 90。Φ25：10−15=−5（超卖，客户不出）
  seed();
  const g = await call('o-g', { action: 'qGuestStock' });
  const specs = (g.data && g.data.specs) || [];
  const r20 = specs.filter(x => /^Φ20/.test(x.spec));
  ok(g.ok && r20.length === 1 && Math.abs(r20[0].left - 90) < 1e-9 && r20[0].spec === 'Φ20×12000',
    '客户现货 Φ20 五种写法合成一行、可用 90 吨、显示原串 Φ20×12000（' + JSON.stringify(r20) + '）');
  ok(!specs.some(x => /^Φ25/.test(x.spec)), 'Φ25 超卖 −5 吨：客户看不到（入、出写法不同也扣得上）');
  const r18 = specs.filter(x => /18/.test(x.spec));
  ok(r18.length === 1 && r18[0].spec === 'Ф18х9000' && Math.abs(r18[0].left - 40) < 1e-9, 'Φ18 显示吨数最大的写法 Ф18х9000（≠ 键），锁货按键扣掉、可用 40（' + JSON.stringify(r18) + '）');
  // 2026-10-17 审核：B 组 S3（aab144ed）客户现货只给已锁合计，不再逐行下发计划原串；Φ20 锁 40＋Φ18 锁 20＝60
  ok(!('locked' in (g.data || {})) && g.data.lockedTotal === 60, '已锁只给合计 60 吨（Φ20 40＋Φ18 20），不下发逐行（实得 ' + (g.data && g.data.lockedTotal) + '）');
  let ai = null; try { ai = await aiData.guestStockStrict(); } catch (e) { ai = { err: e.message }; }
  ok(!!ai && !ai.err && JSON.stringify(ai) === JSON.stringify(g.data), 'AI 客户现货与 api 逐字段相同（stockagg 镜像同一份）');

  const n0 = S.plans.length;
  const r1 = await sub('Φ20x12000', 95);
  // 计划行规格由 normPlanRows 按品类、直径、定尺重拼（Φ20×12000），话里写计划行自己的规格
  ok(!r1.ok && /Φ20×12000 库存不足/.test(r1.msg || '') && /可用 90 吨/.test(r1.msg || '') && S.plans.length === n0, '提计划写 Φ20x12000 95 吨：按合并后可用 90 拦住（库里 Ф20х、全角、mm 各写法和锁货 Ф20х 都算进来）（' + (r1.msg || 'ok') + '）');
  const r2 = await sub('Φ２０×１２０００', 90);
  ok(r2.ok, '写全角 90 吨：正好够，放行（' + (r2.msg || 'ok') + '）');
  seed();
  const r3 = await sub('Φ25×12000', 1);
  ok(!r3.ok && /Φ25×12000 当前无库存/.test(r3.msg || ''), 'Φ25 超卖：提 1 吨拦住「当前无库存」（' + (r3.msg || 'ok') + '）');

  const w = await call('o-w', { action: 'qWenxiStock' });
  const wl = (w.data || []);
  const w20 = wl.filter(x => /^Φ20/.test(x.spec)), w25 = wl.filter(x => /^Φ25/.test(x.spec));
  ok(w.ok && w20.length === 1 && w20[0].weight === 130 && w20[0].spec === 'Φ20×12000' && w25.length === 1 && w25[0].weight === -5,
    '闻喜库看库存：Φ20 一行 130 吨、Φ25 一行 −5 吨（' + JSON.stringify(wl.map(x => [x.spec, x.weight])) + '）');

  const bt = await call('o-b', { action: 'qBoot', start: '2026-09-01', end: '2026-10-03' });
  const L = (bt.data && bt.data.locked) || {};
  ok(bt.ok && JSON.stringify(L) === JSON.stringify({ 'Φ20×12000': { w: 40, p: 16 }, 'Ф18х9000': { w: 20, p: 8 } }), '看板「已锁」键并到 specKey 后挂在库存行的显示串上（2026-10-10 F2 A2；库存页不动）：' + JSON.stringify(L));

  // 组数上限：原串组数到 1000 失败关闭；999 照常
  const many = n => Array.from({ length: n }, (_, i) => 'Φ' + (100 + i) + '×12000');
  seed(many(1000 - 9));   // 样本里入出库已有 9 种原串（Φ20 五种、Φ25 两种、Φ18 两种；作废、直发不进聚合）
  const cnt = new Set(S.orders.filter(o => o.voided !== true && (o.mode === 'in' || o.mode === 'out')).map(o => o.items[0].spec)).size;
  const gMax = await call('o-g', { action: 'qGuestStock' });
  seed(many(1000 - 9 - 1));
  const cnt2 = new Set(S.orders.filter(o => o.voided !== true && (o.mode === 'in' || o.mode === 'out')).map(o => o.items[0].spec)).size;
  const gOk = await call('o-g', { action: 'qGuestStock' });
  ok(cnt === 1000 && !gMax.ok && cnt2 === 999 && gOk.ok, '原串 1000 组：客户现货失败关闭（' + (gMax.msg || 'ok') + '）；999 组照常（' + [cnt, cnt2, gOk.msg] + '）');

  // 源码：api 里库存闸、超卖复核、恢复、实发多发都按规格键查
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  ok(!/left\[r\.spec\]|left\[sp\]|left\[spec\]|reserved\[spec\]|oldBy\[String\(it\.spec/.test(src), 'api 里不再按原串查 left / reserved / oldBy');

  if (!process.env.D495_CHILD) {
    console.log('\n反证（内存里改 stockagg.js，必须红）');
    const CASES = [
      ['K1 规格键退回原串', ["function key(s) { return specKey(String(s === null || s === undefined ? '' : s)); }", "function key(s) { return String(s === null || s === undefined ? '' : s); }"]],
      ['K2 guestView 按原串查占用', ['const rv = reserved[r.key || key(spec)] || { w: 0, p: 0 };', 'const rv = reserved[spec] || { w: 0, p: 0 };']],
      ['K3 组数到上限不报错', ["function tooMany(n, what) { if (n >= GROUP_MAX) {", 'function tooMany(n, what) { if (false) {']]
    ];
    CASES.forEach(([name, p]) => {
      let rc = 0;
      try { cp.execFileSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D495_CHILD: '1', D495_PATCH: JSON.stringify(p) }), stdio: 'pipe' }); } catch (e) { rc = e.status || 1; }
      ok(rc !== 0, name + ' → 红（rc=' + rc + '）');
    });
  }
  console.log(bad ? '\n❌ d495 有 ' + bad + ' 条没过' : '\n✅ d495 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
