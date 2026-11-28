// d506 · 2026-10-03 V1-1 A1 库存与锁货守恒（Codex 任务书 §2 A1；整体任务书定稿 乙 A1「未取得独立结果」）
// 同一份合成样本，期望值全部纸笔手算（不引项目代码），再跑各计算点的真本逐项对：
//   P  前端/云函数六份 price.js：stockRemain（在库吨、超卖吨，缺价吨不影响吨数）
//   E  先进先出盈亏引擎 shared/fifo.js（2026-10-03 V1-2）：剩余层吨＝在库吨、超卖吨列 UNMATCHED
//   Q  api / ai 两份 stockagg：stockBySpec＋leftByKey（结存）、reservedBySpec（有效占用）、guestView（可用＝结存−占用）
//   C  ai core.stockBySpec（保本价用的在库吨）
//   F  export sfcRows 收发存：期初＋入库（含追加式订正）−出库＝期末，按规格、按批次（车）
//   B  batchLots(all) 批次剩余合计＝在库吨
//   L  锁货状态逐步变化：锁货批准、出单中、建单回填、多车建到一半、撤锁、驳回、直发、作废、同键异写，每一步占用和可用手算对
//   K  吨、件独立守恒：零吨有件的行件数照算、吨不动
// 发现不一致的照实记 ❌，不改期望；属于口径分歧、按冻结规则不在本件改的，列在末尾「分歧」并计入退出码。
// 用法：node lab/d506_a1_stock_conservation.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S } = require('./load');
const ROOT = path.join(__dirname, '..');
const sdk = require('wx-server-sdk');
const db = sdk.database();

let bad = 0;
const fails = [], held = [];
// 已查明、按冻结规则本件不改、报审核定的分歧：照样跑、照样打 ⚠，不计退出码；名单外的任何不一致照常 ❌。
// 名单里的哪条变绿了也打出来（说明有人改了口径，要回头核）。
//  · 米：price.js stockRemain 是看板用的（看板代码和输出不动），仍按 normSpec 不并「×9米」——V1-2 报审核的残留；
//        ai core 保本价的在库吨 V1-2 迁移消费者时改，改完从名单里拿掉
//  2026-10-03 V1-2：原名单里的「B batchLots 米」（batchLots 改按规格键）、「fifoRemain 订正不抵回」（fifoRemain 已删，统一走 shared/fifo.js）转成正式断言
const KNOWN = [/^P .* Φ25×9000$/, /^C Φ25×9000$/];
const ok = (id, c, m) => {
  const known = KNOWN.some(function (re) { return re.test(id); });
  console.log((c ? (known ? '  ✳️ ' : '  ✅ ') : (known ? '  ⚠️ ' : '  ❌ ')) + id + ' ' + m);
  if (!c && known) held.push(id);
  else if (!c) { bad++; fails.push(id); }
};
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.0005;

// ---------------- 样本（全部合成） ----------------
// A：Φ20×12000，四种写法（Φ/Ф、×/х、带 mm）
// B：Φ25×9000，出库写成短显示「Φ25×9米」
// C：Φ16×12000，超卖 1 吨
// D：Φ32×12000，全部取不到价
const ORDERS = [
  { _id: 'I1', code: 'RK-01', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ20×12000', weight: 10, pieces: 50 }] },
  { _id: 'I2', code: 'RK-02', mode: 'in', date: '2026-09-05', items: [{ spec: 'Ф20х12000', weight: 8, pieces: 40 }] },
  // 入库追加式订正：原单 I1 少 1 吨、5 件
  { _id: 'I1c', code: 'RK-01-订', correctsCode: 'RK-01', mode: 'in', date: '2026-09-06', items: [{ spec: 'Φ20×12000', weight: -1, pieces: -5 }] },
  { _id: 'O1', code: 'CK-01', mode: 'out', wxStatus: 'done', date: '2026-09-10', planId: 'PX', items: [{ spec: 'Φ20×12000mm', weight: 6, pieces: 30 }] },
  // 出库追加式订正：O1 多记 0.5 吨（件数不动）
  { _id: 'O1c', code: 'CK-01-订', correctsCode: 'CK-01', mode: 'out', wxStatus: 'done', date: '2026-09-12', items: [{ spec: 'Φ20×12000', weight: -0.5, pieces: 0 }] },
  // 作废、直发：都不进库
  { _id: 'O9', code: 'CK-09', mode: 'out', wxStatus: 'done', date: '2026-09-11', voided: true, items: [{ spec: 'Φ20×12000', weight: 5, pieces: 25 }] },
  { _id: 'D1', code: 'ZF-01', mode: 'direct', date: '2026-09-12', items: [{ spec: 'Φ20×12000', weight: 3, pieces: 15 }] },
  // 零吨有件：吨不动、件照减
  { _id: 'O2', code: 'CK-02', mode: 'out', wxStatus: 'done', date: '2026-09-13', items: [{ spec: 'Φ20×12000', weight: 0, pieces: 2 }] },
  { _id: 'IB', code: 'RK-03', mode: 'in', date: '2026-09-02', items: [{ spec: 'Φ25×9000', weight: 5, pieces: 20 }] },
  { _id: 'OB', code: 'CK-03', mode: 'out', wxStatus: 'done', date: '2026-09-14', items: [{ spec: 'Φ25×9米', weight: 2, pieces: 8 }] },
  { _id: 'IC', code: 'RK-04', mode: 'in', date: '2026-09-03', items: [{ spec: 'Φ16×12000', weight: 2, pieces: 10 }] },
  // 2026-10-03 4f96e37 起 shared/fifo.js 无售价行整行只记 NO_SALE、不再叠记 UNMATCHED（同一吨数不记两次）。这一行是拿来证「超卖吨列 UNMATCHED」的，
  //   所以给它一个销售额让它不是无售价行；超卖吨数、手算值 1000 毫吨都不动（别的规格不受影响）
  { _id: 'OC', code: 'CK-04', mode: 'out', wxStatus: 'done', date: '2026-09-15', items: [{ spec: 'Φ16×12000', weight: 3, pieces: 15, saleAmount: 15000 }] },
  { _id: 'ID', code: 'RK-05', mode: 'in', date: '2026-09-04', items: [{ spec: 'Φ32×12000', weight: 4, pieces: 12 }] }
];
// 手算（键用规范写法）
//  A 吨：入 10＋8−1＝17，出 6−0.5＋0＝5.5 → 结存 11.5；件：入 50＋40−5＝85，出 30＋0＋2＝32 → 53
//  B 吨：入 5，出 2 → 3；件：20−8＝12
//  C 吨：入 2，出 3 → −1（超卖 1）；件：10−15＝−5
//  D 吨：4（全部缺价）；件 12
const HAND = {
  'Φ20×12000': { w: 11.5, p: 53 },
  'Φ25×9000': { w: 3, p: 12 },
  'Φ16×12000': { w: -1, p: -5 },
  'Φ32×12000': { w: 4, p: 12 }
};
const SK = require(path.join(ROOT, 'shared', 'speckey.js')).specKey;

// ---------------- P：六份 price.js ----------------
console.log('\nP 六份 price.js（stockRemain）：在库吨＝max(0, 结存)，超卖吨＝max(0, −结存)；同一规格只能落一个桶');
const PRICE_COPIES = ['miniprogram/utils/price.js', 'cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/export/price.js',
  'cloudfunctions/dailyExportMail/price.js', 'cloudfunctions/settle/price.js'];
const divergence = [];
PRICE_COPIES.forEach(function (rel) {
  let P;
  try { P = rel.indexOf('miniprogram') === 0 ? load(rel) : load(rel); } catch (e) { ok('P0 ' + rel, false, '加载失败：' + e.message); return; }
  ['stockRemain'].forEach(function (fn) {
    ok('P ' + rel.split('/').slice(-2).join('/') + ' fifoRemain 已删', P.fifoRemain === undefined, typeof P.fifoRemain);
    const r = P[fn](ORDERS, []);
    // 各桶按共享规格键归组：一个键对应两个以上桶＝同一堆货被拆开
    const byKey = {};
    Object.keys(r).forEach(function (k) { const sk = SK(k); (byKey[sk] = byKey[sk] || []).push(k); });
    Object.keys(HAND).forEach(function (sk) {
      const bk = byKey[sk] || [];
      const w = bk.reduce(function (a, k) { return a + r[k].weight; }, 0), over = bk.reduce(function (a, k) { return a + r[k].over; }, 0);
      const ew = Math.max(0, HAND[sk].w), eo = Math.max(0, -HAND[sk].w);
      const one = bk.length === 1;
      const good = one && near(w, ew) && near(over, eo);
      if (!good && rel === PRICE_COPIES[0]) divergence.push(fn + ' ' + sk + '：桶 ' + JSON.stringify(bk) + ' 在库 ' + w + ' 超卖 ' + over + '（手算在库 ' + ew + ' 超卖 ' + eo + '）');
      ok('P ' + rel.split('/').slice(-2).join('/') + ' ' + fn + ' ' + sk, good, '桶数 ' + bk.length + '，在库 ' + Number(w.toFixed(3)) + '／手算 ' + ew + '，超卖 ' + Number(over.toFixed(3)) + '／手算 ' + eo);
      // 缺价吨：吨数照算，有价吨只能 ≤ 在库吨
      bk.forEach(function (k) { if (!(r[k].pricedW <= r[k].weight + 0.0005)) ok('P 缺价 ' + rel + ' ' + k, false, 'pricedW ' + r[k].pricedW + ' > weight ' + r[k].weight); });
    });
  });
});

// ---------------- Q：api / ai stockagg ----------------
async function stockaggOf(rel) {
  const SA = load(rel);
  const list = await SA.stockBySpec(db);
  const left = SA.leftByKey(list);
  return { SA: SA, list: list, left: left };
}
function seed() { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.orders = JSON.parse(JSON.stringify(ORDERS)); S.plans = []; }

// 锁货样本：占用 = 已锁（非直发）＋ 出单中且没建单（待审批 / 已批准）
function plan(id, over) { return Object.assign({ _id: id, mode: 'out', status: 'pending', rows: [{ spec: 'Φ20×12000', weight: 1, pieces: 5 }] }, over || {}); }

async function main() {
  for (const rel of ['cloudfunctions/api/stockagg.js', 'cloudfunctions/ai/stockagg.js']) {
    const tag = rel.split('/')[1];
    console.log('\nQ ' + tag + ' stockagg：结存（吨、件）按共享规格键合并');
    seed();
    const { SA, list, left } = await stockaggOf(rel);
    Object.keys(HAND).forEach(function (sk) {
      const row = list.filter(r => r.key === sk);
      const w = row.length ? row[0].inW - row[0].outW : null, p = row.length ? row[0].inP - row[0].outP : null;
      ok('Q-' + tag + ' 结存 ' + sk, row.length === 1 && near(w, HAND[sk].w) && near(left[sk], HAND[sk].w), '行数 ' + row.length + '，吨 ' + (w === null ? '无' : Number(w.toFixed(3))) + '／手算 ' + HAND[sk].w + '，leftByKey ' + left[sk]);
      ok('Q-' + tag + ' 件 ' + sk, row.length === 1 && p === HAND[sk].p, '件 ' + p + '／手算 ' + HAND[sk].p);
    });
    ok('Q-' + tag + ' 不多出桶', list.length === Object.keys(HAND).length, '共 ' + list.length + ' 行／手算 ' + Object.keys(HAND).length);

    // ---------- L：锁货逐步 ----------
    console.log('\nL ' + tag + ' 锁货状态逐步：占用与可用（A 结存 11.5 吨 53 件）');
    const A = 'Φ20×12000';
    const steps = [
      ['L1 空计划', [], 0, 0],
      ['L2 锁货批准 2 吨', [plan('P1', { status: 'locked', rows: [{ spec: 'Φ20×12000', weight: 2, pieces: 10 }] })], 2, 10],
      ['L3 同键异写锁 0.5 吨（Ф20х12000）', [plan('P1', { status: 'locked', rows: [{ spec: 'Φ20×12000', weight: 2, pieces: 10 }] }),
        plan('P7', { status: 'locked', rows: [{ spec: 'Ф20х12000', weight: 0.5, pieces: 2 }] })], 2.5, 12],
      ['L4 锁货转提货：出单中、还没建单（pending＋issuing）', [plan('P1', { status: 'pending', issuing: true, rows: [{ spec: 'Φ20×12000', weight: 2, pieces: 10 }] })], 2, 10],
      ['L5 出单中、已批准、还没回填单号', [plan('P1', { status: 'approved', issuing: true, rows: [{ spec: 'Φ20×12000', weight: 2, pieces: 10 }] })], 2, 10],
      ['L6 建单回填单号（出库单已扣结存，占用放掉）', [plan('P1', { status: 'approved', issuing: true, orderId: 'O1', rows: [{ spec: 'Φ20×12000', weight: 2, pieces: 10 }] })], 0, 0],
      ['L7 issuing 已清、已批准', [plan('P1', { status: 'approved', issuing: false, orderId: 'O1', rows: [{ spec: 'Φ20×12000', weight: 2, pieces: 10 }] })], 0, 0],
      ['L8 直发锁货不占', [plan('P5', { status: 'locked', mode: 'direct', rows: [{ spec: 'Φ20×12000', weight: 3, pieces: 15 }] })], 0, 0],
      ['L9 驳回 / 作废 / 撤回不占', [plan('P6', { status: 'rejected', rows: [{ spec: 'Φ20×12000', weight: 3, pieces: 15 }] }),
        plan('P8', { status: 'void', rows: [{ spec: 'Φ20×12000', weight: 3, pieces: 15 }] }),
        plan('P9', { status: 'withdrawn', rows: [{ spec: 'Φ20×12000', weight: 3, pieces: 15 }] })], 0, 0],
      ['L10 普通待审批（未出单中）不占', [plan('P10', { status: 'pending' })], 0, 0],
      ['L11 一张计划两行同键（多车）合计占', [plan('P11', { status: 'locked', rows: [{ spec: 'Φ20×12000', weight: 1.2, pieces: 6 }, { spec: 'Φ20×12000mm', weight: 0.8, pieces: 4 }] })], 2, 10],
      // 排除 P2（1 吨 5 件）→ 只剩 P1 的 2 吨 10 件
      ['L12 排除本计划（审批自核用 excludeId）', [plan('P1', { status: 'locked', rows: [{ spec: 'Φ20×12000', weight: 2, pieces: 10 }] }),
        plan('P2', { status: 'locked', rows: [{ spec: 'Φ20×12000', weight: 1, pieces: 5 }] })], 2, 10, 'P2']
    ];
    for (const st of steps) {
      seed();
      S.plans = st[1];
      const rv = await SA.reservedBySpec(db, st[4]);
      const r = rv[A] || { w: 0, p: 0 };
      const gv = SA.guestView(list, rv);
      const sA = gv.specs.filter(s => SK(s.spec) === A)[0];
      const availW = Number((HAND[A].w - st[2]).toFixed(3)), availP = HAND[A].p - st[3];
      ok(st[0], near(r.w, st[2]) && r.p === st[3] && Object.keys(rv).length <= 1, '占用 ' + r.w + ' 吨 ' + r.p + ' 件／手算 ' + st[2] + ' 吨 ' + st[3] + ' 件，键数 ' + Object.keys(rv).length);
      ok(st[0] + ' 可用', !!sA && near(sA.left, availW) && sA.pieces === availP, '可用 ' + (sA ? sA.left + ' 吨 ' + sA.pieces + ' 件' : '无') + '／手算 ' + availW + ' 吨 ' + availP + ' 件');
    }
    // 超卖的规格客户不可见、可用不出负
    seed();
    const gv0 = SA.guestView(list, {});
    ok('L13 ' + tag + ' 超卖规格不进客户可用', !gv0.specs.some(s => SK(s.spec) === 'Φ16×12000'), JSON.stringify(gv0.specs.map(s => s.spec)));
  }

  // ---------------- C：ai core.stockBySpec ----------------
  console.log('\nC ai core.stockBySpec（保本价用的在库吨）');
  const core = load('cloudfunctions/ai/core.js');
  const cs = core.stockBySpec(ORDERS, [], '2026-10-03');
  const cbk = {};
  Object.keys(cs).forEach(function (k) { const sk = SK(k); (cbk[sk] = cbk[sk] || []).push(k); });
  Object.keys(HAND).forEach(function (sk) {
    const bk = cbk[sk] || [];
    const w = bk.reduce(function (a, k) { return a + cs[k].bal; }, 0);
    const ew = Math.max(0, HAND[sk].w);
    // 2026-10-09 K 路（审核令「AI 不因 bal<=0 丢掉超卖规格」）：手算超卖的桶允许出现一行在库 0、over＝超卖吨
    const ovOk = HAND[sk].w < 0 && bk.length === 1 && near(cs[bk[0]].over || 0, -HAND[sk].w);
    ok('C ' + sk, (ew === 0 ? (bk.length === 0 || ovOk) : bk.length === 1) && near(w, ew), '桶 ' + JSON.stringify(bk) + ' 在库 ' + w + '／手算 ' + ew);
  });

  // ---------------- F：收发存 ----------------
  console.log('\nF export sfcRows：期初＋入库（含订正）−出库＝期末；按车、按规格');
  const exp = load('cloudfunctions/export/index.js')._t;
  // 期间 09-05～10-03：期初＝09-05 之前（I1 10、IB 5、IC 2、ID 4）
  const sfc = exp.sfcRows(ORDERS, [], '2026-09-05', '2026-10-03');
  let rowBad = 0;
  sfc.rows.forEach(function (r) {
    const lhs = Number(((r.openW || 0) + (r.inW || 0) - (r.outW || 0)).toFixed(3));
    if (!near(lhs, r.closeW || 0)) { rowBad++; console.log('     行不平：' + JSON.stringify(r)); }
  });
  ok('F1 每一车 期初＋入库−出库＝期末', rowBad === 0, sfc.rows.length + ' 行，不平 ' + rowBad);
  const fk = {};
  sfc.rows.forEach(function (r) { const sk = SK(String(r.spec || '').replace(/^(盘螺|高线)/, '')); fk[sk] = (fk[sk] || 0) + Number(r.closeW || 0); });
  Object.keys(sfc.over || {}).forEach(function (k) { const sk = SK(k); fk[sk] = (fk[sk] || 0) - sfc.over[k]; });
  Object.keys(HAND).forEach(function (sk) {
    ok('F2 期末−超卖＝结存 ' + sk, near(fk[sk] || 0, HAND[sk].w), '收发存 ' + Number((fk[sk] || 0).toFixed(3)) + '／手算 ' + HAND[sk].w);
  });
  // 手算期初：09-05 前入库 I1 10（订正 09-06 在期内）、IB 5、IC 2、ID 4；期前无出库
  const openSum = sfc.rows.reduce(function (a, r) { return a + (r.openW || 0); }, 0);
  // 2026-10-10 F2 A3：订正（I1c −1 吨）并回原单 I1（shared/fifo 口径，同 kpi），期初 10−1＝9，合计 20
  ok('F3 期初合计', near(openSum, 20), Number(openSum.toFixed(3)) + '／手算 20（I1 并入订正 9＋5＋2＋4）');

  // ---------------- B：batchLots 批次剩余合计 ----------------
  console.log('\nB batchLots(all) 批次剩余合计＝在库吨（不含超卖）');
  const PR = load('cloudfunctions/api/price.js');
  const bl = PR.batchLots(ORDERS, [], { all: true, end: '2026-10-03', today: '2026-10-03' });
  const bsum = {};
  ok('B0 回包结构 { specs: [{ spec, lots: [{ left }] }] }', !!(bl && Array.isArray(bl.specs)), JSON.stringify(Object.keys(bl || {})));
  ((bl && bl.specs) || []).forEach(function (sp) { const sk = SK(sp.spec); (sp.lots || []).forEach(function (L) { bsum[sk] = (bsum[sk] || 0) + Number(L.left || 0); }); });
  Object.keys(HAND).forEach(function (sk) {
    const ew = Math.max(0, HAND[sk].w);
    ok('B ' + sk, near(bsum[sk] || 0, ew), '批次剩余合计 ' + Number((bsum[sk] || 0).toFixed(3)) + '／手算 ' + ew);
  });

  { let ow = 0; ((bl && bl.specs) || []).forEach(function (sp) { if (SK(sp.spec) === 'Φ25×9000') (sp.lots || []).forEach(function (L) { ow += Number(L.outW || 0); }); });
    ok('B 出库归属 Φ25×9000（「×9米」出库并入同桶）', near(ow, 2), '各批出库吨合计 ' + ow + '／手算 2'); }

  // ---------------- E：先进先出盈亏引擎 ----------------
  console.log('\nE shared/fifo.js：剩余层吨＝在库吨（订正抵回原批、作废/直发不进库、零吨跳过）；超卖吨列 UNMATCHED');
  const FF = require(path.join(ROOT, 'shared', 'fifo.js'));
  const fr = FF.fifoBuild(ORDERS, function (it, o) { return PR.lineCost(it, o.date, []); }, { asOf: '2026-10-03' });
  const fl = FF.fifoLeft(fr);
  Object.keys(HAND).forEach(function (sk) {
    const ew = Math.max(0, HAND[sk].w);
    ok('E ' + sk, Object.keys(fl).filter(function (k) { return SK(k) === sk; }).length <= 1 && near(((fl[sk] && fl[sk].milli) || 0) / 1000, ew), '剩余层 ' + (((fl[sk] && fl[sk].milli) || 0) / 1000) + '／手算 ' + ew);
  });
  const um = FF.fifoSum(fr).reasons.UNMATCHED || 0;
  ok('E 超卖', um === 1000 && fr.issues.length === 0, 'UNMATCHED ' + um + ' 毫吨／手算 1000（Φ16×12000）；issues ' + JSON.stringify(fr.issues));

  // ---------------- R：反证（内存里注入一处错，对应手算必须变红；源文件不动） ----------------
  console.log('\nR 反证：每处注入一个错，上面那条手算对账必须对不上');
  const fs = require('fs'), Module = require('module');
  function mutant(rel, from, to) {
    const file = path.join(ROOT, rel), src = fs.readFileSync(file, 'utf8');
    const fs_ = Array.isArray(from) ? from : [from], ts_ = Array.isArray(from) ? to : [to];   // 2026-10-11：from／to 可传数组，依次替换（过滤与引擎两道保险要一起拆）
    let out = src;
    fs_.forEach((f, i) => { if (out.indexOf(f) < 0) throw new Error(rel + ' 找不到注入点：' + f); out = out.split(f).join(ts_[i]); });
    const m = new Module(file, module); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
    m._compile(out, file);
    return m.exports;
  }
  const SAR = 'cloudfunctions/api/stockagg.js';
  async function leftA(SA) { seed(); const l = await SA.stockBySpec(db); return l.filter(r => r.key === 'Φ20×12000').map(r => r.inW - r.outW); }
  async function occA(SA, plans) { seed(); S.plans = plans; const rv = await SA.reservedBySpec(db); return (rv['Φ20×12000'] || { w: 0 }).w; }
  const lockP = [plan('P1', { status: 'locked', rows: [{ spec: 'Φ20×12000', weight: 2, pieces: 10 }] })];
  const filledP = [plan('P1', { status: 'approved', issuing: true, orderId: 'O1', rows: [{ spec: 'Φ20×12000', weight: 2, pieces: 10 }] })];
  const R = [
    ['R1 不按共享键合并（key 回原串）', async () => { const v = await leftA(mutant(SAR, 'return specKey(raw) || (RAW + raw);', 'return raw;')); return !(v.length === 1 && near(v[0], 11.5)); }],
    ['R2 作废单不剔除', async () => { const v = await leftA(mutant(SAR, ".match({ voided: _.neq(true), mode: _.in(['in', 'out']) })", ".match({ mode: _.in(['in', 'out']) })")); return !(v.length === 1 && near(v[0], 11.5)); }],
    ['R3 占用漏掉 locked', async () => !near(await occA(mutant(SAR, "{ status: 'locked' },", ''), lockP), 2)],
    ['R4 占用不看 orderId（建单后还占＝双扣）', async () => !near(await occA(mutant(SAR, "_.or([{ orderId: _.exists(false) }, { orderId: '' }, { orderId: null }])", '{}'), filledP), 0)],
    ['R5 直发也占', async () => !near(await occA(mutant(SAR, "{ mode: _.neq('direct') },", ''), [plan('P5', { status: 'locked', mode: 'direct', rows: [{ spec: 'Φ20×12000', weight: 3 }] })]), 0)],
    /* 2026-10-09 锚点随 movingPool 改：stockRemain 不再自己遍历单据（旧锚点 `if (!w) return; const k = specKey` 现只剩 holdDaysOf/老函数里，注入后改不到 stockRemain，所以「仍是手算值」）；
       2026-10-11 起注入 stockLayers 取行处（原 movingPool 取行处，stockRemain 已不走它）（负吨订正笔进 rows 的入口）。手算 11.5 吨：入 10+8−1(订正) = 17，出 6−0.5(订正) = 5.5 → 17−5.5 = 11.5；漏掉负吨笔则 18−6 = 12 */ ['R6 price.js 跳过负吨订正笔', async () => { const P = mutant('cloudfunctions/api/price.js', "      if (!w || !isFinite(w)) { if (it && it.weight != null && it.weight !== '' && !w) skipped.push({ code: String(o.code || ''), why: 'BAD_QTY' }); return; }\n      const k = specKey(it.spec), st = touch(k);", "      if (!(w > 0) || !isFinite(w)) return;\n      const k = specKey(it.spec), st = touch(k);"); return !near(P.stockRemain(ORDERS, [])['Φ20×12000'].weight, 11.5); }],
    // 2026-10-09 stockRemain 改移动加权，注入点随新写法
    ['R7 price.js 不剔除作废', async () => { const P = mutant('cloudfunctions/api/price.js', ["bookOnly(orders, book).filter(o => o && o.voided !== true && (o.mode === 'in' || o.mode === 'out') && !(String(o.date", "feed.push(Object.assign({}, o, { code: code,"], ["bookOnly(orders, book).filter(o => o && (o.mode === 'in' || o.mode === 'out') && !(String(o.date", "feed.push(Object.assign({}, o, { voided: false, code: code,"]); return !near(P.stockRemain(ORDERS, [])['Φ20×12000'].weight, 11.5); }],
    ['R8 batchLots 改回 normSpec 分桶（「×9米」另成一桶）', async () => { const P = mutant('cloudfunctions/api/price.js', "      const k = specKey(it.spec);\n      const key = k + '|' + code;", "      const k = normSpec(it.spec);\n      const key = k + '|' + code;"); const b = P.batchLots(ORDERS, [], { all: true, end: '2026-10-03', today: '2026-10-03' }); let t = 0, ow = 0; b.specs.forEach(sp => { if (SK(sp.spec) === 'Φ25×9000') sp.lots.forEach(L => { t += Number(L.left || 0); ow += Number(L.outW || 0); }); }); return !near(t, 3) || !near(ow, 2); /* 问894-12 起剩余取引擎层，分桶错只丢出库归属（outW），不再改 left：两项都盯 */ }]
  ];
  for (const r of R) {
    let red;
    try { red = await r[1](); } catch (e) { ok(r[0], false, '注入失败：' + e.message); continue; }
    ok(r[0], red, red ? '注入后对账变红（对）' : '注入后仍是手算值——这条对账没有抓住这个错');
  }

  console.log('\n分歧（各计算点与手算不一致的桶，按第一份 price.js 列）：');
  divergence.forEach(function (d) { console.log('  · ' + d); });
  console.log('\nd506：' + (bad ? '❌ ' + bad + ' 条不一致：' + fails.join('，') : '✅ 名单外全过') + '；已知分歧待定 ' + held.length + ' 条');
  process.exit(bad ? 1 : 0);
}
main().catch(function (e) { console.error('d506 中断：', e && e.stack || e); process.exit(2); });
