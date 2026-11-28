// d8140 · 问1194 提醒卡照渲染落地（一）：库存／订单侧 G15 G18 G20 G30 g12 g14 的标题与数格
// 标题不带数、数进数格；每条带反证（把标题写回旧句式，断言必须变红）。只用演示数。
const { F, ok, day, specs, T } = require('./remind_h');
const RO0 = require('../cloudfunctions/ai/remind_order.js');
const noDigit = t => !/\d/.test(t);
function orderChecks(RO) {
  const f14 = RO.scaleFacts(30, 29.4, 910, RO.cfgOf({}));
  const g14 = RO.g14(f14, 'C1');
  ok(g14 && g14.title === '结算吨位比出库少，超出门槛' && noDigit(g14.title) && g14.cells.map(c => c.l).join() === '出库,结算,少收吨,少收额' && g14.cells[2].n === '0.60', '05 g14 标题不带吨数，少收吨在数格');
  const f12 = { th: 30, specs: [{ spec: 'Φ20×12000', hiBy: '张三', loBy: '李四', hi: 960, lo: 910, spread: 50, n: 4 }] };
  const g12 = RO.g12(f12);
  ok(g12 && g12.title === '同周同规格，业务经理之间报价差得多' && noDigit(g12.title) && g12.cells.map(c => c.l).join() === '最高 张三,最低 李四,门槛,价差（元/吨）' && g12.cells[3].n === '50' && g12.cells[1].cls === 'warn', '06 g12 标题不带价差，四格 最高／最低／门槛／价差（元/吨）');
}
const suite = async R => {
  const CODE = { '2026-09-15': 'A', '2026-09-25': 'B', '2026-10-05': 'C', '2026-10-01': 'D', '2026-09-20': 'E' };
  const sp = specs().map(s => Object.assign({}, s, { layers: s.layers.map(l => Object.assign({}, l, { code: CODE[l.date] })) }));
  const b = R.build({ specs: sp, todayNo: day('2026-10-31') }, 'boss');
  const g15 = b.items.filter(x => x.id === 'G15')[0];
  ok(g15 && g15.title === '挂牌价已低于在库成本，这批货在浮亏' && noDigit(g15.title) && !/元/.test(g15.title) && g15.grid.length === 4 && g15.grid[3].label === '合计（元）', '01 G15 标题不带金额，合计在数格');
  const g18 = R.g18({ quote: { spec: 'Φ20×12000', quoteFen: 91000, milli: 30000 }, markNowFen: 94000, markAt: '今日 09:10' });
  ok(g18 && g18.title === '挂牌已上涨，这单还按老价报' && noDigit(g18.title) && g18.grid.map(c => c.label).join() === '本单报价（元/吨）,现挂牌（元/吨）,差（元/吨）,少赚（元）', '02 G18 标题不带两个价，数在数格');
  const g20 = R.build({ inquiries: [{ spec: 'Φ18×9000', n: 3, milli: 45000, availableMilli: 0, avgMarginFenPerTon: 4000 }] }, 'boss').items.filter(x => x.id === 'G20')[0];
  ok(g20 && g20.title === 'Φ18×9000 缺货，有询价没接住' && !/笔/.test(g20.title) && g20.grid.map(c => c.label).join() === '询价（笔）,缺口（吨）,错过毛利（元）' && g20.grid[0].v === '3', '03 G20 标题不带笔数，询价笔数在数格');
  // G30：三档，标题统一「批次 X 快到保本线／已到保本线／已低于保本线」，不带天数和亏损额，数格仍是 采购价／保本线／余量
  const lay = (code, leftFen) => ({ code, dayNo: day('2026-10-01'), leftFen, leftMilli: 10000 });
  const mk = (mark, leftFen) => ({ todayNo: day('2026-10-31'), freightFen: 10300, specs: [{ specKey: 'Φ20×12000', markFen: mark, layers: [lay('R1', leftFen)] }] });
  const rows = [];
  for (let m = 90000; m <= 110000; m += 250) R.g30(mk(m, 860000), {}).forEach(x => rows.push(x));
  const by = t => rows.filter(x => x.tier === t)[0];
  const near = by('near'), below = by('below');
  ok(near && near.title === '批次 ' + near.code + ' 快到保本线' && noDigit(near.title.replace(near.code, '')) && !/天/.test(near.title), '04a G30 快到保本线：标题不带天数（实得 ' + (near && near.title) + '）');
  ok(below && below.title === '批次 ' + below.code + ' 已低于保本线' && !/亏|元/.test(below.title), '04b G30 已低于保本线：标题不带每吨亏多少（实得 ' + (below && below.title) + '）');
  ok(rows.length && rows.every(x => x.grid.map(c => c.label).join() === '采购价（元/吨）,保本线（元/吨）,余量（元/吨）'), '04c G30 数格仍是采购价／保本线／余量三格，不加「还剩（天）」');
  orderChecks(RO0);
};
// 反证：把新标题写回旧句式，对应断言必须变红
const { load } = require('./load');
const revs = [
  ['G15 标题写回带金额', "title: '挂牌价已低于在库成本，这批货在浮亏',", "title: '挂牌价已低于在库成本，这批货浮亏 1 元',"],
  ['G18 标题写回带价', "title: '挂牌已上涨，这单还按老价报',", "title: '挂牌已涨到 940，这单还按老价 910 报',"],
  ['G20 标题写回带笔数', "title: q.spec + ' 缺货，有询价没接住',", "title: q.spec + ' 缺货，3 笔询价没接住',"],
  ['G30 标题写回带天数', "title: '批次 ' + code + ' ' + TXT[t],", "title: '批次 ' + code + ' ' + TXT[t] + (t === 'near' ? '，约 3 天后保本' : ''),"],
];
const orderRevs = [
  ['g12 标题写回带价差', "title: '同周同规格，业务经理之间报价差得多', spec: w.spec,", "title: '同周同规格，业务经理之间价差 ' + num1(w.spread) + ' 元/吨', spec: w.spec,"],
  ['g12 去掉价差格', ", cell('价差（元/吨）', num1(w.spread))]", "]"],
  ['g14 标题写回带吨数', "title: '结算吨位比出库少，超出门槛',", "title: '结算吨位比出库少 ' + num(f.diffT, 2) + ' 吨，超出门槛',"],
];
(async () => {
  await suite(load('cloudfunctions/ai/remind_stock.js'));
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const proof = async (name, file, from, to, fn) => {
    let R2; try { R2 = load(file, { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + name + ' 加载失败：' + e.message); return; }
    const b0 = T.bad, n0 = T.n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await fn(R2); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); T.bad = b0; T.n = n0;
    ok(red.length > 0, '反证 ' + name + '：红了 ' + red.length + ' 条');
  };
  for (const r of revs) await proof(r[0], 'cloudfunctions/ai/remind_stock.js', r[1], r[2], suite);
  for (const r of orderRevs) await proof(r[0], 'cloudfunctions/ai/remind_order.js', r[1], r[2], async R => orderChecks(R));
  ok(!noDigit('挂牌价已低于在库成本，这批货浮亏 7,850 元'), '反证 noDigit 判据对旧标题为红');
  console.log(T.bad ? '\n❌ d8140 有 ' + T.bad + ' 处不对（共 ' + T.n + ' 条）' : '\n✅ d8140 全部通过（共 ' + T.n + ' 条）');
  process.exit(T.bad ? 1 : 0);
})();
