// d1507 · 「未来单不算在库」之三：到了那天自动计入，不需要任何人动单据。
// 样本同 d1505／d1506：10-01 入 10 吨 @3000；10-12 入 20 吨 @3200（未来入库）；10-11 出 4 吨（未来出库）。
//   今天 10-10：在库 10 吨 24… 手算 10 吨／30,000。
//   10-11 当天（含当天）：出库 4 吨生效 → 6 吨 ／ 6×3000＝18,000。
//   10-12 当天：入库 20 吨 @3200 并入 → 先 6 吨@3000＝18,000，再 +64,000＝82,000，26 吨，均价 82,000÷26＝3153.85。
// 边界：日期＝今天的单算（不是未来）；日期为空的单照旧算；北京日 0 点前一刻（UTC 还是前一天）未到、过 0 点即到。
// 用法：node lab/d1507_future_counts_when_due.js
const C = require('./g2_future_common'); const { probe } = require('./g2_future_checks');
const { ok, near, inn, out, T } = C;
(async () => {
  const orders = [inn('2026-10-01', 10, 3000), out('2026-10-11', 4), inn('2026-10-12', 20, 3200)];
  const expect = { '2026-10-10': [10, 30000], '2026-10-11': [6, 18000], '2026-10-12': [26, 82000] };
  for (const d of Object.keys(expect)) {
    T.set(d);
    const r = await probe(orders);
    const e = expect[d];
    const rows = Object.keys(r).filter(k => /^stockRemain/.test(k));
    ok(rows.every(k => near(r[k].weight, e[0]) && Math.abs(r[k].cost - e[1]) < 0.011), d + ' 七份 stockRemain 在库 ' + e[0] + ' 吨／' + e[1] + ' 元（首份实得 ' + r[rows[0]].weight + '／' + r[rows[0]].cost + '）');
    ok(Object.keys(r).filter(k => 'weight' in r[k] && !/^stockRemain/.test(k)).every(k => near(r[k].weight, e[0])), d + ' 其余入口（movingPool／批次／ai／stockagg／settle）在库 ' + e[0] + ' 吨');
  }
  T.set('2026-10-10');
  const edge = await probe([inn('2026-10-10', 3, 3000), inn('', 2, 3000)]);
  ok(Object.keys(edge).filter(k => 'weight' in edge[k] && k !== 'batchLots').every(k => near(edge[k].weight, 5)), '日期＝今天的单算、日期为空的单照旧算：共 5 吨');
  Date.now = () => Date.UTC(2026, 9, 10, 15, 59, 59);   // 北京 10-10 23:59:59（UTC 仍是 10-10）
  const a = await probe([inn('2026-10-11', 4, 3000)]);
  Date.now = () => Date.UTC(2026, 9, 10, 16, 0, 0);      // 北京 10-11 00:00:00
  const b = await probe([inn('2026-10-11', 4, 3000)]);
  ok(a['stockRemain api'].weight === 0 && near(b['stockRemain api'].weight, 4), '北京 10-10 23:59:59 时 10-11 的入库未到、过北京零点即到（不看 UTC）');
  C.done();
})();
