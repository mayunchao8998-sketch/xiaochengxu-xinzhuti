// 领导经营报告 ↔ 桌面大表 逐项核对（2026-09-17 重写，替换 x_outcost / x_reconcile 里写死的常数）
//
// 数据源：大表（厂边库/04-库存台账/山晋国贸出入库总表.xlsx）用 LibreOffice 重算后的副本，
//         由 xl_dump.py 取成 JSON。原表一个字不动。
// 算法：  服务端 cloudfunctions/api/weeklyreport.js 的 build（10-04 起报告页的计算移到服务端，页面里已无 build），喂大表的单据和指导价。
// 用法：  python3 xl_dump.py /tmp/xl.json && XL=/tmp/xl.json node x_report.js
//         （不给 XL 时自动先跑 xl_dump.py）
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let XL = process.env.XL;
if (!XL) {
  XL = require('./_tmpclean.js').track(path.join(os.tmpdir(), 'xl-dump-' + process.pid + '.json'));
  cp.execFileSync('python3', [path.join(__dirname, 'xl_dump.py'), XL], { stdio: 'inherit' });
}
const D = JSON.parse(fs.readFileSync(XL, 'utf8'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const y = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const W = v => Number(v) * 10000;   // 报告里金额是「万元」两位小数
const cmp = (name, big, app, tol, unit) => ok(Math.abs(big - app) <= tol,
  name.padEnd(12) + ' 基准 ' + (unit === '吨' ? big.toFixed(3) : y(big)) + '　报告 ' + (unit === '吨' ? Number(app).toFixed(3) : y(app))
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

// 服务端 weeklyreport.build 是纯计算（喂单据、指导价、用户、计划、额度配置），不需要云函数环境。
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const WR = require(path.join(__dirname, '..', 'cloudfunctions/api/weeklyreport.js'));
const srcOf = rows => ({ rows, complete: true, stable: true });
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const NA = '服务端无此字段';
const milli = v => Number(v) / 1000;          // 毫吨 → 吨
const fen = v => Number(v) / 100;             // 分 → 元

function run(kind, start, end) {
  const r = WR.build({ today: today, asOfMs: Date.now(), period: { kind: 'custom', start: start, end: end },
    sources: { orders: srcOf(orders), prices: srcOf(prices), users: srcOf([]), plans: srcOf([]),
      millstock: srcOf([{ _id: 'CONFIG', fundLimit: D.tot.prepay }]) } });
  if (!r || r.ready !== true) { console.log('  ❌ 服务端 build 没出结果：' + (r && r.code) + ' ' + JSON.stringify(r && r.missing)); bad++; process.exit(1); }
  return r;
}
// ── 探针自算 FIFO（不调服务端 fifo.js）──
// 排序：入库按日期、再按大表行序（车次顺序）；出库按日期、再按大表行序。同日入库先于出库（同服务端 booking 规则）。
// 先出后入：欠账（owe）——出库时没有可用层，先记欠吨，之后入库层到了，立刻按那一层的单价补成本并从层里扣掉这部分吨。
// 待核判据照 cloudfunctions/api/fifo.js settleLine＋fifoBooking：一行出库只要有任何一段分配不是「ok」就整行待核——
//   ① 无售价（saleAmount 空或 0）；② 分到了「同日入库」的层（SAME_DAY）；③ 分到的层没有价（UNPRICED）；④ 没有可用层（UNMATCHED，探针里同时记欠账）。
//   weeklyreport.windowOf 对待核行（pendMilli>0）整行移出销售额、成本、毛利，待核吨＝整行吨数。
// 层单价：已结算＝大表结算单价（缺则金额÷吨）；暂估层按服务端同一份指导价估算（PRICE.lineCost，只取估价，不借用 FIFO）。
const PRICE = require(path.join(__dirname, '..', 'cloudfunctions/api/price.js'));
const specU = require('./mpreq').u('utils/specs.js');
const PX = PRICE.expandPrices(prices);
const MUT_PRICE = process.env.X_REPORT_MUT === 'price' ? 10 : 0;     // 反证开关（默认关）：第一车入库单价 +10 元
const MUT_PEND = process.env.X_REPORT_MUT === 'pend';                // 反证开关（默认关）：待核条件取反
function probeFifo() {
  const ev = [];
  D.rk.forEach((r, i) => { if (r.state === '正常') ev.push({ t: 'in', r: r, i: i, day: r.date }); });
  D.ck.forEach((r, i) => { if (r.state === '正常') ev.push({ t: 'out', r: r, i: i, day: r.date }); });
  ev.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0) || (a.t === 'in' ? 0 : 1) - (b.t === 'in' ? 0 : 1) || a.i - b.i);
  const layers = {}, owes = {}, outs = [];
  let firstIn = true;
  ev.forEach(e => {
    const r = e.r, key = specU.normSpec(r.spec);
    if (e.t === 'in') {
      let per = null, priced = true;
      if (r.settle === '已结算') {
        const unit = r.price > 0 ? r.price : (r.w > 0 && r.amt > 0 ? r.amt / r.w : 0);
        per = unit; priced = unit > 0;
        if (firstIn) { per += MUT_PRICE; }
      } else {
        const c = PRICE.lineCost({ spec: r.spec, weight: r.w, settled: false }, r.date, PX);
        priced = !!c.priced; per = priced ? c.price : null;
      }
      firstIn = false;
      const L = { day: r.date, w: r.w, per: per, priced: priced, in0: r.w };
      (layers[key] = layers[key] || []).push(L);
      // 补欠账：先出后入
      (owes[key] || []).forEach(o => {
        if (o.left <= 0 || L.w <= 0) return;
        const take = Math.min(o.left, L.w);
        o.cost += take * (priced ? per : 0); o.left -= take; L.w -= take;
        if (!priced) o.unpriced = true;
      });
      return;
    }
    const o = { no: r.no, date: r.date, key: key, w: r.w, sale: r.sale, cost: 0, left: 0, pend: false, why: {}, unpriced: false };
    if (!(r.sale > 0)) { o.pend = true; o.why.NO_SALE = r.w; }
    let need = r.w;
    (layers[key] || []).forEach(L => {
      if (need <= 1e-9 || L.w <= 1e-9) return;
      const take = Math.min(need, L.w);
      o.cost += take * (L.priced ? L.per : 0);
      if (L.day === r.date) { o.pend = true; o.why.SAME_DAY = (o.why.SAME_DAY || 0) + take; }
      else if (!L.priced) { o.pend = true; o.why.UNPRICED = (o.why.UNPRICED || 0) + take; }
      L.w -= take; need -= take;
    });
    if (need > 1e-9) { o.pend = true; o.why.UNMATCHED = need; o.left = need; (owes[key] = owes[key] || []).push(o); }
    outs.push(o);
  });
  const rem = {};
  Object.keys(layers).forEach(k => { rem[k] = { w: 0, value: 0 }; layers[k].forEach(L => { rem[k].w += L.w; rem[k].value += L.w * (L.priced ? L.per : 0); }); });
  outs.forEach(o => { if (MUT_PEND) o.pend = !o.pend; });   // 反证开关：待核条件取反
  return { outs: outs, rem: rem };
}
const PF = probeFifo();
const inRange = (o, a, b) => o.date >= a && o.date <= b;
function probeWin(a, b) {
  const t = { sale: 0, cost: 0, tons: 0, pendTons: 0, pendN: 0, allCost: 0, bigGp: 0, bigCost: 0, bigSale: 0 };
  PF.outs.filter(o => inRange(o, a, b)).forEach(o => {
    t.allCost += o.cost;
    if (o.pend) { t.pendTons += o.w; t.pendN++; } else { t.sale += o.sale; t.cost += o.cost; t.tons += o.w; }
  });
  t.gross = t.sale - t.cost;
  return t;
}
const outTons = r => milli(r.summary.quantityMilli) + milli(r.summary.pendingMilli);

console.log('\n══ ① 全期（' + first + ' ~ ' + last + '；服务端 weeklyreport.build，今天 ' + today + '）══');
const A = run('custom', first, last);
const S = A.summary, I = A.inventory;
const PA = probeWin(first, last);
const probeOccAll = Object.values(PF.rem).reduce((s, x) => s + x.value, 0);
console.log('  探针 FIFO：已核出库 ' + PA.tons.toFixed(3) + ' 吨、待核 ' + PA.pendN + ' 行共 ' + PA.pendTons.toFixed(3) + ' 吨；销售额 ' + y(PA.sale) + '；成本 ' + y(PA.cost) + '；毛利 ' + y(PA.gross) + '；在库货值 ' + y(probeOccAll));
console.log('  服务端：  已核出库 ' + milli(S.quantityMilli).toFixed(3) + ' 吨、待核 ' + milli(S.pendingMilli).toFixed(3) + ' 吨；销售额 ' + y(fen(S.saleFen)) + '；成本 ' + y(fen(S.cogsFen)) + '；毛利 ' + y(fen(S.grossFen)) + '；在库货值 ' + y(fen(I.bookValueFen)));
console.log('  参考（大表均价口径，不参与判红）：毛利 ' + y(D.tot.gp) + '　出库成本 ' + y(D.tot.cost) + '　毛利率 ' + (D.tot.gp / D.tot.sale * 100).toFixed(2) + '%　存货占用 ' + y(D.tot.occ));
cmp('出库吨', D.tot.outW, outTons(A), 0.05, '吨');
cmp('待核吨', PA.pendTons, milli(S.pendingMilli), 0.001, '吨');
cmp('已核出库吨', PA.tons, milli(S.quantityMilli), 0.001, '吨');
cmp('销售额', PA.sale, fen(S.saleFen), 50);
cmp('毛利', PA.gross, fen(S.grossFen), 50);
cmp('出库成本', PA.cost, fen(S.cogsFen), 100);
ok(S.grossRatePct !== null && Math.abs(S.grossRatePct - PA.gross / PA.sale * 100) < 0.05,
  '毛利率　　　 探针 ' + (PA.gross / PA.sale * 100).toFixed(2) + '%　报告 ' + (S.grossRatePct === null ? '无' : S.grossRatePct.toFixed(2) + '%'));
cmp('期末库存', D.tot.bal, milli(I.quantityMilli), 0.002, '吨');
cmp('存货占用', probeOccAll, fen(I.bookValueFen), 50);
cmp('额度已用', D.tot.used, I.fundUsedFen === undefined ? NaN : fen(I.fundUsedFen), 50);
cmp('额度可用', D.tot.avail, (I.fundLimitFen === null || I.fundUsedFen === undefined) ? NaN : fen(I.fundLimitFen - I.fundUsedFen), 50);
ok(I.fundOccupancyPct !== null && I.fundOccupancyPct !== undefined && Math.round(I.fundOccupancyPct) === Math.round(D.tot.used / D.tot.prepay * 100),
  '使用率　　　 大表 ' + (D.tot.used / D.tot.prepay * 100).toFixed(1) + '%　报告 ' + (I.fundOccupancyPct === undefined ? NA : Number(I.fundOccupancyPct).toFixed(1) + '%'));
// 入库：全期起点库存为 0，入库金额＝期末 FIFO 货值＋全期 FIFO 出库成本（含待核行成本）。服务端的数：在库货值＋已核成本＋待核行成本（待核行成本取探针 FIFO，服务端不给）
const srvIn = fen(I.bookValueFen) + fen(S.cogsFen) + (PA.allCost - PA.cost);
cmp('入库金额', D.tot.used, srvIn, 100);
// 入库吨：服务端无期间入库吨字段，照恒等式派生（期末库存＋出库吨含待核）
cmp('入库吨(派生)', D.tot.inW, milli(I.quantityMilli) + outTons(A), 0.05, '吨');
// 应收：先款后货、不做应收类——服务端不得出现任何应收字段或应收要点
const recvHits = [];
(function scan(o, pth, d) {
  if (d > 6 || o === null || typeof o !== 'object') { if (typeof o === 'string' && /应收/.test(o)) recvHits.push(pth + '=' + o); return; }
  Object.keys(o).forEach(k => { if (/receiv|应收/i.test(k)) recvHits.push(pth + '.' + k); scan(o[k], pth + '.' + k, d + 1); });
})(A, 'report', 0);
ok(recvHits.length === 0, '服务端无应收字段、无应收要点（先款后货）' + (recvHits.length ? '：' + recvHits.slice(0, 5).join('、') : ''));
console.log('  ⚠ 大表回款状态待更新：' + y(D.tot.recvIn + D.tot.recvOut) + ' 元');

console.log('\n══ ② 分规格：期末结存与存货占用（探针 FIFO 为准，大表均价占用只作参考）══');
const det = {};
(I.specs || []).forEach(x => { det[x.specKey] = x; });
let specBad = [], refDiff = 0;
D.tz.forEach(t => {
  const name = specU.specShort(specU.normSpec(t.spec));
  const x = det[name] || det[specU.normSpec(t.spec)] || det[t.spec];
  const aw = x ? milli(x.quantityMilli) : 0, ac = x ? fen(x.valueFen) : 0;
  const bw = Math.max(0, t.end);
  const pr = PF.rem[specU.normSpec(t.spec)] || { w: 0, value: 0 };
  if (Math.abs(t.occ - pr.value) > 60) refDiff++;
  if (Math.abs(aw - bw) > 0.002 || Math.abs(aw - pr.w) > 0.002 || Math.abs(ac - pr.value) > 60) specBad.push(t.spec + ' 结存 大表' + bw.toFixed(3) + '/探针' + pr.w.toFixed(3) + '/报告' + aw.toFixed(3) + ' 占用 探针' + y(pr.value) + '/报告' + y(ac) + '（大表均价' + y(t.occ) + '）');
});
ok(specBad.length === 0, D.tz.length + ' 档规格结存与占用逐档一致（报告 vs 探针 FIFO 占用 60 元、结存 0.002 吨）' + (specBad.length ? '：' + specBad.join('；') : ''));
console.log('     参考：大表均价占用与探针 FIFO 占用差超 60 元的有 ' + refDiff + ' 档（口径不同，不判红）');
const oversold = D.tz.filter(t => t.end < -0.0005);
const hasOver = milli(I.overMilli) > 0.0005;
ok(oversold.length === 0 ? !hasOver : (hasOver && Math.abs(milli(I.overMilli) + oversold.reduce((s, t) => s + t.end, 0)) < 0.002),
  '超卖：大表 ' + (oversold.map(t => t.spec + ' ' + t.end.toFixed(3)).join('、') || '无') + '；报告 ' + (hasOver ? milli(I.overMilli).toFixed(3) + ' 吨' : '无'));

console.log('\n══ ③ 按月（探针 FIFO 剔待核行 vs 服务端；大表均价毛利仅作参考）══');
const months = [...new Set(dates.map(d => d.slice(0, 7)))];
months.forEach(m => {
  const bg = D.ck.filter(r => r.state === '正常' && r.date.slice(0, 7) === m).reduce((s, r) => s + r.gp, 0);
  const lastDay = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
  const endM = m + '-' + lastDay < today ? m + '-' + lastDay : today;   // 报告期止日不能晚于今天，当月取到今天（今天之后无单据）
  const M = run('custom', m + '-01', endM);
  const PM = probeWin(m + '-01', endM);
  cmp(m + ' 销售额', PM.sale, fen(M.summary.saleFen), 50);
  cmp(m + ' 毛利', PM.gross, fen(M.summary.grossFen), 50);
  cmp(m + ' 待核吨', PM.pendTons, milli(M.summary.pendingMilli), 0.001, '吨');
  console.log('     参考 ' + m + ' 大表均价毛利 ' + y(bg) + '（不判红）');
});

console.log('\n══ ④ 报告要点的判断对不对（服务端无要点文案，按服务端事实字段核）══');
const codes = (A.bottlenecks || []).map(b => b.code);
console.log('     · 服务端瓶颈：' + (codes.join('、') || '无'));
const usedPct = D.tot.used / D.tot.prepay;
const pctOk = I.fundOccupancyPct !== null && I.fundOccupancyPct !== undefined;
ok(pctOk && ((I.fundOccupancyPct / 100 >= D.tot.warn) === (usedPct >= D.tot.warn)),
  '额度使用率 ' + (usedPct * 100).toFixed(1) + '%（大表预警线 ' + (D.tot.warn * 100) + '%，大表判「' + (usedPct >= 1 ? '超出上限' : usedPct >= D.tot.warn ? '接近红线，暂停新增采购' : '额度充足') + '」）→ 服务端 fundOccupancyPct ' + (pctOk ? I.fundOccupancyPct.toFixed(1) + '%' : NA) + ' 与预警线判断一致');
ok(oversold.length === 0 ? !hasOver : hasOver, '大表有超卖时，服务端 overMilli 要点名（大表' + (oversold.length ? '有' : '无') + '超卖，服务端 ' + (hasOver ? '有' : '无') + '）');
ok(I.unpricedMilli === 0 && !(A.bottlenecks || []).some(b => /UNPRICED|NO_PRICE/.test(b.code)), '大表单据全部有价，服务端不应有未计价吨（unpricedMilli ' + I.unpricedMilli + '）');
ok((PA.pendTons > 0) === (codes.indexOf('PENDING') >= 0), '待核吨 ' + PA.pendTons.toFixed(3) + '（探针）→ 服务端瓶颈要有 PENDING：' + (codes.indexOf('PENDING') >= 0 ? '有' : '无'));

console.log('\n' + (bad ? '❌ x_report 有 ' + bad + ' 处不一致' : '✅ x_report 报告与大表全部一致'));
console.log('说明：服务端毛利、在库货值一律 FIFO，待核出库整行移出销售额、成本、毛利；探针用大表单据自算 FIFO（含先出后入欠账）并按同一待核条件剔行后再比，容差照旧；大表均价数只作参考。');
process.exit(bad ? 1 : 0);
