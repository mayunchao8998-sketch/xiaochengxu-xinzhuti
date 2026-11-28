// d64 · 看板首页：本月利润 / 周转次数 / 周转天数 / 预付额度分批
// 马超 2026-09-13：「看板首页换利润以及周转次数或者天数」「次数天数都要」
//                  「每批金额的周转余额……都要在看板显示，只在领导和库管、物采、运维可以看见」
const path = require('path'), fs = require('fs');
console.log('读的根路径：' + path.join(__dirname, '..'));
const { mkPage, ROOT } = require('./mpload');
let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const eq = (m, got, want) => ok(String(got) === String(want), m + '　得 ' + got + ' / 期 ' + want);

const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const ym = today.slice(0, 7);
// 2026-09-25 审核 5c（全 lab 同类扫一遍）：「本月第 n 天」不能晚于今天——月初头几天跑，原来 d(10) 落在未来、那张出库单不算本月（夹具的日子，不是产品的错）
const d = n => ym + '-' + String(Math.min(n, Number(today.slice(8, 10)))).padStart(2, '0');

// 本月：进 100 吨（含税 300,000 → 均价 3000/吨），出 40 吨（售价 3500 → 销售额 140,000）
// 出库成本 = 40 × 3000 = 120,000 → 毛利 20,000，毛利率 14.3%
// 期初结存 0，期末 60 吨 → 平均库存 30 吨；周转次数 = 40 / 30 = 1.33
const orders = [
  { _id: 'i1', mode: 'in', voided: false, date: d(2), code: 'RK-1', party: '山西建龙实业', totalWeight: 100,
    items: [{ spec: 'Φ12×9000', weight: 100, settled: true, costAmount: 300000, costPrice: 3000 }] },
  { _id: 'o1', mode: 'out', wxStatus: 'done', voided: false, date: d(10), code: 'SJTH-1', party: '超跃', totalWeight: 40,
    items: [{ spec: 'Φ12×9000', weight: 40, salePrice: 3500, saleAmount: 140000 }] }
];
const config = {
  fundLimit: 1500000, canSeeBatch: true,
  fundBatches: [
    { id: 'b1', date: d(1), amount: 200000, note: '第一批' },
    { id: 'b2', date: d(8), amount: 1300000, note: '第二批' }
  ]
};
const boot = { stock: { rows: [], total: 0 }, orders: orders, prices: [], config: config };
const handlers = { call: async (act) => (act === 'qBoot' ? boot : {}), loadPriced: async () => ({ orders: orders, prices: [] }) };

(async () => {
  console.log('\n【d64】看板首页：利润 · 周转 · 额度分批');
  const page = mkPage('pages/stock/index.js', handlers);
  try { page.onLoad && page.onLoad({}); } catch (e) {}
  try { page.onShow && page.onShow(); } catch (e) {}
  for (let i = 0; i < 30; i++) await new Promise(r => setTimeout(r, 0));

  const k = page.data.kpi || {};
  console.log('\n══ ① 本月利润 ══');
  ok(page.data.kpiReady === true, '算出来了');
  eq('毛利 2.0 万（14 万销售 − 12 万出库成本）', k.gross, '2.000');
  eq('销售额 14.0 万', k.sale, '14.000');
  ok(/^14\.[23]%?$/.test(String(k.rate)), '毛利率 14.3%（2026-11-11 问954：问335 起单位写进标签，数里不带 %）　得 ' + k.rate);

  console.log('\n══ ② 周转次数与天数（同一个基准：平均库存）══');
  eq('周转次数 40 ÷ 30 = 1.33', k.turns, '1.33');
  const days = Number(today.slice(8, 10));
  const wantDays = (days / 1.3333).toFixed(1);
  ok(Math.abs(Number(k.turnDays) - Number(wantDays)) < 0.2,
     '周转天数 = 本月天数 ÷ 次数　得 ' + k.turnDays + ' / 期 ' + wantDays);
  eq('本月出 40 吨', k.outW, '40.000');
  eq('平均在库 30 吨', k.avgStock, '30.000');

  console.log('\n══ ③ 预付额度分批 ══');
  ok(page.data.fbReady === true, '批次画出来了');
  const fb = page.data.fbList || [];
  eq('两批', fb.length, 2);
  // 提货 30 万：第一批 20 万扣光（当天用完），第二批扣 10 万
  eq('第一批已用完', fb[0].done, true);
  eq('第一批用完日＝那车入库日', fb[0].doneDate, d(2));
  eq('第二批剩 120 万', fb[1].remain, '120.000');
  eq('可用合计 120 万', page.data.fbRemain, '120.000');

  console.log('\n══ ④ 曲线图已经换掉，代码里不再有它 ══');
  const wx0 = fs.readFileSync(path.join(ROOT, 'pages', 'stock', 'index.wxml'), 'utf8');
  ok(!/class="trend"/.test(wx0), '首页不再有那条曲线图');
  ok(/kpiwrap/.test(wx0) && !/kmeter/.test(wx0) && /fbtog/.test(wx0) && !/class="fbcard"/.test(wx0) && !/conic-gradient/.test(wx0),
     '看板 KPI 改为数字卡（问335 起利润块三数格、去掉细毛利率条 kmeter，周转两张），无圆环（马超 2026-09-16 圆圈太多）+ 额度分批');

  console.log('\n══ ⑤ 算法与经营报告同源（不许各写一份）══');
  const st = fs.readFileSync(path.join(ROOT, 'pages', 'stock', 'index.js'), 'utf8');
  ok(/require\('\.\.\/\.\.\/utils\/kpi\.js'\)/.test(st), '首页用 utils/kpi.js');
  ok(/require\('\.\.\/\.\.\/utils\/fundbatch\.js'\)/.test(st), '批次用 utils/fundbatch.js（与预付额度页同一份）');

  console.log(FAIL ? `\nd64 不通过：${FAIL} 项` : '\nd64 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
