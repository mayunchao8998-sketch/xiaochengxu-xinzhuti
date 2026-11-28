'use strict';
// 2026-10-29 问187：AI 导出做成能直接用的正式报告（盈利为主线）。样张 A／B 用户 10-29 看过「通过」，版式、章节、表头、表述模板照
//   docs/设计/问187-AI导出正式报告/_src/gen187.py。本文件分三层：
//   ① 取数归集 collect()：复用 bizexport 的 pull／details（不重复取数）＋ price.stockLayers（FIFO 剩余层）＋ 指导价；
//   ② 成文 profitModel()／answerModel()／convModel()：全部由程序按数据确定性生成，不调模型；每句都带数；
//   ③ 排版 docx()／annexXlsx()：手写 OOXML 与 zip（内置 zlib），不加依赖。导语与其后的表同页（keepNext）；附表 3 指导价偏差单列。
// 数字规则：毛利、库存货值一律 FIFO；吨、万元 3 位；元 2 位加千分位；百分比 1 位。
const price = require('./price.js');
const { bjDayNo } = require('./bjday.js');

const SPREAD = 103;          // 采购价＝指导价−103（93 到太原运费＋10 让价）
const RATE = 0.0435;         // 资金成本年利率
const LOW = 30;              // 低毛利线：单吨毛利低于 30.00 元/吨
const nz = v => (v === null || v === undefined || v === '' || !isFinite(Number(v))) ? null : Number(v);
const num = v => nz(v) === null ? 0 : Number(v);

// ---------- 格式 ----------
function rnd(x, n) { const v = Number(x) || 0, k = Math.pow(10, n); return Math.round(Number((Math.abs(v) * k).toPrecision(12))) / k * (v < 0 ? -1 : 1); }
function comma(s) { const neg = s[0] === '-'; if (neg) s = s.slice(1); const i = s.indexOf('.'), a = i < 0 ? s : s.slice(0, i), b = i < 0 ? '' : s.slice(i); return (neg ? '-' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + b; }
function fx(x, n) { const v = rnd(x, n); return comma((Object.is(v, -0) || v === 0 ? 0 : v).toFixed(n)); }
const f3 = x => fx(x, 3), f2 = x => fx(x, 2), f1 = x => fx(x, 1);
const sg = (x, n) => { const v = rnd(x, n); return (v > 0 ? '+' : '') + fx(x, n); };
const s3 = x => sg(x, 3), s2 = x => sg(x, 2), s1 = x => sg(x, 1);
const wan = y => num(y) / 10000;
const W3 = y => f3(wan(y));
const ratePct = (a, b) => (num(b) === 0 ? null : (num(a) - num(b)) / Math.abs(num(b)) * 100);
const up = (x, a, b) => (x >= 0 ? a : b);
const abs = Math.abs;
const occ = y => wan(y) * RATE * 30 / 365;      // 30 天资金占用成本（万元）
const R3 = x => rnd(x, 3);

// ---------- 取数归集 ----------
function specLabel(map, k) { return map[k] || k; }
// B：bizexport.build() 的返回（B.P 取数、B.D 明细）；bx：签名里的取数参数；ctx：{ today }
function collect(B, bx, ctx) {
  const P = B.P, D = B.D, r = P.r || {}, q = P.q || null;
  const sales = !!P.sales, unit = !!P.unit;
  const costOk = !sales && !unit && r.ready !== false && nz(r.gross) !== null && nz(r.cost) !== null;
  const showIn = !unit;
  const psB = P.psB || [], allB = P.allB || [];
  const lblMap = {};
  const guideOf = (spec, date) => { try { return price.priceOf(psB, price.normSpec(spec), date) || 0; } catch (e) { return 0; } };
  (D.ins.concat(D.outs)).forEach(x => { const k = price.specKey(x.spec || ''); if (k && !lblMap[k]) lblMap[k] = [x.name, x.grade, (/mm$/.test(x.spec) ? x.spec : x.spec + 'mm')].filter(Boolean).join(' '); });
  const lbl = k => lblMap[k] || k;
  // 出库事件行 → 分组
  const grp = (keyf) => {
    const m = {};
    D.outs.forEach(x => { const k = keyf(x); const g = m[k] || (m[k] = { name: k, t: 0, y: 0, g: 0, yOk: 0, c: 0, codes: {} }); g.t += num(x.w); g.y += num(x.sale); g.codes[x.code] = 1; if (x.ok) { g.g += num(x.gross); g.yOk += num(x.sale); g.c += num(x.cost); } });
    return Object.keys(m).map(k => m[k]);
  };
  const cust = grp(x => x.party || '未填');
  const spec = grp(x => lbl(price.specKey(x.spec || '')));
  const mgr = sales || unit ? [] : grp(x => x.mgr || '未填');
  // 订单（单号＋规格）→ 单吨毛利、与指导价偏差、原因
  const om = {};
  D.outs.forEach(x => {
    const k = x.code + '|' + price.specKey(x.spec || ''); const o = om[k] || (om[k] = { code: x.code, cust: x.party || '未填', spec: lbl(price.specKey(x.spec || '')), t: 0, y: 0, c: 0, g: 0, tOk: 0, gw: 0, gwT: 0, bad: false, date: x.date, specRaw: x.spec });
    o.t += num(x.w); o.y += num(x.sale);
    if (x.ok) { o.tOk += num(x.w); o.c += num(x.cost); o.g += num(x.gross); } else o.bad = true;
    const gd = guideOf(x.spec, x.date); if (gd > 0) { o.gw += gd * num(x.w); o.gwT += num(x.w); }
  });
  const orders = Object.keys(om).map(k => om[k]).filter(o => o.tOk > 0 && !o.bad).map(o => {
    const p = o.t ? o.y / o.t : 0, c = o.c / o.tOk, guide = o.gwT ? o.gw / o.gwT : 0;
    return Object.assign(o, { price: p, cost: c, gpt: o.g / o.tOk, guide: guide, dev: guide ? p - guide : null });
  });
  const lowOrders = costOk ? orders.filter(o => o.gpt < LOW).sort((a, b) => a.gpt - b.gpt) : [];
  lowOrders.forEach(o => {
    if (o.guide && o.price < o.guide - 0.005) { o.rk = 'price'; o.why = '售价低于指导价 ' + f2(o.guide - o.price) + ' 元/吨'; }
    else { const exp = o.guide ? o.guide - SPREAD : null; o.rk = 'cost'; o.why = exp !== null && o.cost > exp ? '成本高于规定采购价 ' + f2(o.cost - exp) + ' 元/吨' : '成本 ' + f2(o.cost) + ' 元/吨，售价 ' + f2(o.price) + ' 元/吨，价差不足'; }
  });
  // 价差：平均售价对指导价（按出库吨加权）；采购价对「指导价−103」
  let gw = 0, gt = 0, sw = 0;
  D.outs.forEach(x => { const gd = guideOf(x.spec, x.date); if (gd > 0 && num(x.w) > 0) { gw += gd * num(x.w); gt += num(x.w); sw += (num(x.w) ? num(x.sale) / num(x.w) : 0) * num(x.w); } });
  const sp = { salAvg: gt ? sw / gt : null, guideAvg: gt ? gw / gt : null, salT: gt };
  let inT = 0, inY = 0, dn = 0, dt = 0, dpay = 0, okN = 0, okT = 0, unN = 0, igw = 0, igt = 0;
  if (showIn) {
    D.ins.forEach(x => {
      const gd = guideOf(x.spec, x.date), w = num(x.w);
      if (nz(x.unit) === null || !(x.unit > 0) || !(gd > 0) || !(w > 0)) { unN++; return; }
      inT += w; inY += w * x.unit; igw += gd * w; igt += w;
      const ex = x.unit - (gd - SPREAD);
      if (ex > 0.5) { dn++; dt += w; dpay += w * ex; } else { okN++; okT += w; }
    });
  }
  sp.purAvg = inT ? inY / inT : null; sp.purGuide = igt ? igw / igt : null; sp.dn = dn; sp.dt = dt; sp.dex = dt ? dpay / dt : 0; sp.dpay = dpay; sp.okN = okN; sp.okT = okT; sp.unN = unN; sp.inT = inT;
  // 库存（FIFO 剩余层）：期末与上期末
  const invAt = (day) => {
    let pool = null; try { pool = price.stockLayers(allB.filter(o => o && !o.stockOwner), psB, day); } catch (e) { pool = null; }
    if (!pool || !pool.R || pool.R.ready === false) return null;
    const dNo = bjDayNo(day), rows = []; let t = 0, y = 0, a30t = 0, a30y = 0, a60t = 0, a60y = 0, pend = 0;
    Object.keys(pool.specs).forEach(k => {
      const g = pool.specs[k]; let st = 0, sy = 0, old = 0;
      (g.layers || []).forEach(L => {
        const wt = num(L.leftMilli) / 1000, vy = L.leftFen === null || L.leftFen === undefined ? null : num(L.leftFen) / 100, age = dNo - num(L.dayNo);
        st += wt; if (vy === null) pend += wt; else sy += vy; if (age > old) old = age;
        t += wt; if (vy !== null) y += vy;
        if (age > 30) { a30t += wt; a30y += vy || 0; } if (age > 60) { a60t += wt; a60y += vy || 0; }
      });
      if (st > 0.0005) rows.push({ name: lbl(k), t: st, y: sy, age: old });
    });
    rows.sort((a, b) => b.y - a.y);
    return { rows, t, y, a30t, a30y, a60t, a60y, pend };
  };
  const inv = costOk ? invAt(bx.to) : null;
  const invPre = costOk && q && bx.pt ? invAt(bx.pt) : null;
  const asOfTxt = String(bx.asOf || '');
  return { kind: (ctx && ctx.kind) || '', sales, unit, costOk, showIn, r, q, from: bx.from, to: bx.to, pf: bx.pf || '', pt: bx.pt || '', asOf: asOfTxt, cust, spec, mgr, orders, lowOrders, sp, inv, invPre, nOrders: orders.length,
    ins: D.ins, outs: D.outs, today: (ctx && ctx.today) || '' };
}

// ---------- 成文：盈利分析报告 ----------
const blk = {
  h2: text => ({ t: 'h2', text }), h3: text => ({ t: 'h3', text }), p: text => ({ t: 'p', text: require('./outfmt1031.js').dropDash(text) }), li: text => ({ t: 'li', text: require('./outfmt1031.js').dropDash(text) }),   // 问232-⑨：叙述里算不出的项整小句不写，表格单元格缺值照写「—」
  table: (head, rows, tot, al, opt) => Object.assign({ t: 'table', head, rows, tot: tot || null, al: al || ('l' + 'r'.repeat(head.length - 1)) }, opt || {}),
  info: rows => ({ t: 'info', rows }),
  cells: items => ({ t: 'cells', items }),
  note: lines => ({ t: 'note', lines })
};
const numLike = v => (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && /^-?[\d,]+(\.\d+)?$/.test(v.trim()));
const numOf = v => Number(String(v).replace(/,/g, ''));
const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
// 问869：序号写汉字，十条以内查表，十一条起按「十一、二十」写，不再出 undefined
const cnNum = n => { n = Math.floor(Number(n) || 0); if (n < 1) return String(n); if (n <= 10) return CN[n - 1]; if (n < 20) return '十' + CN[n - 11]; if (n < 100) return CN[Math.floor(n / 10) - 1] + '十' + (n % 10 ? CN[n % 10 - 1] : ''); return String(n); };
const nm = (list, k) => list.map(x => x[k]).join('、');

function profitModel(C) {
  const r = C.r, q = C.q, cost = C.costOk, B = [];
  const per = C.from + ' 至 ' + C.to, prePer = C.pf && C.pt ? C.pf + ' 至 ' + C.pt : '';
  const mon = /^\d{4}-\d{2}-01$/.test(C.from) && C.from.slice(0, 7) === C.to.slice(0, 7);
  const title = C.kind === 'weekly' ? C.from.slice(5) + ' 至 ' + C.to.slice(5) + (cost ? ' 周报研判报告' : ' 周报报告') : (mon ? Number(C.from.slice(5, 7)) + ' 月' : C.from.slice(5) + ' 至 ' + C.to.slice(5)) + (cost ? '经营盈利分析报告' : '经营分析报告');
  const saleT = num(r.saleW), saleY = num(r.sale), gp = num(r.gross), cogs = num(r.cost), inT = num(r.inW), inY = nz(r.inAmt);
  const hasPre = !!q && nz(q.saleW) !== null;
  const pre = hasPre ? { saleT: num(q.saleW), saleY: num(q.sale), gp: num(q.gross), cogs: num(q.cost), inT: num(q.inW), inY: nz(q.inAmt), outT: num(q.outW), dirT: num(q.dW) } : null;
  const preCost = hasPre && q.ready !== false && nz(q.gross) !== null;
  const gm = saleY ? gp / saleY * 100 : 0, gpt = saleT ? gp / saleT : 0;
  const pgm = preCost && pre.saleY ? pre.gp / pre.saleY * 100 : 0, pgpt = preCost && pre.saleT ? pre.gp / pre.saleT : 0;
  const inv = C.inv, ip = C.invPre;
  const roleTxt = C.sales ? '业务经理' : C.unit ? '分公司领导' : '公司领导';
  B.push({ t: 'title', text: title });
  B.push(blk.info([[['报告期间', per], ['对比期间', prePer || '—']], [['统计口径', cost ? '先进先出（FIFO）' : '先进先出，出库以库房填报数为准'], ['数据截至', C.asOf || C.today]], [['编制', 'AI 助手依据业务系统数据生成'], ['报送', roleTxt]]]));
  let sec = 0; const H = t => { B.push(blk.h2(CN[sec++] + '、' + t)); };
  // 一、总体情况
  H('总体情况');
  if (cost) {
    let t1 = '本期累计实现销售额 ' + W3(saleY) + ' 万元，销售成本（FIFO）' + W3(cogs) + ' 万元，毛利 ' + W3(gp) + ' 万元，毛利率 ' + f1(gm) + '%，单吨毛利 ' + f2(gpt) + ' 元/吨。';
    if (preCost) {
      const dg = gp - pre.gp, volE = (saleT - pre.saleT) * pgpt, pxE = saleT * (gpt - pgpt);
      t1 += '与上期相比，毛利' + up(dg, '增加', '减少') + ' ' + W3(abs(dg)) + ' 万元，' + up(dg, '增幅', '降幅') + ' ' + (ratePct(gp, pre.gp) === null ? '—' : f1(abs(ratePct(gp, pre.gp)))) + '%；毛利率' + up(gm - pgm, '提高', '降低') + ' ' + f1(abs(rnd(gm, 1) - rnd(pgm, 1))) + ' 个百分点；单吨毛利' + up(gpt - pgpt, '增加', '减少') + ' ' + f2(abs(gpt - pgpt)) + ' 元/吨，' + up(gpt - pgpt, '增幅', '降幅') + ' ' + (ratePct(gpt, pgpt) === null ? '—' : f1(abs(ratePct(gpt, pgpt)))) + '%。毛利变动中，销售量变动贡献 ' + s3(wan(volE)) + ' 万元，单吨毛利变动贡献 ' + s3(wan(pxE)) + ' 万元。';
    }
    B.push(blk.p(t1));
  } else {
    B.push(blk.p('本期累计实现销售 ' + f3(saleT) + ' 吨，销售额 ' + W3(saleY) + ' 万元，其中出库 ' + f3(num(r.outW)) + ' 吨、直发 ' + f3(num(r.dW)) + ' 吨；平均售价 ' + (saleT ? f2(saleY / saleT) : '—') + ' 元/吨。成本与毛利按岗位权限不在本报告列示。'));
  }
  let t2 = '从购销存看，本期销售 ' + f3(saleT) + ' 吨' + (pre ? '，较上期' + up(saleT - pre.saleT, '增加', '减少') + ' ' + f3(abs(saleT - pre.saleT)) + ' 吨' + (ratePct(saleT, pre.saleT) === null ? '' : '，' + up(saleT, '增幅', '降幅') + ' ' + f1(abs(ratePct(saleT, pre.saleT))) + '%') : '');
  if (C.showIn) t2 += '；累计采购入库 ' + f3(inT) + ' 吨' + (inY !== null ? '，入库金额 ' + W3(inY) + ' 万元' : '，入库金额待周结');
  if (inv) t2 += '；期末库存 ' + f3(inv.t) + ' 吨，库存货值 ' + W3(inv.y) + ' 万元（FIFO）';
  B.push(blk.p(t2 + '。'));
  if (cost) {
    const rows = [];
    const mk = (n, a, b, f, sf, rt) => rows.push([n, f(a)].concat(pre && b !== null ? [f(b), sf(a - b), rt === false ? '—' : (ratePct(a, b) === null ? '—' : s1(ratePct(a, b)))] : (pre ? ['—', '—', '—'] : [])));
    mk('毛利（万元）', wan(gp), preCost ? wan(pre.gp) : null, f3, s3);
    rows.push(['毛利率（%）', f1(gm)].concat(pre ? [preCost ? f1(pgm) : '—', preCost ? s1(rnd(gm, 1) - rnd(pgm, 1)) : '—', '—'] : []));
    mk('单吨毛利（元/吨）', gpt, preCost ? pgpt : null, f2, s2);
    mk('销售额（万元）', wan(saleY), pre ? wan(pre.saleY) : null, f3, s3);
    mk('销售成本（万元，FIFO）', wan(cogs), preCost ? wan(pre.cogs) : null, f3, s3);
    mk('销售量（吨）', saleT, pre ? pre.saleT : null, f3, s3);
    if (inv) mk('期末库存量（吨）', inv.t, ip ? ip.t : null, f3, s3);
    if (inv) mk('期末库存货值（万元，FIFO）', wan(inv.y), ip ? wan(ip.y) : null, f3, s3);
    B.push(blk.table(pre ? ['指标', '本期', '上期', '增减', '增减率（%）'] : ['指标', '本期'], rows));
  }
  // 二、盈利分析 / 销售分析
  H(cost ? '盈利分析' : '销售与价差分析');
  let sub = 0; const S3 = t => B.push(blk.h3('（' + CN[sub++] + '）' + t));
  const totT = C.cust.reduce((n, g) => n + g.t, 0), totY = C.cust.reduce((n, g) => n + g.y, 0), totG = C.cust.reduce((n, g) => n + g.g, 0), totYOk = C.cust.reduce((n, g) => n + g.yOk, 0);
  const avgGpt = totT ? totG / totT : 0;
  const top = (arr, n) => { const s = arr.slice().sort((a, b) => (cost ? b.g - a.g : b.y - a.y)); const head = s.slice(0, n), rest = s.slice(n); if (rest.length) head.push(rest.reduce((a, g) => ({ name: '其他（' + rest.length + ' 家）', t: a.t + g.t, y: a.y + g.y, g: a.g + g.g, yOk: a.yOk + g.yOk, c: a.c + g.c }), { name: '', t: 0, y: 0, g: 0, yOk: 0, c: 0 })); return head; };
  const row7 = g => [g.name, f3(g.t), W3(g.y), W3(g.g), totG ? f1(g.g / totG * 100) : '—', g.t ? f2(g.g / g.t) : '—', g.yOk ? f1(g.g / g.yOk * 100) : '—'];
  const tot7 = ['合计', f3(totT), W3(totY), W3(totG), totG ? '100.0' : '—', totT ? f2(avgGpt) : '—', totYOk ? f1(totG / totYOk * 100) : '—'];
  const H7 = lab => [lab, '销售量（吨）', '销售额（万元）', '毛利（万元）', '毛利贡献占比（%）', '单吨毛利（元/吨）', '毛利率（%）'];
  const noCust = !C.cust.length;
  S3(cost ? '按客户毛利贡献' : '按客户销售');
  if (noCust) B.push(blk.p('本期无出库、直发记录，销售量 0.000 吨。'));
  else if (cost) {
    const ord = C.cust.slice().sort((a, b) => b.g - a.g), t3c = ord.slice(0, 3), t3g = t3c.reduce((n, g) => n + g.g, 0);
    const ur = ord.filter(g => g.t > 0).map(g => ({ n: g.name, u: g.g / g.t })).sort((a, b) => b.u - a.u);
    let s = '本期毛利主要来自' + nm(t3c, 'name') + '，' + (t3c.length > 1 ? '合计' : '') + '贡献毛利 ' + W3(t3g) + ' 万元，占全部毛利的 ' + (totG ? f1(t3g / totG * 100) : '—') + '%。';
    if (ur.length > 1) s += '单吨毛利最高的是' + ur[0].n + '（' + f2(ur[0].u) + ' 元/吨），最低的是' + ur[ur.length - 1].n + '（' + f2(ur[ur.length - 1].u) + ' 元/吨），与全部平均 ' + f2(avgGpt) + ' 元/吨相比，高低差为 ' + f2(ur[0].u - ur[ur.length - 1].u) + ' 元/吨。';
    else s += '全部平均单吨毛利 ' + f2(avgGpt) + ' 元/吨。';
    B.push(blk.p(s));
    B.push(blk.table(H7('客户'), top(C.cust, 8).map(row7), tot7));
  } else {
    const ord = C.cust.slice().sort((a, b) => b.y - a.y), t3c = ord.slice(0, 3);
    B.push(blk.p('本期销售集中在' + nm(t3c, 'name') + '，三者' + '合计销售 ' + f3(t3c.reduce((n, g) => n + g.t, 0)) + ' 吨、销售额 ' + W3(t3c.reduce((n, g) => n + g.y, 0)) + ' 万元，占全部销售额的 ' + (totY ? f1(t3c.reduce((n, g) => n + g.y, 0) / totY * 100) : '—') + '%。'));
    B.push(blk.table(['客户', '销售量（吨）', '销售额（万元）', '销售额占比（%）', '平均售价（元/吨）'], top(C.cust, 8).map(g => [g.name, f3(g.t), W3(g.y), totY ? f1(g.y / totY * 100) : '—', g.t ? f2(g.y / g.t) : '—']), ['合计', f3(totT), W3(totY), totY ? '100.0' : '—', totT ? f2(totY / totT) : '—']));
  }
  // 按规格
  S3(cost ? '按规格毛利' : '按规格销售');
  if (!C.spec.length) B.push(blk.p('本期无出库、直发记录，规格销售量 0.000 吨。'));
  else if (cost) {
    const ss = C.spec.slice().sort((a, b) => b.g - a.g), neg = ss.filter(g => g.g < 0), low = ss.filter(g => g.g >= 0 && g.t > 0 && g.g / g.t < 150);
    let s = '本期 ' + ss.length + ' 个规格中 ' + (ss.length - neg.length) + ' 个实现盈利，' + neg.length + ' 个毛利为负。' + ss[0].name + '毛利最高，为 ' + W3(ss[0].g) + ' 万元';
    s += '；' + (neg.length ? neg.map(g => g.name + '毛利为 ' + W3(g.g) + ' 万元，单吨毛利 ' + (g.t ? f2(g.g / g.t) : '—') + ' 元/吨').join('；') + (neg.length === 1 ? '，为唯一亏损规格' : '，为亏损规格') : '全部规格毛利为正');
    if (low.length) { const lo = low.slice().sort((a, b) => a.g / a.t - b.g / b.t)[0]; s += '；' + lo.name + '单吨毛利仅 ' + f2(lo.g / lo.t) + ' 元/吨，低于全部平均 ' + f2(avgGpt) + ' 元/吨'; }
    B.push(blk.p(s + '。'));
    B.push(blk.table(H7('品名　材质　规格').concat(['盈亏']), ss.map(g => row7(g).concat([g.g > 0 ? '盈利' : g.g < 0 ? '亏损' : '持平'])), tot7.concat(['—']), 'lrrrrrrc'));
  } else {
    const ss = C.spec.slice().sort((a, b) => b.y - a.y), spx = C.sp;
    B.push(blk.p('本期 ' + ss.length + ' 个规格中，' + ss[0].name + '销售额最高，为 ' + W3(ss[0].y) + ' 万元，销售量 ' + f3(ss[0].t) + ' 吨，平均售价 ' + (ss[0].t ? f2(ss[0].y / ss[0].t) : '—') + ' 元/吨。'));
    B.push(blk.table(['品名　材质　规格', '销售量（吨）', '销售额（万元）', '销售额占比（%）', '平均售价（元/吨）'], ss.map(g => [g.name, f3(g.t), W3(g.y), totY ? f1(g.y / totY * 100) : '—', g.t ? f2(g.y / g.t) : '—']), ['合计', f3(totT), W3(totY), totY ? '100.0' : '—', totT ? f2(totY / totT) : '—'], 'lrrrr'));
  }
  // 按业务经理
  if (cost && C.mgr.length) {
    S3('按业务经理毛利');
    const ms = C.mgr.slice().sort((a, b) => b.g - a.g), mu = ms.filter(g => g.t > 0).map(g => ({ n: g.name, u: g.g / g.t }));
    let s = ms.length + ' 名业务经理中，' + ms[0].name + '毛利 ' + W3(ms[0].g) + ' 万元，贡献 ' + (totG ? f1(ms[0].g / totG * 100) : '—') + '%，单吨毛利 ' + (ms[0].t ? f2(ms[0].g / ms[0].t) : '—') + ' 元/吨，位居第一';
    if (mu.length > 1) { const lo = mu.slice().sort((a, b) => a.u - b.u)[0]; s += '；' + lo.n + '单吨毛利 ' + f2(lo.u) + ' 元/吨，' + up(lo.u - avgGpt, '高于', '低于') + '全部平均 ' + f2(avgGpt) + ' 元/吨，差额 ' + f2(abs(avgGpt - lo.u)) + ' 元/吨'; }
    B.push(blk.p(s + '。'));
    B.push(blk.table(H7('业务经理'), ms.map(row7), tot7));
  }
  // 亏损与低毛利
  if (cost) {
    S3('亏损与低毛利订单');
    const lo = C.lowOrders, neg = lo.filter(o => o.gpt < 0), low = lo.filter(o => o.gpt >= 0), sT = a => a.reduce((n, o) => n + o.tOk, 0), sG = a => a.reduce((n, o) => n + o.g, 0);
    if (!lo.length) {
      B.push(blk.p('本期 ' + C.nOrders + ' 笔订单的单吨毛利均不低于 ' + f2(LOW) + ' 元/吨，无亏损及低毛利订单。'));
    } else {
      const rs = lo.filter(o => o.rk === 'price'), rc = lo.filter(o => o.rk === 'cost');
      B.push(blk.p('本期单吨毛利为负或低于 ' + f2(LOW) + ' 元/吨的订单共 ' + lo.length + ' 笔、' + f3(sT(lo)) + ' 吨，合计毛利 ' + W3(sG(lo)) + ' 万元，占本期 ' + C.nOrders + ' 笔订单的 ' + f1(lo.length / C.nOrders * 100) + '%。其中单吨毛利为负 ' + neg.length + ' 笔、' + f3(sT(neg)) + ' 吨，毛利 ' + W3(sG(neg)) + ' 万元；单吨毛利低于 ' + f2(LOW) + ' 元/吨 ' + low.length + ' 笔、' + f3(sT(low)) + ' 吨，毛利 ' + W3(sG(low)) + ' 万元。按原因分，售价低于指导价 ' + rs.length + ' 笔、' + f3(sT(rs)) + ' 吨，成本偏高或价差不足 ' + rc.length + ' 笔、' + f3(sT(rc)) + ' 吨。订单明细见附表 3。'));
      const rows = []; if (neg.length) rows.push(['单吨毛利为负', String(neg.length), f3(sT(neg)), W3(sG(neg)), f2(sG(neg) / sT(neg))]); if (low.length) rows.push(['单吨毛利低于 ' + f2(LOW) + ' 元/吨', String(low.length), f3(sT(low)), W3(sG(low)), f2(sG(low) / sT(low))]);
      B.push(blk.table(['类别', '订单数（笔）', '数量（吨）', '毛利（万元）', '单吨毛利（元/吨）'], rows, ['合计', String(lo.length), f3(sT(lo)), W3(sG(lo)), f2(sG(lo) / sT(lo))]));
    }
  }
  // 价差
  const sp = C.sp;
  S3('价差分析');
  if (sp.salAvg !== null) {
    let s = '本期平均售价 ' + f2(sp.salAvg) + ' 元/吨，' + up(sp.salAvg - sp.guideAvg, '高于', '低于') + '同期平均指导价 ' + f2(sp.guideAvg) + ' 元/吨，' + up(sp.salAvg - sp.guideAvg, '高出', '低') + ' ' + f2(abs(sp.salAvg - sp.guideAvg)) + ' 元/吨（按 ' + f3(sp.salT) + ' 吨出库加权）。';
    if (C.showIn && sp.purAvg !== null) s += '平均采购价 ' + f2(sp.purAvg) + ' 元/吨，与同期平均指导价之差为 ' + f2(sp.purGuide - sp.purAvg) + ' 元/吨，规定价差为 ' + f2(SPREAD) + ' 元/吨（93 元到太原运费加 10 元让价），相差 ' + s2((sp.purGuide - sp.purAvg) - SPREAD) + ' 元/吨。入库 ' + (sp.okN + sp.dn) + ' 批（行）中 ' + sp.okN + ' 批按「指导价减 ' + SPREAD + ' 元」或更低执行，另有 ' + sp.dn + ' 批、' + f3(sp.dt) + ' 吨高于规定采购价' + (sp.dn ? '，平均高 ' + f2(sp.dex) + ' 元/吨，多付 ' + W3(sp.dpay) + ' 万元' : '') + (sp.unN ? '；缺价格 ' + sp.unN + ' 批，不计入上述比较' : '') + '。';
    B.push(blk.p(s));
    const rows = [['平均指导价（出库加权，元/吨）', f2(sp.guideAvg)], ['平均售价（元/吨）', f2(sp.salAvg)], ['平均售价高于指导价（元/吨）', s2(sp.salAvg - sp.guideAvg)]];
    if (C.showIn && sp.purAvg !== null) { rows.splice(1, 0, ['平均指导价（入库加权，元/吨）', f2(sp.purGuide)], ['平均采购价（元/吨）', f2(sp.purAvg)], ['指导价与采购价之差（元/吨）', f2(sp.purGuide - sp.purAvg)]); }
    B.push(blk.table(['指标', '本期'], rows));
    if (C.showIn && sp.purAvg !== null) { const tt = sp.okT + sp.dt; B.push(blk.table(['采购价执行情况', '批次（批）', '数量（吨）', '占采购入库量（%）'], [['按「指导价减 ' + SPREAD + ' 元」或更低执行', String(sp.okN), f3(sp.okT), tt ? f1(sp.okT / tt * 100) : '—'], ['高于规定采购价', String(sp.dn), f3(sp.dt), tt ? f1(sp.dt / tt * 100) : '—']], ['合计', String(sp.okN + sp.dn), f3(tt), tt ? '100.0' : '—'])); }
  } else B.push(blk.p('本期出库 ' + f3(num(r.outW)) + ' 吨，其中取得指导价的出库量为 0.000 吨，价差暂不分析。'));
  // 库存占压
  if (inv && inv.t > 0) {
    S3('库存占压对盈利的影响');
    const oAll = occ(inv.y), o30 = occ(inv.a30y), o60 = occ(inv.a60y);
    B.push(blk.p('期末库存货值（FIFO）' + W3(inv.y) + ' 万元，按年化 ' + f2(RATE * 100) + '% 估算，30 天资金占用成本为 ' + f3(oAll) + ' 万元，相当于本期毛利的 ' + (gp ? f1(oAll / wan(gp) * 100) : '—') + '%。库龄 30 天以上库存 ' + f3(inv.a30t) + ' 吨、货值 ' + W3(inv.a30y) + ' 万元，占库存货值 ' + (inv.y ? f1(inv.a30y / inv.y * 100) : '—') + '%；其中库龄 60 天以上 ' + f3(inv.a60t) + ' 吨、货值 ' + W3(inv.a60y) + ' 万元，对应 30 天资金占用成本 ' + f3(o60) + ' 万元。'));
    B.push(blk.table(['项目', '库存量（吨）', '库存货值（万元，FIFO）', '占库存货值（%）', '30 天资金占用成本（万元）'], [['全部库存', f3(inv.t), W3(inv.y), '100.0', f3(oAll)], ['其中：库龄 30 天以上', f3(inv.a30t), W3(inv.a30y), inv.y ? f1(inv.a30y / inv.y * 100) : '—', f3(o30)], ['其中：库龄 60 天以上', f3(inv.a60t), W3(inv.a60y), inv.y ? f1(inv.a60y / inv.y * 100) : '—', f3(o60)]]));
  }
  // 三、购销存
  H('购销存情况');
  {
    let s = '本期';
    if (C.showIn) s += '采购入库 ' + f3(inT) + ' 吨' + (pre ? '，较上期' + up(inT - pre.inT, '增加', '减少') + ' ' + f3(abs(inT - pre.inT)) + ' 吨' + (ratePct(inT, pre.inT) === null ? '' : '，' + up(inT, '增幅', '降幅') + ' ' + f1(abs(ratePct(inT, pre.inT))) + '%') : '') + (sp.purAvg !== null ? '；平均采购价 ' + f2(sp.purAvg) + ' 元/吨' : '') + '。本期';
    s += '销售量 ' + f3(saleT) + ' 吨' + (pre && ratePct(saleT, pre.saleT) !== null ? '，' + up(saleT, '增幅', '降幅') + ' ' + f1(abs(ratePct(saleT, pre.saleT))) + '%' : '') + '，其中出库 ' + f3(num(r.outW)) + ' 吨，占 ' + (saleT ? f1(num(r.outW) / saleT * 100) : '—') + '%，直发 ' + f3(num(r.dW)) + ' 吨，占 ' + (saleT ? f1(num(r.dW) / saleT * 100) : '—') + '%。';
    if (inv) s += '期末库存 ' + f3(inv.t) + ' 吨' + (ip ? '，较上期末' + up(inv.t - ip.t, '增加', '减少') + ' ' + f3(abs(inv.t - ip.t)) + ' 吨' : '') + '，库龄 30 天以上占比 ' + (inv.t ? f1(inv.a30t / inv.t * 100) : '—') + '%' + (ip && ip.t ? '，较上期末' + up(inv.a30t / inv.t - ip.a30t / ip.t, '提高', '降低') + ' ' + f1(abs(inv.a30t / inv.t * 100 - ip.a30t / ip.t * 100)) + ' 个百分点' : '') + '。';
    B.push(blk.p(s));
    const rows = [], mk = (n, a, b, f, sf) => rows.push([n, f(a)].concat(pre ? (b === null ? ['—', '—', '—'] : [f(b), sf(a - b), ratePct(a, b) === null ? '—' : s1(ratePct(a, b))]) : []));
    if (C.showIn) { mk('采购入库量（吨）', inT, pre ? pre.inT : null, f3, s3); if (inY !== null) mk('采购入库金额（万元）', wan(inY), pre && pre.inY !== null ? wan(pre.inY) : null, f3, s3); }
    mk('销售量（吨）', saleT, pre ? pre.saleT : null, f3, s3); mk('其中：出库（吨）', num(r.outW), pre ? pre.outT : null, f3, s3); mk('其中：直发（吨）', num(r.dW), pre ? pre.dirT : null, f3, s3);
    if (inv) { mk('期末库存量（吨）', inv.t, ip ? ip.t : null, f3, s3); rows.push(['库龄 30 天以上占比（%）', inv.t ? f1(inv.a30t / inv.t * 100) : '—'].concat(pre ? [ip && ip.t ? f1(ip.a30t / ip.t * 100) : '—', ip && ip.t ? s1(inv.a30t / inv.t * 100 - ip.a30t / ip.t * 100) : '—', '—'] : [])); }
    B.push(blk.table(pre ? ['指标', '本期', '上期', '增减', '增减率（%）'] : ['指标', '本期'], rows));
  }
  // 四、问题与风险  五、建议
  const risks = [], sugg = [];
  if (cost) {
    const negSp = C.spec.filter(g => g.g < 0).sort((a, b) => a.g - b.g), negO = C.lowOrders.filter(o => o.gpt < 0), sT = a => a.reduce((n, o) => n + o.tOk, 0), sG = a => a.reduce((n, o) => n + o.g, 0);
    if (negSp.length) { const g = negSp[0]; risks.push(g.name + '规格毛利为负。该规格毛利 ' + W3(g.g) + ' 万元，单吨毛利 ' + (g.t ? f2(g.g / g.t) : '—') + ' 元/吨，销售量 ' + f3(g.t) + ' 吨' + (negSp.length > 1 ? '；另有 ' + (negSp.length - 1) + ' 个规格毛利为负' : '') + '。依据：二（二）、附表 3。'); }
    const rs = C.lowOrders.filter(o => o.rk === 'price');
    if (C.lowOrders.length) risks.push('低毛利成交面需关注。单吨毛利低于 ' + f2(LOW) + ' 元/吨的订单 ' + C.lowOrders.length + ' 笔、' + f3(sT(C.lowOrders)) + ' 吨，毛利 ' + W3(sG(C.lowOrders)) + ' 万元，其中 ' + rs.length + ' 笔售价低于指导价，涉及 ' + f3(sT(rs)) + ' 吨。依据：二（四）、附表 3。');
    if (sp.dn) risks.push('个别采购批次未按规定价差执行。入库 ' + (sp.okN + sp.dn) + ' 批中 ' + sp.dn + ' 批、' + f3(sp.dt) + ' 吨高于「指导价减 ' + SPREAD + ' 元」，平均高 ' + f2(sp.dex) + ' 元/吨，多付 ' + W3(sp.dpay) + ' 万元。依据：二（' + CN[sub - (cost ? 2 : 1)] + '）。');
    if (inv && inv.a30t > 0) risks.push('长库龄库存占压资金。库龄 30 天以上库存 ' + f3(inv.a30t) + ' 吨、货值 ' + W3(inv.a30y) + ' 万元，占库存货值 ' + f1(inv.a30y / inv.y * 100) + '%；60 天以上 ' + f3(inv.a60t) + ' 吨，货值 ' + W3(inv.a60y) + ' 万元。依据：二（' + CN[sub - 1] + '）、附表 2。');
    const lowSp = C.spec.filter(g => g.t > 0 && g.g >= 0 && g.g / g.t < avgGpt).sort((a, b) => a.g / a.t - b.g / b.t)[0];
    if (lowSp) risks.push('规格毛利差异较大。' + lowSp.name + '单吨毛利 ' + f2(lowSp.g / lowSp.t) + ' 元/吨，低于平均 ' + f2(avgGpt) + ' 元/吨，差额 ' + f2(avgGpt - lowSp.g / lowSp.t) + ' 元/吨。依据：二（二）。');
    const c1 = C.cust.slice().sort((a, b) => b.t - a.t)[0];
    if (c1 && totT && totG) risks.push('客户集中度。' + c1.name + '销售量占比 ' + f1(c1.t / totT * 100) + '%，毛利贡献占比 ' + f1(c1.g / totG * 100) + '%。依据：二（一）、附表 1。');
    // 建议
    const nGood = negO.length;
    if (nGood) sugg.push('建议对单吨毛利为负的 ' + nGood + ' 笔订单（' + f3(sT(negO)) + ' 吨，毛利 ' + W3(sG(negO)) + ' 万元）所涉' + nm(negO.slice(0, 3).filter((o, i, a) => a.findIndex(z => z.cust === o.cust) === i).map(o => ({ n: o.cust })), 'n') + '，后续报价不低于指导价，低于指导价的订单事前报领导审批。');
    else if (rs.length) sugg.push('建议对售价低于指导价的 ' + rs.length + ' 笔订单（' + f3(sT(rs)) + ' 吨）事前报领导审批。');
    if (lowSp) { const tgt = avgGpt; sugg.push('建议' + lowSp.name + '下期报价上调，单吨毛利由 ' + f2(lowSp.g / lowSp.t) + ' 元/吨提高至不低于全部平均 ' + f2(tgt) + ' 元/吨；按本期 ' + f3(lowSp.t) + ' 吨测算，可增加毛利 ' + W3(lowSp.t * (tgt - lowSp.g / lowSp.t)) + ' 万元。'); }
    if (inv && inv.a60t > 0) sugg.push('建议对库龄 60 天以上库存 ' + f3(inv.a60t) + ' 吨（货值 ' + W3(inv.a60y) + ' 万元）优先安排出库，可减少 30 天资金占用成本 ' + f3(occ(inv.a60y)) + ' 万元。');
    if (sp.dn) sugg.push('建议采购严格按「指导价减 ' + SPREAD + ' 元」执行，对未按规定价差的 ' + sp.dn + ' 批纳入事前审核，并核查多付 ' + W3(sp.dpay) + ' 万元的原因。');
    if (inv && ip && inv.t > ip.t) sugg.push('建议下期采购入库量不超过本期销售量 ' + f3(saleT) + ' 吨，避免库存继续累积（期末库存较上期末增加 ' + f3(inv.t - ip.t) + ' 吨）。');
  } else {
    if (sp.salAvg !== null && sp.salAvg < sp.guideAvg) risks.push('平均售价低于指导价。平均售价 ' + f2(sp.salAvg) + ' 元/吨，低于平均指导价 ' + f2(sp.guideAvg - sp.salAvg) + ' 元/吨。依据：二（三）。');
    if (sp.dn) risks.push('个别采购批次高于规定采购价。' + sp.dn + ' 批、' + f3(sp.dt) + ' 吨高于「指导价减 ' + SPREAD + ' 元」，多付 ' + W3(sp.dpay) + ' 万元。依据：二（三）。');
    if (sp.salAvg !== null && sp.salAvg < sp.guideAvg) sugg.push('建议报价不低于指导价，平均售价较指导价低 ' + f2(sp.guideAvg - sp.salAvg) + ' 元/吨的部分事前报领导审批。');
    if (sp.dn) sugg.push('建议采购严格按「指导价减 ' + SPREAD + ' 元」执行，对 ' + sp.dn + ' 批超规定价差的入库核查原因。');
  }
  H('主要问题与风险');
  if (risks.length) risks.forEach((t, i) => B.push(blk.li((i + 1) + '. ' + t)));
  else B.push(blk.li('1. 本期销售 ' + f3(saleT) + ' 吨，未发现单吨毛利为负的订单、高于规定价差的采购和长库龄占压情形。'));
  H('工作建议');
  if (sugg.length) sugg.forEach((t, i) => B.push(blk.li((i + 1) + '. ' + t)));
  else B.push(blk.li('1. 本期销售 ' + f3(saleT) + ' 吨，各项指标未触发预警，建议按现行报价与采购规定继续执行。'));
  // 附表
  const ann = annexOf(C);
  B.push(Object.assign(blk.h2('附表 1　' + ann[0].cap), { pb: true }));
  ann.forEach((a, i) => { if (i) B.push(blk.h2('附表 ' + (i + 1) + '　' + a.cap)); B.push(blk.table(a.head, a.rows, a.tot, a.al)); });
  B.push(blk.h2('附注'));
  // 问1297-08：本报表只含山晋自营账（取数先滤掉带货主的单，见上），附注「先款后货」只指自营；集采、本部不出这份报表
  const notes = ['1. 口径：毛利与库存货值按先进先出（FIFO）；单吨毛利＝毛利÷销售量；毛利率＝毛利÷销售额；缺成本价的行不计入毛利，销售额照列。',
    '2. 库存在领导审批完成后核减，未来单不计入在库；出库数量以库房填报数为准；先款后货。',
    '3. 采购价＝指导价减 ' + SPREAD + ' 元（93 元到太原运费加 10 元让价）；30 天资金占用成本＝库存货值×' + f2(RATE * 100) + '%×30÷365。',
    '4. 库龄按 FIFO 剩余批次入库日起算；期间 ' + per + (prePer ? '，对比期间 ' + prePer : '') + '；数据截至 ' + (C.asOf || C.today) + '。',
    '5. 单吨毛利低于 ' + f2(LOW) + ' 元/吨的订单均已列入附表 3；指导价偏差＝售价减出库当日指导价。'];
  B.push(blk.note(notes));
  return { title, kind: '经营分析', blocks: B, annex: ann };
}

// 附表 1～3：同时给 docx 与 xlsx 用。附表 3 的「指导价偏差」单列
function annexOf(C) {
  const cost = C.costOk, A = [];
  const totT = C.cust.reduce((n, g) => n + g.t, 0), totY = C.cust.reduce((n, g) => n + g.y, 0), totG = C.cust.reduce((n, g) => n + g.g, 0);
  const cs = C.cust.slice().sort((a, b) => b.y - a.y).slice(0, 300);
  A.push(cost ? { cap: '按客户销售', head: ['客户', '销售量（吨）', '销售额（万元）', '毛利（万元）', '销售量占比（%）'], rows: cs.map(g => [g.name, f3(g.t), W3(g.y), W3(g.g), totT ? f1(g.t / totT * 100) : '—']), tot: ['合计', f3(totT), W3(totY), W3(totG), totT ? '100.0' : '—'], al: 'lrrrr' }
    : { cap: '按客户销售', head: ['客户', '销售量（吨）', '销售额（万元）', '销售量占比（%）'], rows: cs.map(g => [g.name, f3(g.t), W3(g.y), totT ? f1(g.t / totT * 100) : '—']), tot: ['合计', f3(totT), W3(totY), totT ? '100.0' : '—'], al: 'lrrr' });
  const inv = C.inv;
  A.push(inv ? { cap: '按规格库存', head: ['品名　材质　规格', '库存量（吨）', '库存货值（万元，FIFO）', '最老批次库龄（天）'], rows: inv.rows.map(g => [g.name, f3(g.t), W3(g.y), String(g.age)]), tot: ['合计', f3(inv.t), W3(inv.y), ''], al: 'lrrr' }
    : { cap: '按规格销售', head: ['品名　材质　规格', '销售量（吨）', '销售额（万元）'], rows: C.spec.slice().sort((a, b) => b.y - a.y).map(g => [g.name, f3(g.t), W3(g.y)]), tot: ['合计', f3(C.spec.reduce((n, g) => n + g.t, 0)), W3(C.spec.reduce((n, g) => n + g.y, 0))], al: 'lrr' });
  const lo = C.lowOrders.slice(0, 300), sT = lo.reduce((n, o) => n + o.tOk, 0), sG = lo.reduce((n, o) => n + o.g, 0);
  A.push(cost ? { cap: '亏损及低毛利订单明细', head: ['单号', '客户', '品名规格', '数量（吨）', '售价（元/吨）', 'FIFO 成本（元/吨）', '单吨毛利（元/吨）', '指导价偏差（元/吨）', '毛利（万元）', '原因'],
    rows: lo.map(o => [o.code, o.cust, o.spec, f3(o.tOk), f2(o.price), f2(o.cost), f2(o.gpt), o.dev === null ? '—' : s2(o.dev), W3(o.g), o.why]),
    tot: ['合计', '', '', f3(sT), '', '', sT ? f2(sG / sT) : '', '', W3(sG), ''], al: 'lllrrrrrrL' }
    : { cap: '出库订单明细（不含成本与毛利）', head: ['单号', '客户', '品名规格', '数量（吨）', '售价（元/吨）', '指导价偏差（元/吨）'], rows: orderRowsNoCost(C), tot: null, al: 'lllrrr' });
  return A;
}
function orderRowsNoCost(C) {
  return C.orders.slice().sort((a, b) => b.t - a.t).slice(0, 300).map(o => [o.code, o.cust, o.spec, f3(o.t), f2(o.t ? o.y / o.t : 0), o.dev === null ? '—' : s2(o.dev)]);
}

// ---------- 成文：回答表格（样张 B） ----------
// 问869：先看万元（3 位），再看元（含「元/吨」单价，2 位），再看吨（3 位）；原先「元/吨」先中「吨」被写成 3 位
const decOf = h => (/万元/.test(h) ? 3 : /元/.test(h) ? 2 : /吨/.test(h) ? 3 : /%|％|率|占比/.test(h) ? 1 : null);
// 问869：编号／单号／批次这类标识列不求和、不比高低；价、均、龄、天这类求和没有意义的列不进合计
const idHead = h => /编号|单号|序号|批次|车号|车牌|电话|手机|炉|号$|^号/.test(String(h));
const sumHead = h => /吨|万元|元|件|车|批|笔|个/.test(h) && !/价|均|率|占比|龄|天|差/.test(h) && !idHead(h);
// 问869：列序以前端随表带来的 cols 为准（传输会把键按码点重排，列序会乱）；cols 必须与首行的键一一对应才认，不认就按「文字列在前、数值列在后」兜底
function colsOf(t, given) {
  const keys = t.length ? Object.keys(t[0]) : [];
  if (Array.isArray(given) && given.length === keys.length && given.every(h => typeof h === 'string') && new Set(given).size === given.length && given.every(h => keys.indexOf(h) >= 0)) return given.slice();
  const isNum = h => t.some(r => numLike(r[h])) && !idHead(h);
  return keys.filter(h => !isNum(h)).concat(keys.filter(isNum));
}
function answerModel(o) {
  const t = Array.isArray(o.table) ? o.table : [], cols = colsOf(t, o.cols), title = String(o.title || '回答表格').slice(0, 40);
  const B = [{ t: 'title', text: title }];
  const asOf = String(o.asOf || ''), today = String(o.today || '');
  B.push(blk.info([[['统计范围', o.period || ('回答所列 ' + t.length + ' 行')], ['统计口径', o.basis || '先进先出（FIFO）']], [['数据截至', asOf || today], ['编制', 'AI 助手依据业务系统数据生成']]]));
  // 数值列：整列都是数
  const nc = cols.slice(1).filter(h => t.every(r => r[h] === '' || r[h] === null || r[h] === undefined || numLike(r[h]) || /^待/.test(String(r[h]))) && t.some(r => numLike(r[h])));
  const fmtV = (h, v) => { if (v === undefined || v === null || v === '') return ''; if (!numLike(v)) return String(v); const d = decOf(h); const x = numOf(v); return d === null ? (Number.isInteger(x) ? comma(String(x)) : String(v)) : fx(x, d); };
  const pend = t.reduce((n, r) => n + cols.filter(h => /^待/.test(String(r[h] === undefined ? '' : r[h]))).length, 0);
  let H = 0; const h2 = s => B.push(blk.h2(cnNum(++H) + '、' + s));
  h2('基本情况');
  let s = '截至 ' + (asOf || today) + '，' + title + '共 ' + t.length + ' 行、' + cols.length + ' 项指标';
  const sums = nc.filter(sumHead).slice(0, 3).map(h => { const x = t.reduce((n, r) => n + (numLike(r[h]) ? numOf(r[h]) : 0), 0); return { h, x }; });
  const sumTxt = sums.map(z => z.h + '合计 ' + fmtV(z.h, z.x));
  if (sumTxt.length) s += '，' + sumTxt.join('，');
  if (pend) s += '；其中 ' + pend + ' 项数据缺进价或售价';
  B.push(blk.p(s + '。'));
  const items = [{ k: '行数（行）', v: String(t.length) }].concat(sums.map(z => ({ k: z.h, v: fmtV(z.h, z.x) })));
  B.push(blk.cells(items));
  h2('明细表');
  const rows = t.slice(0, 500).map(r => cols.map((h, i) => (i === 0 ? String(r[h] === undefined ? '' : r[h]) : fmtV(h, r[h]))));
  const tot = nc.length && t.length > 1 ? cols.map((h, i) => (i === 0 ? '合计' : nc.indexOf(h) >= 0 && sumHead(h) ? fmtV(h, t.reduce((n, r) => n + (numLike(r[h]) ? numOf(r[h]) : 0), 0)) : '')) : null;
  const alg = cols.map((h, i) => (i > 0 && nc.indexOf(h) >= 0 ? 'r' : 'l')).join('');   // 问869：文字列靠左、数值列靠右（原先除首列外一律靠右，客户名右对齐）
  B.push(blk.table(cols, rows, tot, alg));
  h2('研判意见');
  const ps = [];
  const rc = nc.filter(h => !idHead(h)).slice(0, 3);
  if (t.length === 1 && rc.length) ps.push(String(t[0][cols[0]]) + '：' + rc.map(h => h + ' ' + fmtV(h, t[0][h])).join('，') + '；仅 1 行，不作高低比较。');   // 问869：一行只写一句，不为每列各写一条
  else rc.forEach(h => {
    const vs = t.filter(r => numLike(r[h])).map(r => ({ n: String(r[cols[0]]), x: numOf(r[h]) })); if (!vs.length) return;
    if (vs.length === 1) { ps.push(vs[0].n + '的' + h + '为 ' + fmtV(h, vs[0].x) + '；该项仅 1 行有数，不作高低比较。'); return; }
    const mx = vs.slice().sort((a, b) => b.x - a.x)[0], mn = vs.slice().sort((a, b) => a.x - b.x)[0], sm = vs.reduce((n, z) => n + z.x, 0);
    ps.push(h + '：最高为' + mx.n + '，' + fmtV(h, mx.x) + (sm > 0 && sumHead(h) ? '，占合计的 ' + f1(mx.x / sm * 100) + '%' : '') + '；最低为' + mn.n + '，' + fmtV(h, mn.x) + '；高低差 ' + fmtV(h, mx.x - mn.x) + '。');
  });
  if (pend) ps.push('另有 ' + pend + ' 项数据缺进价或售价，补齐前不作结论。');
  if (!ps.length) ps.push('回答所列 ' + t.length + ' 行均为文字项，无可汇总的数值，逐行见明细表。');
  ps.forEach((p, i) => B.push(blk.li((i + 1) + '. ' + p)));
  B.push(blk.h2('附注'));
  B.push(blk.note(['1. 数据口径：库存货值按先进先出（FIFO）；库存在领导审批完成后核减，未来单不计入在库；出库数量以库房填报数为准；先款后货。', '2. 本表由回答中已核对的表格生成，数据截至 ' + (asOf || today) + '；吨、万元保留 3 位，元保留 2 位，百分比保留 1 位。']));
  return { title, kind: title, blocks: B, annex: [{ cap: title, head: cols, rows: rows, tot, al: alg }] };
}

// 问869-21：对话正文进 Word 前——去掉 **加粗** 记号；连续的 | 表格行（含 |---| 分隔行）排成真表格，不再把竖线原样印出来
const mdCells = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
const mdSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l) && l.indexOf('-') >= 0;
function mdBlocks(text) {
  const lines = String(text || '').split(/\n+/).map(l => l.replace(/\*\*/g, '')).filter(l => l.trim());
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*\|.*\|\s*$/.test(lines[i])) {
      const grp = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { grp.push(lines[i]); i++; }
      i--;
      const rows = grp.filter(l => !mdSep(l)).map(mdCells);
      if (rows.length >= 1 && grp.some(mdSep)) {
        const head = rows[0];
        out.push(blk.table(head, rows.slice(1).map(r => head.map((_, k) => String(r[k] === undefined ? '' : r[k])))));
        continue;
      }
      grp.forEach(l => out.push(blk.p(l)));   // 没有分隔行的不当表格，照原文
      continue;
    }
    out.push(blk.p(lines[i]));
  }
  return out;
}
// ---------- 成文：对话中的研判／表格回答 ----------
// turns：histx.view 之后已按岗位遮过金额的回合（q、text、cells）；只收带数格的回答
function convModel(o) {
  const ts = (o.turns || []).filter(t => (t.cells && t.cells.length) || (t.table && t.table.length));
  const title = String(o.title || '对话研判').slice(0, 40);
  const B = [{ t: 'title', text: title + '　研判报告' }];
  B.push(blk.info([[['来源', 'AI 助手对话'], ['回答条数', ts.length + ' 条']], [['导出时间', String(o.stamp || '')], ['编制', 'AI 助手依据业务系统数据生成']]]));
  ts.forEach((t, i) => {
    B.push(blk.h2(cnNum(i + 1) + '、' + (String(t.q).replace(/\s+/g, ' ').slice(0, 30) || '问题 ' + (i + 1))));
    if (t.at) B.push(blk.p('提问时间 ' + t.at + (t.readAt ? '，数据读取于 ' + t.readAt : '') + '。'));
    mdBlocks(t.text).forEach(b => B.push(b));   // 问869-21：模型原话里的 ** 去掉、Markdown 表格行排成真表格
    if (t.cells && t.cells.length) B.push(blk.table(['指标', '数值'], t.cells.map(c => [String(c.k), String(c.v)]), null, 'lr'));
    if (t.table && t.table.length) { const ks = Object.keys(t.table[0]), cg = Array.isArray(t.cols) ? colsOf(t.table, t.cols) : null, cols = cg && cg.join('\u0001') === t.cols.join('\u0001') ? cg : ks; B.push(blk.table(cols, t.table.slice(0, 100).map(r => cols.map(h => String(r[h] === undefined ? '' : r[h]))))); }
  });
  B.push(blk.h2('附注'));
  B.push(blk.note(['1. 本报告由对话中已核对的回答生成，数据以回答当时读取的时点为准；金额已按导出人岗位权限处理。', '2. 毛利与库存货值按先进先出（FIFO）；库存在领导审批完成后核减；出库数量以库房填报数为准。']));
  return { title, kind: '对话研判', blocks: B, annex: [], n: ts.length };
}

// ---------- 排版：docx ----------
const XESC = s => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FT_BODY = '<w:rFonts w:ascii="Songti SC" w:hAnsi="Songti SC" w:eastAsia="宋体"/>', FT_HEI = '<w:rFonts w:ascii="Heiti SC" w:hAnsi="Heiti SC" w:eastAsia="黑体"/>', FT_TBL = '<w:rFonts w:ascii="PingFang SC" w:hAnsi="PingFang SC" w:eastAsia="微软雅黑"/>';
const run = (text, o) => { o = o || {}; return '<w:r><w:rPr>' + (o.font || FT_BODY) + (o.b ? '<w:b/>' : '') + '<w:sz w:val="' + (o.sz || 21) + '"/><w:szCs w:val="' + (o.sz || 21) + '"/></w:rPr><w:t xml:space="preserve">' + XESC(text) + '</w:t></w:r>'; };
const para = (text, o) => { o = o || {}; return '<w:p><w:pPr>' + (o.keepNext ? '<w:keepNext/>' : '') + (o.keepLines ? '<w:keepLines/>' : '') + (o.pb ? '<w:pageBreakBefore/>' : '') + '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after === undefined ? 60 : o.after) + '" w:line="' + (o.line || 340) + '" w:lineRule="auto"/>' + (o.ind ? o.ind : '') + '<w:jc w:val="' + (o.jc || 'both') + '"/></w:pPr>' + run(text, o) + '</w:p>'; };
const TW = 10106;   // A4 版心宽（twips）
function tcell(text, w, o) { o = o || {}; return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (o.shd ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shd + '"/>' : '') + '<w:vAlign w:val="center"/></w:tcPr>' + para(text, { font: FT_TBL, sz: o.sz || 18, b: o.b, jc: o.jc || 'right', before: 40, after: 40, line: 260, keepNext: o.keepNext, keepLines: true }) + '</w:tc>'; }
function widths(n, al, head) {
  const w = []; for (let i = 0; i < n; i++) { const L = String(head[i] || '').length; w.push(al[i] === 'l' || al[i] === 'L' ? (al[i] === 'L' ? 3.2 : Math.max(1.5, Math.min(2.6, L / 4 + 0.8))) : 1); }
  const s = w.reduce((a, b) => a + b, 0); return w.map(x => Math.floor(x / s * TW));
}
function tableXml(b) {
  const n = b.head.length, ws = widths(n, b.al, b.head), big = b.rows.length > 18;
  let x = '<w:tbl><w:tblPr><w:tblW w:w="' + TW + '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => '<w:' + k + ' w:val="single" w:sz="4" w:space="0" w:color="777777"/>').join('') + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' + ws.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>';
  x += '<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' + b.head.map((h, i) => tcell(h, ws[i], { b: true, shd: 'F2F2F2', jc: 'center', keepNext: true })).join('') + '</w:tr>';
  const all = b.rows.concat(b.tot ? [b.tot] : []);
  all.forEach((r, ri) => {
    const last = ri === all.length - 1, isTot = b.tot && last;
    const kn = !last && (!big || ri < 1);   // 小表整表同页（除末行都 keepNext）；大表只保住表头加首行不落单
    x += '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.map((c, i) => tcell(c, ws[i], { b: isTot, jc: (b.al[i] === 'l' || b.al[i] === 'L') ? 'left' : b.al[i] === 'c' ? 'center' : 'right', keepNext: kn })).join('') + '</w:tr>';
  });
  return x + '</w:tbl>' + '<w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>';
}
function infoXml(b) {
  const ws = [1400, 3653, 1400, 3653];
  let x = '<w:tbl><w:tblPr><w:tblW w:w="' + TW + '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => '<w:' + k + ' w:val="single" w:sz="4" w:space="0" w:color="777777"/>').join('') + '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + ws.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>';
  b.rows.forEach((r, ri) => { x += '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.map(kv => tcell(kv[0], ws[0], { b: true, shd: 'F2F2F2', jc: 'center', keepNext: true }) + tcell(kv[1], ws[1], { jc: 'left', keepNext: true })).join('') + '</w:tr>'; });
  return x + '</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>';
}
function cellsXml(b) {
  const n = Math.max(b.items.length, 1), w = Math.floor(TW / n);
  let x = '<w:tbl><w:tblPr><w:tblW w:w="' + TW + '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideV'].map(k => '<w:' + k + ' w:val="single" w:sz="4" w:space="0" w:color="777777"/>').join('') + '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + b.items.map(() => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>';
  b.items.forEach(it => { x += '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/></w:tcPr>' + para(it.k, { font: FT_TBL, sz: 18, jc: 'left', before: 40, after: 0, line: 260, keepNext: true }) + para(it.v, { font: FT_TBL, sz: 32, b: true, jc: 'right', before: 0, after: 40, line: 300, keepNext: false }) + '</w:tc>'; });
  return x + '</w:tr></w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>';
}
function bodyXml(model) {
  const bs = model.blocks; let x = '';
  bs.forEach((b, i) => {
    const nx = bs[i + 1], toTable = nx && (nx.t === 'table' || nx.t === 'cells' || nx.t === 'info');
    if (b.t === 'title') x += para(b.text, { font: FT_BODY, b: true, sz: 36, jc: 'center', before: 120, after: 200, line: 400, keepNext: true });
    else if (b.t === 'h2') x += para(b.text, { font: FT_HEI, b: true, sz: 24, jc: 'left', before: 200, after: 60, line: 340, keepNext: true, pb: b.pb });
    else if (b.t === 'h3') x += para(b.text, { font: FT_HEI, b: true, sz: 21, jc: 'left', before: 140, after: 40, line: 320, keepNext: true });
    else if (b.t === 'p') x += para(b.text, { ind: '<w:ind w:firstLine="420"/>', keepNext: toTable, keepLines: toTable });   // 导语与其后的表同页
    else if (b.t === 'li') x += para(b.text, { ind: '<w:ind w:left="420" w:hanging="420"/>', keepNext: toTable });
    else if (b.t === 'table') x += tableXml(b);
    else if (b.t === 'info') x += infoXml(b);
    else if (b.t === 'cells') x += cellsXml(b);
    else if (b.t === 'note') b.lines.forEach(l => { x += para(l, { sz: 18, jc: 'both', after: 40, line: 300 }); });
  });
  return x;
}
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
// 手写 zip（只用内置 zlib，不依赖 jszip）：docx 就是一包 xml
const CRC_T = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
const crc32 = buf => { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipBuild(files) {
  const zlib = require('zlib'), loc = [], cen = []; let off = 0;
  files.forEach(f => {
    const name = Buffer.from(f.name, 'utf8'), raw = Buffer.from(f.data, 'utf8'), def = zlib.deflateRawSync(raw), crc = crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0, 10); h.writeUInt16LE(0x21, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(def.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(0, 12); c.writeUInt16LE(0x21, 14);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(def.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    loc.push(h, name, def); cen.push(c, name); off += 30 + name.length + def.length;
  });
  const cenB = Buffer.concat(cen), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cenB.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat(loc.concat([cenB, end]));
}
async function docx(model, opt) {
  const F = [], z = { file: (name, data) => F.push({ name, data }) }, kind = String((opt && opt.head) || model.kind || '经营分析');
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>');
  z.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr>' + FT_BODY + '<w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="zh-CN" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>');
  z.file('word/header1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ' + NS + '><w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="666666"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="' + TW + '"/></w:tabs></w:pPr>' + run('山晋国贸　' + kind, { font: FT_TBL, sz: 18 }) + '<w:r><w:tab/></w:r>' + run('AI 助手生成', { font: FT_TBL, sz: 18 }) + '</w:p></w:hdr>');
  const fld = (c) => '<w:r><w:rPr>' + FT_TBL + '<w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr>' + FT_TBL + '<w:sz w:val="18"/></w:rPr><w:instrText xml:space="preserve"> ' + c + ' </w:instrText></w:r><w:r><w:rPr>' + FT_TBL + '<w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr>' + FT_TBL + '<w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr>' + FT_TBL + '<w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>';
  z.file('word/footer1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + NS + '><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="1" w:color="999999"/></w:pBdr><w:jc w:val="center"/></w:pPr>' + run('第 ', { font: FT_TBL, sz: 18 }) + fld('PAGE') + run(' 页 共 ', { font: FT_TBL, sz: 18 }) + fld('NUMPAGES') + run(' 页', { font: FT_TBL, sz: 18 }) + '</w:p></w:ftr>');
  z.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + bodyXml(model) + '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1100" w:right="900" w:bottom="1100" w:left="900" w:header="560" w:footer="560" w:gutter="0"/></w:sectPr></w:body></w:document>');
  return zipBuild(F);
}

// ---------- 附表 xlsx ----------
function annexXlsx(XLSX, model, stampTxt) {
  const wb = XLSX.utils.book_new();
  (model.annex || []).forEach((a, i) => {
    const aoa = [['附表 ' + (i + 1) + '　' + a.cap + '　导出时间：' + stampTxt], a.head].concat(a.rows).concat(a.tot ? [a.tot] : []);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const nums = new Set(); a.head.forEach((h, ci) => { if (a.al[ci] === 'r') nums.add(ci); });
    aoa.forEach((row, ri) => { if (ri < 2) return; row.forEach((v, ci) => { const addr = XLSX.utils.encode_cell({ r: ri, c: ci }), cell = ws[addr]; if (!cell || !nums.has(ci)) return; const s = String(v).replace(/,/g, ''); if (/^[+-]?\d+(\.\d+)?$/.test(s)) { cell.t = 'n'; cell.v = Number(s); const d = (s.split('.')[1] || '').length; cell.z = d >= 3 ? '0.000' : d === 2 ? '#,##0.00' : d === 1 ? '0.0' : '0'; } }); });
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(a.head.length - 1, 0) } }];
    ws['!cols'] = a.head.map(h => ({ wch: Math.max(String(h).length * 2, 14) }));
    XLSX.utils.book_append_sheet(wb, ws, ('附表' + (i + 1) + ' ' + a.cap).replace(/[\\/?*\[\]:]/g, '').slice(0, 31));
  });
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// 一次出齐：经营取数 → 报告模型 → docx 字节（调用方负责上传）
async function bizDoc(B, bx, ctx) {
  const C = collect(B, bx, ctx), m = profitModel(C);
  const buf = await docx(m, { head: C.kind === 'weekly' ? '周报研判报告' : (C.costOk ? '经营盈利分析报告' : '经营分析报告') });
  return { model: m, buf, fileName: m.title.replace(/[\\/:*?"<>|\s]/g, '') + '-' + String((ctx && ctx.today) || '').replace(/-/g, '') + '.docx' };
}
module.exports = { zipBuild, bizDoc, collect, profitModel, answerModel, convModel, colsOf, docx, annexXlsx, annexOf, bodyXml, fx, f1, f2, f3, SPREAD, RATE, LOW };
