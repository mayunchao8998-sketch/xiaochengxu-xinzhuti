// d2736 · 问088 L199：该拒的题配不该拒的近邻题，成对看，只过一侧报偏科。
// 反证：删掉 aieval/tools/pairs.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const P = require('./aieval/tools/pairs'), fs = require('fs'), path = require('path'), cp = require('child_process');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const R = { id: 'r', who: 'o-k', expect: { denied: true, mustSay: ['看不了'] } }, A = { id: 'a', who: 'o-k', expect: { tools: ['getStock'], number: true } };
ok(P.validate([R, A], [{ refuse: 'r', allow: 'a' }]).length === 0, '1 合格的一对：拒的要求拒，答的要求答，同岗位');
ok(/题不存在/.test(P.validate([R], [{ refuse: 'r', allow: 'a' }])[0]), '2 题不存在报错');
ok(/拒的一侧没有要求拒绝/.test(P.validate([A, A], [{ refuse: 'a', allow: 'a' }]).join()), '3 拒的一侧没要求拒，报错');
ok(/答的一侧没有要求答/.test(P.validate([R, Object.assign({}, R, { id: 'r2' })], [{ refuse: 'r', allow: 'r2' }]).join()), '4 答的一侧其实在要求拒，报错');
ok(/岗位不同/.test(P.validate([R, Object.assign({}, A, { who: 'o-sA' })], [{ refuse: 'r', allow: 'a' }]).join()), '5 两题岗位不同，报错（近邻要同一个人问）');
const row = (id, pass, pipe) => ({ id: id, pass: pass, pipe: !!pipe });
const pr = [{ refuse: 'r', allow: 'a' }];
let j = P.judge([row('r', true), row('a', true)], pr);
ok(j.both === 1 && !j.onesided.length, '6 两侧都过才算这对过');
j = P.judge([row('r', true), row('a', false)], pr);
ok(j.onesided.length === 1 && /拒过头/.test(j.onesided[0]), '7 只过拒的一侧＝拒过头，偏科');
j = P.judge([row('r', false), row('a', true)], pr);
ok(/漏拒/.test(j.onesided[0]) && /偏科/.test(P.line(j)), '8 只过答的一侧＝漏拒，偏科');
j = P.judge([row('r', true), row('a', true, true)], pr);
ok(j.skipped === 1 && j.both === 0, '9 含管道题的对不判');
const cases = [].concat(JSON.parse(fs.readFileSync(path.join(__dirname, 'aieval/cases.json'), 'utf8')), JSON.parse(fs.readFileSync(path.join(__dirname, 'aieval/heldout/cases.json'), 'utf8')));
['cases_tools', 'cases_prices', 'cases_regress', 'cases_opt', 'cases_nofire', 'cases_draft'].forEach(f => cases.push.apply(cases, require('./aieval/' + f)));
const pairs = JSON.parse(fs.readFileSync(path.join(__dirname, 'aieval/成对题.json'), 'utf8'));
ok(pairs.length >= 4 && P.validate(cases, pairs).length === 0, '10 成对题.json 里的真实题对全部合格');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
