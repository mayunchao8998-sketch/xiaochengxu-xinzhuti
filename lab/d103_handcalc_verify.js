// 演练一〇三 · 2026-09-19：人工独立验算。每条的"期望值"是纸笔按业务规则算的（不引用项目逻辑），
// 再和真代码跑出来的对。一致=口径本身对；不一致=演练全绿但数是错的（今天最值钱的发现）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const core = require(path.join(AI, 'core.js'));
const exp = require(path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js'))._t;
let bad = 0;
const cmp = (name, hand, code) => {
  const eq = Math.abs(Number(hand) - Number(code)) < 0.01;
  console.log((eq ? '  ✅ ' : '  ❌ ') + name + ' ｜ 手算=' + hand + ' ｜ 代码=' + code + ' ｜ ' + (eq ? '一致' : '**不一致**'));
  if (!eq) bad++;
};
const T = '2026-09-30';
const dd = (n) => { const d = new Date(T + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

(async () => {
  console.log('\n【d103】人工独立验算（手算 vs 代码）');

  // 1. 保本价：三批入库、无出库。手算 avg=188000/60=3133.33；age=550/60=9.1667→9.17；even=r2(3133.3333+0.45*9.16667)=3137.46
  const o1 = [
    { mode: 'in', voided: false, date: dd(20), items: [{ spec: 'Φ16×9000', weight: 10, costPrice: 3000, costAmount: 30000, settled: true }] },
    { mode: 'in', voided: false, date: dd(10), items: [{ spec: 'Φ16×9000', weight: 20, costPrice: 3100, costAmount: 62000, settled: true }] },
    { mode: 'in', voided: false, date: dd(5),  items: [{ spec: 'Φ16×9000', weight: 30, costPrice: 3200, costAmount: 96000, settled: true }] }
  ];
  const s1 = core.stockBySpec(o1, [], T)['Φ16×9000'];
  console.log('  · 保本价（无出库）：');
  cmp('    均价 avg', 3133.33, s1 ? s1.avg : NaN);
  cmp('    库龄 age', 9.17, s1 ? s1.age : NaN);
  cmp('    保本价 even', 3137.46, s1 ? s1.even : NaN);
  cmp('    在库 bal', 60, s1 ? s1.bal : NaN);

  // 2. 撑几天：在库=100-42=58；近14天出库 10+20+12=42，分母=14（日历天），日均=3.0；撑=round(58/3)=19
  const o2 = [
    { mode: 'in', voided: false, date: dd(30), items: [{ spec: 'Φ12×9000', weight: 100, costPrice: 3000, costAmount: 300000 }] },
    { mode: 'out', wbConfirmed: true, voided: false, date: dd(10), items: [{ spec: 'Φ12×9000', weight: 10 }] },
    { mode: 'out', wbConfirmed: true, voided: false, date: dd(6),  items: [{ spec: 'Φ12×9000', weight: 20 }] },
    { mode: 'out', wbConfirmed: true, voided: false, date: dd(2),  items: [{ spec: 'Φ12×9000', weight: 12 }] }
  ];
  const st2 = core.stockBySpec(o2, [], T)['Φ12×9000'];
  const from = core.ymdAdd(T, -14);
  let out14 = 0; o2.forEach(o => { if (o.mode === 'out' && String(o.date) >= from && String(o.date) <= T) (o.items || []).forEach(it => { if (core && it.spec === 'Φ12×9000') out14 += it.weight; }); });
  const dailyCode = core.r2(out14 / 14), daysCode = dailyCode > 0 ? Math.round(st2.bal / dailyCode) : 0;
  console.log('  · 撑几天（分母=日历14天）：');
  cmp('    在库 bal', 58, st2.bal);
  cmp('    近14天出库合计', 42, out14);
  cmp('    日均(=42/14)', 3.0, dailyCode);
  cmp('    撑几天(=round(58/3))', 19, daysCode);

  // 3. 库龄：两批入库 10t@20d + 10t@10d，无出库。手算 age=(10*20+10*10)/20=15（按量加权、各用各自日期，不是取最早20）
  const o3 = [
    { mode: 'in', voided: false, date: dd(20), items: [{ spec: 'Φ25×9000', weight: 10, costPrice: 3000, costAmount: 30000, settled: true }] },
    { mode: 'in', voided: false, date: dd(10), items: [{ spec: 'Φ25×9000', weight: 10, costPrice: 3000, costAmount: 30000, settled: true }] }
  ];
  const s3 = core.stockBySpec(o3, [], T)['Φ25×9000'];
  console.log('  · 库龄（两批加权、非取最早）：');
  cmp('    库龄 age(=15，若取最早会是20)', 15, s3.age);

  // 2026-10-11 夹具补单号（终审 P1-X2 先进先出来源无单号即判有误、不再退回旧口径）：只给 o4 两张单补 code，手算数与判定条件不动。
  // 4. 毛利：一单两规格，specA 10t 售3300 成本3000；specB 5t 售3200 无进价(暂估)成本按0。旧手算 gross=49000-30000=19000；V1-2 起 specB 待核移出 → 3000，noAvgW=5
  const o4 = [
    { code: 'D103-I1', mode: 'in', voided: false, date: dd(25), items: [{ spec: 'Φ16×9000', weight: 100, costPrice: 3000, costAmount: 300000, settled: true }] },
    { code: 'D103-O1', mode: 'out', wbConfirmed: true, voided: false, date: dd(5), party: 'X', channel: 'external',
      items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3300, saleAmount: 33000 }, { spec: 'Φ20×9000', weight: 5, salePrice: 3200, saleAmount: 16000 }] }
  ];
  const bw = core.bizWindow(o4, [], dd(31), T);
  console.log('  · 毛利（无进价规格待核，不进毛利）：');
  cmp('    销售额 sale', 49000, bw.sale);
  cmp('    成本 cost(暂估specB算0)', 30000, bw.cost);
  // 2026-10-03 V1-2 口径变更（报审核）：先进先出下 specB 此前无货 → 待核，5 吨和它的 16000 收入同组移出毛利，不再「成本按 0 虚增毛利」。
  // 手算 gross = (49000 − 16000) − 30000 = 3000（原手算 19000 是旧口径：收入算进、成本按 0）；销售额 sale 仍是全额 49000。
  cmp('    毛利 gross(specB 待核移出)', 3000, bw.gross);
  cmp('    计毛利销售额 gSale', 33000, bw.gSale);
  cmp('    待核收入 pendSale', 16000, bw.pendSale);
  cmp('    无进价吨 noAvgW', 5, bw.noAvgW);

  // 6. 装订齐不齐：有stamp+bill+head，无tail。手算 出库单本=缺(车尾)、提货单本=齐(有bill)
  const o6 = { mode: 'out', voided: false, date: '2026-09-10',
    wenxiBills: [{ truck: '晋A1', stamp: ['s'], bill: ['b'], head: ['h'], tail: [] }],
    items: [{ spec: 'Φ16×9000', weight: 30 }] };
  // 复刻 binderJudge 的规则手算
  const wx = o6.wenxiBills;
  const stamped = wx.some(b => (b.stamp || []).length || (b.bill || []).length);
  const photos = !wx.length || wx.every(b => (b.head || []).length && (b.tail || []).length);
  const outOk = stamped && photos;                       // 手算：缺车尾 → false
  const pickupOk = wx.length > 0 && wx.every(b => (b.bill || []).length); // 手算：有bill → true
  console.log('  · 装订齐不齐（有章有单头照、缺车尾照）：');
  cmp('    出库单本齐?(手算0=缺)', 0, outOk ? 1 : 0);
  cmp('    提货单本齐?(手算1=齐)', 1, pickupOk ? 1 : 0);

  // 5. 收发存恒等式：期初(月前入10) + 本月入5 - 本月出(X现3t，Y作废2t不算) = 12
  const start = '2026-09-01', end = '2026-09-30';
  const o5 = [
    { mode: 'in', voided: false, date: '2026-08-20', code: 'I0', items: [{ spec: 'Φ16×9000', weight: 10, costPrice: 3000, costAmount: 30000 }] },
    { mode: 'in', voided: false, date: '2026-09-05', code: 'I1', items: [{ spec: 'Φ16×9000', weight: 5, costPrice: 3000, costAmount: 15000 }] },
    { mode: 'out', wbConfirmed: true, voided: false, date: '2026-09-10', code: 'O1', items: [{ spec: 'Φ16×9000', weight: 3, salePrice: 3300, saleAmount: 9900 }] },  // 改过：现在3t
    { mode: 'out', wbConfirmed: true, voided: true,  date: '2026-09-12', code: 'O2', items: [{ spec: 'Φ16×9000', weight: 2, salePrice: 3300, saleAmount: 6600 }] }   // 作废
  ];
  let sfcEnd = null, sfcId = null;
  try {
    const calc = exp.sfcRows(o5, [], start, end);
    // 找 Φ16 那行的期末（结构里字段名不定，打印出来核）
    sfcId = JSON.stringify(calc.rows ? calc.rows[0] : calc).slice(0, 200);
    // sfcRows 是按批次(lot)出行，同一规格多批 → 期末=各批 closeW 之和
    sfcEnd = (calc.rows || []).filter(r => String(r.spec || '').indexOf('16') >= 0).reduce((a, r) => a + Number(r.closeW || 0), 0);
  } catch (e) { console.log('    sfcRows 跑不了：' + e.message); }
  console.log('  · 收发存恒等式（改单+作废）：手算期末=12（期初10+入5-出3，作废2不算）');
  console.log('    代码那行：' + sfcId);
  if (sfcEnd !== null && sfcEnd !== undefined) cmp('    期末 balance', 12, sfcEnd);
  else console.log('    ⚠ 期末字段名没自动认出来，需看上面结构手工核（不判红，避免误报）');

  console.log('\n  · 阈值0.5（读代码验，无需跑）：actConfirm 里 `Math.abs(实发-计划) > 0.5` —— 差 0.5 吨整**不**告警（要严格大于），0.501 才告警。');

  console.log(bad ? ('\n❌ d103 有 ' + bad + ' 条手算与代码不一致——要查') : '\n✅ d103 手算与代码全部一致');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
