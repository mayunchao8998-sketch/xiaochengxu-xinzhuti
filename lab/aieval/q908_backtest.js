// 问908 回测：「只用挂牌价」vs「挂牌价＋期货信号」的 5 期方向命中率。只读本地 CSV，不联网、不碰云端。
// 用法：node lab/aieval/q908_backtest.js [prices-hist.csv] [shfe-main.csv]
// 判法（事先定死，不看结果调参）：
//   A 只用挂牌价：与线上 priceband.js 同一套（近 10 个变动均值 drift×5＝E，σ 下限 10，E≥+20 且 z≥0.5 涨、≤−20 且 z≥0.5 跌，否则横盘）
//   B 挂牌价＋期货：E' = E + 期货主力结算价近 5 个交易日变动（元/吨，起点前一交易日收盘，不看起点当天），其余阈值同 A
//   C 只用期货：F5 ≥ +20 涨、≤ −20 跌，否则横盘（对照）
//   实际方向：起点后第 5 个发布日的挂牌价 − 起点价，≥+20 涨、≤−20 跌，其余横盘（与线上 dhit 同口径）
'use strict';
const fs = require('fs'), path = require('path');
const PB = require('../../cloudfunctions/ai/priceband.js');
const HOL = require('../../cloudfunctions/ai/holiday.js');
const dir0 = '/Volumes/尿袋/草稿/问908/';
const pf = process.argv[2] || dir0 + 'prices-hist.csv', sf = process.argv[3] || dir0 + 'shfe-main.csv';
const csv = f => fs.readFileSync(f, 'utf8').trim().split('\n').map(l => l.split(','));
const [ph, ...pr] = csv(pf), [sh, ...sr] = csv(sf);
const SPECS = { rb12: ['螺纹钢', 12, '螺纹钢Φ12'], rb16: ['螺纹钢', 16, '螺纹钢Φ16'], rb25: ['螺纹钢', 25, '螺纹钢Φ25'], pl10: ['盘螺', 10, '盘螺Φ10'] };
const DIR_T = 20, DIR_Z = 0.5, H = 5;
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const stdev = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1)); };
const dirOf = (E, z) => E >= DIR_T && z >= DIR_Z ? 'up' : (E <= -DIR_T && z >= DIR_Z ? 'dn' : 'flat');
const act = ch => ch >= DIR_T ? 'up' : (ch <= -DIR_T ? 'dn' : 'flat');
// 期货序列：rb 主力结算价，按日期取「严格早于 d 的最近 6 个交易日」
const fut = {}; sr.forEach(r => { if (r[1] === 'rb') fut[r[0]] = Number(r[3]); });
const fdates = Object.keys(fut).sort();
const f5 = d => { const prev = fdates.filter(x => x < d); if (prev.length < 6) return null; return fut[prev[prev.length - 1]] - fut[prev[prev.length - 6]]; };
const out = {}; const tot = { A: [0, 0], B: [0, 0], C: [0, 0], flat: [0, 0] };
const rows = [];
Object.keys(SPECS).forEach(k => {
  const idx = ph.indexOf(k), [cat, dia, name] = SPECS[k];
  const recs = pr.filter(r => r[idx]).map(r => ({ category: cat, diameter: dia, date: r[0], mill: Number(r[idx]) }));
  const s = PB.publishedSeries(recs, name, null);
  const v = s.map(x => x.mill);
  const band = PB.priceBand(recs, name, null, H);           // 线上实现，用来核对我的复刻
  const res = { A: [0, 0], B: [0, 0], C: [0, 0], flat: [0, 0] };
  const detail = [];
  // 与线上同一批起点：最近 20 个；另外跑「全部可用起点」看样本更大的结果
  const run = (from, to, tag) => {
    const r = { A: [0, 0], B: [0, 0], C: [0, 0], flat: [0, 0] };
    for (let i = from; i <= to; i++) {
      const vv = v.slice(0, i + 1), diffs = vv.slice(1).map((x, j) => x - vv[j]), rec = diffs.slice(-10);
      const drift = mean(rec), sig = Math.max(stdev(rec), 10), E = drift * H, sq = sig * Math.sqrt(H);
      const a = act(v[i + H] - v[i]), F = f5(s[i].date);
      const dA = dirOf(E, Math.abs(E) / sq);
      const dB = F == null ? dA : dirOf(E + F, Math.abs(E + F) / sq);
      const dC = F == null ? 'flat' : (F >= DIR_T ? 'up' : (F <= -DIR_T ? 'dn' : 'flat'));
      [['A', dA], ['B', dB], ['C', dC], ['flat', 'flat']].forEach(([n, d]) => { r[n][1]++; if (d === a) r[n][0]++; });
      if (tag === 'all') detail.push({ date: s[i].date, a, dA, dB, F });
    }
    return r;
  };
  const last = v.length - 1 - H;
  const r20 = run(Math.max(2, v.length - 1 - H - 19), last, '20');
  const rAll = run(2, last, 'all');
  rows.push({ k, n: v.length, from: s[0].date, to: s[s.length - 1].date, 线上dhit: band.dhit + '/' + band.hitN, 我的A近20: r20.A[0] + '/' + r20.A[1], r20, rAll });
  ['A', 'B', 'C', 'flat'].forEach(n => { tot[n][0] += rAll[n][0]; tot[n][1] += rAll[n][1]; });
});
console.log('【逐规格】（命中/起点数）');
rows.forEach(x => console.log(x.k, '序列', x.n, '期', x.from, '~', x.to, '| 线上近20 dhit', x.线上dhit, '复刻 A 近20', x.我的A近20, '| 近20:', JSON.stringify(x.r20), '| 全部起点:', JSON.stringify(x.rAll)));
console.log('【合计·全部可用起点】', Object.keys(tot).map(n => n + ' ' + tot[n][0] + '/' + tot[n][1] + '=' + (tot[n][1] ? (tot[n][0] / tot[n][1] * 100).toFixed(1) : '-') + '%').join('；'));
