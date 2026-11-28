// 问088 L040：数字占位回填（开关 aiconfig/CONFIG.numSlot，默认关；关时本模块不被调用）
// 模型只写占位符 {{类别.行键.单位}}（如 {{库存.Φ25×9000.吨}}），数值、单位、位数、出处全由程序按工具结果回填；
// 占位符找不到对应值时整句删，并补「这项没取到」。
const RE = /\{\{\s*([^{}.]+?)\s*\.\s*([^{}]+?)\s*\.\s*(吨|元|万元)\s*\}\}/g;
const ANY = /\{\{[^{}]*\}\}|\{\{|\}\}/;
const HINT = '\n数字写法：回答里的吨数、金额不要直接写数字，写占位符 {{类别.行键.单位}}（单位只能是 吨、元、万元；例 {{库存.Φ25×9000.吨}}，合计行键写「合计」），数值由系统按查询结果填入。';
const num = v => { if (typeof v === 'number') return isFinite(v) ? v : null; const s = String(v == null ? '' : v).replace(/[,，\s]/g, ''); return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null; };
const fmt = (n, unit) => {
  if (unit === '元') { const p = n.toFixed(2).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + p[1] + ' 元'; }
  return n.toFixed(3) + ' ' + unit;
};
// 列名里带单位的取该列：「在库吨」「万元」「元」；万元列不当元列
const colFor = (row, unit) => Object.keys(row).filter(c => unit === '元' ? (/元/.test(c) && !/万元/.test(c)) : c.indexOf(unit) >= 0 && (unit !== '吨' || true)).find(c => num(row[c]) !== null);
function find(outs, cat, key, unit) {
  for (const o of outs || []) {
    const t = o && o.result && o.result.table;
    if (!Array.isArray(t)) continue;
    for (const row of t) {
      if (!row || typeof row !== 'object') continue;
      const hit = Object.keys(row).some(c => typeof row[c] === 'string' && row[c].trim() === key);
      if (!hit) continue;
      const c = colFor(row, unit);
      if (c) return { n: num(row[c]), tool: o.tool || '' };
    }
  }
  return null;
}
function fill(text, outs) {
  text = String(text == null ? '' : text);
  if (!ANY.test(text)) return text;
  const srcs = [];
  let miss = 0;
  const parts = text.split(/(?<=[。！？；\n])/);
  const kept = [];
  for (const p of parts) {
    let bad = false;
    let q = p.replace(RE, (m, cat, key, unit) => {
      const f = find(outs, cat, key.trim(), unit);
      if (!f) { bad = true; return m; }
      if (f.tool && srcs.indexOf(f.tool) < 0) srcs.push(f.tool);
      return fmt(f.n, unit);
    });
    if (!bad && ANY.test(q)) bad = true;   // 残缺的花括号也算没取到
    if (bad) { miss++; continue; }
    kept.push(q);
  }
  let out = kept.join('');
  if (miss) out = (out.replace(/\s+$/, '') + (out && !/[。！？\n]$/.test(out.replace(/\s+$/, '')) ? '。' : '') + '这项没取到。').replace(/^。/, '');
  if (srcs.length && kept.length) out += '（数据来源：' + srcs.join('、') + '）';
  return out;
}
module.exports = { fill, find, fmt, HINT, RE };
