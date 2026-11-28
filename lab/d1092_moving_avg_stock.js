// d1092 · 2026-10-09 杨总报：闻喜承岳库 Φ12×12000 在库 107.824 吨，结算单 3122 元/吨＝336,626.53，库存页显 3,073／331,295。
// 样本＝线上这档规格全部 15 张单的吨和价（只取 date/mode/spec/weight/结算价，不含人名车号）。期望值手算：
//   8-14 入 3×35.16＝105.48 吨 @3022；8-31～9-11 出库合计 105.48 吨 → 9-30 前卖空
//   9-30 入 37.504＋35.16＋35.16＝107.824 吨 @3122 → 金额 117,087.49＋109,769.52＋109,769.52＝336,626.53
//   截 9-30：在库 107.824 吨、均价 3122、金额 336,626.53；截 10-09（再出 2.344）：105.48 吨 × 3122＝329,308.56
// 另验：两批同时在库按先进先出（2026-10-11 起，原为加权平均）；卖超后补货先补欠；缺价吨不稀释均价；七份 price.js 镜像同算。
// 用法：node lab/d1092_moving_avg_stock.js
const path = require('path');
const ROOT = path.join(__dirname, '..');
const files = ['miniprogram/utils/price.js', 'cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/aitrade/runtime/price.js',
  'cloudfunctions/settle/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/dailyExportMail/price.js'];
let bad = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
const S = 'Φ12×12000';
const inn = (d, w, p, amt) => ({ date: d, mode: 'in', items: [{ spec: S, weight: w, settled: true, costPrice: p, costPriceTax: p, costAmount: amt }] });
const out = (d, w) => ({ date: d, mode: 'out', wbConfirmed: true, items: [{ spec: S, weight: w, salePrice: 3200, saleAmount: w * 3200 }] });
const real = [
  inn('2026-08-14', 35.16, 3022, 106253.52), inn('2026-08-14', 35.16, 3022, 106253.52), inn('2026-08-14', 35.16, 3022, 106253.52),
  out('2026-08-31', 4.688), out('2026-08-31', 9.376), out('2026-09-04', 37.504), out('2026-09-04', 2.344),
  out('2026-09-07', 18.752), out('2026-09-07', 18.752), out('2026-09-08', 4.688), out('2026-09-11', 9.376),
  inn('2026-09-30', 37.504, 3122, 117087.49), inn('2026-09-30', 35.16, 3122, 109769.52), inn('2026-09-30', 35.16, 3122, 109769.52)
];
files.forEach(f => {
  const P = require(path.join(ROOT, f));
  const k = P.specKey(S);
  const a = P.stockRemain(real, [])[k];
  ok(a.weight === 107.824 && a.pricedW === 107.824, f + ' 截 9-30 在库 107.824 吨（实得 ' + a.weight + '／' + a.pricedW + '）');
  ok(a.cost === 336626.53, f + ' 截 9-30 在库金额 336,626.53（实得 ' + a.cost + '）');
  ok(Math.round(a.cost / a.pricedW) === 3122, f + ' 截 9-30 均价 3122（实得 ' + (a.cost / a.pricedW).toFixed(2) + '）');
  const b = P.stockRemain(real.concat([out('2026-10-09', 2.344)]), [])[k];
  ok(b.weight === 105.48 && b.cost === 329308.56, f + ' 截 10-09 105.48 吨 × 3122＝329,308.56（实得 ' + b.weight + '／' + b.cost + '）');
  // 乱序输入、同日先入后出
  const c = P.stockRemain(real.slice().reverse(), [])[k];
  ok(c.cost === 336626.53, f + ' 单据乱序结果不变（实得 ' + c.cost + '）');
  // 两批同时在库：10 @3000 + 10 @3200，出 5 → 2026-10-11 用户令改先进先出：剩 5×3000＋10×3200＝47,000（原 10-09 断言为移动加权 46,500）
  const m = P.stockRemain([inn('2026-09-01', 10, 3000, 30000), inn('2026-09-02', 10, 3200, 32000), out('2026-09-03', 5)], [])[k];
  ok(m.weight === 15 && m.cost === 47000, f + ' 两批在库先进先出 15 吨＝47,000（实得 ' + m.weight + '／' + m.cost + '）');
  // 卖超后补货：入 10 @3000，出 12（欠 2），再入 10 @3200 → 在库 8 吨 @3200＝25,600
  const o = P.stockRemain([inn('2026-09-01', 10, 3000, 30000), out('2026-09-02', 12), inn('2026-09-03', 10, 3200, 32000)], [])[k];
  ok(o.weight === 8 && o.pricedW === 8 && o.cost === 25600, f + ' 卖超先补欠 8 吨＝25,600（实得 ' + o.weight + '／' + o.pricedW + '／' + o.cost + '）');
  // 缺价吨不稀释：60 吨无价＋40 吨 @3000，出 0 → pricedW 40、金额 120,000
  const n = P.stockRemain([{ date: '2026-09-01', mode: 'in', items: [{ spec: S, weight: 60 }] }, inn('2026-09-01', 40, 3000, 120000)], [])[k];
  ok(n.weight === 100 && n.pricedW === 40 && n.cost === 120000, f + ' 缺价不稀释 100／40／120,000（实得 ' + n.weight + '／' + n.pricedW + '／' + n.cost + '）');
});
console.log(bad ? '❌ d1092 ' + bad + ' 项不过' : '✅ d1092 全过');
process.exit(bad ? 1 : 0);
