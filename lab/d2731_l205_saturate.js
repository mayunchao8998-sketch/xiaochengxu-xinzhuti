// d2731 · 问088 L205：卷连续满分标饱和，不再作为进步证据。
// 反证：删掉 aieval/tools/saturate.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const S = require('./aieval/tools/saturate'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const run = (set, n, pass) => Array.from({ length: n }, (_, i) => ({ id: set + i, set: set, pass: i < pass, pipe: false }));
let a = S.assess([run('dev', 12, 12), run('dev', 12, 12), run('dev', 12, 12)]);
ok(a[0].saturated && /^饱和卷：dev 12\/12，连续 3 次满分，再过不算进步证据，要补难题$/.test(S.line(a)), '1 连续 3 次满分且 12 题：饱和，行原文');
a = S.assess([run('dev', 12, 12), run('dev', 12, 11), run('dev', 12, 12)]);
ok(!a[0].saturated, '2 中间有一次不满分，不算饱和');
a = S.assess([run('dev', 12, 12), run('dev', 12, 12)]);
ok(!a[0].saturated, '3 只有 2 次不够，不判');
a = S.assess([run('h', 9, 9), run('h', 9, 9), run('h', 9, 9)]);
ok(!a[0].saturated, '4 不足 10 题的卷不判，小卷满分不说明什么');
const withPipe = run('dev', 12, 12).concat([{ id: 'p', set: 'dev', pass: false, pipe: true }]);
a = S.assess([withPipe, withPipe, withPipe]);
ok(a[0].saturated, '5 管道题不进分母，不阻止判饱和');
a = S.assess([run('dev', 12, 12).concat(run('held', 12, 10)), run('dev', 12, 12).concat(run('held', 12, 10)), run('dev', 12, 12).concat(run('held', 12, 10))]);
ok(a.length === 2 && a.filter(x => x.saturated).map(x => x.set).join() === 'dev', '6 按卷分别判，留出卷未满不连坐');
ok(/^无饱和卷（/.test(S.line(S.assess([run('dev', 12, 11)]))), '7 无饱和时的行');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sat-')), dirs = [];
for (let i = 0; i < 3; i++) { const x = path.join(d, 'r' + i); fs.mkdirSync(x); fs.writeFileSync(path.join(x, 'results.jsonl'), run('dev', 12, 12).map(r => JSON.stringify(r)).join('\n') + '\n'); dirs.push(x); }
const r = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/saturate.js')].concat(dirs), { encoding: 'utf8' });
ok(r.status === 1 && /饱和卷/.test(r.stdout), '8 命令行读目录，有饱和卷退出码 1');
fs.rmSync(d, { recursive: true, force: true });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
