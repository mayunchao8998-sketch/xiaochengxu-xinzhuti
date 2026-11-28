// d1770 · 2026-10-11 直发单有待核时看板与周报同数（复核员 F1-F）。
//   periodKpi 直发改按引擎 R.direct：pendMilli>0 整行移出计毛利收入与成本，整行吨记待核吨 noAvgW，销售额记待核收入 pendSale
//   并入 directSale（同 outSale 含待核）；sale＝gSale＋pendSale＝outSale＋directSale 逐行成立。
// 撤修反证：把修的那一句换回去（待核判断永不成立），无进价、无售价两条必须红。
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
require('./clock_after_launch');
require('./load');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(a - b) < 0.005;
const SPEC = 'Φ20×12000', A = '2026-10-01', B = '2026-10-10';
let seq = 0;
const inn = (d, w, p) => ({ _id: 'i' + (++seq), code: 'RK-' + seq, date: d, mode: 'in', voided: false, items: [{ spec: SPEC, weight: w, settled: true, costPrice: p, costAmount: w * p }] });
const out = (d, w, sp, extra) => Object.assign({ _id: 'o' + (++seq), code: 'CK-' + seq, date: d, mode: 'out', wxStatus: 'done', voided: false, salesOpenid: 'o-s', items: [{ spec: SPEC, weight: w, salePrice: sp, saleAmount: sp === null ? undefined : w * sp }] }, extra || {});
const direct = (d, w, sp, cp) => ({ _id: 'd' + (++seq), code: 'ZF-' + seq, date: d, mode: 'direct', voided: false, salesOpenid: 'o-s', items: [{ spec: SPEC, weight: w, salePrice: sp, saleAmount: sp === null ? undefined : w * sp, settled: cp !== null, costPrice: cp === null ? undefined : cp, costAmount: cp === null ? undefined : w * cp }] });
const users = [{ _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active' }];
const weekly = (WR, orders) => WR.build({ today: B, period: { kind: 'custom', start: A, end: B }, asOfMs: Date.now(),
  sources: { orders: { rows: orders, complete: true, stable: true }, prices: { rows: [], complete: true, stable: true }, plans: { rows: [], complete: true, stable: true }, users: { rows: users, complete: true, stable: true }, millstock: { rows: [{ _id: 'CONFIG', fundLimit: 1000000 }], complete: true, stable: true } } });
function loadCopy(rel, from, to) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd1770-')), src = path.join(ROOT, path.dirname(rel));
  fs.readdirSync(src).forEach(f => { if (/\.js$/.test(f)) fs.copyFileSync(path.join(src, f), path.join(dir, f)); });
  const p = path.join(dir, path.basename(rel)), t = fs.readFileSync(p, 'utf8');
  if (t.indexOf(from) < 0) throw new Error('撤修锚点不在 ' + rel);
  fs.writeFileSync(p, t.split(from).join(to));
  return { dir: dir, file: p };
}
const FIX = 'if (X.pendMilli > 0) {', OLD = 'if (X.pendMilli > 1e15) {';
// 返回 [看板四数＋sale/pendSale/directSale, 周报四数] 与是否同数
function cmp(KPI, WR, orders) {
  const k = KPI.periodKpi(orders, [], A, B), w = weekly(WR, orders), s = w.summary;
  const same = w.ready && near(s.saleFen / 100, k.gSale) && near(s.cogsFen / 100, k.cost) && near(s.grossFen / 100, k.gross) && near(s.pendingMilli / 1000, k.noAvgW);
  return { k, s, same };
}
(async () => {
  console.log('\n【d1770】直发待核：看板与周报同数');
  const KPI = require(path.join(ROOT, 'cloudfunctions/api/kpi.js')), WR = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js'));
  let r;
  seq = 0; r = cmp(KPI, WR, [direct('2026-10-02', 5, 3600, 3400)]);
  ok(r.same && near(r.k.gSale, 18000) && near(r.k.cost, 17000) && near(r.k.gross, 1000) && r.k.noAvgW === 0, '1 直发有进价有售价：两边 18000／17000／1000／待核 0，与修前同数');
  ok(near(r.k.sale, 18000) && near(r.k.directSale, 18000) && near(r.k.directCost, 17000) && r.k.directW === 5 && r.k.pendSale === 0, '1 直发有价：销售额 18000、directSale 18000、directCost 17000、直发吨 5');
  seq = 0; r = cmp(KPI, WR, [direct('2026-10-02', 5, 3600, null)]);
  ok(r.same && r.k.gSale === 0 && r.k.cost === 0 && r.k.gross === 0 && r.k.noAvgW === 5, '2 直发无进价：两边 0／0／0／待核 5 吨');
  ok(near(r.k.sale, 18000) && near(r.k.pendSale, 18000) && near(r.k.sale, r.k.gSale + r.k.pendSale) && near(r.k.directSale, 18000) && near(r.k.sale, r.k.outSale + r.k.directSale) && r.k.directW === 5, '2 直发无进价：销售额 18000＝计毛利收入 0＋待核收入 18000；directSale 含待核直发收入（18000），sale＝outSale＋directSale；直发吨仍 5');
  seq = 0; r = cmp(KPI, WR, [direct('2026-10-02', 5, null, 3400)]);
  ok(r.same && r.k.gSale === 0 && r.k.cost === 0 && r.k.gross === 0 && r.k.noAvgW === 5, '3 直发无售价：两边 0／0／0／待核 5 吨');
  ok(r.k.sale === 0 && r.k.pendSale === 0 && r.k.directSale === 0 && r.k.directCost === 0 && r.k.directW === 5, '3 直发无售价：销售额 0＝0＋待核收入 0；directCost 0；直发吨 5');
  seq = 0; const mix = [inn('2026-10-01', 10, 3000), out('2026-10-03', 4, 3500), direct('2026-10-04', 5, 3600, null), direct('2026-10-05', 2, 3600, 3400)];
  r = cmp(KPI, WR, mix);
  ok(r.same && near(r.k.sale, r.k.gSale + r.k.pendSale) && near(r.k.sale, r.k.outSale + r.k.directSale) && near(r.k.directSale, 18000 + 2 * 3600) && near(r.k.noAvgW, 5), '3b 出库＋直发混合：两边同数；sale＝gSale＋pendSale＝outSale＋directSale（directSale 含待核直发收入）；待核 5 吨');
  seq = 0; r = cmp(KPI, WR, [out('2026-10-03', 4, 3500)]);
  ok(r.same && r.k.gSale === 0 && r.k.cost === 0 && r.k.noAvgW === 4 && near(r.k.sale, 14000) && near(r.k.pendSale, 14000) && r.k.directSale === 0, '4 普通出库待核对照（此前无货）：0／0／0／待核 4 吨，销售额 14000＝待核收入，直发 0（不变）');
  seq = 0; r = cmp(KPI, WR, [inn('2026-10-01', 10, 3000), out('2026-10-03', 4, 3500)]);
  ok(r.same && near(r.k.gSale, 14000) && near(r.k.cost, 12000) && near(r.k.gross, 2000) && r.k.noAvgW === 0, '4 普通出库有价：14000／12000／2000／待核 0（不变）');
  // 5 引擎退回：现已失败关闭（不再退回逐行相加）
  const o2 = (id, mode, d, w, extra) => Object.assign({ _id: id, code: id, mode, date: d, voided: false, items: [{ spec: SPEC, weight: w, saleAmount: mode === 'out' ? w * 3500 : 0, costPrice: 3000, costAmount: mode === 'in' ? w * 3000 : 0, settled: mode === 'in' }] }, extra || {});
  const k5 = KPI.periodKpi([o2('A', 'in', '2026-09-01', 100), o2('B', 'out', '2026-09-02', 60), o2('C', 'out', '2026-09-03', -70, { correctsCode: 'B' }), direct('2026-09-04', 5, 3600, 3400)], [], '2026-09-01', '2026-09-30');
  ok(k5.ready === false && k5.directSale === null && k5.sale === null, '5 引擎认不了的数据：失败关闭 ready:false，直发钱为 null，不再有逐行相加的退回路径');
  // 6 四份镜像
  const MIR = ['cloudfunctions/api', 'miniprogram/utils', 'cloudfunctions/ai', 'cloudfunctions/dailyExportMail'].map(d => fs.readFileSync(path.join(ROOT, d, 'kpi.js'), 'utf8'));
  ok(new Set(MIR).size === 1, '6 四份 kpi.js 逐字一致');
  // 7 撤修反证
  const c = loadCopy('cloudfunctions/api/kpi.js', FIX, OLD), K0 = require(c.file);
  seq = 0; const r2 = cmp(K0, WR, [direct('2026-10-02', 5, 3600, null)]); seq = 0; const r3 = cmp(K0, WR, [direct('2026-10-02', 5, null, 3400)]);
  ok(!r2.same, '7 撤修反证：无进价直发 → 看板与周报不同数（看板毛利 ' + r2.k.gross + '），2 会红');
  ok(!r3.same, '7 撤修反证：无售价直发 → 看板与周报不同数（看板毛利 ' + r3.k.gross + '），3 会红');
  fs.rmSync(c.dir, { recursive: true, force: true });
  console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过') + '（' + n + ' 条）'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
