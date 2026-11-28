// 问134：建龙结算合计卡六处数字点开的半屏。卡上的数和半屏顶数格同源（同一份 collect），不另起口径。
// 取价走 utils/price.js priceOf／lineCost，车数走 utils/cars.js carsOfOrder，和原 buildPre 一字不差。
const { priceOf, normSpec, lineCost } = require('./price.js');
const { carsOfOrder, PLATE_RE } = require('./cars.js');

function th(n, d) { return Number(n || 0).toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function f3(n) { return Number(n || 0).toFixed(3); }
function yuan(n) { return th(n, 2); }
function plateOf(s) {
  const out = []; let m;
  PLATE_RE.lastIndex = 0;
  while ((m = PLATE_RE.exec(String(s || ''))) !== null) { const k = m[0].replace(/\s/g, ''); if (out.indexOf(k) < 0) out.push(k); }
  return out;
}

// 一遍扫完：按日小计、逐行明细、逐车明细、合计
function collect(orders, prices) {
  const days = {}, lines = [], cars = [];
  const t = { est: 0, done: 0, w: 0, cars: 0, noPrice: 0 };
  (orders || []).forEach(function (o) {
    const d = String(o.date || '');
    if (!days[d]) days[d] = { date: d, cars: 0, weight: 0, est: 0, done: 0, noPrice: 0 };
    const g = days[d];
    const nCar = carsOfOrder(o);   // 车数按单内车牌数，不按单据条数
    g.cars += nCar; t.cars += nCar;
    const code = String(o.code || o.ticketNo || '');
    const ol = [];
    (o.items || []).forEach(function (it) {
      const w = Number(it.weight || 0);
      if (!(w > 0)) return;
      g.weight += w; t.w += w;
      const ln = { code: code, date: d, spec: normSpec(it.spec), w: w, settled: it.settled === true, price: 0, amount: 0, noPrice: false, truck: String(it.truck || '') };
      if (ln.settled) {
        const lc = lineCost(it, d, prices);   // 单价／金额互兜底，别只认 costAmount
        ln.amount = lc.amount; ln.price = lc.price || 0;
        g.done += lc.amount; t.done += lc.amount;
      } else {
        const pr = priceOf(prices, ln.spec, d);
        if (pr > 0) { ln.price = pr; ln.amount = w * pr; g.est += ln.amount; t.est += ln.amount; }
        else { ln.noPrice = true; g.noPrice++; t.noPrice++; }
      }
      lines.push(ln); ol.push(ln);
    });
    // 逐车：车牌取单内各行、单头；行按首个认得的车牌归车，认不出的并进第一辆；车牌不够 nCar 的补「—」
    let plates = [];
    ol.forEach(function (ln) { plateOf(ln.truck).forEach(function (p) { if (plates.indexOf(p) < 0) plates.push(p); }); });
    plateOf(o.truck).forEach(function (p) { if (plates.indexOf(p) < 0) plates.push(p); });
    while (plates.length < nCar) plates.push('—');
    const rows = plates.map(function (p) { return { plate: p, code: code, date: d, w: 0, settled: false }; });
    ol.forEach(function (ln) {
      const ps = plateOf(ln.truck);
      let r = rows[0];
      for (let i = 0; i < rows.length; i++) { if (ps.length && rows[i].plate === ps[0]) { r = rows[i]; break; } }
      r.w += ln.w;
    });
    const allDone = ol.length > 0 && ol.every(function (x) { return x.settled; });
    rows.forEach(function (r) { r.settled = allDone; cars.push(r); });
  });
  return { days: days, lines: lines, cars: cars, t: t };
}

function dayRows(c) {
  return Object.keys(c.days).sort().reverse().map(function (d) {
    const g = c.days[d];
    return { date: d, cars: g.cars, w: g.weight, est: g.est, done: g.done, total: g.est + g.done, noPrice: g.noPrice, allDone: g.est <= 0.005 && g.done > 0 };
  });
}

function cell(k, v, tone) { return { k: k, v: v, tone: tone || '' }; }

// kind：total 合计 / est 未结算 / done 已结算 / cars 车数 / weight 吨数 / noprice 缺指导价
function view(kind, c) {
  if (!c) return null;
  const t = c.t, cars = c.cars;
  const carDone = cars.filter(function (x) { return x.settled; }).length;
  const specSort = function (a, b) { return a < b ? -1 : a > b ? 1 : 0; };
  if (kind === 'total') {
    return { cls: 'ps-k1', title: '结算合计　按日期', foot: false,
      top: [cell('合计（元）', yuan(t.est + t.done)), cell('未结算（元）', yuan(t.est), 'est'), cell('已正式结算（元）', yuan(t.done), 'ok')],
      head: ['日期', '车', '吨', '金额（元）', ''],
      rows: dayRows(c).map(function (r) { return { c: [r.date, String(r.cars), f3(r.w), yuan(r.total)], tag: r.allDone ? '已结算' : '预结算', tagOk: !!r.allDone }; }) };
  }
  if (kind === 'est' || kind === 'done') {
    const done = kind === 'done';
    const ls = c.lines.filter(function (x) { return x.settled === done; });
    const am = ls.reduce(function (a, x) { return a + x.amount; }, 0), w = ls.reduce(function (a, x) { return a + x.w; }, 0);
    const codes = {}; ls.forEach(function (x) { codes[x.code + '|' + x.date] = 1; });
    return { cls: 'ps-k2', title: (done ? '已正式结算' : '未结算（预估）') + '　按单据', foot: false,
      top: [cell('金额（元）', yuan(am), done ? 'ok' : 'est'), cell('车数', String(done ? carDone : cars.length - carDone)), cell('吨数', f3(w))],
      head: ['单号', '日期', '规格', '吨', done ? '结算价' : '指导价', '金额'],
      rows: ls.map(function (x) { return { am: x.noPrice, c: [x.code, x.date.slice(5), x.spec, f3(x.w), x.noPrice ? '缺价' : String(Math.round(x.price)), yuan(x.amount)] }; }) };
  }
  if (kind === 'cars') {
    return { cls: 'ps-k3', title: '车数　按车', foot: false,
      top: [cell('车数', String(t.cars)), cell('未结算（车）', String(cars.length - carDone), 'est'), cell('已结算（车）', String(carDone), 'ok')],
      head: ['车牌', '单号', '日期', '吨', '状态'],
      rows: cars.map(function (x) { return { c: [x.plate, x.code, x.date.slice(5), f3(x.w)], tag: x.settled ? '已结算' : '预结算', tagOk: x.settled }; }) };
  }
  if (kind === 'weight') {
    const by = {};
    c.lines.forEach(function (x) { const b = by[x.spec] || (by[x.spec] = { e: 0, d: 0 }); if (x.settled) b.d += x.w; else b.e += x.w; });
    const eW = c.lines.filter(function (x) { return !x.settled; }).reduce(function (a, x) { return a + x.w; }, 0);
    return { cls: 'ps-k4', title: '吨数　按规格', foot: false,
      top: [cell('合计（吨）', f3(t.w)), cell('未结算（吨）', f3(eW), 'est'), cell('已结算（吨）', f3(t.w - eW), 'ok')],
      head: ['规格', '未结算（吨）', '已结算（吨）', '合计（吨）'],
      rows: Object.keys(by).sort(specSort).map(function (s) { return { c: [s, f3(by[s].e), f3(by[s].d), f3(by[s].e + by[s].d)], bold: true }; }) };
  }
  if (kind === 'noprice') {
    const ls = c.lines.filter(function (x) { return x.noPrice; });
    const ds = ls.map(function (x) { return x.date; }).sort();
    return { cls: 'ps-k5', title: '缺指导价　按单据', foot: true,
      top: [cell('缺价行', String(t.noPrice)), cell('涉及吨数（吨）', f3(ls.reduce(function (a, x) { return a + x.w; }, 0))), cell('最早日期', ds.length ? ds[0].slice(5) : '—')],
      head: ['单号', '日期', '规格', '吨', ''],
      rows: ls.map(function (x) { return { go: true, c: [x.code, x.date.slice(5), x.spec, f3(x.w)], tag: '去补价 ›' }; }) };
  }
  return null;
}

module.exports = { collect: collect, view: view, dayRows: dayRows };
