// d1174 · 2026-10-10：跨月的行按月分行写；撤修（去掉取数那一行）新列整列为空＝d1171 会红
const C = require('./d117x_common'); const ok = C.mkOk();
(async () => {
  console.log('\n【d1174】跨月分行、撤修再红');
  C.seed({ marks: [{ _id: '2026-09_out', ym: '2026-09', type: 'out', marked: true, count: 4 }, { _id: '2026-10_pickup', ym: '2026-10', type: 'pickup', marked: true, count: 1 }] });
  const { ws } = await C.gen('o-k', '2026-09-01', '2026-10-31');
  ok(ws.U5.v === '9月 出库单已装订；提货单还没标装订\n10月 出库单还没标装订；提货单已装订', 'Φ16 跨 9、10 月：分行各写各月：' + JSON.stringify(ws.U5.v));
  ok(ws.U6.v === '出库单已装订；提货单还没标装订', '只在 9 月出库的行不带月份前缀');
  const rev = await C.gen('o-k', '2026-09-01', '2026-10-31', { drop: [C.DROP_COL] });
  ok(rev.r.ok && C.colS(rev.ws).length === 0, '撤修：新列整列为空（对照 d1171 的断言会红）');
  if (ok.bad()) { console.log('❌ d1174 失败 ' + ok.bad()); process.exit(1); } console.log('✅ d1174 通过');
})();
