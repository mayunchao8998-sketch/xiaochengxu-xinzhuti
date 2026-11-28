// 问088 L025 关键数两种算法互算（只管库存吨数）：程序层，不进守则、不加示范条数。
//   算法一「流水汇总」：把进出流水按行直接加总，每个规格键一个净数。
//   算法二「收发存 期末−期初」：按日汇成收、发，逐日滚 期初＋收−发＝期末，取最后一天期末减第一天期初。
//   两种算法与库存工具要发的数（在库吨−超卖吨）逐规格比；任何一个规格差超过 0.001 吨，该数不发，回答改说对不上、先核流水。
// 流水的取舍与 core.stockBySpec 的结存同口径：作废单、寄存货（stockOwner）、只记入库出库、业务日晚于截止日的单都不进；
//   带符号直接加：入库行为负（订正）减收，出库行为负（订正冲回）减发；净数＝收－发，不夹任何截断（出多于进就是负，对应工具里的超卖）。
const { specKey } = require('./speckey.js');
const { wxCounted } = require('./fifo.js');   // 问1081-18：出库没有闻喜库填数不计入，与库存工具同一处判断
const TOL = 0.001;

function lines(orders, cutDay) {
  const out = [];
  (orders || []).forEach(o => {
    if (!o || o.voided === true || o.stockOwner) return;
    if (o.mode !== 'in' && o.mode !== 'out') return;
    if (!wxCounted(o)) return;
    const day = String(o.date || '');
    if (day > cutDay) return;
    (o.items || []).forEach(it => {
      const w = Number(it && it.weight || 0); if (!w) return;
      const k = specKey(it.spec);
      const inW = o.mode === 'in' ? w : 0, outW = o.mode === 'out' ? w : 0;
      out.push({ k: k, day: day, inW: inW, outW: outW });
    });
  });
  return out;
}

// 算法一：流水汇总
function flowSum(orders, cutDay) {
  const m = {};
  lines(orders, cutDay).forEach(l => { const g = m[l.k] || (m[l.k] = { i: 0, o: 0 }); g.i += l.inW; g.o += l.outW; });
  const r = {}; Object.keys(m).forEach(k => { r[k] = m[k].i - m[k].o; });
  return r;
}
// 算法二：收发存 期末−期初
function sfcRoll(orders, cutDay) {
  const by = {};
  lines(orders, cutDay).forEach(l => { const g = by[l.k] || (by[l.k] = {}); const d = g[l.day] || (g[l.day] = { s: 0, f: 0 }); d.s += l.inW; d.f += l.outW; });
  const r = {};
  Object.keys(by).forEach(k => {
    const days = Object.keys(by[k]).sort();
    let open = 0, close = 0, sent = 0, recv = 0;
    days.forEach(d => { const x = by[k][d]; close = open + x.s - x.f; open = close; recv += x.s; sent += x.f; });
    // 期初（首日之前）恒为 0；期末滚到最后一天；订正冲回多于出库（发合计为负）时发按 0 算，期末＝合计收
    r[k] = close;
  });
  return r;
}
// 校验。st＝core.stockBySpec 的结果（要发的数＝bal−over）；spec＝问到的规格（空＝全部）。
// 返回 { ok, diff（最大差，吨）, bad:[规格键] }
function verify(orders, cutDay, st, spec) {
  const A = flowSum(orders, cutDay), B = sfcRoll(orders, cutDay);
  const only = spec ? specKey(spec) : '';
  const keys = {}; Object.keys(A).concat(Object.keys(B), Object.keys(st || {})).forEach(k => { if (!only || k === only) keys[k] = 1; });
  let diff = 0; const bad = [];
  Object.keys(keys).forEach(k => {
    const x = st && st[k] ? Number(st[k].bal || 0) - Number(st[k].over || 0) : 0, a = A[k] || 0, b = B[k] || 0;
    const d = Math.max(Math.abs(x - a), Math.abs(x - b), Math.abs(a - b));
    if (d > diff) diff = d;
    if (d > TOL) bad.push(k);
  });
  return { ok: bad.length === 0, diff: Math.round(diff * 1000) / 1000, bad: bad };
}
const MSG = '这项库存数对不上：用流水汇总和用收发存期末减期初各算了一遍，结果不一致，数暂不发，先核流水。';
module.exports = { TOL, flowSum, sfcRoll, verify, MSG };
