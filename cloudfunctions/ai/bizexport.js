// 2026-10-29 问169：AI「经营明细」导出，由一张 4 行的薄表扩成六个 sheet 的明细簿。
// 做法：不走 export 云函数、不改 exportx.CATALOG；回答经营时服务端签了取数参数 bx（起止、上期起止、取数截至、汇总摘要 dg），
//   导出时用同一份参数、同一套 envLazy(me)／ownOrdersOf／同一个 filter 重跑 core.bizWindow，重算的摘要必须与回答时逐格相等，否则「数已变」。
// 本文件只做取数与排版：岗位怎么裁在 build() 里按 me 定，前端传什么都不信。
const core = require('./core.js');
const kpi = require('./kpi.js');
const price = require('./price.js');
const FIFO = require('./fifo.js');

const MAX_ROWS = 2000;
const r6 = v => Math.round(Number(v) * 1e6) / 1e6;
const nz = v => (v === null || v === undefined || !isFinite(Number(v))) ? null : Number(v);
const wan = v => (nz(v) === null ? null : r6(Number(v) / 10000));
const pct = (x, y) => (nz(x) === null || !nz(y) ? null : Math.round(Number(x) / Number(y) * 1000) / 10);

// 摘要：回答里那张表的数（入库、出库、直发、毛利）加合计，吨、元取整到 0.001 / 分；与 hold、FIFO 是否就绪一并比
function digest(r, hold) {
  const ks = ['inW', 'inAmt', 'outW', 'outSale', 'dW', 'dSale', 'saleW', 'sale', 'cost', 'gross'];
  return ks.map(k => (nz(r && r[k]) === null ? 'n' : String(Math.round(Number(r[k]) * 1000)))).join(',') + '|' + (hold || []).join('+') + '|' + (r && r.ready === false ? 'x' : 'o');
}

// 取数（与 assistant.js 的 bizSummary 同一条路，岗位不同取数范围不同）
async function pull(me, env, H, bx, today) {
  const sales = me.role === 'sales', unit = H.unitBoss(me);
  const a = bx.from, b = bx.to;
  const W = unit ? await H.ucWk(me, today, env) : null;
  const psB = await env.prices(), allB = await env.orders();
  let osB, filter = null, r;
  if (sales) {
    osB = await H.ownOrdersOf(env, me);
    filter = o => (o.mode === 'out' || o.mode === 'direct') && H.own(me, o);
    const rOut = core.bizWindow(osB, psB, a, b, filter, allB);
    const rIn = core.bizWindow(allB, psB, a, b, o => o.mode === 'in', allB);
    r = Object.assign({}, rOut, { inW: rIn.inW, inAmt: rIn.inAmt });
  } else {
    osB = me.role === 'boss' ? await H.ownOrdersOf(env, me) : allB;
    r = H.ucBiz(W, a, b, H.UO(me, core.bizWindow(osB, psB, a, b, null, allB)));
  }
  const J10 = (me.role === 'boss' || me.role === 'admin') && !W && !unit && r.trace;
  const vf = J10 ? core.verifyBiz(r, allB) : null, hold = vf ? vf.hold : [];
  let q = null;
  if (!sales && !unit && bx.pf && bx.pt) q = core.bizWindow(osB, psB, bx.pf, bx.pt, null, allB);
  return { sales, unit, a, b, W, psB, allB, osB, filter, r, hold, q };
}

// 明细行：入库按单据行；出库、直发按先进先出引擎的事件行（一行一个规格，带成本毛利），引擎不就绪时退回按单据行、钱留空
function details(P, who) {
  const { a, b, psB, allB, osB, filter, r } = P;
  const voidedCode = {}; (allB || []).forEach(o => { if (o && o.voided && o.code) voidedCode[o.code] = 1; });
  const fp = kpi.fifoPeriod(allB, psB, b), FR = fp.R, booking = fp.ready !== false;
  const inScope = o => {
    if (!o || o.voided) return false;
    const dt = String(o.date || ''); if (!dt || dt < a || dt > b) return false;
    if (filter && !filter(o)) return false;
    if (booking && o.correctsCode && voidedCode[o.correctsCode]) return false;
    return true;
  };
  const okId = {}, dirId = {}, ins = [], rawOut = [];
  const fid = o => String((o && (o._id || o.code)) || '');
  const base = (o, it) => ({ name: String(it.name || it.category || ''), grade: String(it.grade || it.material || ''), spec: String(it.spec || '') });
  (osB || []).forEach(o => {
    if (!inScope(o)) return;
    if (o.mode === 'in') {
      (o.items || []).forEach(it => {
        const w = Number(it.weight || 0), lc = price.lineCost(it, o.date, psB);
        ins.push(Object.assign(base(o, it), { date: String(o.date), code: String(o.code || o._id || ''), supplier: String(o.party || ''), w: w, unit: lc.priced === false && !(lc.price > 0) ? null : nz(lc.price), amt: nz(lc.amount), settled: !!lc.settled }));
      });
    } else if (o.mode === 'out') okId[fid(o)] = 1;
    else if (o.mode === 'direct') dirId[fid(o)] = 1;
    if (o.mode === 'out' || o.mode === 'direct') (o.items || []).forEach(it => rawOut.push(Object.assign(base(o, it), { date: String(o.date), code: String(o.code || o._id || ''), type: o.mode === 'direct' ? '直发' : '出库', party: String(o.party || '未填'), mgr: String(o.salesManager || ''), w: Number(it.weight || 0), sale: Number(it.saleAmount || 0), price: Number(it.salePrice || 0) })));
  });
  if (P.sales) {   // 业务经理的入库明细：全公司入库单（保留进价列，不带供应商）
    ins.length = 0;
    (allB || []).forEach(o => {
      if (!o || o.voided || o.mode !== 'in') return;
      const dt = String(o.date || ''); if (dt < a || dt > b) return;
      if (booking && o.correctsCode && voidedCode[o.correctsCode]) return;
      (o.items || []).forEach(it => { const lc = price.lineCost(it, o.date, psB); ins.push(Object.assign(base(o, it), { date: dt, code: String(o.code || o._id || ''), supplier: '', w: Number(it.weight || 0), unit: lc.priced === false && !(lc.price > 0) ? null : nz(lc.price), amt: nz(lc.amount), settled: !!lc.settled })); });
    });
  }
  const outs = [];
  if (booking && FR) {
    const take = (X, ok, type) => {
      if (X.date < a || X.date > b || !X.src || !ok[fid(X.src)]) return;
      const o = X.src, it = X.item || {}, pend = X.pendMilli > 0;
      const row = (w, saleFen, ok, cogsFen) => Object.assign(base(o, it), { date: String(X.date), code: String(o.code || X.code || o._id || ''), type: type, party: String(o.party || '未填'), mgr: String(o.salesManager || ''), w: w / 1000, sale: saleFen / 100, price: Number(it.salePrice || 0), cost: ok ? cogsFen / 100 : null, gross: ok ? (saleFen - cogsFen) / 100 : null, ok: ok, spec: String(X.spec || it.spec || '') });
      // 2026-11-08 问820：待核只算缺的那部分——一行里配上的吨拆成一条已核行、缺的吨拆成一条待核行（已核＋待核＝整行，吨和收入分毫不差）
      if (!pend) { outs.push(row(X.milli, (Number(X.okSaleFen) || 0) + (Number(X.pendSaleFen) || 0), true, Number(X.okCogsFen) || 0)); return; }
      if (X.okMilli !== 0) outs.push(row(X.okMilli, Number(X.okSaleFen) || 0, true, Number(X.okCogsFen) || 0));
      outs.push(row(X.milli < 0 ? -Math.abs(X.pendMilli) : X.pendMilli, Number(X.pendSaleFen) || 0, false, 0));
    };
    (FR.outs || []).forEach(X => take(X, okId, '出库'));
    (FR.direct || []).forEach(X => take(X, dirId, '直发'));
  } else {
    rawOut.forEach(x => outs.push(Object.assign({}, x, { cost: null, gross: null, ok: false })));
  }
  const cmp = (x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.code < y.code ? -1 : x.code > y.code ? 1 : 0));
  ins.sort(cmp); outs.sort(cmp);
  const coil = [];   // 问1166-03：不出磅差，口径说明里也不留盘螺磅差行
  return { ins, outs, coil };
}

const COL = { t: '0.000', y: '#,##0.00', p: '0.0', n: '0', s: '@' };

async function build(me, env, H, bx, today) {
  const P = await pull(me, env, H, bx, today);
  const dg = digest(P.r, P.hold);
  if (P.hold.length) return { err: '有数还在核对（来源单号对不上），先不导，等核对完再问一次' };
  const { sales, unit, r, q } = P;
  const showCost = !unit;       // FIFO 成本、毛利：公司领导、运维、业务经理（问736，业务经理金额全开，范围仍本人名下）；分公司／科室领导不给
  const showIn = !unit;                    // 入库明细：分公司／科室领导不给
  const showSupp = !sales && !unit;        // 供应商：业务经理看不到
  const D = details(P);
  if (D.ins.length > MAX_ROWS || D.outs.length > MAX_ROWS) return { err: '明细超过 ' + MAX_ROWS + ' 行，请缩短时间段再导' };
  const sum = (arr, f) => arr.reduce((n, x) => n + (Number(f(x)) || 0), 0);
  const cnt = arr => { const m = {}; arr.forEach(x => { m[x.code] = 1; }); return Object.keys(m).length; };
  const outsO = D.outs.filter(x => x.type === '出库'), outsD = D.outs.filter(x => x.type === '直发');
  const sheets = [];

  // 汇总
  const cmpOn = !!q;
  const hd = [['项目', 's'], ['本期吨', 't'], ['本期万元', 't'], ['单数', 'n'], ['平均单价(元/吨)', 'y']];
  if (cmpOn) hd.push(['上期吨', 't'], ['上期万元', 't'], ['差额吨', 't'], ['环比%', 'p']);
  const avg = (yuan, tons) => (nz(yuan) === null || !nz(tons) ? null : r6(Number(yuan) / Number(tons)));
  const row = (name, w, amt, n, pw, pamt) => {
    const o = [name, nz(w) === null ? null : r6(w), wan(amt), n, avg(amt, w)];
    if (cmpOn) o.push(pw === undefined ? null : (nz(pw) === null ? null : r6(pw)), pamt === undefined ? null : wan(pamt), pw === undefined || nz(w) === null || nz(pw) === null ? null : r6(w - pw), pw === undefined || nz(pw) === null || nz(w) === null ? null : pct(w - pw, Math.abs(pw)));
    return o;
  };
  const S = [];
  S.push(row('采购入库', r.inW, r.inAmt === null ? null : r.inAmt, cnt(D.ins), q ? q.inW : undefined, q ? q.inAmt : undefined));
  S.push(row('销售出库', r.outW, r.outSale, cnt(outsO), q ? q.outW : undefined, q ? q.outSale : undefined));
  S.push(row('直发', r.dW, r.dSale, cnt(outsD), q ? q.dW : undefined, q ? q.dSale : undefined));
  S.push(row('销售合计', r.saleW, r.sale, cnt(D.outs), q ? q.saleW : undefined, q ? q.sale : undefined));
  if (showCost) {
    const mk = (name, v, pv, isRate) => {
      const o = [name, null, isRate ? (nz(v) === null ? null : Math.round(v * 10) / 10) : wan(v), null, null];
      if (cmpOn) o.push(null, isRate ? (nz(pv) === null ? null : Math.round(pv * 10) / 10) : wan(pv), null, null);
      return o;
    };
    S.push(mk('FIFO成本', r.cost, q ? q.cost : undefined, false));
    S.push(mk('毛利', r.gross, q ? q.gross : undefined, false));
    S.push(mk('毛利率(%)', r.rate, q ? q.rate : undefined, true));
  }
  const meta = ['期间 ' + bx.from + ' 至 ' + bx.to, '取数截至 ' + (bx.asOf || ''), '口径 先进先出，出库以闻喜库填数为准'];
  const sumRows = S.concat([meta.concat(new Array(Math.max(0, hd.length - 3)).fill(null)).slice(0, Math.max(hd.length, 3))]);
  sheets.push({ name: '汇总', cols: hd, rows: sumRows });

  // 入库明细
  if (showIn) {
    const cols = [['日期', 's'], ['单号', 's']];
    if (showSupp) cols.push(['供应商', 's']);
    cols.push(['品名', 's'], ['材质', 's'], ['规格', 's'], ['吨', 't'], ['进价(元/吨)', 'y'], ['金额(万元)', 't'], ['结算状态', 's']);
    const rows = D.ins.map(x => [x.date, x.code].concat(showSupp ? [x.supplier] : []).concat([x.name, x.grade, x.spec, r6(x.w), x.unit, wan(x.amt), x.settled ? '已结' : '暂估']));
    const tot = ['合计', null].concat(showSupp ? [null] : []).concat([null, null, null, r6(sum(D.ins, x => x.w)), null, wan(sum(D.ins, x => x.amt)), null]);
    sheets.push({ name: '入库明细', cols, rows, total: tot });
  }

  // 出库明细
  {
    const cols = [['日期', 's'], ['单号', 's'], ['类型', 's'], ['客户', 's'], ['业务经理', 's'], ['品名', 's'], ['规格', 's'], ['吨', 't'], ['售价(元/吨)', 'y'], ['销售额(万元)', 't']];
    if (showCost) cols.push(['FIFO成本(万元)', 't'], ['毛利(万元)', 't'], ['毛利率%', 'p']);
    cols.push(['状态', 's']);
    const rows = D.outs.map(x => {
      const pr = x.price > 0 ? x.price : (x.w ? r6(x.sale / x.w) : null);
      const o = [x.date, x.code, x.type, x.party, x.mgr, x.name, x.spec, r6(x.w), pr, wan(x.sale)];
      if (showCost) o.push(x.ok ? wan(x.cost) : null, x.ok ? wan(x.gross) : null, x.ok ? pct(x.gross, x.sale) : null);
      o.push(x.ok ? '已核' : '缺进价或售价');
      return o;
    });
    const okS = sum(D.outs.filter(x => x.ok), x => x.sale), gr = sum(D.outs.filter(x => x.ok), x => x.gross), cs = sum(D.outs.filter(x => x.ok), x => x.cost);
    const tot = ['合计', null, null, null, null, null, null, r6(sum(D.outs, x => x.w)), null, wan(sum(D.outs, x => x.sale))];
    if (showCost) tot.push(wan(cs), wan(gr), pct(gr, okS));
    tot.push(null);
    sheets.push({ name: '出库明细', cols, rows, total: tot });
  }

  // 按客户
  {
    const m = {};
    D.outs.forEach(x => { const g = m[x.party] || (m[x.party] = { codes: {}, w: 0, sale: 0, okSale: 0, cost: 0, gross: 0 }); g.codes[x.code] = 1; g.w += x.w; g.sale += x.sale; if (x.ok) { g.okSale += x.sale; g.cost += x.cost; g.gross += x.gross; } });
    const keys = Object.keys(m).sort((p1, p2) => m[p2].w - m[p1].w);
    const totW = sum(D.outs, x => x.w);
    const cols = [['客户', 's'], ['单数', 'n'], ['吨', 't'], ['销售额(万元)', 't']];
    if (showCost) cols.push(['FIFO成本(万元)', 't'], ['毛利(万元)', 't'], ['毛利率%', 'p']);
    cols.push(['占比%', 'p']);
    const rows = keys.map(k => { const g = m[k]; const o = [k, Object.keys(g.codes).length, r6(g.w), wan(g.sale)]; if (showCost) o.push(wan(g.cost), wan(g.gross), pct(g.gross, g.okSale)); o.push(pct(g.w, totW)); return o; });
    const okS = sum(D.outs.filter(x => x.ok), x => x.sale), gr = sum(D.outs.filter(x => x.ok), x => x.gross), cs = sum(D.outs.filter(x => x.ok), x => x.cost);
    const tot = ['合计', cnt(D.outs), r6(totW), wan(sum(D.outs, x => x.sale))]; if (showCost) tot.push(wan(cs), wan(gr), pct(gr, okS)); tot.push(totW ? 100 : null);
    sheets.push({ name: '按客户', cols, rows, total: tot });
  }

  // 按规格
  {
    const m = {};
    const g0 = k => m[k] || (m[k] = { inW: 0, inAmt: 0, outW: 0, sale: 0, gross: 0 });
    D.ins.forEach(x => { const g = g0(x.spec); g.inW += x.w; g.inAmt += (Number(x.amt) || 0); });
    D.outs.forEach(x => { const g = g0(x.spec); g.outW += x.w; g.sale += x.sale; if (x.ok) g.gross += x.gross; });
    const keys = Object.keys(m).sort();
    const cols = [['规格', 's'], ['入库吨', 't'], ['出库吨', 't'], ['销售额(万元)', 't']];
    if (showCost) cols.push(['毛利(万元)', 't']);
    cols.push(['均售价(元/吨)', 'y']);
    if (!unit) cols.push(['均进价(元/吨)', 'y']);
    const one = (k, g) => { const o = [k, r6(g.inW), r6(g.outW), wan(g.sale)]; if (showCost) o.push(wan(g.gross)); o.push(avg(g.sale, g.outW)); if (!unit) o.push(avg(g.inAmt, g.inW)); return o; };
    const rows = keys.map(k => one(k, m[k]));
    const T = { inW: 0, inAmt: 0, outW: 0, sale: 0, gross: 0 }; keys.forEach(k => Object.keys(T).forEach(f => { T[f] += m[k][f]; }));
    sheets.push({ name: '按规格', cols, rows, total: one('合计', T) });
  }

  // 口径说明
  {
    const L = ['毛利、库存货值一律先进先出（FIFO），成本取全公司一本账的层。',
      '未来单不算在库；库存在领导审批完才核减。',
      '一切出库以闻喜库填的数为准。',
      '缺进价或缺售价（含同日先后不明、此前无货）只算缺的那部分：一行里配上的吨照常计入毛利，缺的吨单列一行标「缺进价或售价」，成本、毛利留空，不计入毛利合计；销售额照列。',
      '取数截至 ' + (bx.asOf || '') + '；期间 ' + bx.from + ' 至 ' + bx.to + '。',
      '汇总：与回答里的经营表同一次取数，逐格相等才给导出。'];
    if (showIn) L.push('入库明细：入库单据行，进价取结算价，未结算按采购价暂估。' + (showSupp ? '' : '（供应商不显示）'));
    L.push('出库明细：出库与直发的先进先出事件行' + (sales ? '，只含您名下的单' : '') + '；按客户、按规格由出库明细汇总。');
    if (unit) L.push('分公司／科室领导：不含入库明细、成本、毛利与上期对比；金额按千元出口。');
    if (sales) L.push('业务经理：不含供应商、FIFO 成本与毛利。');
    sheets.push({ name: '口径说明', cols: [['口径说明', 's']], rows: L.map(t => [t]) });
  }
  const nameOf = s => s.name;
  return { dg, sheets, names: sheets.map(nameOf), nIn: D.ins.length, nOut: D.outs.length, P, D };
}

// sheets → xlsx buffer。首行标题合并、第 2 行表头冻结、列宽按表头×2 且 ≥12、单号列存文本
async function render(XLSX, B, bx, stampTxt) {
  const wb = XLSX.utils.book_new();
  const frozen = [];
  B.sheets.forEach(sh => {
    const n = sh.cols.length;
    const aoa = [[(sh.name === '汇总' ? '经营明细　' : sh.name + '　') + bx.from + ' 至 ' + bx.to + '　导出时间：' + stampTxt]];
    aoa.push(sh.cols.map(c => c[0]));
    sh.rows.forEach(r => aoa.push(r.slice(0, n)));
    if (sh.total) aoa.push(sh.total);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const dataRows = sh.rows.length + (sh.total ? 1 : 0);
    for (let ri = 0; ri < dataRows; ri++) {
      const rowv = ri < sh.rows.length ? sh.rows[ri] : sh.total;
      sh.cols.forEach((c, ci) => {
        const addr = XLSX.utils.encode_cell({ r: ri + 2, c: ci }), cell = ws[addr], v = rowv[ci];
        if (v === null || v === undefined) { if (cell) delete ws[addr]; return; }
        if (c[1] === 's' || !cell) { if (/单号|^日期$/.test(c[0]) && cell) { cell.t = 's'; cell.v = String(v); } return; }
        if (cell.t === 'n') cell.z = COL[c[1]] || '0';
      });
    }
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(n - 1, 0) } }];
    ws['!cols'] = sh.cols.map(c => ({ wch: Math.max(String(c[0]).length * 2, 12) }));
    ws['!freezeRows'] = 2;
    XLSX.utils.book_append_sheet(wb, ws, sh.name);
    frozen.push(2);
  });
  let buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  buf = await freeze(buf, frozen);
  return buf;
}
// 冻结窗格：社区版 xlsx 不写 <pane>，落盘后补（同 export 云函数 X09）；jszip 加载或改写失败就原样交，不拖垮导出
async function freeze(buf, rows) {
  try {
    const JSZip = require('jszip');
    const zip = await JSZip.loadAsync(buf);
    for (let i = 0; i < rows.length; i++) {
      const f = 'xl/worksheets/sheet' + (i + 1) + '.xml';
      const x = await zip.file(f).async('string');
      const pane = '<pane ySplit="' + rows[i] + '" topLeftCell="A' + (rows[i] + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>';
      zip.file(f, /<sheetView\b[^>]*\/>/.test(x) ? x.replace(/<sheetView\b([^>]*)\/>/, '<sheetView$1>' + pane + '</sheetView>') : x.replace(/<sheetView\b([^>]*)>/, '<sheetView$1>' + pane));
    }
    return await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  } catch (e) { console.error('[问169] 冻结窗格没写成，原样交付', e && e.message); return buf; }
}

module.exports = { digest, build, render, pull, details, MAX_ROWS };
