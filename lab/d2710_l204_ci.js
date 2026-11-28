// d2710 · 问088 L204：评测通过率一律带 95% 区间（均值 ± 1.96×标准误），run.js 汇总行与 summary.json 都有。
// 反证：把 run.js 退回加区间之前的版本重跑，第 7、8、9 项必须变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ST = require('./aieval/tools/stats');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const r = ST.interval(13, 20);
ok(near(r.p, 0.65) && near(r.se, Math.sqrt(0.65 * 0.35 / 20)), '1 13/20 的均值与标准误按二项公式');
ok(near(r.lo, 0.65 - 1.96 * r.se) && near(r.hi, 0.65 + 1.96 * r.se), '2 区间＝均值 ± 1.96×标准误');
ok(ST.fmt(13, 20) === '13/20（区间 44%～86%）', '3 台账写法「13/20（区间 xx～xx）」：' + ST.fmt(13, 20));
ok(ST.fmt(20, 20) === '20/20（区间 100%～100%）' && ST.interval(0, 0) === null && ST.fmt(0, 0) === '0/0', '4 满分与空集不出错（满分区间退化到 100%，不虚报宽度）');
ok(ST.interval(5, 5).hi === 1 && ST.interval(0, 5).lo === 0, '5 区间夹在 0～100% 内');
const w = ST.interval(13, 20), n = ST.interval(65, 100);
ok(w.hi - w.lo > n.hi - n.lo, '6 题越少区间越宽（20 题比 100 题宽）');
// run.js：真跑一次假模型，一题
const env = Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' });
const res = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(__dirname, 'aieval/run.js'), '--id', 'stock-all'], { env, encoding: 'utf8', cwd: path.join(__dirname, '..') });
const out = (res.stdout || '') + (res.stderr || '');
ok(/通过率区间（95%）：pass@1 1\/1（区间 100%～100%）/.test(out), '7 run.js 汇总输出带「通过率区间（95%）」行');
const dir = (out.match(/结果：(.+)/) || [])[1];
let sum = {}; try { sum = JSON.parse(fs.readFileSync(path.join(dir, 'summary.json'), 'utf8')); } catch (e) { }
ok(sum.ci && /区间/.test(sum.ci.passPowK) && /区间/.test(sum.ci.passAtK), '8 summary.json 的 ci 字段带区间');
const rep = dir ? fs.readFileSync(path.join(dir, 'report.html'), 'utf8') : '';
ok(/区间 1\/1/.test(rep), '9 report.html 头部带区间');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
