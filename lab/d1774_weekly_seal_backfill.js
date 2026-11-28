'use strict';
// d1774：定时封存顺带补封走势窗口里缺的周（线上封存集合为空，8 周走势全缺）。仅本地桩，云触发器与云库未验。
const fs = require('fs'), os = require('os'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..');
const WR = Object.assign({}, require('../cloudfunctions/api/weeklyreport'), require('../cloudfunctions/api/weeklyseal'));   // 计算在 weeklyreport.js，封存写库在 weeklyseal.js（问094-6-26）
let n = 0, bad = 0;
function ok(c, m) { n++; if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
function loadCopy(rel, from, to) {   // 把一份文件连同同目录依赖拷到临时目录，换掉一句再加载（做法同 d1768）
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd1774-')), src = path.join(ROOT, path.dirname(rel));
  fs.readdirSync(src).forEach(f => { if (/\.js$/.test(f)) fs.copyFileSync(path.join(src, f), path.join(dir, f)); });
  const p = path.join(dir, path.basename(rel)), t = fs.readFileSync(p, 'utf8');
  if (t.indexOf(from) < 0) throw new Error('撤修锚点不在 ' + rel);
  fs.writeFileSync(p, t.split(from).join(to));
  return { dir, file: p };
}

// ── 合成数据：2026-09-30（周三）跑定时，上周＝09-21～09-27；走势窗口 8 周＝08-03 起；另有窗口外 07-27 一周
const SPEC = 'Φ16×9000', TODAY = '2026-09-30', UNIT = '集采分公司';
const MONDAYS = ['2026-07-27', '2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21'];
const add = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400000).toISOString().slice(0, 10);
const ORDERS = [
  { _id: 'in1', code: 'IN1', mode: 'in', date: '2026-07-01', orgUnit: UNIT, items: [{ spec: SPEC, weight: 100, costAmount: 300000, costPrice: 3000, settled: true }] },
  { _id: 'in2', code: 'IN2', mode: 'in', date: '2026-08-31', orgUnit: UNIT, items: [{ spec: SPEC, weight: 50, costAmount: 175000, costPrice: 3500, settled: true }] }
].concat(MONDAYS.map((m, k) => ({ _id: 'out' + k, code: 'OUT' + k, mode: 'out', wbConfirmed: true, date: add(m, 2), orgUnit: UNIT, items: [{ spec: SPEC, weight: 3 + k, saleAmount: (3 + k) * 4000 }] })));
const src = rows => ({ rows, complete: true, stable: true });
const SOURCES = () => ({ orders: src(ORDERS), prices: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 2000000 }]),
  users: src([{ _id: 'b1', _openid: 'ob1', role: 'boss', orgUnit: UNIT, status: 'active' }]) });

function fakeDb(store) {
  return { collection: () => ({
    add: async ({ data }) => { if (store.some(x => x._id === data._id)) { const e = new Error('dup'); e.errCode = -502001; throw e; } store.push(data); },
    doc: id => ({ get: async () => ({ data: store.find(x => x._id === id) }) }) }) };
}
const reader = store => async (scope, week) => store.filter(x => x.scopeKey === scope && x.period.current[0] === week[0] && x.period.current[1] === week[1] && x.snapshotStatus === 'sealed').sort((a, b) => b.revision - a.revision)[0] || null;
const run = (W, store, o) => W.sealLastFullWeek(fakeDb(store), Object.assign({ today: TODAY, asOfMs: Date.parse('2026-09-30T02:15:00+08:00'), approvalHours: 24, loadSources: async () => SOURCES(), readSnapshot: reader(store) }, o || {}));
const weekOf = i => [add('2026-09-21', -7 * i), add('2026-09-27', -7 * i)];

(async () => {
  console.log('\n【d1774】定时封存补封走势窗口');
  console.log('\n── 一 空集合跑一次：8 周全封、从旧到新 ──');
  const store = [], r1 = await run(WR, store);
  ok(r1.ready === true && r1.sealed === 3 && r1.backfilled === 21 && r1.backfillDeferred === false && r1.blocked.length === 0, '上周 3 份（自营 role:boss＋集采＋本部，问1192-04），补封 21 份（7 周×3），无阻塞、未延后（实得 ' + JSON.stringify(r1) + '）');
  ok(store.length === 24, '集合共 24 份（实得 ' + store.length + '）');
  const seq = store.map(x => x.period.current[0]);
  ok(seq.slice(0, 3).every(w => w === weekOf(0)[0]) && seq.slice(3).every((w, i, a) => i === 0 || w >= a[i - 1]) && seq[3] === weekOf(7)[0] && seq[23] === weekOf(1)[0], '写入顺序：先上周，再从最旧一周到上周前一周递增（实得 ' + seq.join(',') + '）');
  const T = await WR.trendOf(reader(store), 'role:boss', TODAY, false), TU = await WR.trendOf(reader(store), 'unit:' + UNIT, TODAY, true);
  ok(T.points.length === 8 && T.points.every(p => p.sealed && p.profit && Number.isSafeInteger(p.profit.grossFen) && p.inv && Number.isSafeInteger(p.inv.bookValueFen)), '领导范围 trendOf 8 点全 sealed，利润与在库货值都有值');
  ok(TU.points.length === 8 && TU.points.every(p => p.sealed && p.profit && p.inv), '集采分公司范围 trendOf 8 点全 sealed');
  ok(T.points.every((p, i) => p.week[0] === weekOf(7 - i)[0]), '走势点周次从旧到新对齐窗口');

  console.log('\n── 二 手算核一周（08-24～08-30，窗口第 4 点）──');
  // 该周只有 OUT4：7 吨×4000 元；成本取 IN1 先进先出 7×3000。IN2 入库在 08-31，截止 08-30 不能算进去。
  // 销售 28000 元＝2,800,000 分；成本 21000 元＝2,100,000 分；毛利 700,000 分；出库 7000 毫吨。
  // 在库：IN1 100 吨 − 累计出库（3+4+5+6+7＝25）＝75 吨，货值 75×3000＝225000 元＝22,500,000 分；75000 毫吨。
  const doc = store.find(x => x.scopeKey === 'role:boss' && x.period.current[0] === '2026-08-24'), p4 = T.points[3];
  ok(p4.week[0] === '2026-08-24', '取到的是 08-24 那周');
  ok(doc.summary.saleFen === 2800000 && doc.summary.cogsFen === 2100000 && doc.summary.grossFen === 700000 && doc.summary.quantityMilli === 7000, '销售／成本／毛利／出库吨 与手算相等（实得 ' + [doc.summary.saleFen, doc.summary.cogsFen, doc.summary.grossFen, doc.summary.quantityMilli].join('／') + '）');
  ok(doc.inventory.bookValueFen === 22500000 && doc.inventory.quantityMilli === 75000 && doc.inventory.cutoff === '2026-08-30', '在库货值／吨／截止日 与手算相等，未混入 08-31 的入库（实得 ' + [doc.inventory.bookValueFen, doc.inventory.quantityMilli, doc.inventory.cutoff].join('／') + '）');
  ok(p4.profit.grossFen === 700000 && p4.inv.bookValueFen === 22500000, '走势点上同值');
  const prev = store.find(x => x.scopeKey === 'role:boss' && x.period.current[0] === '2026-08-17');
  ok(doc.inventoryComparison && doc.inventoryComparison.source === 'sealed' && doc.inventoryComparison.bookValueFen === 22500000 - prev.inventory.bookValueFen, '比较期接上刚补封的前一周（source=sealed，差额＝本周−前周）');
  const oldest = store.find(x => x.scopeKey === 'role:boss' && x.period.current[0] === weekOf(7)[0]);
  ok(oldest.inventoryComparison && oldest.inventoryComparison.source === 'recomputed', '最旧一周前面没有封存点 → 按现行口径重算（source=recomputed）');

  console.log('\n── 三 现状字段不封进补封周 ──');
  const bf = store.filter(x => x.backfill), real = store.filter(x => !x.backfill);
  ok(bf.length === 21 && real.length === 3, '21 份带 backfill 标记，上周 3 份是原路径、无标记');
  ok(bf.every(x => x.inventory.receivableFen === null && x.inventory.fundLimitFen === null && x.inventory.fundOccupancyPct === null), '补封周：未结清金额、额度、占用率为 null');
  ok(bf.every(x => !x.bottlenecks.some(b => ['SALE_SETTLEMENT_PENDING', 'APPROVAL_DELAYED', 'FUND_LIMIT_UNKNOWN'].includes(b.code))), '补封周：待结算单／等审批／额度未配置 三类瓶颈不封');
  ok(real.filter(x => x.scopeKey === 'role:boss').every(x => x.inventory.fundLimitFen === 200000000), '上周原路径领导范围的额度照旧有值（对照，未被误伤）');
  ok(bf.every(x => WR.sealedOk(x, x.scopeKey, x.period.current)), '补封周都过 snapshotValid／sealedOk');

  console.log('\n── 四 幂等、失败关闭、已有不覆盖、预算 ──');
  const before = JSON.stringify(store), r2 = await run(WR, store);
  ok(r2.sealed === 0 && r2.backfilled === 0 && r2.blocked.length === 0 && JSON.stringify(store) === before, '再跑一次：0 新封，集合逐字不变');
  const s2 = [], r3 = await run(WR, s2, { loadSources: async () => Object.assign(SOURCES(), { orders: { rows: ORDERS, complete: true, stable: false } }) });
  ok(r3.ready === false && r3.code === 'SOURCE_INCOMPLETE' && s2.length === 0, 'sources 不稳定：一条不封');
  const s3 = [], r4 = await run(WR, s3, { loadSources: async () => Object.assign(SOURCES(), { millstock: { rows: [], complete: false, stable: true } }) });
  ok(r4.ready === false && s3.length === 0, 'sources 不完整：一条不封');
  const s4 = [];
  await run(WR, s4, { budgetMs: -1 });   // 先造出「只有上周」
  const s5 = [];
  const pre = await WR.build({ sources: SOURCES(), today: add(weekOf(3)[1], 1), asOfMs: 1, period: { kind: 'lastWeek' }, scopeKey: 'role:boss' });
  await WR.sealSnapshot(fakeDb(s5), pre, 'role:boss', 1); s5[0].marker = 'KEEP';
  const keepRef = s5[0], keepJson = JSON.stringify(s5[0]), r5 = await run(WR, s5);
  ok(r5.ready === true && r5.blocked.length === 0 && s5.find(x => x === keepRef) && JSON.stringify(keepRef) === keepJson && s5.filter(x => x.scopeKey === 'role:boss' && x.period.current[0] === weekOf(3)[0]).length === 1, '中间一周已存在：不覆盖、不重复、不报阻塞');
  ok(r5.backfilled === 20 && s5.length === 24, '其余 20 份补齐，共 24 份（实得 ' + r5.backfilled + '／' + s5.length + '）');
  ok(s4.length === 3 && s4.every(x => !x.backfill), '预算用尽：上周照封，补封全部延后');
  const r6 = await run(WR, s4);
  ok(r6.backfilled === 21 && s4.length === 24, '下次运行接着补齐（续补）');
  const s6 = [], r7 = await run(WR, s6, { now: (t => () => (t += 4000))(0), budgetMs: 10000 });
  ok(r7.backfillDeferred === true && r7.backfilled > 0 && r7.backfilled < 21, '时间预算中途用尽：补了一部分（' + r7.backfilled + ' 份）、标延后');
  ok(s6.length === 3 + r7.backfilled && s6.filter(x => x.backfill).every(x => x.period.current[0] === weekOf(7)[0]), '延后时已补的是最旧的那一周（从旧到新的前缀）');

  console.log('\n── 五 撤修反证 ──');
  let c = loadCopy('cloudfunctions/api/weeklyseal.js', 'for (let i = TREND_WEEKS - 1; i >= 1; i--)', 'for (let i = 0; i >= 1; i--)');
  let st = []; let rr = await run(require(c.file), st);
  ok(!(rr.backfilled === 21 && st.length === 24), '撤修（不补封）→ 补封断言会红（实得补封 ' + rr.backfilled + '，共 ' + st.length + ' 份）');
  fs.rmSync(c.dir, { recursive: true, force: true });
  c = loadCopy('cloudfunctions/api/weeklyseal.js', 'sealSnapshot(db, backfillScrub(report, d.asOfMs), scope, 1)', 'sealSnapshot(db, report, scope, 1)');
  st = []; rr = await run(require(c.file), st);
  ok(!st.filter(x => x.period.current[0] < weekOf(0)[0]).every(x => x.inventory.fundLimitFen === null), '撤修（不洗现状字段）→ 补封周额度有值，「额度为 null」断言会红');
  fs.rmSync(c.dir, { recursive: true, force: true });
  c = loadCopy('cloudfunctions/api/weeklyseal.js', 'if (await d.readSnapshot(scope, w)) continue;\n', '');
  st = []; st.push(Object.assign({}, s5.find(x => x.marker)));
  rr = await run(require(c.file), st);
  ok(!(rr.ready === true && rr.blocked.length === 0), '撤修（不先看已有）→ 撞已有那周报阻塞，「不覆盖不报阻塞」断言会红（阻塞 ' + rr.blocked.length + '）');
  fs.rmSync(c.dir, { recursive: true, force: true });

  console.log('\n' + (bad ? '❌ 失败 ' + bad + ' 条' : '✅ 全过 ' + n + ' 条'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
