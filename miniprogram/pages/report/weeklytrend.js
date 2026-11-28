// 2026-10-09 周报 F「8 周走势」：只画服务端给的已封存周快照点（trend.points），页面不补算、不实时重估。
//   有值的周画点；相邻两周都有值才连线，缺周（没封存）或口径版本不同的周断开。
//   线段用旋转的 view 画（rpx 坐标，横纵同单位，角度不失真）。纯函数，便于演练直接测。
const W = 600, H = 180, PAD = 14;          // 图区 rpx：宽、高、上下留白
const MINUS = '−';
const KEYS = [
  { k: 'gross', label: '毛利', unit: '万', pick: p => (p.profit ? p.profit.grossFen : null) },
  { k: 'tons', label: '出库吨', unit: '吨', pick: p => (p.profit ? p.profit.quantityMilli : null) },
  { k: 'value', label: '在库货值', unit: '万', pick: p => (p.inv ? p.inv.bookValueFen : null) }
];
const num = v => typeof v === 'number' && isFinite(v);
const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fixed = (v, d) => (v < 0 ? MINUS : '') + Math.abs(v).toFixed(d).replace(/^(\d+)/, m => grp(m));
function fmt(k, v) {
  if (!num(v)) return '—';
  return k === 'tons' ? fixed(v / 1000, 3) : fixed(v / 1000000, 3);
}
const md = s => (s ? Number(s.slice(5, 7)) + '-' + Number(s.slice(8, 10)) : '');

function layout(trend, key, cur, pickI) {
  const pts = trend && Array.isArray(trend.points) ? trend.points : null;
  if (!pts || !pts.length) return null;
  const def = KEYS.filter(x => x.k === key)[0] || KEYS[0];
  const vals = pts.map(p => { const v = p && p.sealed ? def.pick(p) : null; return num(v) ? v : null; });
  const have = vals.filter(v => v !== null);
  const n = pts.length, step = n > 1 ? W / (n - 1) : 0;
  let lo = have.length ? Math.min.apply(null, have) : 0, hi = have.length ? Math.max.apply(null, have) : 0;
  if (lo === hi) { lo -= 1; hi += 1; }
  const yOf = v => Math.round((PAD + (H - 2 * PAD) * (hi - v) / (hi - lo)) * 10) / 10;
  // 问094-6-14：所选期落在哪个周点——取与所选期有重叠的最后一周；对不上（旧快照无周区间）退回最后一点
  let sel = n - 1;
  if (Array.isArray(cur) && cur.length === 2 && cur[0] && cur[1]) {
    let hit = -1;
    pts.forEach((p, i) => { const w = p && p.week; if (Array.isArray(w) && w[0] && w[1] && w[0] <= cur[1] && w[1] >= cur[0]) hit = i; });
    if (hit >= 0) sel = hit;
  }
  const eff = typeof pickI === 'number' ? pickI : sel;   // 预览：没点时默认读数落在所选周
  const dots = pts.map((p, i) => {
    const v = vals[i], x = Math.round(i * step * 10) / 10;
    return { i: i, x: x, y: v === null ? 0 : yOf(v), has: v !== null, gap: !(p && p.sealed), lbl: md(p && p.week ? p.week[0] : ''), last: i === n - 1, sel: i === sel, pk: i === eff, v: v };
  });
  // 问811：点开一个点——提示条「M-D 起一周 36.100 万元」，轴标签隔一个写一个（选中的一周必写、其左右邻让位），点开的点放大成实心
  let tip = null;
  if (dots[eff] && dots[eff].has) {
    const d = dots[eff];
    tip = { x: Math.min(Math.max(d.x, 150), W - 150), sx: d.x, y: d.y, txt: d.lbl + ' 起一周 ' + fmt(def.k, d.v) + ' ' + (def.unit === '吨' ? '吨' : '万元') };
  }
  dots.forEach((d, i) => { const base = (n - 1 - i) % 2 === 0; d.show = !!d.lbl && (base || i === eff) && !(Math.abs(i - eff) === 1 && base); });
  const segs = [];
  for (let i = 0; i + 1 < n; i++) {
    if (!dots[i].has || !dots[i + 1].has) continue;
    const dx = dots[i + 1].x - dots[i].x, dy = dots[i + 1].y - dots[i].y;
    segs.push({ i: i, x: dots[i].x, y: dots[i].y, w: Math.round(Math.sqrt(dx * dx + dy * dy) * 10) / 10, deg: Math.round(Math.atan2(dy, dx) * 1800 / Math.PI) / 10 });
  }
  const lastV = vals[n - 1];
  const missing = pts.filter(p => !(p && p.sealed)).length;
  const verOff = pts.filter((p, i) => p && p.sealed && vals[i] === null).length;
  const cells = [
    { k: '最近一周' + (def.unit ? '（' + def.unit + '）' : ''), v: fmt(def.k, lastV), u: '' },
    { k: '8 周最高' + (def.unit ? '（' + def.unit + '）' : ''), v: have.length ? fmt(def.k, Math.max.apply(null, have)) : '—', u: '' },
    { k: '8 周最低' + (def.unit ? '（' + def.unit + '）' : ''), v: have.length ? fmt(def.k, Math.min.apply(null, have)) : '—', u: '' },
    { k: '缺周（周）', v: String(missing), u: '' }
  ];
  if (verOff) cells.push({ k: '口径不同', v: String(verOff), u: '' });
  return {
    key: def.k, tabs: KEYS.map(x => ({ k: x.k, label: x.label, on: x.k === def.k })),
    w: W, h: H, dots: dots, segs: segs, cells: cells, n: have.length, tip: tip, pick: typeof pickI === 'number' ? pickI : -1
  };
}

module.exports = { layout, KEYS, W, H };
