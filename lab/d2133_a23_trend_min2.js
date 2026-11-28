// d2133 · A23：周报「8 周走势」有值的周少于 2 个时整块（含小标题）不渲染
const run = require('./_a7lib');
const T = require('../miniprogram/pages/report/weeklytrend.js');
const pt = (w, g) => ({ week: [w, w], sealed: true, profit: { grossFen: g, quantityMilli: g }, inv: { bookValueFen: g } });
run('d2133 走势最少 2 周', (rd, ok) => {
  const x = rd('pages/report/index.wxml');
  ok(/<block wx:if="\{\{v\.trend && v\.trend\.n >= 2\}\}">\s*<view class="bh"><text class="ic i3"><\/text><text>8 周走势<\/text><\/view>/.test(x), 'A23 块和小标题同受 n>=2 控制');
  ok(/<view class="card trd">/.test(x) && x.indexOf('8 周走势</text>') > x.indexOf('v.trend.n >= 2'), 'A23 小标题在判断块里面');
  const l0 = T.layout({ points: [] }, 'gross'), l1 = T.layout({ points: [pt('2026-10-05', 100)] }, 'gross');
  const l2 = T.layout({ points: [pt('2026-09-28', 100), pt('2026-10-05', 200)] }, 'gross');
  ok(l0 === null, 'A23 没点：layout 空，不渲染');
  ok(l1 && l1.n === 1, 'A23 1 个有值周：n=1（页面隐藏）');
  ok(l2 && l2.n === 2, 'A23 2 个有值周：n=2（页面照旧渲染）');
  const lm = T.layout({ points: [pt('2026-09-28', 100), { week: ['2026-10-05', '2026-10-05'], sealed: false }] }, 'gross');
  ok(lm && lm.n === 1, 'A23 一周封存一周缺：n=1');
}, [{ name: 'A23 去掉 n>=2', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('v.trend && v.trend.n >= 2', 'v.trend') : t }]);
