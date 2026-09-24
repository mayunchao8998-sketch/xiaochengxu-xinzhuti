// 演练六十七 · 2026-09-17 计价规则全核（马超：「导出的各个表格……包括各个计价规则」）
//
// 取价逻辑在四处各有一份：小程序 utils/price.js、导出云函数、每日邮件云函数（price.js / exportCore.js）。
// 这里做两件事：
//   一、把写在注释里的每条规则逐条钉住（就近沿用、周末归周五、周末价不认、同日取新、品类/直径、价差、结算价兜底……）
//   二、随机造几千组价目表与发货日，四份算出来必须一个数不差——哪份漂了当场报出来
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const { load, stub, ROOT, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (m, got, want) => ok(Math.abs(Number(got) - Number(want)) < 0.005, m + '　得 ' + got + ' / 应 ' + want);

// 取云函数里没导出的内部函数：在源码尾巴挂一行 __T，其余照 load.js 的做法加载真本
function loadT(rel, names) {
  const file = path.join(ROOT, rel);
  const src = fs.readFileSync(file, 'utf8') + '\n;module.exports.__T = {'
    + names.map(n => n + ': (typeof ' + n + " !== 'undefined' ? " + n + ' : null)').join(', ') + '};';
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  const req = (id) => {
    if (id === 'wx-server-sdk') return stub;
    if (id === 'jszip' || id === 'nodemailer') return {};
    if (id === './api.js') return { call: async () => [] };
    return m.require(id);
  };
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports.__T;
}
const FE = loadT('miniprogram/utils/price.js', ['priceOf', 'lineCost', 'millOf', 'expandPrices']);
const EX = loadT('cloudfunctions/export/index.js', ['priceOf', 'purchasePrice', 'normSpecX', 'finReconRows', 'saleBillRows']);
const DP = loadT('cloudfunctions/dailyExportMail/price.js', ['priceOf', 'lineCost']);
const DC = loadT('cloudfunctions/dailyExportMail/exportCore.js', ['priceOf', 'purchasePrice']);
const SP = require('./mpreq').u('utils/specs.js');
const COPIES = [['小程序', (p, s, d) => FE.priceOf(p, SP.normSpec(s), d)],
                ['导出云函数', (p, s, d) => EX.priceOf(p, EX.normSpecX(s), d)],
                ['邮件 price.js', (p, s, d) => DP.priceOf(p, SP.normSpec(s), d)],
                ['邮件 exportCore', (p, s, d) => DC.priceOf(p, EX.normSpecX(s), d)]];
ok(COPIES.every(c => typeof c[1] === 'function') && FE.priceOf && EX.priceOf && DP.priceOf && DC.priceOf, '四份取价函数都拿到了');

// 价目：2026-09-07 周一 … 09-13 周日
const P = (date, dia, cat, mill, spread, ct) => ({ date, diameter: dia, category: cat, mill, spread, createTime: ct || date + 'T08:00:00Z' });
const prices = [
  P('2026-09-07', 14, '螺纹钢', 3200, 103),
  P('2026-09-09', 14, '螺纹钢', 3250, 103),
  P('2026-09-09', 14, '螺纹钢', 3270, 103, '2026-09-09T10:00:00Z'),   // 同日两条，取写入晚的
  P('2026-09-11', 14, '螺纹钢', 3300, 110),                           // 周五，价差换成 110
  P('2026-09-12', 14, '螺纹钢', 9999, 103),                           // 周六的价：一律不认
  P('2026-09-07', 14, '盘螺',   3350, 103),
  P('2026-09-07', 8,  '高线',   3400, 103),
  P('2026-09-07', 28, '螺纹钢', 50, 103)                              // 价差比建龙价还大
];

console.log('\n【d67】计价规则全核');
console.log('\n══ 一、取价规则逐条（四份都要对）══');
const cases = [
  ['发货日早于最早一期 → 取不到（待定价）', 'Φ14×9000', '2026-09-06', 0],
  ['当天就有价 → 用当天', 'Φ14×9000', '2026-09-07', 3097],
  ['没变价的日子 → 沿用上一期', 'Φ14×9000', '2026-09-08', 3097],
  ['同一生效日两条 → 取写入晚的（3270−103）', 'Φ14×9000', '2026-09-10', 3167],
  ['周五 → 当天价，价差按当期 110', 'Φ14×9000', '2026-09-11', 3190],
  ['周六发货 → 用周五价，周六那条不认', 'Φ14×9000', '2026-09-12', 3190],
  ['周日发货 → 用周五价', 'Φ14×9000', '2026-09-13', 3190],
  ['下周一 → 仍沿用周五（周六那条残留不能接管）', 'Φ14×9000', '2026-09-14', 3190],
  ['盘螺与螺纹钢分开取', 'Φ14盘螺', '2026-09-08', 3247],
  ['「线材」按高线取', 'Φ8线材', '2026-09-08', 3297],
  ['高线', 'Φ8高线', '2026-09-08', 3297],
  ['Φ8 螺纹钢没报过价 → 取不到', 'Φ8×9000', '2026-09-08', 0],
  ['价差大于建龙价 → 不出负价，按取不到', 'Φ28×12000', '2026-09-08', 0],
  ['全角/俄文字母规格与正常规格同价', 'Ф１４х９０００', '2026-09-08', 3097],
  ['没有发货日 → 取不到', 'Φ14×9000', '', 0]
];
cases.forEach(([m, s, d, want]) => {
  const got = COPIES.map(c => c[1](prices, s, d));
  ok(got.every(g => Math.abs(g - want) < 0.005), m + '　应 ' + want + '　四份得 ' + got.join(' / '));
});
eq('建龙价本身（建议售价用）周六发货取周五 mill', FE.millOf(prices, 'Φ14×9000', '2026-09-12'), 3300);

console.log('\n══ 二、单行成本（已结算 / 暂估）══');
const lc = FE.lineCost;
let r = lc({ spec: 'Φ14×9000', weight: 10, settled: true, costPrice: 3000, costAmount: 30500 }, '2026-09-08', prices);
eq('已结算：单价用结算单价', r.price, 3000); eq('已结算：金额用结算单上的含税金额（不是 吨×单价）', r.amount, 30500);
r = lc({ spec: 'Φ14×9000', weight: 10, settled: true, costPrice: 0, costAmount: 30500 }, '2026-09-08', prices);
eq('已结算只有金额 → 单价 = 金额÷吨', r.price, 3050); ok(r.priced, '  且算「取到价」');
r = lc({ spec: 'Φ14×9000', weight: 10, settled: true, costPrice: 3010 }, '2026-09-08', prices);
eq('已结算只有单价 → 金额 = 吨×单价', r.amount, 30100);
r = lc({ spec: 'Φ14×9000', weight: 10.123, settled: false }, '2026-09-13', prices);
eq('未结算：按发货日指导价暂估（周日→周五 3190）', r.price, 3190); eq('  金额保留两位', r.amount, 32292.37);
r = lc({ spec: 'Φ8×9000', weight: 5 }, '2026-09-08', prices);
ok(!r.priced && r.amount === 0, '取不到价 → 金额 0、标「未取到价」（不硬凑）');
// 导出与邮件两份的采购单价要和小程序同口径
[['导出', EX.purchasePrice], ['邮件', DC.purchasePrice]].forEach(([n, f]) => {
  eq(n + '：已结算只有金额 → 金额÷吨', f({ weight: 10, settled: true, costAmount: 30500 }, '2026-09-08', prices), 3050);
  eq(n + '：未结算 → 指导价', f({ spec: 'Φ14×9000', weight: 10 }, '2026-09-12', prices), 3190);
});
// 价目新旧两种存法展开后同价
const docNew = [{ date: '2026-09-07', spread: 103, createTime: '2026-09-07T08:00:00Z', items: [{ diameter: 14, category: '螺纹钢', mill: 3200 }] }];
eq('按天整条存的新价目展开后照常取价', FE.priceOf(FE.expandPrices(docNew), 'Φ14×9000', '2026-09-08'), 3097);

console.log('\n══ 三、四份取价随机对拍 ══');
let seed = 20260917;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = a => a[Math.floor(rnd() * a.length)];
const day = n => new Date(Date.UTC(2026, 7, 1 + n)).toISOString().slice(0, 10);
const SPECS = ['Φ12×9000', 'Φ14×12000', 'Φ16盘螺', 'Φ8高线', 'Φ8线材', 'Φ10×9000', 'ф１２×９０００', 'Φ14.5×9000', 'Φ6盘螺', 'Φ6高线'];
let diff = 0, first = '';
for (let t = 0; t < 5000; t++) {
  const list = [];
  const n = 1 + Math.floor(rnd() * 12);
  for (let i = 0; i < n; i++) {
    list.push(P(day(Math.floor(rnd() * 40)), pick([6, 8, 10, 12, 14, 14.5, 16]), pick(['螺纹钢', '盘螺', '高线']),
      2800 + Math.floor(rnd() * 800), pick([0, 103, 110, 3000]), rnd() < 0.3 ? '2026-08-01T' + String(10 + Math.floor(rnd() * 9)) + ':00:00Z' : undefined));
  }
  const s = pick(SPECS), d = rnd() < 0.05 ? '' : day(Math.floor(rnd() * 45));
  const got = COPIES.map(c => c[1](list, s, d));
  if (got.some(g => Math.abs(g - got[0]) > 0.005)) {
    diff++;
    if (!first) first = s + ' @ ' + d + ' → ' + COPIES.map((c, i) => c[0] + ' ' + got[i]).join('，');
  }
}
ok(diff === 0, '5000 组随机价目 × 发货日，四份取价一个数不差' + (diff ? '（' + diff + ' 组不一致，例：' + first + '）' : ''));

console.log('\n══ 四、销售结算单金额 ══');
const sb = EX.saleBillRows({ mode: 'out', items: [
  { spec: 'Φ14×9000', weight: 23.427, salePrice: 3250, pieces: 9 },
  { spec: 'Φ14×9000', weight: 0.333, salePrice: 3333.33, pieces: 1 }
] });
const rowsSB = Array.isArray(sb) ? sb : [];
ok(rowsSB.length === 2, '销售结算单有 2 行明细');
rowsSB.forEach((x, i) => {
  eq('第' + (i + 1) + '行 含税金额 = 吨 × 单价（两位）', x.amtTax, Number((x.weight * x.priceTax).toFixed(2)));
  eq('第' + (i + 1) + '行 不含税单价 = 单价 ÷ 1.13', x.priceNo, Number((x.priceTax / 1.13).toFixed(2)));
  eq('第' + (i + 1) + '行 税额 = 含税金额 − 不含税金额', x.tax, Number((x.amtTax - x.amtNo).toFixed(2)));
});
eq('23.427 吨 × 3250 = 76137.75', rowsSB[0] && rowsSB[0].amtTax, 76137.75);

(async () => {
  console.log('\n══ 五、给财务那张出库单：按批次取采购价 ══');
  // 口径（马超 2026-09-11）：对应入库批次的采购价；不亏取最老的批，全亏取亏得最少的批
  const _ = stub.database().command;
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'pd', date: '2026-09-01', spread: 103, items: [{ diameter: 14, category: '螺纹钢', mill: 3200 }] }];
  S.orders = [
    { _id: 'b1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ14×9000', weight: 30, settled: true, costPrice: 3000, costAmount: 90000 }] },
    { _id: 'b2', mode: 'in', date: '2026-09-03', items: [{ spec: 'Φ14×9000', weight: 30, settled: true, costPrice: 3100, costAmount: 93000 }] },
    { _id: 'b3', mode: 'in', date: '2026-09-05', items: [{ spec: 'Φ14×9000', weight: 30, settled: true, costPrice: 3400, costAmount: 102000 }] }
  ];
  const mk = (price) => ({ _id: 'o1', mode: 'out', date: '2026-09-10', saleSettleStatus: 'settled',
    items: [{ spec: 'Φ14×9000', weight: 10, salePrice: price, pieces: 4 }] });
  const pr = async (price) => {
    const rows = await EX.finReconRows(mk(price));
    const r0 = (rows || [])[0] || {};
    if (Math.abs(r0.amtTax - Number((r0.weight * r0.priceTax).toFixed(2))) > 0.005) return NaN;
    return r0.priceTax;
  };
  eq('售价 3250：三批里前两批不亏 → 取最老那批 3000', await pr(3250), 3000);
  eq('售价 3050：只有第一批不亏 → 取 3000', await pr(3050), 3000);
  eq('售价 2900：全亏 → 取亏得最少的 3000', await pr(2900), 3000);
  S.orders[0].items[0].costPrice = 3500; S.orders[0].items[0].costAmount = 105000;
  eq('最老批变贵（3500）、售价 3200：不亏的只剩 3100 → 取 3100', await pr(3200), 3100);

  console.log(bad === 0 ? '\n✅ d67 全部通过' : ('\n❌ d67 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
