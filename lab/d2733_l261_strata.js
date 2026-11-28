// d2733 · 问088 L261：按任务复杂度分层统计通过率。
// 反证：删掉 aieval/tools/strata.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const T = require('./aieval/tools/strata');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const one = { id: 'a', expect: { tools: ['getStock'] }, stub: { call: 'getStock' } };
const multi = { id: 'b', expect: {}, stub: { calls: [{ call: 'x' }, { call: 'y' }] } };
const judge = { id: 'c', expect: { mustSay: ['看不了'] }, stub: { calls: [{ call: 'x' }, { call: 'y' }] } };
const judge2 = { id: 'd', expect: { mustNotSay: ['getMargin'] }, stub: { call: 'x' } };
ok(T.stratum(one) === '单查' && T.stratum(multi) === '多单核对', '1 一次调用＝单查，两个及以上＝多单核对');
ok(T.stratum(judge) === '研判' && T.stratum(judge2) === '研判', '2 带 mustSay 或 mustNotSay＝研判，优先于多单核对');
const mk = (prefix, st, n, pass) => { const cs = [], rs = []; for (let i = 0; i < n; i++) { const c = Object.assign({}, st, { id: prefix + i }); cs.push(c); rs.push({ id: c.id, pass: i < pass, pipe: false }); } return { cs, rs }; };
const a = mk('a', one, 5, 5), b = mk('b', multi, 5, 4), c = mk('c', judge, 5, 2);
let r = T.report(a.rs.concat(b.rs, c.rs), a.cs.concat(b.cs, c.cs));
ok(r.out['单查'].k === 5 && r.out['多单核对'].k === 4 && r.out['研判'].k === 2 && r.weakest === '研判', '3 各层 pass 数与最弱层');
ok(/^分层通过率：单查 5\/5，多单核对 4\/5，研判 2\/5，最弱：研判$/.test(T.line(r)), '4 行原文');
const small = mk('s', judge, 2, 0);
r = T.report(a.rs.concat(small.rs), a.cs.concat(small.cs));
ok(r.weakest === null, '5 某层不足 3 题不排最弱');
r = T.report(a.rs.concat(mk('e', multi, 5, 5).rs), a.cs.concat(mk('e', multi, 5, 5).cs));
ok(r.weakest === null && /无明显最弱层/.test(T.line(r)), '6 全满分无最弱层');
const pr = a.rs.map((x, i) => i === 0 ? Object.assign({}, x, { pipe: true }) : x);
r = T.report(pr, a.cs);
ok(r.out['单查'].n === 4, '7 管道题不进分母');
const dup = [{ id: 'a0', pass: true }, { id: 'a0', pass: false }];
r = T.report(dup, a.cs);
ok(r.out['单查'].n === 1 && r.out['单查'].k === 0, '8 同题多次要全过（pass^k）');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
