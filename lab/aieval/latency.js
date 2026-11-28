// -*- coding: utf-8 -*-
// 问197-2 量清耗时分布：每题的模型往返次数（轮数）与每轮耗时，汇总成分位数。
// 慢的来源只有两类：往返次数多（197-3 治：两轮压一轮、并行取数）、单轮慢（模型侧，程序不动）。
// summarize(rows)：rows[i].ms = 本题每次模型往返毫秒数。返回 { n, rounds:{1,2,3+}, roundsAvg, totalMs:{p50,p90,p99,max}, perCallMs:{p50,p90,p99,max}, slowTop, line }
function pct(a, q) { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.ceil(q * b.length) - 1)]; }
function summarize(rows) {
  const rs = (rows || []).filter(r => r && Array.isArray(r.ms));
  const rounds = { '0': 0, '1': 0, '2': 0, '3+': 0 };
  const totals = rs.map(r => r.ms.reduce((a, b) => a + b, 0));
  const per = rs.flatMap(r => r.ms);
  rs.forEach(r => { const k = r.ms.length; rounds[k >= 3 ? '3+' : String(k)]++; });
  const slowTop = rs.map((r, i) => ({ id: r.id, rounds: r.ms.length, ms: totals[i] })).sort((a, b) => b.ms - a.ms || b.rounds - a.rounds).slice(0, 5).map(x => x.id + '#' + x.rounds + '轮' + x.ms + 'ms');
  const m = a => ({ p50: pct(a, 0.5), p90: pct(a, 0.9), p99: pct(a, 0.99), max: a.length ? Math.max.apply(null, a) : 0 });
  const roundsAvg = rs.length ? Math.round(per.length / rs.length * 100) / 100 : 0;
  const tm = m(totals), pm = m(per);
  const line = '题数 ' + rs.length + '；往返 0 轮 ' + rounds['0'] + '、1 轮 ' + rounds['1'] + '、2 轮 ' + rounds['2'] + '、3 轮以上 ' + rounds['3+'] + '；均 ' + roundsAvg + ' 轮；整题毫秒 p50 ' + tm.p50 + ' p90 ' + tm.p90 + ' p99 ' + tm.p99 + ' 最长 ' + tm.max + '；单轮毫秒 p50 ' + pm.p50 + ' p90 ' + pm.p90 + ' p99 ' + pm.p99;
  // 问717：对冲补发被取消的请求也记在 ms 里，会把轮数、整题毫秒虚抬；另给扣掉取消补发的真实读数，原有的数不变
  const canc = r => (Array.isArray(r.modelErr) ? r.modelErr.filter(e => e && e.msg === '取消').length : 0);
  const cancelled = rs.reduce((a, r) => a + canc(r), 0), realN = rs.map(r => Math.max(0, r.ms.length - canc(r)));
  const realRoundsAvg = rs.length ? Math.round(realN.reduce((a, b) => a + b, 0) / rs.length * 100) / 100 : 0, real3plus = realN.filter(n => n >= 3).length;
  const line2 = '扣掉取消补发：真实均 ' + realRoundsAvg + ' 轮；真实 3 轮以上 ' + real3plus + '；取消补发 ' + cancelled;
  return { n: rs.length, rounds, roundsAvg, totalMs: tm, perCallMs: pm, slowTop, line, cancelled, realRoundsAvg, real3plus, line2 };
}
module.exports = { summarize, pct };
