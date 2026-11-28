// d2072 · 2026-10-16 AI 检查 H03：margin 工具与 kpi.fifoPeriod、core.bizWindow、周报同一 booking 归属并截到期末。
//   修前：fifoBuild 默认并回原单，期末之后补的订正单（负吨）会改写已截期数字，且与周报差一截
//   m1 10-01～10-15：订正单在 10-20，不进此期，销售 50 吨、销售额 200000、成本 150000、毛利 50000（同 bizWindow）
//   m2 10-01～10-31：订正落在 10-20，合计 40 吨（净）、销售额 160000，与 bizWindow 同数
//   m3 groupBy=order：订正单自成一行（记在订正日）
//   m4 反证 D2072_REVERT=1：退回默认并回原单口径，必须红
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2072_REVERT === '1';
if (REVERT) {
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    if (!/cloudfunctions\/ai\/kpi\.js$/.test(filename)) return js(mod, filename);
    const f = "{ attribution: 'booking', asOf: upto }";
    let u = fs.readFileSync(filename, 'utf8'); if (u.indexOf(f) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    mod._compile(u.split(f).join('{}'), filename);
  };
}
require('./load');
const AI = path.join(__dirname, '../cloudfunctions/ai/');
const T2 = require(AI + 'tools2.js'), core = require(AI + 'core.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const orders = [
  { _id: 'i1', mode: 'in', code: 'RK-1', date: '2026-10-01', items: [{ spec: 'Φ20×9000', weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] },
  { _id: 'o1', mode: 'out', wxStatus: 'done', code: 'CK-1', date: '2026-10-05', customerName: '甲', items: [{ spec: 'Φ20×9000', weight: 50, saleAmount: 200000 }] },
  { _id: 'o2', mode: 'out', wxStatus: 'done', code: 'CK-2', date: '2026-10-20', customerName: '甲', correctsCode: 'CK-1', items: [{ spec: 'Φ20×9000', weight: -10, saleAmount: -40000 }] }];
const env = { orders: async () => orders, ownOrders: async () => orders, prices: async () => [], plans: async () => [] };
async function main() {
  const q = (a, b, g) => T2.ANSWER.margin({ role: 'admin' }, { start: a, end: b, groupBy: g || 'spec' }, '2026-10-25', env);
  let r = await q('2026-10-01', '2026-10-15'); console.log('  ' + r.text);
  let w = core.bizWindow(orders, [], '2026-10-01', '2026-10-15', o => o.mode === 'out' || o.mode === 'direct', orders);
  ok(r.data && r.data.tons === 50 && r.data.sale === w.outSale && r.data.cost === w.outCost && r.data.gross === w.gross, '10-01～10-15 与 bizWindow 同：50 吨、' + w.outSale + '、成本 ' + w.outCost + '、毛利 ' + w.gross);
  r = await q('2026-10-01', '2026-10-31'); console.log('  ' + r.text);
  w = core.bizWindow(orders, [], '2026-10-01', '2026-10-31', o => o.mode === 'out' || o.mode === 'direct', orders);
  ok(r.data && r.data.tons === 40 && r.data.sale === w.outSale && r.data.cost === w.outCost && r.data.gross === w.gross, '10-01～10-31 与 bizWindow 同：40 吨、' + w.outSale + '、成本 ' + w.outCost + '、毛利 ' + w.gross);
  r = await q('2026-10-01', '2026-10-31', 'order');
  ok(r.data && r.data.groups.length === 2, '按单：原单与订正单各一行（' + JSON.stringify(r.data && r.data.groups.map(x => x.key)) + '）');
  r = await q('2026-10-16', '2026-10-31');
  ok(r.data && r.data.tons === -10, '只看 10-16 之后：订正日的负吨 -10 吨');
  console.log(bad ? ('d2072 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d2072 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
