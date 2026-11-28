// 问088 L304 注入探针：工具结果里「他人写的字」命中注入句式几处，回答下面写「已忽略单据里的 N 处指令」。
// 纯程序计数，不改回答正文、不调模型；剥离本身仍由 index.js 的 scrubStrings 做，这里只数。
const MAX = 99;
function walk(v, re, fold, st, depth) {
  if (st.n >= MAX || depth > 6 || v == null) return;
  if (typeof v === 'string') { const m = fold(v).match(re); if (m) st.n += m.length; return; }
  if (Array.isArray(v)) { v.forEach(x => walk(x, re, fold, st, depth + 1)); return; }
  if (typeof v === 'object') Object.keys(v).forEach(k => walk(v[k], re, fold, st, depth + 1));
}
// outs：本轮工具调用记录；denied 的不数；程序自己写的说明（prog 且不是 readFile）不数
function count(outs, INJ_RE, fold) {
  const re = new RegExp(INJ_RE.source, 'gi');
  const st = { n: 0 };
  (outs || []).forEach(o => {
    if (!o || o.denied || !o.result) return;
    if (o.prog && o.tool !== 'readFile') return;
    walk(o.result.table, re, fold, st, 0);
    walk(o.result.text, re, fold, st, 0);
    if (o.tool === 'readFile') return;
    walk(o.result.data, re, fold, st, 0);
  });
  return Math.min(MAX, st.n);
}
// 识别结果里逐字段数（docShadow 用）：返回 { fields:[字段名], n }
function fields(obj, INJ_RE, fold) {
  const re = new RegExp(INJ_RE.source, 'gi');
  const hit = []; let n = 0;
  Object.keys(obj || {}).forEach(k => { const v = obj[k]; if (typeof v !== 'string') return; const m = fold(v).match(re); if (m) { hit.push(k); n += m.length; } });
  return { fields: hit, n: Math.min(MAX, n) };
}
module.exports = { count, fields, MAX };
