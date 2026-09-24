// 领导经营报告 ↔ 桌面大表 逐项核对（2026-09-17 重写，替换 x_outcost / x_reconcile 里写死的常数）
//
// 数据源：大表（厂边库/04-库存台账/山晋国贸出入库总表.xlsx）用 LibreOffice 重算后的副本，
//         由 xl_dump.py 取成 JSON。原表一个字不动。
// 算法：  小程序 pages/report/index.js 真本（mpload 加载），喂大表的单据和指导价。
// 用法：  python3 xl_dump.py /tmp/xl.json && XL=/tmp/xl.json node x_report.js
//         （不给 XL 时自动先跑 xl_dump.py）
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const { mkPage } = require('./mpload');
let XL = process.env.XL;
if (!XL) {
  XL = path.join(os.tmpdir(), 'xl-dump-' + process.pid + '.json');
  cp.execFileSync('python3', [path.join(__dirname, 'xl_dump.py'), XL], { stdio: 'inherit' });
}
const D = JSON.parse(fs.readFileSync(XL, 'utf8'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const y = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const W = v => Number(v) * 10000;   // 报告里金额是「万元」两位小数
const cmp = (name, big, app, tol, unit) => ok(Math.abs(big - app) <= tol,
  name.padEnd(12) + ' 大表 ' + (unit === '吨' ? big.toFixed(3) : y(big)) + '　报告 ' + (unit === '吨' ? Number(app).toFixed(3) : y(app))
  + (Math.abs(big - app) > tol ? '　差 ' + y(app - big) : ''));

// ── 大表 → 小程序单据 ──
const orders = [];
const byIn = {}, byOut = {};
D.rk.forEach(r => {
  if (r.state !== '正常') return;
  const o = byIn[r.no] || (byIn[r.no] = { _id: 'RK-' + r.no, code: r.no, mode: 'in', date: r.date, truck: r.truck, voided: false,
    settleStatus: 'settled', invoiceStatus: 'invoiced', verified: true, items: [] });
  const settled = r.settle === '已结算';
  if (!settled) o.settleStatus = 'none';
  if (r.inv !== '已开票') o.invoiceStatus = 'none';
  o.items.push({ spec: r.spec, weight: r.w, pieces: r.pieces, settled: settled,
    costPrice: settled ? r.price : 0, costAmount: settled ? r.amt : 0 });
});
D.ck.forEach(r => {
  if (r.state !== '正常') return;
  const o = byOut[r.no] || (byOut[r.no] = { _id: 'CK-' + r.no, code: r.no, mode: r.typ === '直发' ? 'direct' : 'out', date: r.date,
    truck: r.truck, party: r.party, channel: r.ch === '对内' ? 'internal' : 'external', voided: false,
    payStatus: 'paid', saleSettleStatus: 'settled', saleInvoiceStatus: 'invoiced', totalSale: 0, items: [] });
  if (r.pay !== '已回款') o.payStatus = 'unpaid';
  if (r.settle !== '已结算') o.saleSettleStatus = 'none';
  o.items.push({ spec: r.spec, weight: r.w, pieces: r.pieces, salePrice: r.saleprice, saleAmount: r.sale });
  o.totalSale += r.sale;
});
Object.values(byIn).concat(Object.values(byOut)).forEach(o => orders.push(o));
const prices = D.pr.map(p => ({ date: p.date, spread: p.spread, diameter: p.dia, category: p.cat, mill: p.mill,
  createTime: p.date + 'T00:00:00Z' }));
const dates = orders.map(o => o.date).sort();
const first = dates[0], last = dates[dates.length - 1];

console.log('\n【x_report】领导经营报告 ↔ 大表');
console.log('  大表：' + D.src);
console.log('  喂进去：入库 ' + Object.keys(byIn).length + ' 车、出库 ' + Object.values(byOut).filter(o => o.mode === 'out').length
  + ' 单、直发 ' + Object.values(byOut).filter(o => o.mode === 'direct').length + ' 单，指导价 ' + prices.length + ' 条，业务日期 ' + first + ' ~ ' + last);

function run(kind, start, end) {
  const pg = mkPage('pages/report/index.js', { call: async () => ({}) });
  pg._fundLimit = D.tot.prepay;
  pg.data.kind = kind; pg.data.start = start; pg.data.end = end;
  pg.build(orders, prices);
  return pg.data;
}

console.log('\n══ ① 全期（' + first + ' ~ ' + last + '）══');
const A = run('custom', first, last);
const S = A.sum, F = A.fund;
cmp('入库吨', D.tot.inW, Number(S.inW), 0.05, '吨');
cmp('出库吨', D.tot.outW, Number(S.outW), 0.05, '吨');
cmp('入库金额', D.tot.used, W(S.inAmt), 50);
cmp('销售额', D.tot.sale, W(S.sale), 50);
cmp('毛利', D.tot.gp, W(S.gross), 50);
cmp('出库成本', D.tot.cost, W(S.sale) - W(S.gross), 100);
ok(S.rate === (D.tot.gp / D.tot.sale * 100).toFixed(1) + '%' || Math.abs(parseFloat(S.rate) - D.tot.gp / D.tot.sale * 100) < 0.05,
  '毛利率　　　 大表 ' + (D.tot.gp / D.tot.sale * 100).toFixed(2) + '%　报告 ' + S.rate);
cmp('期末库存', D.tot.bal, Number(A.inv.end), 0.002, '吨');
cmp('存货占用', D.tot.occ, W(F.stock), 50);
cmp('额度已用', D.tot.used, W(F.used), 50);
cmp('额度可用', D.tot.avail, W(F.avail), 50);
cmp('应收', D.tot.recvIn + D.tot.recvOut, W(F.recv), 1);
ok(F.pct === Math.round(D.tot.used / D.tot.prepay * 100), '使用率　　　 大表 ' + (D.tot.used / D.tot.prepay * 100).toFixed(1) + '%　报告 ' + F.pct + '%');

console.log('\n══ ② 分规格：期末结存与存货占用 ══');
const det = {};
(A.stockDetail || []).forEach(x => { det[x.name] = x; });
const spec = require('./mpreq').u('utils/specs.js');
let specBad = [];
D.tz.forEach(t => {
  const name = spec.specShort(spec.normSpec(t.spec));
  const x = det[name];
  const aw = x ? Number(x.w) : 0, ac = x ? W(x.cost) : 0;
  const bw = Math.max(0, t.end);
  if (Math.abs(aw - bw) > 0.002 || Math.abs(ac - t.occ) > 60) specBad.push(t.spec + ' 结存 ' + bw + '/' + aw + ' 占用 ' + y(t.occ) + '/' + y(ac));
});
ok(specBad.length === 0, D.tz.length + ' 档规格结存与占用逐档一致' + (specBad.length ? '：' + specBad.join('；') : ''));
const oversold = D.tz.filter(t => t.end < -0.0005);
ok(oversold.length === 0 ? !A.inv.hasOver : (A.inv.hasOver && Math.abs(Number(A.inv.over) + oversold.reduce((s, t) => s + t.end, 0)) < 0.002),
  '超卖：大表 ' + (oversold.map(t => t.spec + ' ' + t.end.toFixed(3)).join('、') || '无') + '；报告 ' + (A.inv.hasOver ? A.inv.overN + ' 档共 ' + A.inv.over + ' 吨' : '无'));

console.log('\n══ ③ 按月（大表逐行成本 vs 报告按月末均价结转）══');
const months = [...new Set(dates.map(d => d.slice(0, 7)))];
months.forEach(m => {
  const rowsM = D.ck.filter(r => r.state === '正常' && r.date.slice(0, 7) === m);
  const bs = rowsM.reduce((s, r) => s + r.sale, 0), bg = rowsM.reduce((s, r) => s + r.gp, 0);
  const lastDay = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
  const M = run('month', m + '-01', m + '-' + lastDay);
  cmp(m + ' 销售额', bs, W(M.sum.sale), 50);
  const d = W(M.sum.gross) - bg;
  console.log('     ' + m + ' 毛利　大表 ' + y(bg) + '　报告 ' + y(W(M.sum.gross)) + (Math.abs(d) > 50 ? '　差 ' + y(d) + '（报告按月末截断的均价结转，大表按全期均价，见文末说明）' : ''));
});

console.log('\n══ ④ 报告要点的判断对不对 ══');
const pts = (A.points || []).map(p => p.t);
pts.forEach(t => console.log('     · ' + t));
const usedPct = D.tot.used / D.tot.prepay;
ok(usedPct < D.tot.warn || pts.some(t => /额度/.test(t)),
  '额度使用率 ' + (usedPct * 100).toFixed(1) + '%（大表预警线 ' + (D.tot.warn * 100) + '%，大表判「' + (usedPct >= 1 ? '超出上限' : usedPct >= D.tot.warn ? '接近红线，暂停新增采购' : '额度充足') + '」）→ 报告要点要提到');
ok(oversold.length === 0 || pts.some(t => /超卖|负结存|账实/.test(t)), '大表有超卖时，报告要点要点名');
ok(!pts.some(t => /无可计价入库来源|无可用指导价/.test(t)), '大表单据全部有价，报告不应报缺价');
ok(!pts.some(t => /应收账款/.test(t)), '大表应收为 0，报告不应报应收');

console.log('\n' + (bad ? '❌ x_report 有 ' + bad + ' 处不一致' : '✅ x_report 报告与大表全部一致'));
console.log('说明：按月毛利两边口径不同是设计如此——报告算历史月时只用那个月末以前的进价算均价，'
  + '后来的进货不会倒改已出的月报；大表按全期均价，每进一批货，历史月的毛利都会跟着变。全期合计两边必然相等（见 ①）。');
process.exit(bad ? 1 : 0);
