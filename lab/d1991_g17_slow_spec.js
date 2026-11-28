// d1991 · G17 滞销规格
const { F, ok, day, specs, run } = require('./remind_h');
const suite = async R => {
  const t = day('2026-10-31'), inp = { specs: specs(), todayNo: t, lastOutDay: {}, lastOutDate: {} };
  inp.lastOutDay[F.P20] = day('2026-10-08'); inp.lastOutDate[F.P20] = '2026-10-08';
  inp.lastOutDay[F.P16] = day('2026-10-25');
  const b = R.build(inp, 'boss'), s = b.slow || [];
  ok(s.length === 1 && s[0].spec === F.P20 && s[0].idleDays === 23, '1 只有 Φ20 连续 23 天没出货（Φ16 才 6 天）（实得 ' + s.map(x => x.spec + x.idleDays) + '）');
  ok(s[0] && s[0].grid.map(c => c.label).join() === '没出货（天）,在库（吨）,占库存资金（万元）,门槛（天）' && s[0].grid[1].v === '125' && s[0].grid[2].v === '12.160' && s[0].grid[3].v === '20' && s[0].grid[0].v === '23', '2 数格：没出货/在库/占库存资金/门槛（实得 ' + (s[0] && s[0].grid.map(c => c.v)) + '）');
  ok(s[0] && s[0].source === '出库单 最近一笔 10-08' && s[0].advice === '看测算', '3 出处写最近一笔出库日（实得 ' + (s[0] && s[0].source) + '）');
  const hi = R.build(inp, 'boss', { slowDays: 30 }).slow;
  ok(hi.length === 0, '4 门槛走配置：改成 30 天就不提醒（实得 ' + hi.length + ' 条）');
  const na = R.build({ specs: specs(), todayNo: t }, 'boss');
  ok(na.na.indexOf('G17') >= 0 && !na.slow, '5 没有出库日数据整项写暂不可用，不编（实得 na=' + na.na + '）');
  const none = R.build({ specs: [{ specKey: 'Z', markFen: 1, layers: [] }], todayNo: t, lastOutDay: { Z: 1 } }, 'boss').slow;
  ok(none.length === 0, '6 没有库存的规格不算滞销');
};
run('d1991 G17', suite, [
  ['不看门槛', 'if (idle < c.slowDays) return;', ''],
  ['没数据不标暂不可用', 'return { na: true, items: [] };', 'return { na: false, items: [] };'],
  ['无库存也算', 'm <= 0) return;\n    const idle', 'm < 0) return;\n    const idle']
]);
