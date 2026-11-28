// d2711 · 问088 L220：改前改后配对比较（逐题差值、标准误、相关系数），不比总分。
// 反证：删掉 lab/aieval/tools/paired.js 重跑必须全红（用 rev.sh 的退回法）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), cp = require('child_process'), fs = require('fs'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const P = require('./aieval/tools/paired');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const row = (id, pass, extra) => Object.assign({ id, pass }, extra);
// 改前：a 过、b 不过、c 过、d 过(2/2)；改后：a 过、b 过、c 不过、d 一次过一次不过
const before = [row('a', true), row('b', false), row('c', true), row('d', true), row('d', true), row('only-before', true)];
const after = [row('a', true), row('b', true), row('c', false), row('d', true), row('d', false), row('only-after', true)];
const r = P.compare(before, after);
ok(r.n === 3 + 1 && r.onlyBefore === 1 && r.onlyAfter === 1, '1 只比两边都有的题（4 题），各有 1 题只在一边：n=' + r.n);
ok(near(r.meanDiff, (0 + 1 - 1 - 0.5) / 4), '2 平均差＝逐题差的平均：' + r.meanDiff);
ok(r.better.join() === 'b' && r.worse.join() === 'c,d', '3 变好 b；变差 c、d');
const d = [0, 1, -1, -0.5], m = -0.125, sd = Math.sqrt(d.reduce((s, x) => s + (x - m) * (x - m), 0) / 3);
ok(near(r.se, sd / 2), '4 标准误＝差值标准差 ÷ √n');
ok(r.corr !== null && r.corr < 1, '5 报相关系数：' + r.corr);
const same = P.compare(before.slice(0, 4), before.slice(0, 4));
ok(same.meanDiff === 0 && same.se === 0 && same.worse.length === 0, '6 自己比自己：差值 0');
const pipe = P.compare([row('a', true, { pipe: true }), row('b', true)], [row('a', false), row('b', true)]);
ok(pipe.n === 1, '7 管道错的行不进配对（a 的改前是管道错）');
ok(/平均差.*标准误.*相关系数/.test(P.line(r)), '8 汇总行含平均差、标准误、相关系数');
// 命令行
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2711-'));
const wr = (f, rows) => fs.writeFileSync(path.join(tmp, f), rows.map(x => JSON.stringify(x)).join('\n') + '\n');
wr('a.jsonl', before); wr('b.jsonl', after);
const res = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/paired.js'), path.join(tmp, 'a.jsonl'), path.join(tmp, 'b.jsonl')], { encoding: 'utf8' });
ok(res.status === 0 && /变差：c/.test(res.stdout) && /配对 4 题/.test(res.stdout), '9 命令行列出变差的题并给汇总行');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
