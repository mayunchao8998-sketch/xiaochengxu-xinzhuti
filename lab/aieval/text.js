// 评测用的文字工具：数字、日期、实体。判分器与过程判分器共用，不依赖云函数。
// 数字口径：先剥掉「规格串、日期、车牌、单号」，剩下的才算内容数；「X万」「七万七千七百」换算成元，同一个数留多个读法（alts）。
const CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const UNIT = { 十: 10, 百: 100, 千: 1000 };
// 中文数字（必须带 百/千/万 才算内容数，避开「一家」「两个」）
function cnToNum(s) {
  let total = 0, sec = 0, cur = 0;
  for (const ch of s) {
    if (ch in CN) cur = CN[ch];
    else if (ch in UNIT) { sec += (cur || (ch === '十' ? 1 : 0)) * UNIT[ch]; cur = 0; }
    else if (ch === '万') { total += (sec + cur) * 10000; sec = 0; cur = 0; }
  }
  return total + sec + cur;
}
const CNRE = /[零〇一二三四五六七八九十两]+[百千万][零〇一二三四五六七八九十两百千万]*/g;
// 规格串、日期、车牌、单号：不是内容数
const STRIP = [
  /[Φφ⌀]\s*\d+(?:\.\d+)?\s*[×xX*＊]\s*\d+(?:\.\d+)?/g,
  /\d+(?:\.\d+)?\s*[×xX*＊]\s*\d+(?:\.\d+)?\s*(?:米|m)?/g,
  /\d+\s*的\s*\d+\s*米/g,
  /[Φφ⌀]\s*\d+(?:\.\d+)?/g,
  // 10-18 第 49 轮审核：年月日剥离收严——年份须 20xx 且前面不接数字、月 1～12、日 1～31（原式把「294240.00 - 306000.00」中段当日期剥掉，编的数也会被吞）
  /(?<![\d.])20\d{2}\s*[-/年.]\s*(?:0?[1-9]|1[0-2])\s*[-/月.]\s*(?:0?[1-9]|[12]\d|3[01])(?![\d.])\s*[日号]?/g,
  /\d{1,2}\s*月\s*\d{1,2}\s*[日号]?/g,
  /(?<![\d.])\d{2}-\d{2}(?![\d])/g,
  /\d{4}年/g,
  /[晋][A-Za-z][\s·.\-_]*[A-Za-z0-9]{4,6}/g,
  /[A-Za-z]{2,5}[\s-]*\d{4,8}(?:[\s-]*\d{1,4})?/g
];
function nfkc(t) { try { return String(t == null ? '' : t).normalize('NFKC'); } catch (e) { return String(t); } }
function strip(t) { let s = nfkc(t); STRIP.forEach(r => { s = s.replace(r, ' '); }); return s; }
const num = x => Number(String(x).replace(/,/g, ''));
const key = v => String(Math.round(v * 1e6) / 1e6);
// 内容数：[{raw, alts:[值...], at}]；at 是在去规格后文本里的位置（做否定判断用）
function numTokens(t) {
  let s = strip(t).replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  const out = [];
  // 先抠中文数字（避免被当成别的），位置用占位
  s = s.replace(CNRE, (m, off) => { const v = cnToNum(m); if (v >= 100) out.push({ raw: m, alts: [v], at: off }); return ' '.repeat(m.length); });
  const re = /(\d+(?:\.\d+)?)(\s*[万亿])?(\s*%)?/g; let m;
  while ((m = re.exec(s))) {
    const base = parseFloat(m[1]); const alts = [base];
    if (m[2]) alts.push(base * (m[2].trim() === '万' ? 10000 : 1e8));
    out.push({ raw: m[0].trim(), alts, at: m.index, pct: !!m[3] });
  }
  return out.sort((a, b) => a.at - b.at);
}
const keysOf = ts => { const k = new Set(); ts.forEach(t => t.alts.forEach(v => k.add(key(v)))); return k; };
// 日期读法统一成 MM-DD（年份不比，评测钟固定在同一年）
function dates(t) {
  const s = nfkc(t); const out = [];
  let m; const r1 = /(?:\d{4}\s*[-/年.]\s*)?(\d{1,2})\s*[-/月.]\s*(\d{1,2})\s*[日号]?/g;
  while ((m = r1.exec(s))) { const mo = +m[1], da = +m[2];
    // 训练第 56 轮 056-⑦：只靠「.」连起来的两个数（403.4、12.5 吨、96.6 万元）是小数，不是日期：前面紧挨着数字、后面紧跟数字或数量单位的不读成日期；带年、月日字、「-」「/」的读法一概不动
    if (/^\d{1,2}\s*\.\s*\d{1,2}$/.test(m[0].replace(/\s+$/, '')) && (/[\d.]/.test(s.charAt(m.index - 1) || '') || /^\s*[\d吨元万亿%天个车批台次]/.test(s.slice(m.index + m[0].length, m.index + m[0].length + 3)))) continue;
    if (mo >= 1 && mo <= 31 && da >= 1 && da <= 31) out.push(String(mo).padStart(2, '0') + '-' + String(da).padStart(2, '0')); }
  return out;
}
// 规格归一：Φ18×9000 / 18*9 / 18的9米 / 18x9 → 18x9000（9 米 → 9000）
function specKey(t) {
  const s = nfkc(t); let m = s.match(/[Φφ⌀]?\s*(\d+(?:\.\d+)?)\s*(?:[×xX*]|的)\s*(\d+(?:\.\d+)?)\s*(?:米|m|mm)?/);
  if (!m) return '';
  let len = parseFloat(m[2]); if (len < 100) len *= 1000;
  return m[1] + 'x' + len;
}
const plateKey = t => nfkc(t).replace(/[\s·.\-_•]/g, '').replace(/^晋/, '').toUpperCase();
const codeKey = t => nfkc(t).replace(/[\s·.\-_]/g, '').toUpperCase();
// 问276-1：服务端兜底「最近」＝近 7 天，首句「按近 7 天（MM-DD 至 MM-DD）。」；只有起止日期与程序这一轮的兜底期间（今天往前 6 天～今天）逐字相同才剥这一句，对不上照常当外来数核
function stripRecentLead(text, today) {
  const t = String(text == null ? '' : text); const m = /^按近 7 天（(\d{2}-\d{2}) 至 (\d{2}-\d{2})）[。.]?\n?/.exec(t);
  if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) return t;
  const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 6);
  const from = d.toISOString().slice(5, 10), to = String(today).slice(5);
  return m[1] === from && m[2] === to ? t.slice(m[0].length) : t;
}
module.exports = { stripRecentLead, nfkc, strip, numTokens, keysOf, key, num, dates, specKey, plateKey, codeKey, cnToNum };
