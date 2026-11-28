// d2713 · 问088 L197：两次评测差 3 分以内当噪声，不据此改守则；区间跨过 0 也一样。
// 反证：退回加判断之前的 paired.js 重跑必须变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), cp = require('child_process'), fs = require('fs'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const P = require('./aieval/tools/paired');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const mk = (nPass0, nPass1, n) => { const ids = Array.from({ length: n }, (_, i) => 'q' + i + '-x' + (i % 7)); return [ids.map((id, i) => ({ id: 'c' + i, pass: i < nPass0 })), ids.map((id, i) => ({ id: 'c' + i, pass: i < nPass1 }))]; };
// 100 题里 100 → 102（差 2 分）：噪声
let [a, b] = mk(60, 62, 100); let r = P.compare(a, b); let v = P.verdict(r, P.cluster(r, id => id));
ok(v.noise && /3 分以内/.test(v.text), '1 100 题差 2 分：当噪声（' + v.text + '）');
// 100 题 50 → 70：差 20 分且区间不跨 0
[a, b] = mk(50, 70, 100); r = P.compare(a, b); v = P.verdict(r, P.cluster(r, id => id));
ok(!v.noise && /可以作为证据/.test(v.text), '2 100 题差 20 分：区间不跨 0，可作证据（' + v.text + '）');
// 20 题里 13 → 14：差 5 分，但区间宽、跨 0：噪声
[a, b] = mk(13, 14, 20); r = P.compare(a, b); v = P.verdict(r, P.cluster(r, id => id));
ok(v.noise && /跨过 0/.test(v.text), '3 20 题多对一题（差 5 分）：区间跨 0，当噪声（' + v.text + '）');
// 正好 3 分算噪声（边界）
[a, b] = mk(60, 63, 100); r = P.compare(a, b); v = P.verdict(r, P.cluster(r, id => id));
ok(v.noise, '4 正好差 3 分：算噪声（边界含等号）');
// 差 4 分但聚类后更宽：取更宽者
[a, b] = mk(50, 54, 100); r = P.compare(a, b);
const wide = { lo: -0.2, hi: 0.3 };
ok(P.verdict(r, wide).noise && /跨过 0/.test(P.verdict(r, wide).text), '5 聚类区间更宽并跨 0：取更宽者，当噪声');
ok(P.NOISE === 0.03, '6 噪声线固定 3 分');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2713-'));
const wr = (f, rows) => fs.writeFileSync(path.join(tmp, f), rows.map(x => JSON.stringify(x)).join('\n') + '\n');
[a, b] = mk(60, 62, 100); wr('a.jsonl', a); wr('b.jsonl', b);
const res = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/paired.js'), path.join(tmp, 'a.jsonl'), path.join(tmp, 'b.jsonl')], { encoding: 'utf8' });
ok(/判断：.*当噪声，不据此改守则/.test(res.stdout), '7 命令行末行给出判断');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
