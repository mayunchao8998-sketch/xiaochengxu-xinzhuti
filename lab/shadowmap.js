// 问113-G 阴影归并工具：非冻结 wxss 的 box-shadow 字面值按结构归到 --sh-glass／ring／float／sheet 四档（可重跑）。
// 用法：cd miniprogram && node ../lab/shadowmap.js [--apply]
const fs = require('fs'), path = require('path'); const L = require('./_chk113lib.js');
const splitTop = (s, sep) => { const out = []; let d = 0, cur = ''; for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (c === sep && d === 0) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; };
const WHITE = /^(rgba?\(\s*255\s*,\s*255\s*,\s*255|#fff|#FDFBF7|var\(--ondark\))/i;
function layerKind(layer) {
  const toks = splitTop(layer.trim(), ' ').filter(Boolean); const inset = toks.includes('inset');
  const nums = toks.filter(t => /^-?[\d.]+(rpx|px)?$/.test(t)).map(t => parseFloat(t)); const col = toks.filter(t => !/^-?[\d.]+(rpx|px)?$/.test(t) && t !== 'inset').join(' ');
  const [x = 0, y = 0, b = 0, s = 0] = nums;
  if (inset) { if (b === 0 && s > 0 && x === 0 && y === 0 && !WHITE.test(col)) return 'ring'; if (b === 0 && y === 0 && x !== 0) return 'ring'; return 'glass'; }
  if (b === 0 && x === 0 && y === 0 && s === 0) return 'zero';
  if (b === 0) return 'ring';
  return (b >= 40 || y < 0) ? 'sheet' : 'float';
}
const ORDER = ['glass', 'ring', 'float', 'sheet'];
function conv(v) {
  let imp = ''; v = v.trim(); if (/\s*!important$/.test(v)) { imp = ' !important'; v = v.replace(/\s*!important$/, ''); }
  if (v === 'none' || /^var\(--(ksh\w*|kep|kec)\)$/.test(v) || /^var\(--sh-\w+\)(,var\(--sh-\w+\))*$/.test(v)) return v + imp;   // 已归并的原样保留（可重跑）
  if (/^var\(--(psh|ssh|lsh|bsh),(var\(--(ksh\w*|sh-\w+)\),?)+\)$/.test(v)) return v + imp;
  let m; if ((m = v.match(/^var\(--(psh|ssh|lsh|bsh),(.*)\)$/s)) && !/^var\(--(psh|ssh|lsh|bsh),(var\(--(ksh\w*|sh-\w+)\),?)+\)$/.test(v)) return 'var(--' + m[1] + ',' + conv(m[2]) + ')' + imp;
  if (v === 'var(--g3s)') return 'var(--sh-glass),var(--sh-float)' + imp;
  if (v === 'var(--v2-ring)') return 'var(--sh-glass)' + imp;
  if (v === 'var(--v2-bs)') return 'var(--sh-glass),var(--sh-float)' + imp;
  if (v === 'var(--kep)') return v + imp;
  const kinds = new Set(); for (const ly of splitTop(v, ',')) { const k = layerKind(ly); kinds.add(k); }
  if (kinds.size === 1 && kinds.has('zero')) return 'none' + imp;
  kinds.delete('zero'); if (kinds.has('sheet')) kinds.delete('float');
  return ORDER.filter(k => kinds.has(k)).map(k => 'var(--sh-' + k + ')').join(',') + imp;
}
function tconv(v) {
  let imp = ''; v = v.trim(); if (/\s*!important$/.test(v)) { imp = ' !important'; v = v.replace(/\s*!important$/, ''); }
  if (v === 'none' || /^var\(--ts[\w-]*[,)]/.test(v)) return v + imp;
  const ly = splitTop(v, ',')[0]; const toks = splitTop(ly.trim(), ' ').filter(Boolean);
  const nums = toks.filter(t => /^-?[\d.]+(rpx|px)?$/.test(t)).map(t => parseFloat(t)); const col = toks.filter(t => !/^-?[\d.]+(rpx|px)?$/.test(t)).join(' ');
  const [x = 0, y = 0] = nums;
  if (WHITE.test(col) || /^rgba?\(\s*25[0-5]/.test(col) || (x === 0 && y === 0)) return 'none' + imp;   // 白压印与发光：去掉
  return 'var(--ts-dark)' + imp;
}
module.exports = { conv, tconv, layerKind, splitTop };
if (require.main === module) {
  const apply = process.argv.includes('--apply'); let n = 0; const files = {}; const rep = {};
  for (const f of L.wxssNF) {
    const raw = L.rdRaw(f).toString('utf8'); let hit = 0;
    const out = raw.replace(/(?<![-\w])(box-shadow\s*:\s*)([^;}]*)/g, (all, p, v) => { const r = conv(v); if (r !== v.trim() && r !== v.trim().replace(/\s+/g, ' ')) { hit++; (rep[v.trim().slice(0, 80) + ' => ' + r] = rep[v.trim().slice(0, 80) + ' => ' + r] || 0); rep[v.trim().slice(0, 80) + ' => ' + r]++; return p + r; } return all; });
    const out2 = out.replace(/(?<![-\w])(text-shadow\s*:\s*)([^;}]*)/g, (all, p, v) => { const r = tconv(v); if (r !== v.trim()) { hit++; return p + r; } return all; });
    if (hit) { n += hit; files[f] = hit; if (apply) fs.writeFileSync(path.join(L.MP, f), out2); }
  }
  console.log((apply ? '已改 ' : '将改 ') + n + ' 处 / ' + Object.keys(files).length + ' 个文件');
  if (process.env.REP) console.log(Object.entries(rep).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([k, c]) => c + ' ' + k).join('\n'));
}
