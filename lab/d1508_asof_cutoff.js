// d1508 · 「未来单不算在库」之四：历史 asOf 查询按 asOf 截止（asOf 之后的单，哪怕已经发生了，也不进那个时点的在库）。
// 样本（今天 2026-10-10）：10-01 入 10 @3000；10-03 出 2；10-08 入 10 @3200；10-09 出 4；10-12 入 5 @3400（未来）。
//   asOf 10-02：10 吨／30,000。 asOf 10-05：8 吨／24,000。
//   asOf 10-08：18 吨／24,000+32,000＝56,000。 asOf 10-10（今天）：先进先出 14 吨／4×3000＋10×3200＝44,000（2026-10-11 改先进先出，原移动加权 56,000×14÷18＝43,555.56）。
//   asOf 10-20（比今天还晚）：按今天算，仍 14 吨（未来 10-12 的入库不因查询日放远而进来）。
// 入口：price.js 七份 stockRemain／movingPool、ai core.stockBySpec（today 参数即 asOf）、api/ai stockagg.stockBySpec(db, asOf)。
// 用法：node lab/d1508_asof_cutoff.js
const C = require('./g2_future_common'); const { probe } = require('./g2_future_checks');
const { ok, near, inn, out } = C;
(async () => {
  const orders = [inn('2026-10-01', 10, 3000), out('2026-10-03', 2), inn('2026-10-08', 10, 3200), out('2026-10-09', 4), inn('2026-10-12', 5, 3400)];
  const cases = [['2026-10-02', 10, 30000], ['2026-10-05', 8, 24000], ['2026-10-08', 18, 56000], ['2026-10-10', 14, 44000], ['2026-10-20', 14, 44000]];
  for (const c of cases) {
    const r = await probe(orders, c[0], c[0]);
    const sr = Object.keys(r).filter(k => /^stockRemain/.test(k));
    ok(sr.every(k => near(r[k].weight, c[1]) && Math.abs(r[k].cost - c[2]) < 0.011), 'asOf ' + c[0] + ' 七份 stockRemain 在库 ' + c[1] + ' 吨／' + c[2] + ' 元（首份实得 ' + r[sr[0]].weight + '／' + r[sr[0]].cost + '）');
    const others = Object.keys(r).filter(k => /^(movingPool|ai core|stockagg)/.test(k));
    ok(others.every(k => near(r[k].weight, c[1])), 'asOf ' + c[0] + ' movingPool／ai core／stockagg 在库 ' + c[1] + ' 吨（' + others.map(k => k + '=' + r[k].weight).filter(s => !s.endsWith('=' + c[1])).join('、') + '）');
  }
  C.done();
})();
