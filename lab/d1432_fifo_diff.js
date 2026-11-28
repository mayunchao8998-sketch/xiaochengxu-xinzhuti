// d1432 · c1：先进先出引擎独立差分——随机合成账（进出不同日、全有价、有售价、不超卖/超卖都有），
//   用另写的最小参考实现（毫吨整数、分整数、按层从老到新）对 fifo.fifoBuild/fifoSum/fifoLeft 的出库成本、待核吨、期末在库成本逐笔比对。
//   参考实现的规则：出库只吃「入库日 < 出库日」的层；此前没货的部分记「未对上」（吨与收入不进成本）；层成本按整分累计分摊（total×已取/总吨，差额守恒）。
// 只读探针。用法：node lab/d1432_fifo_diff.js [轮数]
const path = require('path'), ROOT = path.join(__dirname, '..');
const F = require(ROOT + '/shared/fifo.js');
let seed = 20261010; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const N = Number(process.argv[2] || 3000);
const costOf = it => { const a = Number(it.costAmount || 0); return { amount: a, priced: a > 0, settled: it.settled === true }; };
let bad = 0, shown = 0, checked = 0;
for (let t = 0; t < N; t++) {
  const orders = []; const days = 12; const dayKind = []; 
  for (let d = 1; d <= days; d++) dayKind[d] = rnd() < 0.5 ? 'in' : 'out';   // 同一天只有一种方向，避开「同日待定」
  let n = 0;
  for (let d = 1; d <= days; d++) {
    const date = '2026-09-' + String(d).padStart(2, '0');
    const cnt = 1 + Math.floor(rnd() * 2);
    for (let c = 0; c < cnt; c++) {
      const wm = 1 + Math.floor(rnd() * 20000);   // 毫吨
      const w = wm / 1000, code = (dayKind[d] === 'in' ? 'I' : 'O') + (++n);
      if (dayKind[d] === 'in') { const unit = 2800 + Math.floor(rnd() * 800); orders.push({ _id: code, code, mode: 'in', date, items: [{ spec: 'Φ16×9000', weight: w, costAmount: Math.round(w * unit * 100) / 100, settled: true }] }); }
      else { const sp = 3000 + Math.floor(rnd() * 900); orders.push({ _id: code, code, mode: 'out', wxStatus: 'done', date, items: [{ spec: 'Φ16×9000', weight: w, saleAmount: Math.round(w * sp * 100) / 100 }] }); }
    }
  }
  // 参考实现
  const sorted = orders.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.code < b.code ? -1 : 1);
  const lots = []; let cogs = 0, pend = 0, okSale = 0;
  sorted.forEach(o => { if (o.mode === 'in') { const it = o.items[0], m = Math.round(it.weight * 1000); lots.push({ date: o.date, m, left: m, fen: Math.round((it.costAmount) * 100), taken: 0 }); } });   // 层先全建好（借货要看后到的层）
  sorted.forEach(o => { const it = o.items[0], m = Math.round(it.weight * 1000);
    if (o.mode === 'in') { /* 已建层 */ }
    else { let need = m, got = 0, c = 0; for (const L of lots) { if (!(L.date < o.date) || !need) continue; const tk = Math.min(need, L.left); if (!tk) continue;
        const before = Math.round(L.fen * L.taken / L.m), after = Math.round(L.fen * (L.taken + tk) / L.m); c += after - before; L.taken += tk; L.left -= tk; need -= tk; got += tk; }
      // 问820 借货补还：此前没货的部分，由之后到的同规格入库（日期更晚）最早的一批补还，成本按该批进价（非盘螺；本探针只用 Φ16×9000）
      for (const L of lots) { if (!(L.date > o.date) || !need) continue; const tk = Math.min(need, L.left); if (!tk) continue;
        const before = Math.round(L.fen * L.taken / L.m), after = Math.round(L.fen * (L.taken + tk) / L.m); c += after - before; L.taken += tk; L.left -= tk; need -= tk; got += tk; }
      cogs += c; if (need > 0) { pend += need; } else okSale += Math.round(it.saleAmount * 100); } });
  const r = F.fifoBuild(orders, costOf), s = F.fifoSum(r), lf = F.fifoLeft(r);
  const leftFen = ((lf['Φ16×9000'] || {}).costFen) || 0, leftMilli = ((lf['Φ16×9000'] || {}).milli) || 0;
  const refLeftFen = lots.reduce((a, L) => a + (L.fen - Math.round(L.fen * L.taken / L.m) * 0) , 0) - cogs;   // 全入库成本 − 已转成本
  const refLeftMilli = lots.reduce((a, L) => a + L.left, 0);
  checked++;
  const ok = s.cogsFen === cogs && s.pendingMilli === pend && leftFen === refLeftFen && leftMilli === refLeftMilli;
  if (!ok) { bad++; if (shown++ < 3) console.log('差：轮' + t, JSON.stringify({ 引擎: { cogs: s.cogsFen, 待核毫吨: s.pendingMilli, 在库分: leftFen, 在库毫吨: leftMilli }, 参考: { cogs, 待核毫吨: pend, 在库分: refLeftFen, 在库毫吨: refLeftMilli } })); }
}
console.log('FIFO 差分：' + checked + ' 轮，不一致 ' + bad + ' 轮');
process.exit(bad ? 1 : 0);
