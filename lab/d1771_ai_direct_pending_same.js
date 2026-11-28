// d1771 · 2026-10-11 AI bizWindow 直发有待核时与看板、周报同数（复核员 F2-G，F1-F 的另一处）。
//   bizWindow 直发改按引擎 R.direct：pendMilli>0 整行移出计毛利收入与成本，吨记 noAvgW，销售额记 pendSale 并入 dSale（同看板 directSale）；
//   gSale＝出库计毛利收入＋不待核直发收入；sale＝gSale＋pendSale＝outSale＋dSale。
// 撤修反证：把修的那一句换回去（待核判断永不成立），无进价、无售价两例必须红。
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
const out = (d, w, sp, extra) => Object.assign({ _id: 'o' + (++seq), code: 'CK-' + seq, date: d, mode: 'out', voided: false, salesOpenid: 'o-s', items: [{ spec: SPEC, weight: w, salePrice: sp, saleAmount: sp === null ? undefined : w * sp }] }, extra || {});
const direct = (d, w, sp, cp) => ({ _id: 'd' + (++seq), code: 'ZF-' + seq, date: d, mode: 'direct', voided: false, salesOpenid: 'o-s', items: [{ spec: SPEC, weight: w, salePrice: sp, saleAmount: sp === null ? undefined : w * sp, settled: cp !== null, costPrice: cp === null ? undefined : cp, costAmount: cp === null ? undefined : w * cp }] });
const users = [{ _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active' }];
const weekly = (WR, orders) => WR.build({ today: B, period: { kind: 'custom', start: A, end: B }, asOfMs: Date.now(),
  sources: { orders: { rows: orders, complete: true, stable: true }, prices: { rows: [], complete: true, stable: true }, plans: { rows: [], complete: true, stable: true }, users: { rows: users, complete: true, stable: true }, millstock: { rows: [{ _id: 'CONFIG', fundLimit: 1000000 }], complete: true, stable: true } } });
function loadCopy(rel, from, to) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd1771-')), src = path.join(ROOT, path.dirname(rel));
  fs.readdirSync(src).forEach(f => { if (/\.js$/.test(f)) fs.copyFileSync(path.join(src, f), path.join(dir, f)); });
  const p = path.join(dir, path.basename(rel)), t = fs.readFileSync(p, 'utf8');
  if (t.indexOf(from) < 0) throw new Error('撤修锚点不在 ' + rel);
  fs.writeFileSync(p, t.split(from).join(to));
  return { dir: dir, file: p };
}
const FIX = 'if (X.pendMilli > 0) { r.noAvgW', OLD = 'if (X.pendMilli > 1e15) { r.noAvgW';
const KEYS = ['sale', 'gSale', 'cost', 'gross', 'noAvgW', 'pendSale'];
function cmp(KPI, CORE, WR, orders) {
  const k = KPI.periodKpi(orders, [], A, B), a = CORE.bizWindow(orders, [], A, B), w = weekly(WR, orders), s = w.summary;
  const eqKpi = KEYS.every(x => near(a[x], k[x])) && near(a.dSale, k.directSale) && near(a.dCost, k.directCost) && near(a.dW, k.directW);
  const eqWr = w.ready && near(s.saleFen / 100, a.gSale) && near(s.cogsFen / 100, a.cost) && near(s.grossFen / 100, a.gross) && near(s.pendingMilli / 1000, a.noAvgW);
  return { k, a, s, eqKpi, eqWr };
}
(async () => {
  console.log('\n【d1771】AI bizWindow 直发待核：与看板、周报同数');
  const KPI = require(path.join(ROOT, 'cloudfunctions/api/kpi.js')), WR = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js')), CORE = require(path.join(ROOT, 'cloudfunctions/ai/core.js'));
  let r;
  seq = 0; r = cmp(KPI, CORE, WR, [direct('2026-10-02', 5, 3600, 3400)]);
  ok(r.eqKpi && r.eqWr && near(r.a.sale, 18000) && near(r.a.gSale, 18000) && near(r.a.cost, 17000) && near(r.a.gross, 1000) && r.a.noAvgW === 0 && near(r.a.dSale, 18000) && near(r.a.dCost, 17000) && r.a.dW === 5, '1 直发有价：AI 18000／18000／17000／1000／待核 0，与看板、周报同数');
  seq = 0; r = cmp(KPI, CORE, WR, [direct('2026-10-02', 5, 3600, null)]);
  ok(r.eqKpi && r.eqWr && r.a.gSale === 0 && r.a.cost === 0 && r.a.gross === 0 && r.a.noAvgW === 5 && near(r.a.pendSale, 18000) && near(r.a.sale, 18000) && near(r.a.sale, r.a.gSale + r.a.pendSale) && near(r.a.dSale, 18000) && near(r.a.sale, r.a.outSale + r.a.dSale) && r.a.dCost === 0 && r.a.dW === 5, '2 直发无进价：gSale 0、cost 0、gross 0、待核 5 吨、pendSale 18000、sale 18000、dSale 18000；与看板、周报同数');
  seq = 0; r = cmp(KPI, CORE, WR, [direct('2026-10-02', 5, null, 3400)]);
  ok(r.eqKpi && r.eqWr && r.a.gSale === 0 && r.a.cost === 0 && r.a.gross === 0 && r.a.noAvgW === 5 && r.a.pendSale === 0 && r.a.sale === 0 && r.a.dSale === 0 && r.a.dCost === 0 && r.a.dW === 5, '3 直发无售价：gSale 0、cost 0、gross 0、待核 5 吨、pendSale 0、sale 0；与看板、周报同数');
  seq = 0; r = cmp(KPI, CORE, WR, [inn('2026-10-01', 10, 3000), out('2026-10-03', 4, 3500), direct('2026-10-04', 5, 3600, null), direct('2026-10-05', 2, 3600, 3400)]);
  ok(r.eqKpi && r.eqWr && near(r.a.sale, r.a.gSale + r.a.pendSale) && near(r.a.sale, r.a.outSale + r.a.dSale) && near(r.a.noAvgW, 5), '3b 出库＋直发混合：三边同数；sale＝gSale＋pendSale＝outSale＋dSale；待核 5 吨');
  // 5 按岗位裁过的范围（orders 只含本单位、avgFrom 是全公司）：别单位的直发不进本范围
  seq = 0; const mine = direct('2026-10-02', 5, 3600, 3400), other = direct('2026-10-03', 3, 3600, null), full = [mine, other];
  const sc = CORE.bizWindow([mine], [], A, B, null, full), whole = CORE.bizWindow(full, [], A, B);
  ok(near(sc.sale, 18000) && near(sc.gSale, 18000) && near(sc.cost, 17000) && sc.noAvgW === 0 && sc.dW === 5 && sc.pendSale === 0 && near(whole.pendSale, 10800) && whole.noAvgW === 3 && whole.dW === 8, '5 按范围裁过：本范围只算自己的直发（5 吨、无待核）；全公司含别单位待核直发 3 吨、10800');
  // 撤修反证
  const c = loadCopy('cloudfunctions/ai/core.js', FIX, OLD), C0 = require(c.file);
  seq = 0; const r2 = cmp(KPI, C0, WR, [direct('2026-10-02', 5, 3600, null)]); seq = 0; const r3 = cmp(KPI, C0, WR, [direct('2026-10-02', 5, null, 3400)]);
  ok(!r2.eqWr && !r2.eqKpi, '4 撤修反证：无进价直发 → AI 与周报、看板不同数（AI 毛利 ' + r2.a.gross + '），2 会红');
  ok(!r3.eqWr && !r3.eqKpi, '4 撤修反证：无售价直发 → AI 与周报、看板不同数（AI 毛利 ' + r3.a.gross + '），3 会红');
  fs.rmSync(c.dir, { recursive: true, force: true });
  console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过') + '（' + n + ' 条）'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
