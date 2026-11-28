// d2134 · A24：companyInput 同步写 lastOutDate，G17 出处显示最近一笔出库 MM-DD（根因：只写 lastOutDay）
const { F, ok, day, specs, run } = require('./remind_h');
const suite = async R => {
  const t = day('2026-10-31');
  const OUT = (id, d) => ({ _id: id, code: id, mode: 'out', date: d, voided: false, items: [{ spec: F.P20, weight: 5 }] });
  // 故意把较新的日期放前面、较旧的放后面，验证取最大值规则
  const inp = R.companyInput([OUT('A', '2026-10-08'), OUT('B', '2026-10-03')], null, [], '2026-10-31', t);
  ok(inp.lastOutDate && inp.lastOutDate[F.P20] === '2026-10-08', '1 companyInput 写出 lastOutDate，取最近一笔（实得 ' + JSON.stringify(inp.lastOutDate) + '）');
  ok(inp.lastOutDay && inp.lastOutDay[F.P20] === day('2026-10-08'), '2 lastOutDay 与 lastOutDate 同一笔');
  const inp2 = R.companyInput([OUT('B', '2026-10-03'), OUT('A', '2026-10-08')], null, [], '2026-10-31', t);
  ok(inp2.lastOutDate[F.P20] === '2026-10-08', '3 顺序反过来结果相同');
  const g = R.g17({ specs: specs(), todayNo: t, lastOutDay: inp.lastOutDay, lastOutDate: inp.lastOutDate }, { slowDays: 20 });
  const it = g.items.filter(x => x.spec === F.P20)[0];
  ok(it && it.source === '出库单 最近一笔 10-08', '4 G17 出处显示 MM-DD（实得 ' + (it && it.source) + '）');
  const g2 = R.g17({ specs: specs(), todayNo: t, lastOutDay: inp.lastOutDay }, { slowDays: 20 });
  const it2 = g2.items.filter(x => x.spec === F.P20)[0];
  ok(it2 && /暂不可用/.test(it2.source), '5 没有 lastOutDate 时仍显示「暂不可用」，不编（实得 ' + (it2 && it2.source) + '）');
  const bad = R.companyInput([{ mode: 'out', date: 'x', voided: false, get items() { throw new Error('boom'); } }], null, [], '2026-10-31', t);
  ok(bad.lastOutDay === undefined && bad.lastOutDate === undefined, '6 读单出错时两者一起删，G17 整项暂不可用');
};
run('d2134 G17 出处日期', suite, [
  ['不写 lastOutDate', "inp.lastOutDate[sk] = o.date; }", "}"],
  ['不跟着取最大值', "{ inp.lastOutDay[sk] = d; inp.lastOutDate[sk] = o.date; }", "{ inp.lastOutDay[sk] = d; } inp.lastOutDate[sk] = o.date;"],
  ['catch 不删 lastOutDate', "delete inp.lastOutDay; delete inp.lastOutDate;", "delete inp.lastOutDay;"]
]);
