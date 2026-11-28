// 清单 25：长单据分段读。整张发货表、多页结算单的 OCR 文字太长时，由程序按行切段、逐段交给模型、再把各段的行合并，
// 模型每次只看一段，不一次吞整份；合并由程序做，不让模型去汇总。只在后端，不改任何界面。
// 规矩：段在行边界切、不切断一行；每段 SEG 字以内；最多 MAXSEG 段，超出的行不读并明说；只有带 rows 的单据才分段，
// 其余单据（发票这类单页）仍只送第一段。任何一段读失败＝整份判失败，不交半份结果。
'use strict';
const SEG = 6000, MAXSEG = 4;
// lines：OCR 按行文字；返回 { segs:[string], total, used, cut }  cut＝没读进去的字数
function split(lines, multi) {
  const segs = []; let cur = '', used = 0, total = 0;
  const L = [];
  (lines || []).forEach(x => {
    x = String(x === null || x === undefined ? '' : x);
    if (x.length <= SEG) { L.push(x); return; }
    // 一行就超过一段（OCR 把整页并成一行时）：先在格与格之间的双空格处拆，拆不开的才硬切
    let cur2 = '';
    x.split('  ').forEach(t => {
      while (t.length > SEG) { if (cur2) { L.push(cur2); cur2 = ''; } L.push(t.slice(0, SEG)); t = t.slice(SEG); }
      if (cur2 && cur2.length + 2 + t.length > SEG) { L.push(cur2); cur2 = ''; }
      cur2 = cur2 ? cur2 + '  ' + t : t;
    });
    if (cur2) L.push(cur2);
  });
  L.forEach(x => { total += x.length + 1; });
  const cap = multi ? MAXSEG : 1;
  let i = 0;
  for (; i < L.length; i++) {
    const x = L[i];
    if (cur && cur.length + 1 + x.length > SEG) {
      segs.push(cur); cur = '';
      if (segs.length >= cap) break;
    }
    cur = cur ? cur + '\n' + x : x; used += x.length + 1;
  }
  if (cur && segs.length < cap) segs.push(cur);
  if (!segs.length) segs.push('');   // 一行字都没有也送一次空段，沿用原来的行为
  return { segs: segs, total: total, used: Math.min(used, total), cut: Math.max(0, total - used) };
}
// raws：各段模型返回的 JSON（已 pickJson）。行拼接；表头类标量字段取第一个非空；合计（total）取最后一个非空（合计印在最后一页）
function merge(raws) {
  const out = {};
  const rs = (raws || []).filter(r => r && typeof r === 'object');
  rs.forEach(r => {
    Object.keys(r).forEach(k => {
      if (k === 'rows') return;
      const v = r[k], has = v !== null && v !== undefined && v !== '';
      if (k === 'total') { if (has) out[k] = v; }
      else if (!(k in out) || (out[k] === null || out[k] === undefined || out[k] === '')) out[k] = v;
    });
  });
  const rows = [];
  rs.forEach(r => { if (Array.isArray(r.rows)) r.rows.forEach(x => rows.push(x)); });
  if (rs.some(r => Array.isArray(r.rows))) out.rows = rows;
  return out;
}
module.exports = { split: split, merge: merge, SEG: SEG, MAXSEG: MAXSEG };
