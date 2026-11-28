// d2730 · 问088 L215：爬坡集／回归集分类，回归集退步必报。
// 反证：删掉 aieval/tools/grad.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const G = require('./aieval/tools/grad'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const run = o => Object.keys(o).map(id => ({ id: id, pass: o[id] === true, pipe: o[id] === 'pipe' }));
let c = G.classify([run({ a: true, b: false }), run({ a: true, b: false }), run({ a: true, b: true })]);
ok(c.regress.join() === 'a' && c.climb.join() === 'b' && !c.slid.length, '1 连续 3 次全过毕业进回归集，其余留爬坡集');
c = G.classify([run({ a: true }), run({ a: true }), run({ a: true }), run({ a: false })]);
ok(c.slid.join() === 'a' && !c.regress.length, '2 回归集的题再失败＝退步');
c = G.classify([run({ a: true }), run({ a: true }), run({ a: false })]);
ok(!c.slid.length && c.climb.join() === 'a', '3 才过 2 次还没毕业，失败不算退步');
c = G.classify([run({ a: true }), run({ a: true }), run({ a: true }), run({ a: 'pipe' })]);
ok(!c.slid.length && c.regress.join() === 'a', '4 管道问题的轮次不计，不冒充退步');
c = G.classify([run({ a: true }), run({ a: true }), run({ a: 'pipe' }), run({ a: true })]);
ok(c.regress.join() === 'a', '5 管道轮次跳过后仍连续 3 次过，毕业');
const multi = [{ id: 'a', pass: true }, { id: 'a', pass: false }];
c = G.classify([multi, multi, multi]);
ok(c.climb.join() === 'a', '6 同题多次要全过才算这一轮过（pass^k）');
ok(/^回归集 0 题，爬坡集 1 题；回归集无退步$/.test(G.line(c)), '7 行原文');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'grad-')), dirs = [];
[true, true, true, false].forEach((v, i) => { const x = path.join(d, 'r' + i); fs.mkdirSync(x); fs.writeFileSync(path.join(x, 'results.jsonl'), JSON.stringify({ id: 'q', pass: v, pipe: false }) + '\n'); dirs.push(x); });
const r = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/grad.js')].concat(dirs), { encoding: 'utf8' });
ok(r.status === 1 && /回归集退步 1 题：q/.test(r.stdout), '8 命令行读目录，退步时退出码 1');
fs.rmSync(d, { recursive: true, force: true });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
