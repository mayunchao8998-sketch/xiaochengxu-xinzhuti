// -*- coding: utf-8 -*-
// 2026-10-31 问232-⑦／问234-④／问239：同一条回答里，数格、结论句、出处必须出自同一份工具结果。
// 做法：从模型文字里抽「N 车／T 吨／X 万元」，每个数都得在本轮工具结果（文字、data、表格合计）里找到；
//       再核「说的是进还是出」——问入库、答出库（或反过来）算对象不符。不符就整句换成工具自带的程序文字。
const NUM = /(\d[\d,]*(?:\.\d+)?)\s*(车|吨|万元|元|张|条)/g;
const num = s => Number(String(s).replace(/,/g, ''));
function pairs(t) { const r = []; let m; NUM.lastIndex = 0; t = String(t || ''); while ((m = NUM.exec(t))) r.push([num(m[1]), m[2]]); return r; }
const close = (a, b) => Math.abs(a - b) < 0.0006 * Math.max(1, Math.abs(b)) + 0.0006;
// 元：价格这类数在工具文字里常不带「元」字（3320），只要工具结果里出现过同一个数就认
function tokens(outs) {
  const T = [];
  (outs || []).forEach(o => { if (!o || o.denied || !o.result) return; const j = JSON.stringify([o.result.text, o.result.data, o.result.table]) || ''; (j.match(/\d[\d,]*(?:\.\d+)?/g) || []).forEach(x => T.push(num(x))); });
  return T;
}
function pool(outs) {
  const P = [];
  (outs || []).forEach(o => {
    if (!o || o.denied || !o.result) return;
    const r = o.result, d = r.data || {};
    pairs(r.text).forEach(p => P.push(p));
    // 问1004-121：工具明说「没有入库批次／没有符合条件的记录」，「0 吨、0 车」就是它的数字写法，入池（只收零，别的数不动）
    if (/没有(?:入库|出库|到货|发货)?(?:批次|记录|符合条件)|无(?:入库|出库|到货|发货)记录/.test(String(r.text || ''))) ['吨', '车', '张', '条'].forEach(u => P.push([0, u]));
    [['cars', '车'], ['totalTons', '吨'], ['tons', '吨'], ['rows', '条'], ['orders', '张']].forEach(k => { if (typeof d[k[0]] === 'number') P.push([d[k[0]], k[1]]); });
    (d.units || []).forEach(u => { pairs(u.text).forEach(p => P.push(p)); });
    // 表格：吨列合计、行数
    if (Array.isArray(r.table) && r.table.length) {
      P.push([r.table.length, '条']); P.push([r.table.length, '车']); P.push([r.table.length, '张']);
      let s = 0, any = false; r.table.forEach(x => { const v = x && (x['吨'] !== undefined ? x['吨'] : x['入库吨']); if (v !== undefined && !isNaN(num(v))) { s += num(v); any = true; } });
      if (any) P.push([s, '吨']);
      // 分规格的单格吨数（列名以「吨」结尾，如在库吨）也是工具给的数，逐格入池
      r.table.forEach(x => { if (x) Object.keys(x).forEach(k => { if (/吨$/.test(k) && x[k] !== '' && x[k] !== null && !isNaN(num(x[k]))) P.push([num(x[k]), '吨']); }); });
    }
  });
  return P;
}
// 返回 {bad:[文字里对不上的数], obj:对象不符的说明}
function audit(text, outs, objs, q) {
  // 程序补的研判行（风险／建议／选项／依据）数由程序另算，不在此核；这里核的是模型写的句子
  text = String(text || '').split('\n').filter(l => !/^\s*(风险|建议|选项|依据|理由)[:：]/.test(l)).join('\n');
  const P = pool(outs), qs = pairs(q), bad = [], TK = tokens(outs);
  pairs(text).forEach(p => {
    if (p[1] === '元' && p[0] < 10000) return;   // 元/吨的价、涨跌额、行情区间不在此核（另有价格闸），这里只核大额钱数
    if (p[1] === '元' && TK.some(x => close(x, p[0]))) return;
    if (p[1] === '万元' && TK.some(x => close(x / 10000, Math.abs(p[0])) || close(x, Math.abs(p[0])))) return;   // 表格里是元、文字写万元（含亏损的负数）
    if (qs.some(x => x[1] === p[1] && close(x[0], p[0]))) return;
    if (!P.some(x => x[1] === p[1] && close(x[0], p[0]) || (p[1] === '万元' && x[1] === '元' && close(x[0] / 10000, p[0])) || (p[1] === '元' && x[1] === '万元' && close(x[0] * 10000, p[0])))) bad.push(p[0] + p[1]);
  });
  let obj = '';
  const t = String(text || '');
  const onlyIn = objs.length === 1 && objs[0] === '入库', onlyOut = objs.length === 1 && objs[0] === '出库';
  if (onlyIn && /(出了|出库|发出|销售了)/.test(t) && !/(入库|进了|进货|到货|收货|入场)/.test(t)) obj = '问的是入库，文字说的是出库';
  if (onlyOut && /(入库|进了|进货|到货)/.test(t) && !/(出了|出库|发出|发货|销售)/.test(t)) obj = '问的是出库，文字说的是入库';
  return { bad: bad, obj: obj };
}
module.exports = { audit, pool, pairs };
