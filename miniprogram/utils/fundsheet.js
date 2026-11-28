// -*- coding: utf-8 -*-
// 问108-P 4：看板资金卡六格的讲解半屏数据（P4 预览）。纯函数：只用页面已有的数排版，不取数、不另算口径；缺的部分不出，不编数。
// x：页面传入的原始数（元／吨）；fb：预付各批（页面已排好的万元三位字符串）。输出给 components/xsheet。
function wan(n) { return (Number(n || 0) / 10000).toFixed(3); }
function fix3(n) { return Number(n || 0).toFixed(3); }
function thou(n, d) { return Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function pct1(a, b) { return b > 0 ? (Math.round(a / b * 1000) / 10).toFixed(1) : '0.0'; }
function segsOf(items) {   // 最多 4 段（组件只有 s0～s3 四个色阶），超出并入最后一段
  const pos = items.filter(function (z) { return z.n > 0; });
  const head = pos.slice(0, 3), rest = pos.slice(3);
  const all = head.concat(rest.length ? [{ lab: '其余', n: rest.reduce(function (t, z) { return t + z.n; }, 0) }] : []);
  const sum = all.reduce(function (t, z) { return t + z.n; }, 0);
  return all.map(function (z, i) { return { i: i, lab: z.lab, v: wan(z.n), pct: sum > 0 ? Math.round(z.n / sum * 100) : 0 }; });
}
function batchTbl(fb, mode, x) {
  if (!fb || !fb.length) return null;
  const rows = fb.map(function (b) { return mode === 'amt' ? ['第 ' + b.no + ' 批 ' + b.date, b.amount] : ['第 ' + b.no + ' 批 ' + b.date, b.amount, b.used, b.remain]; });
  const T = { amount: x.limit, used: x.used, remain: x.limit - x.used }, sum = function (k) { return wan(T[k]); };   // 问894-19：合计取原始数再舍，不把已舍的三位字符串再加
  return mode === 'amt'
    ? { heads: ['批次／打款日', '金额（万元）'], rows: rows, foot: ['合计', sum('amount')] }
    : { heads: ['批次／打款日', '共（万元）', '已用（万元）', '余（万元）'], rows: rows, foot: ['合计', sum('amount'), sum('used'), sum('remain')] };
}

// k：avail｜used｜limit｜stock｜sale｜direct
function build(k, x, fb) {
  if (!x) return null;
  const lim = x.limit, used = x.used, stock = x.stock, direct = x.direct;
  const out = used - stock - direct;   // 出库成本＝已用 − 存货占用 − 直发（已用本来就是三者之和）
  const avail = lim - used;
  if (k === 'avail') {
    return {
      title: '可用', val: wan(avail), unit: '万元', neg: avail < 0,
      eq: [{ lab: '已预付（万元）', v: wan(lim) }, { op: '−' }, { lab: '已用（万元）', v: wan(used) }, { op: '＝' }, { lab: '可用（万元）', v: wan(avail), res: true }],
      ws: lim > 0 ? ('已用 ' + pct1(used, lim) + '%，' + (avail < 0 ? '超出 ' + wan(-avail) : '剩 ' + wan(avail)) + ' 万。') : '',
      bar: lim > 0 ? { kind: 'stack', segs: segsOf([{ lab: '存货占用（万元）', n: stock }, { lab: '出库成本（万元）', n: out }, { lab: '直发（万元）', n: direct }, { lab: '可用（万元）', n: Math.max(0, avail) }]) } : null,
      tbl: batchTbl(fb, 'all', x)
    };
  }
  if (k === 'used') {
    return {
      title: '已用', val: wan(used), unit: '万元', neg: false,
      eq: [{ lab: '存货占用（万元）', v: wan(stock) }, { op: '＋' }, { lab: '出库成本（万元）', v: wan(out) }, { op: '＋' }, { lab: '直发（万元）', v: wan(direct) }, { op: '＝' }, { lab: '已用（万元）', v: wan(used), res: true }],
      ws: used > 0 ? ('在库货占已用的 ' + pct1(stock, used) + '%，直发占 ' + pct1(direct, used) + '%。') : '',
      bar: { kind: 'stack', segs: segsOf([{ lab: '存货占用（万元）', n: stock }, { lab: '出库成本（万元）', n: out }, { lab: '直发（万元）', n: direct }]) },
      tbl: { heads: ['构成', '金额（万元）'], rows: [['在库货（存货占用）', wan(stock)], ['已出库货成本', wan(out)], ['直发采购', wan(direct)]], foot: ['合计', wan(used)] }
    };
  }
  if (k === 'limit') {
    const f = fb || [];
    const first = f.filter(function (b) { return !b.done; })[0];
    const doneN = f.filter(function (b) { return b.done; }).length;
    const eq = []; if (f.length >= 2 && f.length <= 4) f.forEach(function (b, i) { if (i) eq.push({ op: '＋' }); eq.push({ lab: '第 ' + b.no + ' 批（万元）', v: b.amount }); });
    if (eq.length) eq.push({ op: '＝' }, { lab: '已预付（万元）', v: wan(lim), res: true });
    return {
      title: '已预付', val: wan(lim), unit: '万元', neg: false, eq: eq,
      ws: f.length ? (first ? ((doneN ? '前 ' + doneN + ' 批已用完，' : '') + '第 ' + first.no + ' 批还剩 ' + first.remain + ' 万。') : '各批都已用完。') : '',
      bar: f.length ? { kind: 'stack', segs: segsOf(f.map(function (b) { return { lab: '第 ' + b.no + ' 批（万元）', n: Number(b.amount) * 10000 }; })) } : null,
      tbl: batchTbl(fb, 'amt', x)
    };
  }
  if (k === 'stock') {
    const tw = Number(x.tw || 0), spec = x.spec || [];
    const avg = tw > 0.0005 && stock > 0 ? stock / tw : 0;
    return {
      title: '存货占用', val: wan(stock), unit: '万元', neg: false,
      eq: avg > 0 ? [{ lab: '剩余吨（吨）', v: fix3(tw) }, { op: '×' }, { lab: '先进先出单价（元/吨）', v: thou(avg, 2) }, { op: '＝' }, { lab: '存货占用（万元）', v: wan(stock), res: true }] : [],
      ws: spec.length && avg > 0 ? (spec.length + ' 档库存，先进先出单价 ' + thou(avg, 2) + ' 元/吨。') : '',
      bar: spec.length ? { kind: 'stack', segs: segsOf(spec.map(function (s) { return { lab: s.lab + '（万元）', n: s.cost }; }).sort(function (a, b) { return b.n - a.n; })) } : null,
      tbl: spec.length ? { heads: ['规格', '在库吨', '货值（万元）'], rows: spec.map(function (s) { return [s.lab, fix3(s.left), wan(s.cost)]; }), foot: ['合计', fix3(spec.reduce(function (t, s) { return t + s.left; }, 0)), wan(stock)] } : null
    };
  }
  if (k === 'sale') {
    const paid = x.paid, unpaid = x.unpaid, sale = x.sale;
    return {
      title: '累计销售', val: wan(sale), unit: '万元', neg: false,
      eq: [{ lab: '已回款（万元）', v: wan(paid) }, { op: '＋' }, { lab: '未回款（万元）', v: wan(unpaid) }, { op: '＝' }, { lab: '累计销售（万元）', v: wan(sale), res: true }],
      ws: sale > 0 ? ('已回款占 ' + pct1(paid, sale) + '%，未回款占 ' + pct1(unpaid, sale) + '%。') : '',
      bar: { kind: 'stack', segs: segsOf([{ lab: '已回款（万元）', n: paid }, { lab: '未回款（万元）', n: unpaid }]) },
      tbl: null
    };
  }
  if (k === 'direct') {
    const ds = x.dirs || [];
    const top = ds.slice().sort(function (a, b) { return b.amt - a.amt; })[0];
    const eq = []; if (ds.length >= 2 && ds.length <= 3) { ds.forEach(function (d, i) { if (i) eq.push({ op: '＋' }); eq.push({ lab: d.code + '（元）', v: thou(d.amt, 2) }); }); eq.push({ op: '＝' }, { lab: '直发（元）', v: thou(direct, 2), res: true }); }
    return {
      title: '直发金额', val: wan(direct), unit: '万元', neg: false, eq: eq,
      ws: top && direct > 0 && ds.length > 1 ? (top.code + ' 一张就占 ' + pct1(top.amt, direct) + '%。') : '',
      bar: null,
      tbl: ds.length ? { heads: ['单号', '吨', '单价（元/吨）', '金额（元）'], rows: ds.map(function (d) { return [d.code, fix3(d.w), d.w > 0 ? thou(d.amt / d.w, 2) : '—', thou(d.amt, 2)]; }), foot: ['合计', fix3(ds.reduce(function (t, d) { return t + d.w; }, 0)), '', thou(direct, 2)] } : null
    };
  }
  return null;
}
// 问108-P 4：本月利润半屏的「毛利最大／最小三单」排名条；数来自服务端 qMonthTrial.orders3（只有单号和金额），没有就返回 null
function ranksOf(o) {
  if (!o) return null;
  const ok = function (e) { return e && e.code && Number.isSafeInteger(e.grossFen); };
  const best = (Array.isArray(o.best) ? o.best : []).filter(ok), worst = (Array.isArray(o.worst) ? o.worst : []).filter(ok);
  const mx = best.concat(worst).reduce(function (m, e) { return Math.max(m, Math.abs(e.grossFen)); }, 0);
  const mk = function (k, list, neg) { return { k: k, neg: neg, segs: list.map(function (e) { return { lab: String(e.code), cust: typeof e.cust === 'string' ? e.cust : '', v: thou(e.grossFen / 100, 2), pct: mx > 0 ? Math.max(2, Math.round(Math.abs(e.grossFen) / mx * 100)) : 0 }; }) }; };
  const g = [mk('贡献最大 3 单', best, false), mk('拖累最大 3 单', worst, true)].filter(function (z) { return z.segs.length; });
  return g.length ? g : null;
}
// 问108-P4：排名下方两格合计（元，2 位千分位）；只给有单的那一组，和排名条同一份数据
function totalsOf(o) {
  if (!o) return null;
  const ok = function (e) { return e && e.code && Number.isSafeInteger(e.grossFen); };
  const sum = function (l) { return (Array.isArray(l) ? l : []).filter(ok).reduce(function (t, e) { return t + e.grossFen; }, 0); };
  const hasB = (Array.isArray(o.best) ? o.best : []).filter(ok).length > 0, hasW = (Array.isArray(o.worst) ? o.worst : []).filter(ok).length > 0;
  const g = [];
  if (hasB) g.push({ lab: '贡献三单合计（元）', v: thou(sum(o.best) / 100, 2), neg: sum(o.best) < 0 });
  if (hasW) g.push({ lab: '拖累三单合计（元）', v: thou(sum(o.worst) / 100, 2), neg: true });
  return g.length ? g : null;
}
// 问108-P 2：计划详情「盈亏对照」四格的讲解半屏（P2 g01）。只用服务端已给的 pl4（分）与 g01 文案，缺的不出
function yuan(fen) { return thou(Number(fen) / 100, 2); }
function g01Build(k, pl4, g01) {
  if (!pl4 || pl4.status !== 'ok' || !g01 || !g01.ok) return null;
  const sale = pl4.saleFen, cogs = pl4.cogsFen, gross = pl4.fifoGrossFen, fund = pl4.fundingFen, after = pl4.afterFundFen;
  const isn = function (v) { return Number.isSafeInteger(v); };
  if (k === 'gross' && isn(sale) && isn(cogs) && isn(gross)) {
    return { title: '本单毛利', val: yuan(gross), unit: '元', neg: gross < 0,
      eq: [{ lab: '销售金额（元）', v: yuan(sale) }, { op: '−' }, { lab: '先进先出成本（元）', v: yuan(cogs) }, { op: '＝' }, { lab: '本单毛利（元）', v: yuan(gross), res: true }],
      ws: sale > 0 ? ('毛利率 ' + pct1(gross, sale) + '%。') : '',
      bar: sale > 0 && gross >= 0 ? { kind: 'stack', segs: [{ i: 0, lab: '成本（元）', v: yuan(cogs), pct: Math.round(cogs / sale * 100) }, { i: 1, lab: '毛利（元）', v: yuan(gross), pct: Math.max(0, 100 - Math.round(cogs / sale * 100)) }] } : null,
      tbl: null };
  }
  if (k === 'fund' && !g01.unit && isn(fund) && isn(gross)) {
    return { title: '压库利息', val: yuan(fund), unit: '元', neg: false,
      eq: [{ lab: '本单毛利（元）', v: yuan(gross) }, { op: '−' }, { lab: '压库利息（元）', v: yuan(fund), res: true }],
      ws: gross > 0 ? ('利息占毛利 ' + pct1(fund, gross) + '%。') : '', bar: null, tbl: null };
  }
  if (k === 'after' && isn(gross) && isn(fund) && isn(after)) {
    return { title: '扣利息后', val: yuan(after), unit: '元', neg: after < 0,
      eq: [{ lab: '本单毛利（元）', v: yuan(gross) }, { op: '−' }, { lab: '压库利息（元）', v: yuan(fund) }, { op: '＝' }, { lab: '扣利息后（元）', v: yuan(after), res: true }],
      ws: after < 0 ? '扣掉利息后这单是亏的。' : '', bar: null, tbl: null };
  }
  return null;
}
module.exports = { g01Build: g01Build, ranksOf: ranksOf, totalsOf: totalsOf, build: build, wan: wan, segsOf: segsOf };
