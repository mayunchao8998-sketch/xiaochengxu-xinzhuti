// d17 · 领导审批页的「本单盈亏」小票
//
// 2026-08-30 加：领导批之前就该看见这批货赚多少。
// 这一块算的是钱，所以不读代码、不另写公式，直接把 planapprove 真本页跑起来，
// 喂真实形状的计划单和指导价，读 data.list[0].pl 看它算出什么。
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (m, got, want) => ok(String(got) === String(want), m + '　得 ' + got + ' / 期 ' + want);

// 指导价：螺纹钢 Φ12/Φ14 建龙 3205、价差 103 → 我方采购单价 3102
const ITEMS = [
  { diameter: 12, category: '螺纹钢', mill: 3205, net: 3580, label: 'Φ12' },
  { diameter: 14, category: '螺纹钢', mill: 3205, net: 3580, label: 'Φ14' },
  { diameter: 16, category: '螺纹钢', mill: 3125, net: 3500, label: 'Φ16' },
];
// 生效日必须是工作日：priceOf 里「周末那期一律不认」是硬规则
const PRICES = [{ date: '2026-08-27', spread: 103, createTime: '2026-08-27T01:00:00Z', items: ITEMS }];

function plan(over) {
  return Object.assign({
    _id: 'p1', schemeCode: 'TZ-202608-30', customerName: '山西超跃钢铁有限公司',
    byName: '姚旭升', createTime: '2026-08-30T01:12:00Z',
    delivery: 'self', region: '', freight: 0, totalWeight: 33,
    rows: [
      { cat: '螺纹钢', spec: 'Φ12×9000', grade: 'HRB400E', weight: 6,  quotePrice: 3160 },
      { cat: '螺纹钢', spec: 'Φ14×9000', grade: 'HRB400E', weight: 27, quotePrice: 3160 }
    ]
  }, over || {});
}

let PEND = [plan()];
// 问1081-26：问894-12 起库龄表里没有该规格＝「库龄未取到」、盈亏整块不出（不再按 0 天出资金成本）；
// 所以默认库存给当天入库（库龄 0 天），资金成本仍是 0，各段金额照旧；真没库存数据另设反证（见 ①之三）
const todayYmd = () => { const t = new Date(Date.now() + 8 * 3600000); return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' + String(t.getUTCDate()).padStart(2, '0'); };
const STOCK0 = ['Φ12×9000', 'Φ14×9000', 'Φ16×12000'].map((s, i) => ({ _id: 's' + i, mode: 'in', date: todayYmd(), voided: false, items: [{ spec: s, weight: 1000 }] }));
let ORDERS = STOCK0;      // 入库单据，给库龄用；默认当天入库 → 库龄 0 天 → 资金成本 0
// mpload 在加载页面时把 handlers.call 这个函数引用拷走了，之后再赋值 handlers.call 页面感觉不到，
// 所以要换数据只能改这几个外层变量，不能换函数（2026-09-01 踩过：换了函数、库龄一直是 0）。
const handlers = {
  call: async (action, data) => {
    if (action === 'qPlans') return (data && data.status === 'pending') ? PEND : [];
    if (action === 'qPrices') return PRICES;
    if (action === 'qOrders') return ORDERS;
    return {};
  }
};
// 问1081-26：待批页已壳化（问1009／1010），logic.js 改成工厂，演练按 d192 同法把它改回 Page({…}) 载入
handlers.srcReplace = [{ from: 'module.exports = function () { return {', to: 'Page((function () { return {' }, { from: '  onCardAction() {}\n}; };', to: '  onCardAction() {}\n}; })());' }];
const pg = mkPage('pages/planapprove/logic.js', handlers);
const pl = () => pg.data.list[0].pl;

(async () => {
  console.log('\n【d17】审批页本单盈亏');

  console.log('\n① 超跃 8-30 真实那一单（自提，33 吨，报价 3160）');
  await new Promise(r => pg.load(r));
  eq('销售额 33×3160', pl().saleText, '104,280.00');
  eq('采购成本 33×(3205−103)', pl().costText, '102,366.00');
  eq('当天入库（库龄 0 天）时资金成本为 0', pl().capText, '0.00');
  eq('毛利', pl().grossText, '1,914.00');
  eq('毛利率', pl().rateText, '1.84%');
  eq('每吨毛利', pl().perTonText, '58.00');
  ok(!pl().neg, '不是亏本单');
  eq('自提规则价 3205−83', pl().stdText, '3122.00');
  ok(pl().diffGood, '报价高于规则价');
  eq('每吨差额', pl().diffText, '高 38.00 元');
  eq('全单多收', pl().diffAmtText, '1,254.00');
  eq('提货方式', pl().deliverText, '自提');
  ok(!pl().partText, '没有算不出的行');

  console.log('\n①之二 资金成本：货在库里压了多少天，钱就压了多少天（2026-09-01 用户抓到「0 天」不对）');
  // 喂两批入库：Φ12×9000 6 吨在 10 天前入的，Φ14×9000 27 吨在 20 天前入的，没出过库
  const ymdAgo = n => { const t = new Date(Date.now() + 8 * 3600000 - n * 86400000);   // 北京口径，跟产品 daysSince 对齐（09-06）
    return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' + String(t.getUTCDate()).padStart(2, '0'); };
  const ORDERS_IN = [
    { _id: 'i1', mode: 'in', date: ymdAgo(10), voided: false, items: [{ spec: 'Φ12×9000', weight: 6 }] },
    { _id: 'i2', mode: 'in', date: ymdAgo(20), voided: false, items: [{ spec: 'Φ14×9000', weight: 27 }] }
  ];
  PEND = [plan()];
  ORDERS = ORDERS_IN;
  await new Promise(r => pg.load(r));
  // 6×0.45×10 + 27×0.45×20 = 27 + 243 = 270
  eq('资金成本 = Σ吨×0.45×库龄', pl().capText, '270.00');
  eq('本单加权库龄 (6×10+27×20)/33', pl().daysText, '18.2');
  eq('毛利要扣掉资金成本 1914−270', pl().grossText, '1,644.00');
  // 规则价也要加 0.45×库龄：(33×3122 + 270)/33
  eq('自提规则价含库龄', pl().stdText, '3130.18');
  eq('每吨差额跟着变', pl().diffText, '高 29.82 元');
  // 换回当天入库（库龄 0 天），后面几段不受影响
  ORDERS = STOCK0;

  console.log('\n①之三 真没库存数据：库龄取不到，盈亏整块不出，绝不按 0 天编资金成本（问894-12）');
  PEND = [plan()];
  ORDERS = [];
  await new Promise(r => pg.load(r));
  ok(pl().has === false && pl().miss === '库龄未取到', '没有库存数据 → 标记算不出，原因「库龄未取到」：' + pl().miss);
  ok(pl().saleText === undefined && pl().capText === undefined && pl().grossText === undefined, '不给销售额／资金成本／毛利任何数');
  ORDERS = STOCK0;

  console.log('\n② 送货：规则价要含地区运费和 15 元加价');
  PEND = [plan({ delivery: 'ship', region: '闻喜县', freight: -72,
    rows: [{ cat: '螺纹钢', spec: 'Φ16×12000', grade: 'HRB400E', weight: 10, quotePrice: 3100 }] })];
  await new Promise(r => pg.load(r));
  eq('送货规则价 3125−72+15', pl().stdText, '3068.00');
  eq('采购成本 10×(3125−103)', pl().costText, '30,220.00');
  eq('毛利 10×(3100−3022)', pl().grossText, '780.00');
  ok(pl().diffGood, '3100 高于送货规则价 3068');
  eq('提货方式', pl().deliverText, '送货');

  console.log('\n③ 亏本单：报价低于采购成本');
  PEND = [plan({ rows: [{ cat: '螺纹钢', spec: 'Φ12×9000', weight: 20, quotePrice: 3030 }] })];
  await new Promise(r => pg.load(r));
  ok(pl().neg, '毛利为负，票面要变红');
  eq('毛利 20×(3030−3102)', pl().grossText, '−1,440.00');
  eq('每吨', pl().perTonText, '−72.00');
  ok(!pl().diffGood, '低于规则价');

  console.log('\n④ 没填报价：算不出，绝不编一个数');
  PEND = [plan({ rows: [{ cat: '螺纹钢', spec: 'Φ12×9000', weight: 15, quotePrice: 0 }] })];
  await new Promise(r => pg.load(r));
  ok(!pl().has, '标记为算不出');
  ok(/没填客户报价/.test(pl().miss), '说清楚是没填报价：' + pl().miss);
  ok(pl().saleText === undefined, '不给任何金额，宁可空着');

  console.log('\n⑤ 取不到指导价：同样算不出');
  PEND = [plan({ rows: [{ cat: '螺纹钢', spec: 'Φ40×12000', weight: 10, quotePrice: 3300 }] })];
  await new Promise(r => pg.load(r));
  ok(!pl().has, '标记为算不出');
  ok(/指导价/.test(pl().miss), '说清楚是缺指导价：' + pl().miss);

  console.log('\n⑥ 部分行算不出：出数，但要说明漏了几行');
  PEND = [plan({ rows: [
    { cat: '螺纹钢', spec: 'Φ12×9000', weight: 6, quotePrice: 3160 },
    { cat: '螺纹钢', spec: 'Φ14×9000', weight: 27, quotePrice: 0 }
  ] })];
  await new Promise(r => pg.load(r));
  ok(pl().has, '有一行能算就出数');
  eq('只算了能算的那 6 吨', pl().saleText, '18,960.00');
  ok(/另有 1 行/.test(pl().partText), '注明漏了几行：' + pl().partText);

  console.log('\n⑦ 周末：8-30 是周日，取的必须是周五那期，不能取到周末录进去的期');
  // 混进一条周六生效的期（历史残留），priceOf 里「周末不认」应当把它挡掉
  const withSat = [{ date: '2026-08-29', spread: 103, createTime: '2026-08-29T01:00:00Z',
                     items: [{ diameter: 12, category: '螺纹钢', mill: 9999, net: 9999, label: 'Φ12' }] }]
                  .concat(PRICES);
  const h2 = { call: async (a, d) => {
    if (a === 'qPlans') return (d && d.status === 'pending') ? [plan()] : [];
    if (a === 'qPrices') return withSat;
    if (a === 'qOrders') return STOCK0;
    return {};
  }, srcReplace: handlers.srcReplace };
  const pg2 = mkPage('pages/planapprove/logic.js', h2);
  await new Promise(r => pg2.load(r));
  eq('周六那期被挡掉，成本仍按 8-27 算', pg2.data.list[0].pl.costText, '102,366.00');

  console.log('\n⑧ 不许另写一套取价算法');
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'planapprove', 'logic.js'), 'utf8');   // 问1081-26：壳化后逻辑真本在 logic.js
  ok(/utils\/price\.js/.test(src), '取价走公共模块 utils/price.js');
  ok(!/mill\s*-\s*103/.test(src), '没有把价差 103 写死在页面里');

  console.log(bad ? `\nd17 不通过：${bad} 项` : '\nd17 通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
