// d2715 · 问088 L252：功效分析（要分辨多大的提高至少要多少题），并与现有留出卷题量对照。
// 反证：删掉 lab/aieval/tools/power.js 重跑必须全红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), cp = require('child_process');
const W = require('./aieval/tools/power');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
ok(Math.abs(W.zOf(0.975) - 1.959964) < 1e-4 && Math.abs(W.zOf(0.8) - 0.841621) < 1e-4 && Math.abs(W.zOf(0.5)) < 1e-9, '1 正态分位：z(0.975)=1.960、z(0.8)=0.842');
// 手算：p1=.5 p2=.6，(1.96+.8416)²×(.25+.24)/.01 = 7.849×49 = 384.6 → 385
ok(W.needN(0.5, 0.1) === 385, '2 50%→60% 每份卷要 385 题：' + W.needN(0.5, 0.1));
ok(W.needN(0.85, 0.03) > 1000, '3 85%→88% 要上千题（现有卷远远不够）：' + W.needN(0.85, 0.03));
ok(W.needN(0.85, 0.03) > W.needN(0.85, 0.1) && W.needN(0.85, 0.1) > W.needN(0.85, 0.2), '4 要分辨的提高越小，需要的题越多');
ok(W.needN(0.5, 0.1, 0.05, 0.9) > W.needN(0.5, 0.1, 0.05, 0.8), '5 要求把握度更高，需要的题更多');
let thrown = false; try { W.needN(0.8, 0); } catch (e) { thrown = true; } ok(thrown, '6 提高幅度为 0 直接报错，不给出无穷大的数');
ok(W.needN(0.99, 0.05) > 0 && isFinite(W.needN(0.99, 0.05)), '7 接近满分时不出错（p2 夹到 100%）');
const have = W.heldoutSize();
ok(have > 0 && have < W.needN(0.85, 0.03), '8 现有留出卷 ' + have + ' 题，小于 3 个百分点所需');
const res = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/power.js'), '--p', '0.9', '--delta', '0.03'], { encoding: 'utf8' });
ok(res.status === 0 && /每份卷至少 \d+ 题/.test(res.stdout) && /现有留出卷 \d+ 题：不够/.test(res.stdout), '9 命令行给出所需题数并与现有卷对照');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
