// d1431 · c1：金额取整两条路（CENTS.lineCents 整数分 vs PRICE.r2(吨×单价)）在合成随机样本上的差异。只读探针。用法：node lab/d1431_round_paths.js
const path = require('path'), ROOT = path.join(__dirname, '..');
const C = require(ROOT + '/shared/cents.js'), P = require(ROOT + '/miniprogram/utils/price.js');
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
function run(dp, n) { let diff = 0, ex = null; for (let i = 0; i < n; i++) { const w = Math.round(rnd() * 60000) / 1000, p = Math.round(rnd() * 5000 * Math.pow(10, dp)) / Math.pow(10, dp) + 2500;
  const a = C.yuanOf(C.lineCents(w, p)), b = P.r2(w * p); if (Math.abs(a - b) > 1e-9) { diff++; if (!ex) ex = { w, p, cents: a, r2: b }; } } return { dp, n, diff, ex }; }
[0, 2, 3, 4].forEach(dp => console.log(JSON.stringify(run(dp, 200000))));
// 手算反例：0.5 吨 × 3000.01 = 1500.005 → 分 1500.01；价 3000.005 先到分 3000.01 → 1500.005→1500.01；r2: 0.5*3000.005=1500.0025→1500
console.log('反例 0.5吨×3000.005：lineCents', C.yuanOf(C.lineCents(0.5, 3000.005)), ' r2', P.r2(0.5 * 3000.005));
