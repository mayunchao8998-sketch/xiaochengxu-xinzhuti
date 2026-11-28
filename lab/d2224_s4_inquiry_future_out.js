// d2224 · 2026-10-16 B 组 S4：G20 询价事实 liveInquiries 的「可用库存」与 stockagg.reservedBySpec 同口径——日期在今天之后的未作废出库单还没减结存，同规格的货不能再被询价当成可用
//   手算（asOf 2026-10-15，Φ20×12000 在库 40+25+60＝125 吨，待审计划 30 吨）：
//     无未来出库单 → 可用 125 吨；加一张 10-20 的出库单 20 吨 → 可用 105 吨；作废的、日期今天及以前的未来出库不扣；另一规格的不扣
//   反证：去掉新加的扣减循环 → 可用仍 125 吨，红
// 用法：node lab/d2224_s4_inquiry_future_out.js
const { F, ok, run, day } = require('./remind_h');
const OUT = (id, date, spec, w, extra) => Object.assign({ _id: id, code: id, mode: 'out', wxStatus: 'done', date, voided: false, totalWeight: w, items: [{ spec, weight: w, saleAmount: 0 }] }, extra || {});
const suite = async R => {
  const pl = () => [F.plan('P1', 'pending', 30, 950)];
  const av = os => { const q = R.liveInquiries(os, pl(), F.prices(), '2026-10-15', day('2026-10-15')); return q && q[0] ? q[0].availableMilli : null; };
  ok(av(F.orders()) === 125000, 'S4.1 无未来出库单：可用 125.000 吨（实得 ' + av(F.orders()) + '）');
  ok(av(F.orders().concat([OUT('FU1', '2026-10-20', F.P20, 20)])) === 105000, 'S4.2 10-20 的出库单 20 吨还没减结存：可用 105.000 吨（实得 ' + av(F.orders().concat([OUT('FU1', '2026-10-20', F.P20, 20)])) + '）');
  ok(av(F.orders().concat([OUT('FU2', '2026-10-20', F.P20, 20, { voided: true })])) === 125000, 'S4.3 作废的未来出库单不扣');
  const todayOnly = av(F.orders().concat([OUT('FU3', '2026-10-15', F.P20, 20)]));
  ok(todayOnly === 105000, 'S4.4 今天的出库单只扣一次（层算法扣），不被未来出库循环再扣一遍（实得 ' + todayOnly + '）');
  ok(av(F.orders().concat([OUT('FU4', '2026-10-20', F.P16, 5)])) === 125000, 'S4.5 别的规格的未来出库不影响本规格');
  const k16 = OUT('FU5', '2026-10-20', 'Φ20×12米', 20);
  ok(av(F.orders().concat([k16])) === 105000, 'S4.6 规格写法不同（×12米）按规格键并进同规格（实得 ' + av(F.orders().concat([k16])) + '）');
};
run('d2224 S4', suite, [
  ['去掉未来出库扣减', "if (!o || o.voided === true || o.mode !== 'out' || typeof o.date !== 'string' || !(o.date > asOf)) continue;", 'continue;'],
  ['未来出库不分作废', "o.voided === true || o.mode !== 'out'", "o.mode !== 'out'"],
]);
