// 问088 L428（预览 L428-月度趋势小图.png）：月末试结「近 6 个月」三个小图——出库（吨）、毛利（万元）、库存货值（万元）。
// 只排服务端 qMonthTrial.trend 下发的数（毛利、货值按 FIFO 由服务端算），页面不另算；吨、万元 3 位。
const MINUS = '−';
const num = v => typeof v === 'number' && isFinite(v);
const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fix3 = v => (v < 0 ? MINUS : '') + Math.abs(v).toFixed(3).replace(/^(\d+)/, m => grp(m));
const KEYS = [
  { k: 'out', label: '出库（吨）', title: '出库', unit: '吨', pick: t => t.outMilli, div: 1000 },
  { k: 'gross', label: '毛利（万元）', title: '毛利　FIFO', unit: '万元', pick: t => t.grossFen, div: 1000000 },
  { k: 'inv', label: '库存货值（万元）', title: '库存货值　FIFO', unit: '万元', pick: t => t.invFen, div: 1000000 }
];
const MINI = { w: 160, h: 64 }, BIG = { w: 616, h: 160 };
// 折线：相邻两点一段（旋转的细条，同经营报告走势；段的 y 已上移半个线粗 2rpx，样式里不再用负外边距），面积用 clip-path 多边形（.lite 不画面积）
function plot(vals, box) {
  const have = vals.filter(num), n = vals.length, step = n > 1 ? box.w / (n - 1) : 0;
  if (have.length < 2) return null;
  let lo = Math.min.apply(null, have), hi = Math.max.apply(null, have);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = 8, yOf = v => Math.round((pad + (box.h - 2 * pad) * (hi - v) / (hi - lo)) * 10) / 10;
  const dots = vals.map((v, i) => ({ i: i, x: Math.round(i * step * 10) / 10, y: num(v) ? yOf(v) : 0, has: num(v) }));
  const segs = [];
  for (let i = 0; i + 1 < n; i++) {
    if (!dots[i].has || !dots[i + 1].has) continue;
    const dx = dots[i + 1].x - dots[i].x, dy = dots[i + 1].y - dots[i].y;
    segs.push({ i: i, x: dots[i].x, y: Math.round((dots[i].y - 2) * 10) / 10, w: Math.round(Math.sqrt(dx * dx + dy * dy) * 10) / 10, deg: Math.round(Math.atan2(dy, dx) * 1800 / Math.PI) / 10 });
  }
  const on = dots.filter(d => d.has), pc = v => Math.round(v * 1000) / 10 + '%';
  const area = 'polygon(' + on.map(d => pc(d.x / box.w) + ' ' + pc(d.y / box.h)).concat([pc(on[on.length - 1].x / box.w) + ' 100%', pc(on[0].x / box.w) + ' 100%']).join(',') + ')';
  return { w: box.w, h: box.h, segs: segs, area: area };
}
const mm = m => String(m || '').slice(5, 7);
function minis(t) {
  if (!t || !Array.isArray(t.months) || t.months.length < 2) return null;
  const out = KEYS.map(d => {
    const raw = d.pick(t), vals = (Array.isArray(raw) ? raw : []).map(v => (num(v) ? v / d.div : null));
    const last = vals[vals.length - 1];
    return { k: d.k, label: d.label, v: num(last) ? fix3(last) : '—', p: plot(vals, MINI), a0: mm(t.months[0]), a1: mm(t.months[t.months.length - 1]) };
  });
  return out.some(x => x.p) ? out : null;
}
function big(t, k) {
  const d = KEYS.filter(x => x.k === k)[0];
  if (!d || !t || !Array.isArray(t.months)) return null;
  const raw = d.pick(t), vals = t.months.map((m, i) => (Array.isArray(raw) && num(raw[i]) ? raw[i] / d.div : null));
  return { title: d.title, p: plot(vals, BIG), cells: t.months.map((m, i) => ({ k: mm(m) + ' 月（' + d.unit + '）', v: num(vals[i]) ? fix3(vals[i]) : '—' })) };
}
module.exports = { minis, big, plot, KEYS, MINI, BIG };
