// d2200 · N17：G17 补「看测算」半屏的数——日占用、累计、挂牌价、在库成本（先进先出）、挂牌高于成本
const { F, ok, day, specs, run } = require('./remind_h');
const suite = async R => {
  const t = day('2026-10-31');
  const sp = specs();
  const inp = { specs: sp, todayNo: t, lastOutDay: { [F.P20]: day('2026-10-08') }, lastOutDate: { [F.P20]: '2026-10-08' } };
  const g = R.g17(inp, { slowDays: 20 });
  const it = g.items.filter(x => x.spec === F.P20)[0];
  console.log('  实得 calc ' + JSON.stringify(it && it.calc));
  ok(it && it.calc, '1 G17 条目带 calc');
  const c = it.calc, s = sp.filter(x => x.specKey === F.P20)[0];
  const m = s.layers.reduce((a, l) => a + l.leftMilli, 0), cost = s.layers.reduce((a, l) => a + l.leftFen, 0);
  ok(c.costFen === cost, '2 占库存资金＝FIFO 剩余层 leftFen 之和（与格子「占库存资金」同一口径）');
  ok(c.dayFen === Math.round(45 * m / 1000), '3 每天占用＝在库吨 × 0.45 元/吨/天（RATE_FEN 45 分）');
  ok(c.accFen === c.dayFen * c.idleDays && c.idleDays === 23, '4 累计＝每天占用 × 没出货天数（23 天）');
  ok(c.markFen === s.markFen, '5 挂牌价＝sp.markFen');
  ok(c.perFen === Math.round(cost * 1000 / m), '6 在库成本＝剩余层加权每吨');
  ok(c.diffFen === c.markFen - c.perFen, '7 挂牌高于成本＝挂牌价−在库成本');
  ok(it.grid[2].v === '12.160' && it.grid[2].label === '占库存资金（万元）', '7b 数格「占库存资金」＝12160000 分＝12.160 万（全站三位小数；原式少乘 10 倍显示 1.2 万；实得 ' + it.grid[2].v + '）');
  const allFen = sp.reduce((a, x) => a.concat(x.layers || []), []).reduce((a, l) => a + l.leftFen, 0);
  ok(c.stockFen === allFen && allFen > 0, '7c 在库货值＝全部规格 FIFO 剩余层 leftFen 之和（实得 ' + c.stockFen + '，应 ' + allFen + '）');
  ok(c.stockPct === Math.round(c.costFen * 100 / allFen), '7d 占比＝本卡 costFen ÷ 在库货值（实得 ' + c.stockPct + '%）');
  const oneMiss = specs(); const other = oneMiss.filter(x => x.specKey !== F.P20 && (x.layers || []).length)[0];
  if (other) { delete other.layers[0].leftFen; }
  const g4 = R.g17({ specs: oneMiss, todayNo: t, lastOutDay: inp.lastOutDay }, { slowDays: 20 });
  const i4 = g4.items.filter(x => x.spec === F.P20)[0];
  ok(!other || (i4.calc.stockFen === null && i4.calc.stockPct === null && i4.calc.costFen === cost), '7e 任一规格有一层缺成本，在库货值与占比整条为 null，本卡 costFen 不受影响');
  const noMark = specs(); noMark.forEach(x => { delete x.markFen; });
  const g2 = R.g17({ specs: noMark, todayNo: t, lastOutDay: inp.lastOutDay }, { slowDays: 20 });
  const i2 = g2.items.filter(x => x.spec === F.P20)[0];
  ok(i2 && i2.calc.markFen === null && i2.calc.diffFen === null, '8 没有挂牌价时挂牌价与差额为 null，不编');
  const noCost = specs(); noCost.forEach(x => (x.layers || []).forEach(l => { delete l.leftFen; }));
  const g3 = R.g17({ specs: noCost, todayNo: t, lastOutDay: inp.lastOutDay }, { slowDays: 20 });
  const i3 = g3.items.filter(x => x.spec === F.P20)[0];
  ok(i3 && i3.calc.costFen === null && i3.calc.perFen === null && i3.calc.diffFen === null, '9 成本层缺数时占库存资金、在库成本、差额为 null，不编');
};
run('d2200 G17 看测算数', suite, [
  ['日占用不乘吨数', "const dayFen = Math.round(RATE_FEN * m / 1000)", "const dayFen = Math.round(RATE_FEN)"],
  ['累计不乘天数', "accFen: dayFen * idle", "accFen: dayFen"],
  ['数格单位错 10 倍', "(costFen / 1000000).toFixed(3)", "(costFen / 10000000).toFixed(3)"],
  ['在库货值只算本规格', "(inp.specs || []).reduce((a, sp) => a.concat(sp.layers || []), [])", "(inp.specs || []).filter(sp => sp.specKey === inp.lastOutDay.__x || sp.layers === sp.layers && sp.specKey === (Object.keys(inp.lastOutDay)[0])).reduce((a, sp) => a.concat(sp.layers || []), [])"],
  ['缺层也照算占比', "allLayers.length && allLayers.every(l => layerCostFen(l) !== null)", "allLayers.length"],
  ['差额反号', "diffFen: (mk !== null && perFen !== null) ? mk - perFen : null", "diffFen: (mk !== null && perFen !== null) ? perFen - mk : null"]
]);
