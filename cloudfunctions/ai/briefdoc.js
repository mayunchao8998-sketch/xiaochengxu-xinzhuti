'use strict';
// 2026-10-29 问AI「本月经营」文稿：回答气泡只留结论，文稿是按已查到的结构化数据确定性拼出来的成文。
// 不调模型、不改混元守则；数值全部来自 assistant.js 里 bizSummary 已算好的 r／q／cmp，这里只排版：
//   标题（完整短标题）、meta（期间／口径／数据截至）、分节（进货／销售／毛利／环比上期／对上月整月）、要点。
// 吨、万元 3 位；数格 cells＝标签在上数字在下，单位写进标签；表 tbl 的结构与前端 tblView 同形（head／rows／cells）。
const t3 = n => Number(n || 0).toFixed(3);
const w3 = n => (Number(n || 0) / 10000).toFixed(3);
const sgn = (v, f) => { const x = Number(v || 0); return (x < 0 ? '-' : '+') + f(Math.abs(x)); };
const mo = ymd => Number(String(ymd).slice(5, 7));
const md = ymd => String(ymd).slice(5);

function titleOf(label, a, b) {
  if (a && b && String(a).slice(8, 10) === '01' && String(a).slice(0, 7) === String(b).slice(0, 7)) return mo(a) + ' 月经营简报';
  const L = String(label || '');
  if (L && L !== a + ' 至 ' + b && L.length <= 6) return L + '经营简报';
  return md(a) + ' 至 ' + md(b) + ' 经营简报';
}
function tbl(head, rows) {
  return { head: head.map((t, i) => ({ t, n: i > 0 })), rows: rows.map((r, i) => ({ i, cells: r.map((t, j) => ({ t: String(t), n: j > 0 })) })) };
}
// 比较表：每项 [指标, 本期, 上期, 差额]；本期／上期缺（null）的项不出
function cmpRows(cur, prv, d) {
  const rows = [];
  const add = (name, cv, pv, dv, f) => { if (cv === null || cv === undefined || pv === null || pv === undefined || !dv) return; rows.push([name, f(cv), f(pv), sgn(dv.d, f)]); };
  add('销售（吨）', cur.saleW, prv.saleW, d.saleW, t3);
  add('销售额（万元）', cur.sale, prv.sale, d.sale, w3);
  add('毛利（万元）', cur.gross, prv.gross, d.gross, w3);
  add('进货（吨）', cur.inW, prv.inW, d.inW, t3);
  add('进货额（万元）', cur.inAmt, prv.inAmt, d.inAmt, w3);
  return rows;
}
const dirW = (c, name, unit, f) => c ? name + (c.d >= 0 ? '多 ' : '少 ') + f(Math.abs(c.d)) + ' ' + unit : '';

// p：{ label, a, b, r, q, cmp, cmpM, q2, mFrom, mTo, pa, pb, nd, npd, monthAl, hold, bOk, est, asOf }
function bizBrief(p) {
  const r = p.r, hold = p.hold || [], bOk = p.bOk !== false;
  const inH = hold.indexOf('in') >= 0, outH = hold.indexOf('out') >= 0, grH = hold.indexOf('gross') >= 0;
  const title = titleOf(p.label, p.a, p.b);
  const meta = [{ k: '期间', v: md(p.a) + ' 至 ' + md(p.b) }, { k: '口径', v: r.ucWeek ? '周结数' : '先进先出，当前测算' }];
  if (p.asOf) meta.push({ k: '数据截至', v: String(p.asOf) });
  const secs = [];
  secs.push({ h: '进货', cells: [{ k: '采购入库（吨）', v: inH ? '—' : t3(r.inW) }, { k: '入库金额（万元）', v: inH ? '—' : (r.inAmt === null || r.inAmt === undefined ? '待周结' : w3(r.inAmt)) }] });
  const sale = { h: '销售', cells: [{ k: '销售（吨）', v: outH ? '—' : t3(r.saleW) }, { k: '销售额（万元）', v: outH || !bOk ? '—' : w3(r.sale) }] };
  sale.tbl = tbl(['构成', '吨', '万元'], [['出库', outH ? '—' : t3(r.outW), outH || !bOk ? '—' : w3(r.outSale)], ['直发', outH ? '—' : t3(r.dW), outH || !bOk ? '—' : w3(r.dSale)]]);
  secs.push(sale);
  const gv = outH || grH || !bOk ? '—' : (r.gross === null || r.gross === undefined ? '待周结' : w3(r.gross));
  secs.push({ h: '毛利', cells: [{ k: '毛利（万元）', v: gv }].concat((gv === '—' || gv === '待周结' || r.rate === null || r.rate === undefined) ? [] : [{ k: '毛利率（%）', v: Number(r.rate).toFixed(1) }]) });   // 问232-⑨：缺项整格不出
  const cur = { saleW: r.saleW, sale: bOk ? r.sale : null, gross: bOk ? r.gross : null, inW: r.inW, inAmt: r.inAmt };
  if (p.cmp && !hold.length && p.q) {
    const rows = cmpRows(cur, { saleW: p.q.saleW, sale: p.q.sale, gross: p.q.gross, inW: p.q.inW, inAmt: p.q.inAmt }, p.cmp);
    if (rows.length) secs.push({ h: '环比上期', sub: (p.monthAl ? mo(p.pa) + ' 月同期 ' : '') + md(p.pa) + ' 至 ' + md(p.pb) + (p.npd !== p.nd ? '，上期 ' + p.npd + ' 天、本期 ' + p.nd + ' 天' : ''), tbl: tbl(['指标', '本期', '上期', '差额'], rows) });
  }
  if (p.cmpM && !hold.length && p.q2) {
    const rows = cmpRows(cur, { saleW: p.q2.saleW, sale: p.q2.sale, gross: p.q2.gross, inW: p.q2.inW, inAmt: p.q2.inAmt }, p.cmpM);
    if (rows.length) secs.push({ h: '对上月整月', sub: mo(p.mFrom) + ' 月 ' + md(p.mFrom) + ' 至 ' + md(p.mTo) + '，上月共 ' + p.mDays + ' 天，本月已过 ' + p.nd + ' 天', tbl: tbl(['指标', '本月已过', '上月整月', '差额'], rows) });
  }
  const pts = [];
  if (inH) pts.push('采购入库来源单号对不上，不报数');
  if (outH) pts.push('销售来源单号对不上，不报数');
  else if (!bOk) pts.push('缺成本核算结果，销售额、毛利不报');
  else if (grH) pts.push('毛利来源单号对不上，不报数');
  else if (r.gross === null || r.gross === undefined) pts.push('毛利待周结');
  if (p.cmp && !hold.length) {
    const c = p.cmp;
    pts.push('比上期，' + dirW(c.saleW, '销售', '吨', t3) + (c.saleW.pct === null ? '' : '（' + (c.saleW.pct >= 0 ? '+' : '') + c.saleW.pct + '%）') + (c.gross ? '，' + dirW(c.gross, '毛利', '万元', w3) : ''));
  }
  if (p.cmpM && !hold.length) pts.push('对上月整月，' + dirW(p.cmpM.saleW, '销售', '吨', t3) + (p.cmpM.gross ? '，' + dirW(p.cmpM.gross, '毛利', '万元', w3) : ''));
  if (p.est) pts.push(String(p.est).replace(/。$/, ''));
  // 气泡结论：一两句＋关键数
  const per = /月经营简报$/.test(title) ? mo(p.a) + ' 月' : String(p.label || md(p.a) + ' 至 ' + md(p.b));
  const s1 = per + (outH ? '销售来源单号对不上，不报数' : '销售 ' + t3(r.saleW) + ' 吨') + (outH || !bOk ? '' : '、销售额 ' + w3(r.sale) + ' 万元') + (gv === '—' ? '，毛利不报' : gv === '待周结' ? '，毛利' + gv : '，毛利 ' + gv + ' 万元') + '。';
  const s2 = p.cmp && !hold.length && p.cmp.saleW ? '比上期' + dirW(p.cmp.saleW, '销售', '吨', t3) + '。' : '';
  return { title, meta, secs, pts, lead: s1 + s2 };
}
module.exports = { bizBrief, titleOf };
