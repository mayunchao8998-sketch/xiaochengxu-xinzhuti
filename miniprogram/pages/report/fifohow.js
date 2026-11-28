// 问088 L435（预览 L435-FIFO怎么算的.png）：报表数字「怎么算的」——FIFO 逐层剩余吨数和成本。
// 只排版服务端已下发的数（inventory.fifoLayers、specs[].details），页面不另算 FIFO；吨、万元 3 位，元 2 位加千分位。
// 放在经营报告分包里（不占主包）；演练 d3278 钉着。
const MINUS = '−';
const num = v => typeof v === 'number' && isFinite(v);
const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fix = (v, d) => (v < 0 ? MINUS : '') + Math.abs(v).toFixed(d).replace(/^(\d+)/, m => grp(m));
const tons = milli => (num(milli) ? fix(milli / 1000, 3) : '—');
const wan = fen => (num(fen) ? fix(fen / 1000000, 3) : '—');
// 元/吨：分 ÷ 吨，四舍五入到分，2 位小数千分位
const perTon = (fen, milli) => (num(fen) && num(milli) && milli > 0 ? fix(Math.round(fen * 1000 / milli) / 100, 2) : '—');
const md = s => (s && s.length >= 10 ? s.slice(5, 10) : '');
const SHOW = 3;   // 预览：逐层列最近 3 层，更早的合成一层

// 库存货值：最近 3 层逐层（剩余吨、入库价、成本），更早 N 层合计；合计用服务端 bookValueFen／quantityMilli（与卡上同一个数）
function inv(I) {
  const F = I && I.fifoLayers;
  if (!F || !Array.isArray(F.rows) || !F.rows.length) return null;
  const rows = F.rows, cut = Math.max(0, rows.length - SHOW);
  const cell = (m, f) => [{ k: '剩余（吨）', v: tons(m) }, { k: '入库价（元/吨）', v: f === null ? '—' : perTon(f, m) }, { k: '成本（万元）', v: f === null ? '—' : wan(f) }];
  const layers = rows.slice(cut).map((l, j) => ({ k: 'l' + j, head: (l.batch || '—') + '　入库 ' + (md(l.date) || '—'), cells: cell(l.leftMilli, l.leftFen) }));
  let rn = cut, rm = 0, rf = 0, unp = false;
  rows.slice(0, cut).forEach(l => { rm += l.leftMilli; if (l.leftFen === null) unp = true; else rf += l.leftFen; });
  if (F.rest && num(F.rest.leftMilli)) { rn += F.rest.n || 0; rm += F.rest.leftMilli; rf += F.rest.leftFen || 0; if (F.rest.unpricedMilli > 0) unp = true; }
  if (rn > 0) layers.push({ k: 'rest', head: '更早 ' + rn + ' 层合计', cells: [{ k: '剩余（吨）', v: tons(rm) }, { k: '入库价（元/吨）', v: unp ? '—' : perTon(rf, rm) }, { k: '成本（万元）', v: wan(rf) }] });
  return { kind: 'inv', title: '库存货值　怎么算的　FIFO', layers: layers,
    tot: [{ k: '库存合计（吨）', v: tons(I.quantityMilli) }, { k: '货值合计（万元）', v: wan(I.bookValueFen), c: 'vw' }] };
}

// 毛利：按出库单行归组（服务端 details 一层一条），每行：售价、成本、毛利；先出哪批、各出多少吨、再出批次余（截止日剩余）
function gross(specs, I, specName) {
  const F = I && I.fifoLayers, left = {};
  if (F && Array.isArray(F.rows)) F.rows.forEach(l => { left[l.batch] = (left[l.batch] || 0) + l.leftMilli; });
  const known = !!(F && Array.isArray(F.rows) && !F.rest);   // 层全在手上：查不到的批＝已用尽
  const remain = b => (left[b] !== undefined ? left[b] : (known ? 0 : null));
  const g = {}, order = [];
  (Array.isArray(specs) ? specs : []).forEach(s => (Array.isArray(s && s.details) ? s.details : []).forEach(a => {
    if (!a || !num(a.quantityMilli) || !(a.quantityMilli > 0)) return;
    const key = (a.outRef || '') + '|' + (num(a.outLine) ? a.outLine : '');
    if (!g[key]) { g[key] = { spec: s.specKey, outDate: a.outDate || '', ins: [], milli: 0, sale: 0, cogs: 0 }; order.push(key); }
    const x = g[key];
    x.milli += a.quantityMilli; x.sale += num(a.saleFen) ? a.saleFen : 0; x.cogs += num(a.cogsFen) ? a.cogsFen : 0;
    x.ins.push({ ref: a.inRef || '—', date: a.inDate || '', milli: a.quantityMilli });
  }));
  if (!order.length) return null;
  order.sort((p, q) => (g[q].outDate > g[p].outDate ? 1 : (g[q].outDate < g[p].outDate ? -1 : 0)));
  const lines = order.slice(0, 10).map((key, j) => {
    const x = g[key], ins = x.ins.slice().sort((p, q) => (p.date < q.date ? -1 : (p.date > q.date ? 1 : 0)));
    const gf = x.sale - x.cogs, rest = ins.slice(1);
    // 问819：批次逐条下发（bs），每条一个批次：先出／再出各自「出（吨）」「批次余（吨）」，数值口径不动
    const bs = ins.map((y, i) => {
      const r = remain(y.ref);
      const head = !rest.length ? '出自 ' + y.ref : (i === 0 ? '先出 ' : '再出 ') + y.ref + (i < ins.length - 1 && r === 0 ? '　用尽' : '');
      return { k: 'b' + i, head: head, cells: [{ k: '出（吨）', v: tons(y.milli) }, { k: '批次余（吨）', v: r === null ? '—' : tons(r) }] };
    });
    return { k: 'g' + j, head: (specName ? specName(x.spec) : x.spec) + '　出库 ' + tons(x.milli) + ' 吨',
      cells: [{ k: '售价（元/吨）', v: perTon(x.sale, x.milli) }, { k: '成本（万元）', v: wan(x.cogs) }, { k: '毛利（万元）', v: wan(gf), c: gf > 0 ? 'vc' : (gf < 0 ? 've' : '') }],
      bs: bs };
  });
  return { kind: 'gross', title: '毛利　怎么算的　FIFO', lines: lines };
}

module.exports = { inv: inv, gross: gross, SHOW: SHOW };
