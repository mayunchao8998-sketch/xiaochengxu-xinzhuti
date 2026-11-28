// 问113-H 字号／字重归档工具（可重跑，幂等）：
//  font-size 字面值 → var(--fs-1..4/num)（24→1，28→2，32→3，40→4，其余 ≥44 含 72/76/84 → num）；font-size:0 不动；
//  font-weight：500／700 → 600，300 → 400（只许 400／600）。
// 用法：cd miniprogram && node ../lab/fontmap.js [--apply]
const fs = require('fs'), path = require('path'); const L = require('./_chk113lib.js');
const tok = n => n <= 25 ? 1 : n <= 29 ? 2 : n <= 34 ? 3 : n <= 44 ? 4 : 'num';
const fix = (s, tally) => s
  .replace(/(?<![-\w])(font-size\s*:\s*)(\d+(?:\.\d+)?)rpx/g, (all, p, v) => { const n = parseFloat(v), t = tok(n); tally[n + '→fs-' + t] = (tally[n + '→fs-' + t] || 0) + 1; return p + 'var(--fs-' + t + ')'; })
  .replace(/(?<![-\w])(font-weight\s*:\s*)(\d{3})(?!\d)/g, (all, p, v) => { const t = (v === '300' || v === '400') ? '400' : '600'; if (t !== v) tally['weight ' + v + '→' + t] = (tally['weight ' + v + '→' + t] || 0) + 1; return p + t; });
module.exports = { tok };
if (require.main === module) {
  const apply = process.argv.includes('--apply'); const tally = {}; let n = 0;
  for (const f of [...L.wxssNF, ...L.all.filter(f => f.endsWith('.wxml') && !L.isFrozen(f))]) {
    const raw = L.rdRaw(f).toString('utf8'); const out = fix(raw, tally); if (out !== raw) { n++; if (apply) fs.writeFileSync(path.join(L.MP, f), out); }
  }
  console.log((apply ? '已改 ' : '将改 ') + n + ' 个文件', JSON.stringify(tally));
}
