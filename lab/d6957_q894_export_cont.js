// 演练 d6957 · 问894 续（导出）：负数保号、收发存四列平与待核、listx 先进先出成本、增减为 0、对账表认不出的数拒导、经营报告取不到印「—」
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '：' + JSON.stringify(a));
const { load } = require('./load');
const O = require('../shared/oprtext.js');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
(async () => {
  console.log('\n【d6957】问894 续 导出');
  const ex = load('cloudfunctions/export/index.js')._t;
  // 续H1 负数保号（表 1/3/4/5 与正文共用的带号格式）
  eq([O.s3(-1500), O.sw3(-15000), O.sy2(-123450)], ['−1.500', '−0.015', '−1,234.50'], '续H1 带号格式：负数留负号');
  const rp = src('cloudfunctions/export/oprreport.js');
  const bare = (rp.replace(/const \{[^}]*\} = require[^\n]*/, '').match(/(x => |'−' \+ |[^a-z0-9_])(t3|w3|y2)\(/g) || []).filter(m => !/^(x => |'−' \+ )/.test(m));
  eq(bare, [], '续H1 oprreport 里不带号的 t3/w3/y2 只剩 sgn3 回调与「−」前缀处');
  // 续H2／M1 收发存：批次成本取不到的行，四列金额与单价都印「待核」；平衡的行四列整数分平
  const base = { voided: false, party: '甲', truck: '晋M1', warehouse: '一号库' };
  const inn = (id, d, spec, w, c) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, items: [{ spec, weight: w, pieces: 0, settled: true, costPrice: c, costAmount: c == null ? undefined : c * w }] }, base);
  const out = (id, d, spec, w) => ({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '客户', totalWeight: w, items: [{ spec, weight: w, salePrice: 4000, saleAmount: w * 4000 }] });
  const calc = ex.sfcRows([inn('i1', '2026-09-01', 'Φ12×9000', 20, 3000), out('o1', '2026-09-10', 'Φ12×9000', 5), inn('i2', '2026-09-02', 'Φ14×9000', 10, null)], {}, '2026-09-01', '2026-09-30');
  const r12 = calc.rows.find(r => /Φ12/.test(r.spec)), r14 = calc.rows.find(r => /Φ14/.test(r.spec));
  eq([(r12.openF || 0) + r12.inF - r12.outF, r12.closeF], [4500000, 4500000], '续H2 Φ12 期初＋入库−出库＝期末（整数分）');
  const ws = ex.sheetSfc(calc, '2026-09-01', '2026-09-30');
  eq(['K6', 'L6', 'S6', 'T6'].map(a => ws[a].v), ['—', '—', '—', '—'], '续H2 成本取不到的行：入库、期末的单价与金额都印「—」（问1166 不出待核）');
  eq([ws.L7.v, ws.T7.v], [60000, 45000], '续M1 合计整数分累加且不含待核行');
  ok(/有 1 行批次成本取不到（合计 10\.000 吨）/.test(ws.A9.v), '续H2 旁注写明批次成本取不到的行数与吨数');
  // 问936：余量清零／平账留痕要进导出（正文里 sheetSfc 读 coilBalancedNote／coilClearedNote）
  const ix = src('cloudfunctions/export/index.js');
  ok(!/coilBalancedNote|coilClearedNote/.test(ix) && !/磅差|‰/.test(ix.replace(/\/\/.*$/gm, '')), '问936 收发存导出：问1166 不再写入平账与余量清零说明、不出磅差／‰（留痕在数据里，不上显示）');
  // 续H4／M11 listx：在库成本取 bookRem（全库先进先出），吨数对不上印待核，不按吨比例缩放
  const lx = require('../cloudfunctions/export/listx.js');
  const SPK = require('../cloudfunctions/export/speckey.js'), SPC = require('../cloudfunctions/export/specs.js'), PRICE = require('../cloudfunctions/export/price.js');
  const mk = (bookRem) => lx.build('inventory', {}, {
    api: async (a) => a === 'qStock' ? { specAgg: [{ _id: 'Φ12×9000', inW: 20, outW: 8 }] } : [],
    role: 'sales', PRICE, specKey: SPK.specKey || SPK, normSpec: SPC.normSpec || SPC, today: '2026-11-11', bookRem });
  const k12 = SPK.specKey ? SPK.specKey(SPC.normSpec ? SPC.normSpec('Φ12×9000') : 'Φ12×9000') : 'Φ12×9000';
  const a = await mk({ [k12]: { weight: 12, over: 0, cost: 34000, pricedW: 12 } });
  const row = a.rows.find(r => /Φ12/.test(String(r[0])));
  eq([row && row[6], row && row[8], row && row[9]], [12, '', 34000], '续H4 在库成本取全库先进先出的 34000（列＝在库吨／未计价吨／在库成本），不按吨比例缩放');
  const b = await mk({ [k12]: { weight: 15, over: 0, cost: 45000, pricedW: 15 } });
  const rowb = b.rows.find(r => /Φ12/.test(String(r[0])));
  eq([rowb && rowb[6], rowb && rowb[8], rowb && rowb[9]], [12, 12, '—'], '续M11 吨数对不上时成本印「—」，未计价吨列＝在库吨');
  // 续M4 对账表：认不出的数拒导并报行号，空格子仍按没有
  let msg = '';
  try { ex.cleanSettle({ result: [{ status: 'ok', row: { qty: 1 } }, { status: 'ok', row: { qty: '32.5吨' } }] }); } catch (e) { msg = e.message; }
  ok(/第 2 行有认不出的数字「32.5吨」/.test(msg), '续M4 对账表第 2 行「32.5吨」整次拒导并报行号');
  eq(ex.cleanSettle({ result: [{ status: 'ok', row: { qty: '' } }] }).result[0].row.qty, 0, '续M4 空格子仍按没有（0）');
  // 续M12 经营报告：取不到印「—」
  ok(/valMiss\.length \? '—' : sw3\(val\)/.test(rp) && /valMiss\.length \? '—' : perTon\(val, cl\)/.test(rp), '续M12 表 9 有规格货值取不到，合计货值与成本单价印「—」');
  ok(/trucksOut = ext\.trucks \? ext\.trucks\.out : null/.test(rp) && !/待核|pendingMilli/.test(rp) && /b > 0 \? \(a \/ b \* 100\)\.toFixed\(1\) \+ '%' : '—'/.test(rp), '续M12 同类：车数取不到、占比分母为 0 都印「—」，报告里不出待核吨（问1166）');
  // 续L11 增减为 0
  const f = O.facts({ ready: true, summary: { grossFen: 100, saleFen: 1000, quantityMilli: 1000 }, comparison: { grossFen: 100 }, inventory: {} });
  ok(f && f.dir === '持平' && /毛利较比较期持平。/.test(f.overall) && !/增加0\.000/.test(f.overall), '续L11 毛利增减为 0 写「持平」，不写「增加0.000万元」');
  console.log('\n' + (bad ? '❌ d6957 有 ' + bad + ' 处不对' : '✅ d6957 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e); process.exit(1); });
