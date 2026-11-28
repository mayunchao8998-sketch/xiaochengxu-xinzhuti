// 演练 d763 · R6 Q1 分桶键统一 specKey（2026-10-04，审核按缺陷修）
// ① 「×12米」写法：看板 stockRemain、期末结存 balAsOf、库龄 holdDaysOf、均价 avgAsOf、FIFO、利润页 buildStock、AI stockBySpec、周报——
//    Φ20 同一桶、同 9 吨、桶数相同；审批卡 calcPL 库龄、AI 批前风险 / 成交记录按规格键配上。
// ② 没有「米」的数据：各函数输出和改前（基线 bb30a1c）逐项相同（specKey 对不带米的串＝normSpec）。
// ③ 静态：几处摘不出来的调用点（AI 助手、云函数 remOf、导出 / 邮件 avgOf）用规格键；显示仍用原规格串。
// 退出码：任一项不对 → 1。
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..');
const BASE_SHA = 'bb30a1c';   // R6 Q1 改前
const CF = p => path.join(ROOT, 'cloudfunctions', p);
let n = 0, bad = 0;
function ok(cond, msg) { n++; if (!cond) bad++; console.log((cond ? '  ✅ ' : '  ❌ ') + msg); }
const J = v => JSON.stringify(v);
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.0005;

function load(root) {
  const C = p => path.join(root, 'cloudfunctions', p);
  return {
    PRICE: require(C('api/price.js')), KPI: require(C('api/kpi.js')), FIFO: require(C('api/fifo.js')),
    PLPL: require(C('api/planpl.js')), AI: require(C('ai/core.js')), WR: require(C('api/weeklyreport.js')),
    profit: () => require(path.join(root, 'lab', 'mpload.js')).mkPage('pages/profit/index.js', { call: async () => [] })
  };
}
const NOW = load(ROOT);
const { specKey } = require(CF('api/speckey.js'));
const PRAW = [
  { date: '2026-09-01', spread: 103, createTime: '2026-09-01T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3600 }, { diameter: 25, category: '螺纹钢', mill: 3650 }, { diameter: 18, category: '螺纹钢', mill: 3620 }] },
  { date: '2026-09-18', spread: 103, createTime: '2026-09-18T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3700 }] }
];
const prices = NOW.PRICE.expandPrices(PRAW);
const S20 = '螺纹钢Φ20×12000', M20 = '螺纹钢Φ20×12米';
const TODAY = '2026-10-04';

// ---------- ① 「×12米」：九吨一桶 ----------
console.log('\n【d763】① Φ20「×12000」与「×12米」同一桶（9 吨）');
const A = [
  { _id: 'a1', code: 'IN-A1', mode: 'in', date: '2026-09-02', party: 'FAKE_甲厂', items: [{ spec: S20, weight: 10 }] },
  { _id: 'a2', code: 'IN-A2', mode: 'in', date: '2026-09-20', party: 'FAKE_甲厂', items: [{ spec: M20, weight: 3, settled: true, costPrice: 3650, costAmount: 10950 }] },
  { _id: 'a3', code: 'OUT-A3', mode: 'out', wxStatus: 'done', date: '2026-09-25', party: 'FAKE_客一', items: [{ spec: M20, weight: 3, salePrice: 3900, saleAmount: 11700 }] },
  { _id: 'a4', code: 'OUT-A4', mode: 'out', wxStatus: 'done', date: '2026-10-02', party: 'FAKE_客一', items: [{ spec: '螺纹钢φ20x12000', weight: 1, salePrice: 3950, saleAmount: 3950 }] }
];
const k20 = specKey(S20);
const REM = NOW.PRICE.stockRemain(A, prices);
const BAL = NOW.KPI.balAsOf(A, '9999-12-31');
const HOLD = NOW.PRICE.holdDaysOf(A);
const AVG = NOW.KPI.avgAsOf(A, prices, '9999-12-31');
const R = NOW.FIFO.fifoBuild(A, (it, o) => NOW.PRICE.lineCost(it, o.date, prices));
const LEFT = NOW.FIFO.fifoLeft(R);
const PST = {}; NOW.profit().buildStock(A, prices).forEach(x => { PST[x.spec] = x; });
const AIS = NOW.AI.stockBySpec(A, prices, TODAY);
const WK = NOW.WR.build({ sources: {
  orders: { complete: true, stable: true, rows: A }, prices: { complete: true, stable: true, rows: PRAW },
  plans: { complete: true, stable: true, rows: [] }, users: { complete: true, stable: true, rows: [] },
  millstock: { complete: true, stable: true, rows: [{ _id: 'CONFIG', fundBatches: [{ id: 'b1', date: '2026-09-01', amount: 100000 }] }] } },
  period: { kind: 'custom', start: '2026-09-01', end: TODAY }, today: TODAY, asOfMs: Date.parse(TODAY + 'T12:00:00+08:00') });
const tons = {
  '看板 stockRemain': (REM[k20] || {}).weight, 'balAsOf 期末结存': BAL[k20], 'FIFO 剩余层': ((LEFT[k20] || {}).milli || 0) / 1000,
  '利润页 buildStock': (PST[k20] || {}).bal, 'AI stockBySpec': (AIS[k20] || {}).bal, '周报 quantityMilli': WK.ready ? WK.inventory.quantityMilli / 1000 : null
};
ok(Object.values(tons).every(v => near(v, 9)), 'Φ20 在库 9 吨六处相同：' + Object.keys(tons).map(k => k + '=' + tons[k]).join('　'));
const buckets = {
  '看板 stockRemain': Object.keys(REM).length, 'balAsOf': Object.keys(BAL).filter(k => Math.abs(BAL[k]) > 0.0005).length,
  'holdDaysOf': Object.keys(HOLD).length, 'avgAsOf': Object.keys(AVG).length, 'FIFO': Object.keys(LEFT).length,
  '利润页 buildStock': Object.keys(PST).length, 'AI stockBySpec': Object.keys(AIS).length
};
ok(Object.values(buckets).every(v => v === 1), '桶数各处都是 1：' + Object.keys(buckets).map(k => k + '=' + buckets[k]).join('　'));
ok(HOLD[k20] !== undefined && AVG[k20] !== undefined, 'holdDaysOf / avgAsOf 的桶键＝规格键 ' + k20);
// 审批卡：计划行写「×12米」，库龄按规格键取到（和写 ×12000 的同一张卡同数）
const DAY = '2026-10-08';
const plM = NOW.PLPL.calcPL({ delivery: 'self', rows: [{ spec: M20, weight: 2, quotePrice: 3900 }] }, prices, DAY, HOLD);
const plS = NOW.PLPL.calcPL({ delivery: 'self', rows: [{ spec: S20, weight: 2, quotePrice: 3900 }] }, prices, DAY, HOLD);
ok(plM.capText === plS.capText && Number(String(plM.capText).replace(/,/g, '')) > 0, '审批卡资金成本：「×12米」行=' + plM.capText + '　「×12000」行=' + plS.capText + '（库龄按规格键取到，不是 0）');
// AI 批前风险：计划 9 吨「×12米」不报缺货；成交记录按规格键配上
const risk = NOW.AI.approveRisk({ rows: [{ spec: M20, weight: 9, quotePrice: 3900 }], stock: AIS, fundLimit: null, fundUsed: 0 });
ok(!risk.some(h => h.rule === 'short_stock'), 'AI 批前风险：「×12米」9 吨不报缺货（' + (risk.map(h => h.rule).join('、') || '无命中') + '）');
const hist = NOW.AI.dealHistory(A, S20, 'FAKE_客一', 10);
ok(hist.all.length === 2 && hist.sameParty.length === 2, 'AI 成交记录：按 ×12000 查到两种写法的出库 ' + hist.all.length + ' 条（同客户 ' + hist.sameParty.length + ' 条）');
// 显示照旧用原规格串：利润页、AI 桶里的 spec 字段是规格键，单据行原串不改
ok(A[1].items[0].spec === M20 && A[2].items[0].spec === M20, '单据行原规格串不改（显示、留痕、导出照旧用原串）');

// ---------- ② 没有「米」：改前改后逐项相同 ----------
console.log('\n② 没有「米」的数据：改前（' + BASE_SHA + '）与改后逐项相同');
const B = [
  { _id: 'b1', code: 'IN-B1', mode: 'in', date: '2026-09-02', party: 'FAKE_甲厂', items: [{ spec: S20, weight: 10 }, { spec: '螺纹钢Φ25×12000', weight: 6, settled: true, costPrice: 3600, costAmount: 21600 }] },
  { _id: 'b2', code: 'IN-B2', mode: 'in', date: '2026-09-19', party: 'FAKE_乙厂', items: [{ spec: '螺纹钢φ20x12000', weight: 4 }, { spec: '螺纹钢Φ18×9000', weight: 5 }] },
  { _id: 'b3', code: 'IN-B2C', correctsCode: 'IN-B2', mode: 'in', date: '2026-09-21', items: [{ spec: '螺纹钢Φ18×9000', weight: -1, settled: true, costPrice: 0, costAmount: -3500 }] },
  { _id: 'b4', code: 'OUT-B4', mode: 'out', wxStatus: 'done', date: '2026-09-10', party: 'FAKE_客一', payStatus: 'paid', items: [{ spec: S20, weight: 4, salePrice: 3800, saleAmount: 15200 }] },
  { _id: 'b5', code: 'OUT-B5', mode: 'out', wxStatus: 'done', date: '2026-09-28', party: 'FAKE_客二', items: [{ spec: '螺纹钢 Φ20×12000', weight: 3.5, salePrice: 3900, saleAmount: 13650 }, { spec: '螺纹钢Φ25×12000', weight: 2, salePrice: 3950, saleAmount: 7900 }] },
  { _id: 'b6', code: 'DIR-B6', mode: 'direct', date: '2026-09-15', party: 'FAKE_客二', items: [{ spec: '螺纹钢Φ25×12000', weight: 6, salePrice: 3800, saleAmount: 22800 }] },
  { _id: 'b7', code: 'OUT-B7', mode: 'out', wxStatus: 'done', date: '2026-10-03', party: 'FAKE_客一', items: [{ spec: '螺纹钢Φ18×9000', weight: 5, salePrice: 3850, saleAmount: 19250 }] },
  { _id: 'b8', code: 'IN-B8', mode: 'in', date: '2026-09-05', voided: true, items: [{ spec: S20, weight: 99 }] }
].filter(o => !o.voided);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd763-'));
try {
  const tar = path.join(tmp, 'b.tar');
  cp.execFileSync('git', ['archive', '-o', tar, BASE_SHA, 'miniprogram', 'cloudfunctions/api', 'cloudfunctions/ai', 'lab/mpload.js'], { cwd: ROOT });
  cp.execFileSync('tar', ['-xf', tar, '-C', tmp]);
  const OLD = load(tmp);
  const plan = { delivery: 'self', rows: [{ spec: S20, weight: 2.5, quotePrice: 3901 }, { spec: '螺纹钢φ20x12000', weight: 1, quotePrice: 3899 }, { spec: '螺纹钢Φ18×9000', weight: 3, quotePrice: 3888 }] };
  function run(L) {
    const ps = L.PRICE.expandPrices(PRAW);
    const hold = L.PRICE.holdDaysOf(B);
    const ais = L.AI.stockBySpec(B, ps, TODAY);
    return {
      stockRemain: L.PRICE.stockRemain(B, ps), holdDaysOf: hold,
      'balAsOf 09-20': L.KPI.balAsOf(B, '2026-09-20'), 'balAsOf 末': L.KPI.balAsOf(B, '9999-12-31'),
      'avgAsOf 09-30': L.KPI.avgAsOf(B, ps, '2026-09-30'), 'avgAsOf 末': L.KPI.avgAsOf(B, ps, '9999-12-31'),
      periodKpi: L.KPI.periodKpi(B, ps, '2026-09-01', '2026-09-30'), monthKpi: L.KPI.monthKpi(B, ps, '2026-09-30'),
      calcPL: L.PLPL.calcPL(plan, ps, '2026-10-08', hold),
      'AI stockBySpec': ais, 'AI dealHistory': L.AI.dealHistory(B, '螺纹钢 Φ20×12000', 'FAKE_客二', 10),
      'AI approveRisk': L.AI.approveRisk({ rows: plan.rows.concat([{ spec: '螺纹钢Φ25×12000', weight: 9, quotePrice: 3000 }]), stock: ais, fundLimit: 100000, fundUsed: 20000 }),
      '利润页 buildStock': L.profit().buildStock(B, ps)
    };
  }
  const before = JSON.parse(J(run(OLD))), after = JSON.parse(J(run(NOW)));
  let items = 0;
  // 2026-10-09 均价改移动加权（杨总 Φ12×12000 案，3b246c58；看板 avgAsOf 同改为用户 10-09 令）：这几项的「值」随算法合法改变，
  //   逐值对照改由 d1092 承担；本条只管规格键分桶，故这几项比桶键（规格集合）相同，不比值。
  const ALGO_1009 = { stockRemain: 1, 'avgAsOf 09-30': 1, 'avgAsOf 末': 1, periodKpi: 1, monthKpi: 1, 'AI stockBySpec': 1 };
  Object.keys(before).forEach(k => {
    const a = before[k], b = after[k];
    const cnt = a && typeof a === 'object' ? Object.keys(a).length : 1;
    items += cnt;
    // 利润页 buildStock 已改 FIFO 剩余层（返回增加 balMilli / batches[].age / est 等字段，批次也随 FIFO 层变）：本条只管规格键分桶，故只比规格集合与各规格在库吨
    if (k === '利润页 buildStock') { const sig = arr => J((arr || []).map(x => [x.spec, x.bal]).sort()); ok(sig(a) === sig(b) && cnt > 0, k + '：' + cnt + ' 项规格集合与在库吨相同（批次明细随 FIFO 层改，不比）'); return; }
    // 10-09 夜用户定看板毛利统一 FIFO：periodKpi/monthKpi 新增 gSale、pendSale 两个字段（计毛利收入、待核收入），10-10 终审 P1-3 再新增 basis（booking／merged），键比较时去掉这些新增
    const NEWK = (k === 'periodKpi' || k === 'monthKpi') ? { gSale: 1, pendSale: 1, basis: 1, noAvgCoil: 1, noAvgCoilD: 1 } : {};   // noAvgCoil：问820 盘螺磅差注（待核逐单注明），也是新增字段
    // 2026-10-09 K 路（Codex 10-10 §一 在库吨，审核令）：AI stockBySpec 不再丢超卖规格（在库 0、带 over），超卖桶是新增口径，比桶键时去掉在库 0 的超卖桶
    const OVK = k === 'AI stockBySpec' ? x => !((b[x] || {}).bal > 0.0005) && (b[x] || {}).over > 0 : () => false;
    // 问1305-44：approveRisk 文案数字改按界面规矩写（元 2 位＋千分位、吨 3 位）。分桶本身（哪几条、哪条规则）与改前逐项相同；文案则照新格式逐字钉死，格式退回（去千分位／3 位截成 1 位）断言必红
    if (k === 'AI approveRisk') {
      const rules = x => J(x.map(h => h.rule));
      const EXPECT = ['螺纹钢Φ18×9000 计划 3.000 吨，在库只有 0.000 吨', '螺纹钢Φ25×12000 报价 3,000.00 低于保本价 3,614.40（每吨少 614.40）', '螺纹钢Φ25×12000 计划 9.000 吨，在库只有 4.000 吨'];
      ok(rules(a) === rules(b) && cnt > 0, k + '：' + cnt + ' 项命中规则与改前逐项相同');
      ok(J(b.map(h => h.text)) === J(EXPECT), k + '：文案照新格式逐字相同（元千分位 2 位、吨 3 位）' + (J(b.map(h => h.text)) === J(EXPECT) ? '' : '　实际=' + J(b.map(h => h.text))));
      const bad1 = b.map(h => h.text.replace(/,/g, '')), bad2 = b.map(h => h.text.replace(/(\d+\.\d)\d+/g, '$1'));
      ok(J(bad1) !== J(EXPECT) && J(bad2) !== J(EXPECT), k + '：反证——去掉千分位、或 3 位截成 1 位，逐字钉都会红');
      return;
    }
    if (ALGO_1009[k]) { ok(J(Object.keys(a || {}).sort()) === J(Object.keys(b || {}).filter(x => !NEWK[x] && !OVK(x)).sort()) && cnt > 0, k + '：' + cnt + ' 项桶键相同（值随 10-09 移动加权／统一 FIFO 改，不比）'); return; }
    // 问894-9：balAsOf 取 stockLayers 在库毫吨，超卖不记负（进 overM）；故「改前」的负结存按 0 比，其余规格逐项相同；且必须真有负数被抹零，防成空对空
    if (k === 'balAsOf 末') { const a0 = {}; Object.keys(a).forEach(x => { a0[x] = Math.max(0, a[x]); }); ok(J(a0) === J(b) && Object.keys(a).some(x => a[x] < 0) && cnt > 0, k + '：' + cnt + ' 项逐项相同（超卖规格改前 −1 吨现按 0，问894-9）'); return; }
    ok(J(a) === J(b) && cnt > 0, k + '：' + cnt + ' 项逐项相同' + (J(a) === J(b) ? '' : '　改前=' + J(a).slice(0, 160) + '　改后=' + J(b).slice(0, 160)));
  });
  ok(items > 30, '对照项不是空对空（共 ' + items + ' 项）');
  // 2026-10-09 晚 Codex 第六节（审核加）：授权改了值的几项补手算数值断言。Φ25×12000 只有 09-02 结算入 6 吨 @3600＝21,600，
  //   09-28 出 2 吨（直发 6 吨不进库）→ 在库 4 吨 × 3600＝14,400；9 月出库成本这一档＝2 × 3600＝7,200；截月末均价 3600。
  const k25 = NOW.PRICE.specKey('螺纹钢Φ25×12000'), r25 = after.stockRemain[k25] || {};
  ok(r25.weight === 4 && r25.pricedW === 4 && r25.cost === 14400, 'Φ25×12000 在库 4 吨／14,400（实得 ' + r25.weight + '／' + r25.cost + '）');
  ok(Math.abs((after['avgAsOf 末'][k25] || 0) - 3600) < 1e-9, 'Φ25×12000 截末均价 3600（实得 ' + after['avgAsOf 末'][k25] + '）');
  const only25 = B.filter(o => (o.items || []).some(it => NOW.PRICE.specKey(it.spec) === k25)).map(o => Object.assign({}, o, { items: o.items.filter(it => NOW.PRICE.specKey(it.spec) === k25) }));
  const p25 = NOW.KPI.periodKpi(only25, NOW.PRICE.expandPrices(PRAW), '2026-09-01', '2026-09-30');
  ok(p25.outCost === 7200 && p25.noAvgW === 0, 'Φ25×12000 9 月出库成本 7,200、待核 0（实得 ' + p25.outCost + '／' + p25.noAvgW + '）');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

// ---------- ③ 静态：摘不出来的调用点 ----------
console.log('\n③ 调用点（静态）');
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SITES = [
  ['lab/legacy_moving_pool.js', /key: specKey\(it\.spec\)[\s\S]*?const k = r\.key;\n\s*const g = map\[k\] \|\| \(map\[k\] = \{ inW: 0/, 'stockRemain 桶键（10-09 晚起在 movingPool 拆行时取 specKey）'],
  ['miniprogram/utils/price.js', /function holdDaysOf\(orders\) \{[^\n]*\n[^\n]*stockLayers\(orders, \[\], stockCutDay\(\)\)\.specs;/, 'holdDaysOf 桶键（问894-2 起取引擎层，桶键由 stockLayers 的 specKey 定）'],
  ['miniprogram/utils/price.js', /const k = specKey\(it\.spec\);\n\s*const key = k \+ '\|' \+ code;/, 'batchLots 桶键（2026-10-11 起 stockRemain 走 stockLayers，在库桶键同取 specKey）'],
  ['miniprogram/utils/kpi.js', /^(?![\s\S]*normSpec\(it\.spec\))/, 'kpi.js 不再按 normSpec 分桶'],
  ['miniprogram/utils/planpl.js', /hold && hold\[specKey\(r\.spec\)\]/, 'calcPL 库龄键'],
  ['miniprogram/pages/profit/index.js', /const k = L\.key;\n\s*if \(!groups\[k\]\) groups\[k\] = \{ spec: k,/, '利润页 buildStock 桶键（FIFO 层的 L.key，由 fifoBuild 按 specKey 分桶）'],
  ['cloudfunctions/ai/core.js', /const k = specKey\(it\.spec\);[^\n]*\n\s*if \(!map\[k\]\) map\[k\] = \{ spec: k/, 'AI stockBySpec 桶键'],
  ['cloudfunctions/ai/assistant.js', /calcPL\([^\n]*\{ \[specKey\(s\)\]/, 'AI 助手 calcPL 库龄键'],
  ['cloudfunctions/api/index.js', /const k = PRICE\.specKey\(it\.spec\), lc = PRICE\.lineCost/, '云函数 remOf 桶键'],
  ['cloudfunctions/export/index.js', /rem\[specKey\(spec\)\]/, '导出 avgOf 键'],
  ['cloudfunctions/dailyExportMail/exportCore.js', /rem\[specKey\(spec\)\]/, '日报邮件 avgOf 键']
];
SITES.forEach(([f, re, what]) => ok(re.test(src(f)), what + '（' + f + '）'));
ok(!/W\.doc\.avg|doc\.avg\[/.test(src('cloudfunctions/ai/assistant.js')), 'AI 助手不再有均价取键（问770 成本类均价全撤，原「均价键」检查点随之取消，反证不得复活）');
const fnText = (t, name) => { const a = t.indexOf('function ' + name + '('); return a < 0 ? '' : t.slice(a, t.indexOf('\n}', a) + 2); };
const nsNow = fnText(src('miniprogram/utils/specs.js'), 'normSpec');
const nsOld = fnText(cp.execFileSync('git', ['show', BASE_SHA + ':miniprogram/utils/specs.js'], { cwd: ROOT, encoding: 'utf8' }), 'normSpec');
ok(nsNow.length > 40 && nsNow === nsOld, 'normSpec 函数本身（utils/specs.js）与 ' + BASE_SHA + ' 逐字相同（' + nsNow.length + ' 字）');

console.log('\n' + (bad ? '❌' : '✅') + ' d763 规格键分桶：' + n + ' 项、通过 ' + (n - bad) + '、不通过 ' + bad);
process.exit(bad ? 1 : 0);
