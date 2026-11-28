// d1772 · 2026-10-11 F4-G：日报累计销售／成本／毛利／待核吨含直发，与看板 periodKpi('0000-00-00', D) 同数。
//   直发走引擎直发行：pendMilli>0 整行移出毛利（收入仍计 sale）、整行吨记待核。邮件正文「累计出库成本」改「累计成本」。
// 撤修反证：把 cum 那句换回只用 fc，含直发的断言必须红。
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
require('./clock_after_launch');
require('./load');
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(a - b) < 0.005;
const SPEC = 'Φ20×12000';
let seq = 0;
const inn = (d, w, p, x) => Object.assign({ _id: 'i' + (++seq), code: 'RK-' + seq, date: d, mode: 'in', voided: false, items: [{ spec: SPEC, weight: w, settled: true, costPrice: p, costAmount: w * p }] }, x || {});
const out = (d, w, sp, x) => Object.assign({ _id: 'o' + (++seq), code: 'CK-' + seq, date: d, mode: 'out', wxStatus: 'done', voided: false, items: [{ spec: SPEC, weight: w, salePrice: sp, saleAmount: w * sp }] }, x || {});
const direct = (d, w, sp, cp) => ({ _id: 'd' + (++seq), code: 'ZF-' + seq, date: d, mode: 'direct', voided: false, items: [{ spec: SPEC, weight: w, salePrice: sp, saleAmount: sp === null ? undefined : w * sp, settled: cp !== null, costPrice: cp === null ? undefined : cp, costAmount: cp === null ? undefined : w * cp }] });
function loadCopy(rel, from, to) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd1772-')), src = path.join(ROOT, path.dirname(rel));
  fs.readdirSync(src).forEach(f => { if (/\.js$/.test(f)) fs.copyFileSync(path.join(src, f), path.join(dir, f)); });
  const p = path.join(dir, path.basename(rel)), t = fs.readFileSync(p, 'utf8');
  if (t.indexOf(from) < 0) throw new Error('撤修锚点不在 ' + rel);
  fs.writeFileSync(p, t.split(from).join(to));
  return { dir: dir, file: p };
}
const FIX = "cum: profitOk ? { sale: round(fc.okSale + fc.pendSale + dc.okSale + dc.pendSale, 2), cost: round(fc.cogs + dc.cogs, 2), gross: round(fc.okSale + dc.okSale - fc.cogs - dc.cogs, 2), pendW: round(fc.pendW + dc.pendW, 3) }";
const OLD = "cum: profitOk ? { sale: round(fc.okSale + fc.pendSale, 2), cost: round(fc.cogs, 2), gross: round(fc.okSale - fc.cogs, 2), pendW: round(fc.pendW, 3) }";
const D = '2026-10-06';
function cmp(BRIEF, KPI, orders) {
  const b = BRIEF.buildBrief(orders, [], { fundLimit: 1000000 }, D), k = KPI.periodKpi(orders, [], '0000-00-00', D);
  const same = near(b.cum.sale, k.sale) && near(b.cum.cost, k.cost) && near(b.cum.gross, k.gross) && near(b.cum.pendW, k.noAvgW);
  return { b, k, same };
}
(async () => {
  console.log('\n【d1772】日报累计含直发：与看板同数');
  const BRIEF = require(path.join(ROOT, 'cloudfunctions/dailyExportMail/brief.js')), KPI = require(path.join(ROOT, 'cloudfunctions/api/kpi.js')), RP = require(path.join(ROOT, 'cloudfunctions/dailyExportMail/report.js'));
  const base = () => { seq = 0; return [inn('2026-09-20', 10, 3000), inn('2026-09-25', 5, 3200), out('2026-10-01', 6, 3500), out('2026-10-05', -1, 3500, { correctsCode: 'CK-3' }), inn('2026-10-03', 4, 3300)]; };
  let O, r;
  O = base().concat([direct('2026-10-06', 4, 3400, 3100)]); r = cmp(BRIEF, KPI, O);
  ok(r.same && near(r.b.cum.sale, 31100) && near(r.b.cum.cost, 27400) && near(r.b.cum.gross, 3700) && r.b.cum.pendW === 0, '1 F4-G 样本：cum ' + [r.b.cum.sale, r.b.cum.cost, r.b.cum.gross, r.b.cum.pendW] + ' = 31100／27400／3700／0 = 看板');
  O = base().concat([direct('2026-10-06', 4, 3400, null)]); r = cmp(BRIEF, KPI, O);
  const o0 = cmp(BRIEF, KPI, base());
  ok(r.same && near(r.b.cum.gross, o0.b.cum.gross) && near(r.b.cum.pendW, 4) && near(r.b.cum.sale, o0.b.cum.sale + 13600), '2 直发无进价：毛利不含它、待核加 4 吨、销售额含 13600，四数 = 看板');
  O = base().concat([direct('2026-10-06', 4, null, 3100)]); r = cmp(BRIEF, KPI, O);
  ok(r.same && near(r.b.cum.gross, o0.b.cum.gross) && near(r.b.cum.pendW, 4) && near(r.b.cum.sale, o0.b.cum.sale) && near(r.b.cum.cost, o0.b.cum.cost), '3 直发无售价：毛利、成本、销售额都不含它、待核加 4 吨，四数 = 看板');
  ok(o0.same && near(o0.b.cum.sale, 17500) && near(o0.b.cum.cost, 15000) && near(o0.b.cum.gross, 2500), '4 无直发样本：17500／15000／2500，与修前同数、= 看板');
  r = cmp(BRIEF, KPI, base().concat([direct('2026-10-07', 4, 3400, 3100)]));
  ok(near(r.b.cum.sale, 17500), '5 日报日之后的直发不进累计');
  const bad0 = BRIEF.buildBrief(base().concat([direct('2026-10-06', 4, 3400, 3100), out('2026-10-04', 1, 3500, { correctsCode: 'NOPE' })]), [], {}, D);
  ok(bad0.profitReady === false && ['sale', 'cost', 'gross', 'pendW'].every(f => bad0.cum[f] === null), '6 profitOk 为假：累计四数仍 null');
  const b = BRIEF.buildBrief(base().concat([direct('2026-10-06', 4, 3400, 3100)]), [], { fundLimit: 1000000 }, D);
  const tx = RP.renderText(Object.assign({ checks: [] }, b), true), ht = RP.renderHtml(Object.assign({ checks: [] }, b), true);
  ok(/累计成本/.test(tx) && !/累计出库成本/.test(tx) && /累计成本/.test(ht) && !/累计出库成本/.test(ht), '7 邮件正文（文本、HTML）有「累计成本」、无「累计出库成本」');
  // 撤修反证
  const c = loadCopy('cloudfunctions/dailyExportMail/brief.js', FIX, OLD), B0 = require(c.file);
  const x1 = cmp(B0, KPI, base().concat([direct('2026-10-06', 4, 3400, 3100)])), x2 = cmp(B0, KPI, base().concat([direct('2026-10-06', 4, 3400, null)])), x3 = cmp(B0, KPI, base().concat([direct('2026-10-06', 4, null, 3100)])), x4 = cmp(B0, KPI, base());
  ok(!x1.same && !x2.same && !x3.same && x4.same, '8 撤修反证：只用 fc → 含直发三例与看板不同数（毛利 ' + x1.b.cum.gross + ' ≠ ' + x1.k.gross + '），无直发仍同数');
  fs.rmSync(c.dir, { recursive: true, force: true });
  console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过') + '（' + n + ' 条）'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
