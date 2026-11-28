// d2738 · 问088 L213：长期 0% 的题先查题和判分器。
// 反证：删掉 aieval/tools/zero.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const Z = require('./aieval/tools/zero'), T = require('./aieval/text');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const run = o => Object.keys(o).map(id => ({ id: id, pass: o[id], pipe: false, checks: o[id] ? [] : [{ name: 'number', ok: false }, { name: 'tools', ok: true }] }));
let z = Z.zeros([run({ a: false, b: true }), run({ a: false, b: false }), run({ a: false, b: true })]);
ok(z.length === 1 && z[0].id === 'a' && z[0].checks.join() === 'number', '1 连续 3 轮一次都没过的题，带出没过的检查项');
ok(/^长期 0% 的题 1 道，先查题和判分器：a（number）$/.test(Z.line(z)), '2 行原文');
z = Z.zeros([run({ a: false }), run({ a: true }), run({ a: false })]);
ok(!z.length, '3 中间过过一轮不算长期 0%');
z = Z.zeros([run({ a: false }), run({ a: false })]);
ok(!z.length && /没有连续 3 轮 0% 的题/.test(Z.line(z)), '4 只有 2 轮不判');
const multi = [{ id: 'a', pass: false, pipe: false, checks: [] }, { id: 'a', pass: true, pipe: false, checks: [] }];
z = Z.zeros([multi, multi, multi]);
ok(!z.length, '5 同一轮里有一次过就不算 0%');
const pp = [{ id: 'a', pass: false, pipe: true, checks: [] }];
ok(!Z.zeros([pp, pp, pp]).length, '6 管道题不计，限流不冒充长期 0%');
// 吨按 3 位小数比较、合理的数值表述不被拒：判分器取数时 98 与 98.000 与「98.0 吨」是同一个数
const has = (s, v) => T.numTokens(s).some(x => x.alts.some(a => Math.abs(a - v) < 1e-9));
ok(has('在库 98.000 吨', 98) && has('在库 98 吨', 98) && has('共 1,234.500 吨', 1234.5), '7 判分器认 98 与 98.000、千分位 1,234.500 是同一个数');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
