// 生成文件，禁止手改：正本 cloudfunctions/ai/priceband.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 47aa62f2927489f5a10c988c7e32fee2e5783e6825eaca1719d9fd6cd2a4ecfb
// 2026-10-16 G05：挂牌价统计（B1 价格区间）从 core.js 原样搬出，api（周报封存）与 ai 共用同一份、逐字镜像；算法一字未改。
'use strict';
const { normSpec, r2 } = require('./price.js');
function r10(n) { return Math.round(Number(n || 0) / 10) * 10; }
// ---------- B1 价格区间 ----------
// 只用「真正发布过价」的日子（生效日 = 当天、非周末），不补齐、不插值。
function publishedSeries(prices, spec, until) {
  const dia = Number((String(spec).match(/(\d+)/) || [])[1] || 0);
  const cat = /盘螺/.test(spec) ? '盘螺' : (/高线|线材/.test(spec) ? '高线' : '螺纹钢');
  const byDate = {};
  (prices || []).forEach(p => {
    if (Number(p.diameter) !== dia || String(p.category || '') !== cat) return;
    const d = String(p.date || '');
    if (!d || (until && d > until)) return;
    // 2026-09-25（d266b 漂日期查出）：只认工作日历上的工作日——补班的周末当天正常挂牌要算进来，法定节假日的镜像价不算（原来按周六日判，补班日的价被丢）
    if (require('./holiday.js').isWorkday(d) === false) return;
    const ct = p.createTime ? new Date(p.createTime).getTime() || 0 : 0;
    if (!byDate[d] || ct >= byDate[d].ct) byDate[d] = { d, v: Number(p.mill || 0), ct };
  });
  return Object.keys(byDate).sort().map(d => ({ date: d, mill: byDate[d].v })).filter(x => x.mill > 0);
}
function mean(a) { return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0; }
function stdev(a) { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1)); }
// horizon：往后看几个「发布日」；区间取约 80%（±1.28σ√h），σ 取相邻两期变动的标准差
// 2026-10-19 问090：算法一字不改（回测选 A），只把区间算式抽成 calcBand 供「近 20 期命中」复用同一套；新增 grp / max20 / min20 / hit20 / hitN，不足 3 期也带 grp
function calcBand(v, h) {
  const diffs = v.slice(1).map((x, i) => x - v[i]);
  const last = v[v.length - 1];
  const recent = diffs.slice(-10);
  const drift = mean(recent);
  const sigma = Math.max(stdev(recent), 10);   // 挂牌价常连着几天不动，σ 给个下限，免得区间缩成一个点
  const mid = last + drift * h;
  const half = 1.28 * sigma * Math.sqrt(h);
  return { last, drift, sigma, low: r10(mid - half), high: r10(mid + half) };
}
// 分组（问090）：高线、盘螺一组；螺纹钢 12～14、16～32 各一组；价格序列只认品类＋直径，×9000 与 ×12000 同一条
function grpOf(spec) {
  const dia = Number((String(spec).match(/(\d+)/) || [])[1] || 0);
  const cat = /盘螺/.test(spec) ? '盘螺' : (/高线|线材/.test(spec) ? '高线' : '螺纹钢');
  if (cat !== '螺纹钢') return 'gx';
  return dia <= 14 ? 'l12' : 'l16';
}
// 2026-10-26 问144：方向判定。E＝drift×h；z＝|E|／(σ√h)；E≥+20 且 z≥0.5 偏涨，E≤−20 且 z≥0.5 偏跌，其余横盘（20 元＝两个挂牌台阶，防单格抖动）
const DIR_T = 20, DIR_Z = 0.5;
function dirOf(E, z) { return E >= DIR_T && z >= DIR_Z ? 'up' : (E <= -DIR_T && z >= DIR_Z ? 'dn' : 'flat'); }
function priceBand(prices, spec, asOf, horizon) {
  const h = Math.max(1, Math.min(10, Number(horizon) || 5));
  const s = publishedSeries(prices, spec, asOf);
  const grp = grpOf(spec);
  if (s.length < 3) return { spec, asOf, n: s.length, enough: false, grp };
  const v = s.map(x => x.mill);
  const last = v[v.length - 1];
  const ma = k => mean(v.slice(-k));
  const c = calcBand(v, h);
  const trend = c.drift > 5 ? '偏涨' : (c.drift < -5 ? '偏跌' : '震荡');
  const w20 = v.slice(-20);
  // 近 20 期命中：最近 20 个起点（每个起点要有往后 h 期的实际值），各用当时的历史算区间，看 h 期后的挂牌价落没落进去
  let hit = 0, hitN = 0, dhit = 0;
  const hits = [];
  for (let i = Math.max(2, v.length - 1 - h - 19); i <= v.length - 1 - h; i++) {
    const cb = calcBand(v.slice(0, i + 1), h), act = v[i + h];
    hitN++; const okR = act >= cb.low && act <= cb.high; if (okR) hit++; hits.push(okR);
    // 方向命中：当时用同一规则判的方向，对 h 期后实际变动的方向（≥+20 涨、≤−20 跌、其余横盘）
    const Ei = cb.drift * h, zi = Math.abs(Ei) / (cb.sigma * Math.sqrt(h)), ch = act - v[i];
    if (dirOf(Ei, zi) === (ch >= DIR_T ? 'up' : (ch <= -DIR_T ? 'dn' : 'flat'))) dhit++;
  }
  const E = c.drift * h, z = Math.abs(E) / (c.sigma * Math.sqrt(h));
  // 近 5 期同向：最近 5 个相邻变动里与 E 同号者／非零变动数
  const d5 = v.slice(-6).map((x, i, a) => i ? x - a[i - 1] : 0).slice(1), sg = Math.sign(E);
  const nz5 = d5.filter(x => x !== 0).length, same5 = d5.filter(x => x !== 0 && Math.sign(x) === sg).length;
  return {
    spec: normSpec(spec), asOf, enough: true, n: s.length, horizon: h, grp,
    from: s[0].date, lastDate: s[s.length - 1].date, last,
    ma5: r2(ma(5)), ma20: r2(ma(20)),
    chg5: v.length > 5 ? last - v[v.length - 6] : last - v[0],
    chg20: v.length > 20 ? last - v[v.length - 21] : last - v[0],
    max20: Math.max.apply(null, w20), min20: Math.min.apply(null, w20), hit20: hit, hitN,
    drift: r2(c.drift), sigma: r2(c.sigma),
    low: c.low, high: c.high, trend,
    E: r2(E), z: r2(z), dir: dirOf(E, z), dhit, hits, same5, nz5
  };
}
module.exports = { publishedSeries, priceBand, mean, stdev, grpOf };
