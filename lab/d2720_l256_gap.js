// d2720 · 问088 L256：训练卷与留出卷通过率差距超线出预警。
// 反证：删掉 aieval/tools/gap.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const G = require('./aieval/tools/gap'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const mk = (prefix, pass, n, extra) => Array.from({ length: n }, (_, i) => ({ id: prefix + i, n: 0, pass: i < pass, pipe: false })).concat(extra || []);
let a = G.assess(mk('t', 19, 20), mk('h', 14, 20));
ok(a.alarm && /^过拟合预警：训练卷 19\/20（95%），留出卷 14\/20（70%），差距 25 分，线 15 分$/.test(G.line(a)), '1 95% 对 70%：预警，行原文');
a = G.assess(mk('t', 19, 20), mk('h', 16, 20));
ok(a.alarm, '2 差距正好 15 分算超线（线上也报）');
a = G.assess(mk('t', 19, 20), mk('h', 17, 20));
ok(!a.alarm && /^训练卷与留出卷差距在线内：/.test(G.line(a)), '3 差距 10 分在线内');
a = G.assess(mk('t', 20, 20), mk('h', 5, 9));
ok(!a.alarm && !a.enough && /样本不足/.test(G.line(a)), '4 留出卷只有 9 题不判，不拿小样本吓人');
const pipeRows = mk('h', 14, 20).map(r => r.id === 'h19' ? Object.assign({}, r, { pipe: true }) : r);
a = G.assess(mk('t', 19, 20), pipeRows);
ok(a.h.n === 19 && a.h.skipped === 1, '5 含管道问题的题不进分母（限流不冒充过拟合）');
const two = [{ id: 'x', pass: true, pipe: false }, { id: 'x', pass: false, pipe: false }];
ok(G.rate(two).k === 0 && G.rate(two).n === 1, '6 同一题多次，必须全过才算过（pass^k）');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-')), d1 = path.join(d, 't'), d2 = path.join(d, 'h'); fs.mkdirSync(d1); fs.mkdirSync(d2);
fs.writeFileSync(path.join(d1, 'results.jsonl'), mk('t', 19, 20).map(r => JSON.stringify(r)).join('\n') + '\n');
fs.writeFileSync(path.join(d2, 'results.jsonl'), mk('h', 14, 20).map(r => JSON.stringify(r)).join('\n') + '\n');
const run = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/gap.js'), d1, d2], { encoding: 'utf8' });
ok(run.status === 1 && /过拟合预警/.test(run.stdout), '7 命令行读结果目录，预警时退出码 1');
const run2 = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/gap.js'), d1, d1], { encoding: 'utf8' });
ok(run2.status === 0 && /在线内/.test(run2.stdout), '8 同一份比自己，退出码 0');
fs.rmSync(d, { recursive: true, force: true });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
