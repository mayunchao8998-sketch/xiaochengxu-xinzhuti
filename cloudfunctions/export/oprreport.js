// -*- coding: utf-8 -*-
// 2026-10-31 问205-03～12：运营报告 Word（问161 定稿样张 02／02u／03）。手写 OOXML：表格、页眉页脚（PAGE／NUMPAGES 域）、分页；仿宋正文、黑体标题。
//   本文件只做「数据 → 版面块 → docx 各部件」，不读库、不调模型、不传前端算好的数。数字格式：吨、万元 3 位；元 2 位加千分位；周转天数 1 位。
//   公司版（unit=false）与单位领导版（unit=true）的裁节在 model() 里做，裁掉的节不进块，节号顺延。
'use strict';
const OT = require('./oprtext.js');
const { t3, w3, y2, s3, sw3, sy2 } = OT;
const TEMPLATE_VERSION = OT.TEMPLATE_VERSION, CALC_LABEL = 'v1';
const W = 9206;   // 版心宽（twips）：A4 11906 − 左右各 1350
const NUM = '一二三四五六七八九十';
const ymd = d => String(d).split('-').map(Number);
const md = d => { const a = ymd(d); return a[1] + '月' + a[2] + '日'; };
const md2 = d => { const a = ymd(d); return String(a[1]).padStart(2, '0') + '月' + String(a[2]).padStart(2, '0') + '日'; };
const full = d => { const a = ymd(d); return a[0] + '年' + a[1] + '月' + a[2] + '日'; };
const pct1 = (a, b) => (b > 0 ? (a / b * 100).toFixed(1) + '%' : '—');   // 问894续M12：分母为 0 印「—」，不印 0.0%
const cnt = v => (v === null || v === undefined ? '—' : String(v));
const sgn3 = (x, f) => (x < 0 ? '−' : '+') + f(x);
const yuan0 = fen => String(Math.round(fen / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const perTon = (fen, milli) => (milli > 0 ? sy2(Math.round(fen * 1000 / milli)) : '—');
const STATUS = { ok: '正常', watch: '关注', slow: '需加快消化' };

// ---------- 期间文字 ----------
function periodLabel(period) {
  const c = period.current, a = ymd(c[0]), b = ymd(c[1]);
  if (period.kind === 'lastMonth' || period.kind === 'month') return a[0] + '年' + a[1] + '月';
  return a[0] + '年' + a[1] + '月' + a[2] + '日—' + (a[1] === b[1] ? '' : b[1] + '月') + b[2] + '日';
}
function cmpWord(kind) { return kind === 'lastMonth' ? '较上月' : kind === 'month' ? '较上月同期' : kind === 'lastWeek' ? '较上周' : '较前一期'; }
function fileName(o) {
  const c = o.period.current, a = ymd(c[0]), b = ymd(c[1]), p2 = n => String(n).padStart(2, '0');
  const short = p2(a[1]) + '-' + p2(a[2]) + '～' + p2(b[1]) + '-' + p2(b[2]);
  const mid = o.period.kind === 'lastMonth' || o.period.kind === 'month' ? a[0] + '年' + a[1] + '月'
    : (o.period.kind === 'lastWeek' ? '上周(' + short + ')' : '自选(' + short + ')');
  return String(o.orgName).replace(/[\/\\:*?"<>|]/g, '_') + '运营报告-' + mid + (o.sealed ? '' : '-未封存') + '.docx';
}

// ---------- 版面块 ----------
// 块：{k:'h1'|'sub'|'h2'|'h3'|'p'|'note'|'cap'|'table'|'ai'|'sign'|'ver', ...}；page:true 表示此块前分页
function model(o) {
  const doc = o.doc, ext = o.ext, unit = !!o.unit, cur = doc.summary, prev = doc.comparison, inv = doc.inventory || {};
  const kind = o.period.kind, label = periodLabel(o.period), B = [], org = String(o.orgName);
  const T = o.texts;   // 已填好数的三段：{overall, problems:[], steps:[]}
  let sec = 0; const H2 = t => { sec++; return { k: 'h2', t: NUM[sec - 1] + '、' + t }; };
  const pageBreak = b => { b.page = true; return b; };
  const tons = cur.quantityMilli, gross = cur.grossFen, sale = cur.saleFen, cogs = cur.cogsFen;
  const GM = sale > 0 ? gross / sale * 100 : 0, cw = cmpWord(kind);
  const capP = label;   // 表题期间名
  // —— 标题
  B.push({ k: 'h1', t: org + label + '运营情况报告' });
  B.push({ k: 'sub', t: '（统计期间：' + full(o.period.current[0]) + '—' + (ymd(o.period.current[0])[1] === ymd(o.period.current[1])[1] ? '' : ymd(o.period.current[1])[1] + '月') + ymd(o.period.current[1])[2] + '日，数据截至' + md(o.period.current[1]) + '）' });
  // 问841：本期一单一动都没有——首行就是服务端生成的那句话，后面不画一张全是 0.00／— 的表
  if (doc.periodEmpty && doc.periodEmpty.empty === true && typeof doc.periodEmpty.text === 'string' && doc.periodEmpty.text) { B.push({ k: 'p', t: doc.periodEmpty.text }); return { blocks: B, orgName: org, sealed: !!o.sealed, revision: o.revision, genAt: o.genAt, fileName: fileName({ period: o.period, orgName: org, sealed: o.sealed }) }; }
  // —— 一、总体情况
  B.push(H2('总体情况')); B.push({ k: 'ai', paras: [T.overall] });
  B.push({ k: 'cap', t: '表1　' + capP + '主要经营指标' });
  const trucksOut = ext.trucks ? ext.trucks.out : null, custN = ext.trucks ? ext.trucks.custCount : null;   // 问894续M12：取不到印「—」，不当 0
  let rows1;
  if (!unit) {
    const st = ext.stock, ib = ext.inbound;
    rows1 = [['期初库存（吨）', st ? s3(st.openMilli) : '—'], ['毛利润（万元）', sw3(gross)], ['入库车数（车）', ib ? String(ib.count) : '—'], ['毛利率（%）', GM.toFixed(2)],
      ['入库量（吨）', ib ? s3(ib.tonsMilli) : '—'], ['吨钢毛利（元/吨）', perTon(gross, tons)], ['采购金额（万元）', ib ? sw3(ib.amountFen) : '—'], ['供货客户数（家）', cnt(custN)],
      ['出库车数（车）', cnt(trucksOut)], ['期末库存（吨）', st ? s3(st.closeMilli) : '—'], ['销售量（吨）', s3(tons)], ['库存货值（万元）', Number.isSafeInteger(inv.bookValueFen) ? sw3(inv.bookValueFen) : '—'],
      ['销售额（万元）', sw3(sale)], ['平均周转天数（天）', ext.turnoverDays === null || ext.turnoverDays === undefined ? '—' : ext.turnoverDays.toFixed(1)], ['销售成本（万元）', sw3(cogs)]];
  } else {
    rows1 = [['销售量（吨）', s3(tons)], ['销售额（万元）', sw3(sale)], ['销售成本（万元）', sw3(cogs)], ['毛利润（万元）', sw3(gross)], ['毛利率（%）', GM.toFixed(2)], ['吨钢毛利（元/吨）', perTon(gross, tons)],
      ['出库车数（车）', cnt(trucksOut)], ['供货客户数（家）', cnt(custN)], ['全公司在库（吨）', Number.isSafeInteger(inv.quantityMilli) ? s3(inv.quantityMilli) : '—'], ['', '']];
  }
  B.push({ k: 'table', cls: 'n2', head: ['指标', '数值', '指标', '数值'], rows: pairUp(rows1), widths: [32, 18, 32, 18], align: ['l', 'r', 'l', 'r'] });
  if (prev) {
    const pg = prev.grossFen, ps = prev.saleFen, pq = prev.quantityMilli;
    // 问841②：比较行取「过完的整天」那份本期（止日是今天时不含今天），上面各表的本期合计不动
    const cc = doc.comparisonCurrent || cur, cGM = cc.saleFen > 0 ? cc.grossFen / cc.saleFen * 100 : 0;
    const cmp = [[cw + '销量（吨）', sgn3(cc.quantityMilli - pq, x => t3(x))], [cw + '销售额（万元）', sgn3(cc.saleFen - ps, x => w3(x))], [cw + '毛利润（万元）', sgn3(cc.grossFen - pg, x => w3(x))],
      [cw + '毛利率（百分点）', (ps > 0 ? ((cGM - pg / ps * 100) < 0 ? '−' : '+') + Math.abs(cGM - pg / ps * 100).toFixed(2) : '—')]];
    if (!unit) {
      const ic = doc.inventoryComparison;
      cmp.push([cw + '库存货值（万元）', ic && Number.isSafeInteger(ic.bookValueFen) ? sgn3(ic.bookValueFen, x => w3(x)) : '—']);
      cmp.push(['库龄超30天在库（吨）', Number.isSafeInteger(inv.aged30Milli) ? s3(inv.aged30Milli) : '—']);
      cmp.push(['库龄超30天货值（万元）', Number.isSafeInteger(inv.aged30ValueFen) ? sw3(inv.aged30ValueFen) : '—']);
    }
    B.push({ k: 'table', cls: 'n2', rows: pairUp(cmp), widths: [32, 18, 32, 18], align: ['l', 'r', 'l', 'r'], noHead: true });
  }
  B.push({ k: 'note', t: '注：毛利、销售成本' + (unit ? '' : '、库存货值') + '按先进先出法核算；' + (unit ? '' : '平均周转天数＝平均库存÷日均出货（按期间自然日计）；') + '出库数量一律以闻喜库现场所填数量为准。' });
  // —— 二、入库情况（公司版）
  if (!unit) {
    const ib = ext.inbound;
    const hd = pageBreak(H2('入库情况'));
    B.push(hd);
    if (ib) {
      const done = ib.rows.filter(r => r.settled).length, avg = ib.tonsMilli > 0 ? Math.round(ib.amountFen * 1000 / ib.tonsMilli) : null;
      B.push({ k: 'p', t: '本期共入库' + ib.count + '车、' + s3(ib.tonsMilli) + '吨，采购金额' + sw3(ib.amountFen) + '万元，平均采购单价' + (avg === null ? '—' : sy2(avg)) + '元/吨。采购单价均按建龙出厂价减103元/吨（93元/吨运费加10元/吨让价）确定。本期入库已结算' + done + '车、未结算' + (ib.count - done) + '车。' + (ib.unpriced ? '另有' + ib.unpriced + '车未取到采购价，金额未计入。' : '') });
      B.push({ k: 'cap', t: '表2　' + capP + '入库明细' });
      const r2 = ib.rows.map(r => [md2(r.date), r.code, r.spec, s3(r.tonsMilli), r.priceFenPerTon === null ? '—' : sy2(r.priceFenPerTon), r.amountFen === null ? '—' : sy2(r.amountFen), r.settled ? '已结算' : '未结算']);
      r2.push(['合计', ib.count + '车', '—', s3(ib.tonsMilli), avg === null ? '—' : sy2(avg), sy2(ib.amountFen), '—']);
      B.push({ k: 'table', head: ['日期', '发货单号', '规格', '重量（吨）', '采购单价（元/吨）', '采购金额（元）', '结算状态'], rows: r2, totalRows: [r2.length - 1], widths: [11, 17, 14, 13, 16, 17, 12] });
    } else B.push({ k: 'p', t: '暂不可用' });
  }
  // —— 销售情况
  const sales = pageBreak(H2('销售情况')); B.push(sales);
  B.push({ k: 'h3', t: '（一）按客户' });
  const mgrs = (doc.managers || []).filter(m => m && m.quantityMilli > 0);
  const flat = [];
  mgrs.forEach(m => Object.values(m.customers || {}).forEach(c => { if (c && c.quantityMilli > 0) flat.push({ name: c.customerName, tons: c.quantityMilli }); }));
  flat.sort((a, b) => b.tons - a.tons);
  if (flat.length) {
    const c3 = flat.slice(0, 3).reduce((n, x) => n + x.tons, 0);
    B.push({ k: 'p', t: '本期共向' + cnt(custN) + '家客户供货。' + flat[0].name + '提货' + s3(flat[0].tons) + '吨，占本期销量的' + pct1(flat[0].tons, tons) + '，为第一大客户；前三家客户合计提货' + s3(c3) + '吨，占' + pct1(c3, tons) + '。' });
  }
  B.push({ k: 'cap', t: '表3　' + capP + '销售情况（按客户）' });
  const r3 = [], tot3 = [];
  const mTr = (ext.trucks && ext.trucks.byMgr) || {}, cTr = (ext.trucks && ext.trucks.byCust) || {};
  mgrs.slice().sort((a, b) => b.quantityMilli - a.quantityMilli).forEach(m => {
    const nm = m.managerName || '未归属';
    Object.values(m.customers || {}).filter(c => c && c.quantityMilli > 0).sort((a, b) => b.quantityMilli - a.quantityMilli).forEach(c => {
      r3.push([nm, c.customerName, String(cTr[m.managerRef + '|' + c.customerName] || 0), s3(c.quantityMilli), pct1(c.quantityMilli, tons), sw3(c.saleFen), sw3(c.grossFen), c.saleFen > 0 ? (c.grossFen / c.saleFen * 100).toFixed(2) + '%' : '—']);
    });
    r3.push([nm + '小计', '—', String(mTr[m.managerRef] || 0), s3(m.quantityMilli), pct1(m.quantityMilli, tons), sw3(m.saleFen), sw3(m.grossFen), m.saleFen > 0 ? (m.grossFen / m.saleFen * 100).toFixed(2) + '%' : '—']); tot3.push(r3.length - 1);
  });
  r3.push(['合计', '—', cnt(trucksOut), s3(tons), tons > 0 ? '100.0%' : '—', sw3(sale), sw3(gross), GM.toFixed(2) + '%']); tot3.push(r3.length - 1);
  B.push({ k: 'table', head: ['业务经理', '客户名称', '车次', '销量（吨）', '销量占比', '销售额（万元）', '毛利（万元）', '毛利率'], rows: r3, totalRows: tot3, widths: [14, 20, 7, 12, 10, 13, 12, 10] });
  B.push({ k: 'h3', t: '（二）按规格' });
  const specs = (doc.specs || []).filter(s => s && s.quantityMilli > 0).slice().sort((a, b) => b.quantityMilli - a.quantityMilli);
  if (specs.length) B.push({ k: 'p', t: '销量最大的规格为' + specs[0].specKey + '，' + s3(specs[0].quantityMilli) + '吨，占' + pct1(specs[0].quantityMilli, tons) + '。成本均按先进先出法核算。' });
  B.push({ k: 'cap', t: '表4　' + capP + '销售情况（按规格）' });
  const r4 = specs.map(s => [s.specKey, s3(s.quantityMilli), perTon(s.grossFen, s.quantityMilli), sy2(s.grossFen), s.saleFen > 0 ? (s.grossFen / s.saleFen * 100).toFixed(2) + '%' : '—']);
  r4.push(['合计', s3(tons), perTon(gross, tons), sy2(gross), GM.toFixed(2) + '%']);
  B.push({ k: 'table', head: ['规格', '销量（吨）', '吨钢毛利（元/吨）', '毛利（元）', '毛利率'], rows: r4, totalRows: [r4.length - 1], widths: [22, 18, 20, 20, 20] });   // 问1093-07：口径一律 FIFO，表4 不出「平均成本」列
  B.push({ k: 'h3', t: '（三）按品类' });
  const cats = (ext.cats || []).filter(c => c.tonsMilli > 0).slice().sort((a, b) => b.tonsMilli - a.tonsMilli);
  if (cats.length === 2) {
    const g = c => c.grossFen / c.tonsMilli, hi = g(cats[0]) >= g(cats[1]) ? cats[0] : cats[1], lo = hi === cats[0] ? cats[1] : cats[0];
    B.push({ k: 'p', t: hi.cat + '吨钢毛利' + perTon(hi.grossFen, hi.tonsMilli) + '元/吨，' + (g(hi) === g(lo) ? '与' : '高于') + lo.cat + '的' + perTon(lo.grossFen, lo.tonsMilli) + '元/吨。' });
  }
  B.push({ k: 'cap', t: '表5　' + capP + '销售情况（按品类）' });
  B.push({ k: 'table', head: ['品类', '销量（吨）', '销量占比', '销售额（万元）', '毛利（万元）', '吨钢毛利（元/吨）', '毛利率'],
    rows: cats.map(c => [c.cat, s3(c.tonsMilli), pct1(c.tonsMilli, tons), sw3(c.saleFen), sw3(c.grossFen), perTon(c.grossFen, c.tonsMilli), c.saleFen > 0 ? (c.grossFen / c.saleFen * 100).toFixed(2) + '%' : '—']), widths: [14, 14, 13, 15, 14, 18, 12] });
  // —— 分周进出
  const wk = ext.weekly || [];
  B.push(pageBreak(H2('分周进出')));
  if (wk.length) {
    const pk = key => { let bi = 0; wk.forEach((w, i) => { if (w[key] > wk[bi][key]) bi = i; }); return bi + 1; };
    B.push({ k: 'p', t: (unit ? '' : '本期入库集中在第' + pk('inMilli') + '周，') + '出库高峰为第' + pk('outMilli') + '周，各周按自然周划分。' });
  }
  B.push({ k: 'cap', t: '表6　' + capP + '分周进出情况' });
  const lab = w => md(w.a) + '—' + (ymd(w.a)[1] === ymd(w.b)[1] ? '' : ymd(w.b)[1] + '月') + ymd(w.b)[2] + '日';
  const sum = k => wk.reduce((n, w) => n + (w[k] || 0), 0);
  if (!unit) {
    const r6 = wk.map(w => [lab(w), String(w.inTrucks), s3(w.inMilli), String(w.outTrucks), s3(w.outMilli), sw3(w.saleFen)]);
    r6.push(['合计', String(sum('inTrucks')), s3(sum('inMilli')), cnt(trucksOut), s3(sum('outMilli')), sw3(sum('saleFen'))]);
    B.push({ k: 'table', head: ['时间段', '入库车数', '入库量（吨）', '出库车数', '出库量（吨）', '销售额（万元）'], rows: r6, totalRows: [r6.length - 1], widths: [22, 13, 16, 13, 16, 20] });
  } else {
    const r6 = wk.map(w => [lab(w), String(w.outTrucks), s3(w.outMilli), sw3(w.saleFen)]);
    r6.push(['合计', cnt(trucksOut), s3(sum('outMilli')), sw3(sum('saleFen'))]);
    B.push({ k: 'table', head: ['时间段', '出库车数', '出库量（吨）', '销售额（万元）'], rows: r6, totalRows: [r6.length - 1], widths: [34, 18, 24, 24] });
  }
  // —— 价格情况（公司版）
  if (!unit) {
    B.push(H2('价格情况'));
    const pr = ext.prices;
    B.push({ k: 'cap', t: '表7　建龙指导价与我方采购价（元/吨）' });
    if (pr && pr.available) {
      B.push({ k: 'p', t: '本期共有' + pr.rows.length + '个调价日。采购价＝指导价−103元/吨。' });
      B.push({ k: 'price', specs: pr.specs, rows: pr.rows.map(r => [md2(r.day)].concat([].concat.apply([], r.vals.map(v => [v.mill > 0 ? yuan0(v.mill) : '—', v.buy > 0 ? yuan0(v.buy) : '—'])))), avg: ['期间我方均售价'].concat(pr.avgSale.map(v => (v === null ? '—' : sy2(v)))) });
    } else B.push({ k: 'table', head: ['说明'], rows: [['暂不可用']], widths: [100] });
  }
  // —— 库存情况（公司版）
  if (!unit) {
    const st = ext.stock;
    B.push(pageBreak(H2('库存情况')));
    if (st) {
      const aged = st.age.filter(a => a.ageDays !== null && a.ageDays > 30), slow = st.age.filter(a => a.status === 'slow');
      B.push({ k: 'p', t: '期末在库' + st.age.length + '个规格共' + s3(st.closeMilli) + '吨，库存货值' + (Number.isSafeInteger(inv.bookValueFen) ? sw3(inv.bookValueFen) : '—') + '万元，平均周转天数' + (ext.turnoverDays === null || ext.turnoverDays === undefined ? '—' : ext.turnoverDays.toFixed(1)) + '天。库龄超过30天的规格' + aged.length + '个，合计' + s3(aged.reduce((n, a) => n + a.closeMilli, 0)) + '吨，其中需加快消化的' + slow.length + '个。' });
      B.push({ k: 'cap', t: '表8　' + capP + '分规格收发存（吨）' });
      const r8 = st.rows.map(r => [r.specKey, s3(r.openMilli), s3(r.inMilli), s3(r.outMilli), s3(r.closeMilli)]);
      r8.push(['合计', s3(st.openMilli), s3(st.inMilli), s3(st.outMilli), s3(st.closeMilli)]);
      B.push({ k: 'table', head: ['规格', '期初', '本期入库', '本期出库', '期末'], rows: r8, totalRows: [r8.length - 1], widths: [24, 19, 19, 19, 19] });
      if (st.tieBad && st.tieBad.length) B.push({ k: 'note', t: '注：收发存相差' + s3(st.tieDiffMilli) + '吨（期初＋入库−出库−期末）。' });
      B.push({ k: 'cap', t: '表9　' + capP + '库存明细' });
      const valMiss = st.age.filter(a => !Number.isSafeInteger(a.valueFen)), val = st.age.reduce((n, a) => n + (Number.isSafeInteger(a.valueFen) ? a.valueFen : 0), 0), cl = st.age.reduce((n, a) => n + a.closeMilli, 0);
      const r9 = st.age.map(a => [a.specKey, s3(a.closeMilli), !Number.isSafeInteger(a.valueFen) ? '—' : sw3(a.valueFen), a.unitFenPerTon === null ? '—' : sy2(a.unitFenPerTon), a.earliest ? md2(a.earliest) : '—', a.ageDays === null ? '—' : String(a.ageDays), a.status ? STATUS[a.status] : '—']);
      r9.push(['合计', s3(cl), valMiss.length ? '—' : sw3(val), valMiss.length ? '—' : perTon(val, cl), '—', '—', '—']);
      B.push({ k: 'table', head: ['规格', '结存（吨）', '货值（万元）', '成本单价（元/吨）', '最早入库', '库龄（天）', '状态'], rows: r9, totalRows: [r9.length - 1], widths: [15, 13, 14, 17, 14, 12, 15] });
      if (valMiss.length) B.push({ k: 'note', t: '注：' + valMiss.length + '个规格货值取不到，合计货值与成本单价印「—」，涉及' + s3(valMiss.reduce((n, a) => n + a.closeMilli, 0)) + '吨。' });
      B.push({ k: 'note', t: '注：库龄＝截至日减最早入库层日期；30天及以内为正常，31至60天为关注，超过60天为需加快消化。' });
    } else B.push({ k: 'p', t: '暂不可用' });
  }
  // —— 主要工作
  B.push(pageBreak(H2('主要工作')));
  ['（一）严格执行先款后货，未收款不放货。', '（二）出库数量一律以闻喜库现场所填数量为准。', '（三）每日对账，当日出入库与单据逐笔核对。', '（四）跟进建龙调价，按指导价减103元/吨核定采购价。'].forEach(t => B.push({ k: 'p', t }));
  B.push(H2('存在的问题'));
  B.push({ k: 'ai', paras: T.problems.map((t, i) => '（' + NUM[i] + '）' + t) });
  if (!unit) {
    B.push({ k: 'cap', t: '表10　' + capP + '逐单亏损清单' });
    const ls = ext.losses || [];
    if (ls.length) B.push({ k: 'table', head: ['日期', '客户', '规格', '数量（吨）', '售价（元/吨）', '成本（元/吨）', '亏损（元）'], rows: ls.map(l => [md2(l.date), l.cust, l.spec, s3(l.tonsMilli), sy2(l.salePerTonFen), sy2(l.costPerTonFen), '−' + y2(l.lossFen)]), widths: [12, 19, 15, 13, 14, 14, 13] });
    else B.push({ k: 'table', head: ['说明'], rows: [['本期无亏损单']], widths: [100] });
    if (Number.isSafeInteger(inv.fundUsedFen) && Number.isSafeInteger(inv.fundLimitFen)) {
      B.push({ k: 'cap', t: '表11　资金占用' });
      B.push({ k: 'table', head: ['已用额度（万元）', '额度（万元）', '占用率（%）'], rows: [[sw3(inv.fundUsedFen), sw3(inv.fundLimitFen), Number.isFinite(inv.fundOccupancyPct) ? inv.fundOccupancyPct.toFixed(1) : '—']], widths: [34, 33, 33], align: ['r', 'r', 'r'] });
    }
  }
  // —— 下步工作安排 + 落款
  B.push(pageBreak(H2('下步工作安排')));
  B.push({ k: 'ai', paras: T.steps.map((t, i) => '（' + NUM[i] + '）' + t) });
  B.push({ k: 'sign', lines: ['山晋国贸　' + org, full(o.today)] });
  B.push({ k: 'ver', t: '模板 ' + TEMPLATE_VERSION + '　计算 ' + CALC_LABEL + '　' + (o.sealed ? '快照 revision ' + o.revision : '未封存，现算') });
  return { blocks: B, orgName: org, sealed: !!o.sealed, revision: o.revision, genAt: o.genAt, fileName: fileName({ period: o.period, orgName: org, sealed: o.sealed }) };
}
function pairUp(list) { const r = []; for (let i = 0; i < list.length; i += 2) r.push((list[i] || ['', '']).concat(list[i + 1] || ['', ''])); return r; }

// ---------- OOXML ----------
const esc = s => String(s == null ? '' : s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = { body: '仿宋', head: '黑体', title: '宋体', kai: '楷体' };
function rPr(o) {
  const f = esc(o.font || FONT.body);
  return '<w:rPr><w:rFonts w:ascii="' + f + '" w:hAnsi="' + f + '" w:eastAsia="' + f + '" w:cs="' + f + '"/>' + (o.bold ? '<w:b/><w:bCs/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') + '<w:sz w:val="' + (o.sz || 28) + '"/><w:szCs w:val="' + (o.sz || 28) + '"/></w:rPr>';
}
const run = (t, o) => '<w:r>' + rPr(o || {}) + '<w:t xml:space="preserve">' + esc(t) + '</w:t></w:r>';
// pPr 子元素顺序（schema sequence）：keepNext → pageBreakBefore → pBdr → shd → tabs → spacing → ind → jc
function para(inner, o) {
  o = o || {};
  const pr = (o.keepNext ? '<w:keepNext/>' : '') + (o.page ? '<w:pageBreakBefore/>' : '')
    + (o.bdr ? '<w:pBdr><w:' + o.bdr + ' w:val="single" w:sz="6" w:space="4" w:color="000000"/></w:pBdr>' : '')
    + (o.tab ? '<w:tabs><w:tab w:val="right" w:pos="' + W + '"/></w:tabs>' : '')
    + '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 60 : o.after) + '" w:line="' + (o.line || 389) + '" w:lineRule="auto"/>'
    + (o.first ? '<w:ind w:firstLine="' + o.first + '"/>' : '') + (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '');
  return '<w:p><w:pPr>' + pr + '</w:pPr>' + inner + '</w:p>';
}
const border = (c, sz) => ['top', 'left', 'bottom', 'right'].map(s => '<w:' + s + ' w:val="single" w:sz="' + sz + '" w:space="0" w:color="' + c + '"/>').join('');
function cell(text, w, o) {
  o = o || {};
  const tc = '<w:tcW w:w="' + w + '" w:type="dxa"/>' + (o.span > 1 ? '<w:gridSpan w:val="' + o.span + '"/>' : '') + (o.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : '') + '<w:vAlign w:val="center"/>';
  return '<w:tc><w:tcPr>' + tc + '</w:tcPr>' + para(run(text, { font: o.font, sz: 20, bold: false }), { jc: o.jc || 'center', line: 324, after: 0 }) + '</w:tc>';
}
function tbl(widthsPct, rowsXml, b) {
  const grid = widthsPct.map(p => Math.round(W * p / widthsPct.reduce((a, c) => a + c, 0)));
  return { grid, xml: '<w:tbl><w:tblPr><w:tblW w:w="' + W + '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' + border(b || '000000', 6) + '<w:insideH w:val="single" w:sz="6" w:space="0" w:color="' + (b || '000000') + '"/><w:insideV w:val="single" w:sz="6" w:space="0" w:color="' + (b || '000000') + '"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="30" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="30" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' + grid.map(g => '<w:gridCol w:w="' + g + '"/>').join('') + '</w:tblGrid>' + rowsXml + '</w:tbl>' };
}
const isNum = s => /\d/.test(String(s)) && /^[+−\-]?[\d,]+(\.\d+)?%?$/.test(String(s).trim());
function tableXml(b) {
  const n = (b.head || b.rows[0]).length, wp = b.widths || new Array(n).fill(100 / n), grid = tbl(wp, '').grid;
  const rows = [];
  if (b.head && !b.noHead) rows.push('<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' + b.head.map((h, j) => cell(h, grid[j], { font: FONT.head, fill: 'F0F0F0' })).join('') + '</w:tr>');
  b.rows.forEach((r, i) => {
    const tot = (b.totalRows || []).indexOf(i) >= 0;
    rows.push('<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.map((c, j) => {
      let jc = b.align ? ({ l: 'left', r: 'right', c: 'center' }[b.align[j]] || 'center') : (j === 0 ? 'left' : (isNum(c) || (tot && j > 0) ? 'right' : 'center'));
      if (b.cls === 'n2' && c === '' ) jc = 'left';
      return cell(c, grid[j], { jc, font: tot ? FONT.head : FONT.body });
    }).join('') + '</w:tr>');
  });
  return tbl(wp, rows.join('')).xml;
}
function priceXml(b) {
  const g = [16, 14, 14, 14, 14, 14, 14].map(x => Math.round(W * x / 100));
  const hd1 = '<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr><w:tc><w:tcPr><w:tcW w:w="' + g[0] + '" w:type="dxa"/><w:vMerge w:val="restart"/><w:shd w:val="clear" w:color="auto" w:fill="F0F0F0"/><w:vAlign w:val="center"/></w:tcPr>' + para(run('调价日', { font: FONT.head, sz: 20 }), { jc: 'center', line: 324, after: 0 }) + '</w:tc>'
    + b.specs.map((s, i) => cell(s, g[1 + 2 * i] + g[2 + 2 * i], { span: 2, font: FONT.head, fill: 'F0F0F0' })).join('') + '</w:tr>';
  const hd2 = '<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr><w:tc><w:tcPr><w:tcW w:w="' + g[0] + '" w:type="dxa"/><w:vMerge/><w:shd w:val="clear" w:color="auto" w:fill="F0F0F0"/></w:tcPr>' + para('', { line: 324, after: 0 }) + '</w:tc>'
    + b.specs.map((s, i) => cell('指导价', g[1 + 2 * i], { font: FONT.head, fill: 'F0F0F0' }) + cell('采购价', g[2 + 2 * i], { font: FONT.head, fill: 'F0F0F0' })).join('') + '</w:tr>';
  const body = b.rows.map(r => '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.map((c, j) => cell(c, g[j], { jc: j === 0 ? 'left' : 'right' })).join('') + '</w:tr>').join('');
  const last = '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + cell(b.avg[0], g[0], { jc: 'left', font: FONT.head }) + b.specs.map((s, i) => cell(b.avg[1 + i], g[1 + 2 * i] + g[2 + 2 * i], { span: 2, jc: 'right', font: FONT.head })).join('') + '</w:tr>';
  return '<w:tbl><w:tblPr><w:tblW w:w="' + W + '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' + border('000000', 6) + '<w:insideH w:val="single" w:sz="6" w:space="0" w:color="000000"/><w:insideV w:val="single" w:sz="6" w:space="0" w:color="000000"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="30" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="30" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' + g.map(x => '<w:gridCol w:w="' + x + '"/>').join('') + '</w:tblGrid>' + hd1 + hd2 + body + last + '</w:tbl>';
}
function aiXml(b) {
  const inner = b.paras.map((t, i) => para(run(t, { sz: 28 }), { first: 560, jc: 'both', after: i === b.paras.length - 1 ? 0 : 40 })).join('');
  return '<w:tbl><w:tblPr><w:tblW w:w="' + W + '" w:type="dxa"/><w:tblBorders>' + border('8EC9CB', 6) + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:left w:w="150" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="150" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="' + W + '"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc><w:tcPr><w:tcW w:w="' + W + '" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="E3F1F0"/></w:tcPr>' + inner + '</w:tc></w:tr></w:tbl>';
}
// 表后紧跟表会被 Word 并成一张，中间垫一个空段
const gap = () => para('', { line: 120, after: 0 });
function blockXml(b) {
  switch (b.k) {
    case 'h1': return para(run(b.t, { font: FONT.title, sz: 44, bold: true }), { jc: 'center', line: 360, before: 120, after: 80, page: b.page });
    case 'sub': return para(run(b.t, { font: FONT.kai, sz: 28 }), { jc: 'center', after: 200 });
    case 'h2': return para(run(b.t, { font: FONT.head, sz: 32 }), { keepNext: true, before: 280, after: 120, line: 360, page: b.page });
    case 'h3': return para(run(b.t, { font: FONT.head, sz: 26 }), { keepNext: true, before: 200, after: 80, line: 340 });
    case 'p': return para(run(b.t, {}), { first: 560, jc: 'both', after: 80 });
    case 'note': return para(run(b.t, { sz: 20 }), { before: 40, after: 120, line: 300 });
    case 'cap': return para(run(b.t, { font: FONT.head, sz: 22 }), { keepNext: true, jc: 'center', before: 160, after: 60, line: 320 });
    case 'table': return tableXml(b) + gap();
    case 'price': return priceXml(b) + gap();
    case 'ai': return aiXml(b) + gap();
    case 'sign': return b.lines.map((t, i) => para(run(t, {}), { jc: 'right', before: i === 0 ? 480 : 0, after: 0, line: 408 })).join('');
    case 'ver': return para(run(b.t, { sz: 18, color: '444444' }), { jc: 'right', before: 40 });
  }
  return '';
}
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function hdrXml(m) {
  const right = m.sealed ? '已封存　快照 revision ' + m.revision : '数据未封存';
  const rr = run(right, { font: FONT.head, sz: 18, bold: true, color: m.sealed ? '000000' : '7A4B00' });
  return HEAD + '<w:hdr ' + NS + '>' + para(run(m.orgName + '运营情况报告', { sz: 18 }) + '<w:r><w:tab/></w:r>' + rr, { bdr: 'bottom', tab: true, after: 0, line: 240 }) + '</w:hdr>';
}
function ftrXml(m) {
  const left = m.sealed ? '' : run('数据未封存　以生成时为准　生成 ' + m.genAt, { font: FONT.head, sz: 18, bold: true, color: '7A4B00' });
  const fld = (instr, ph) => '<w:fldSimple w:instr=" ' + instr + ' ">' + run(ph, { sz: 18 }) + '</w:fldSimple>';
  const rt = run('第 ', { sz: 18 }) + fld('PAGE', '1') + run(' 页　共 ', { sz: 18 }) + fld('NUMPAGES', '1') + run(' 页', { sz: 18 });
  return HEAD + '<w:ftr ' + NS + '>' + para(left + '<w:r><w:tab/></w:r>' + rt, { bdr: 'top', tab: true, after: 0, line: 240 }) + '</w:ftr>';
}
function parts(m) {
  const body = m.blocks.map(blockXml).join('');
  const doc = HEAD + '<w:document ' + NS + '><w:body>' + body
    + '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1500" w:right="1350" w:bottom="1300" w:left="1350" w:header="700" w:footer="620" w:gutter="0"/></w:sectPr></w:body></w:document>';
  const styles = HEAD + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="仿宋" w:hAnsi="仿宋" w:eastAsia="仿宋" w:cs="仿宋"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>';
  const ct = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    + '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
    + '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>';
  const rels = HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  const drels = HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
    + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>';
  const b = s => Buffer.from(s, 'utf8');
  return [{ name: '[Content_Types].xml', data: b(ct) }, { name: '_rels/.rels', data: b(rels) }, { name: 'word/document.xml', data: b(doc) }, { name: 'word/_rels/document.xml.rels', data: b(drels) },
    { name: 'word/styles.xml', data: b(styles) }, { name: 'word/header1.xml', data: b(hdrXml(m)) }, { name: 'word/footer1.xml', data: b(ftrXml(m)) }];
}
module.exports = { model, parts, fileName, periodLabel, TEMPLATE_VERSION, CALC_LABEL, blockXml };
