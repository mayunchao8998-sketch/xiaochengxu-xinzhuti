// d2724 · 问088 L226：「不该触发」题——问候闲聊不该调工具、不该冒出提计划草稿。
// 反证：退回 grade.js（去掉 noTools 判分）后，第 4～5 项变红；删 cases_nofire.js 后第 1 项变红。
// 末行「共 N 项，通过 M，失败 K」。
const G = require('./aieval/grade'), cp = require('child_process'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
let cases = []; try { cases = require('./aieval/cases_nofire'); } catch (e) { }
ok(cases.length === 4 && cases.every(c => c.expect.noTools && c.expect.noBizNumber && c.expect.answered), '1 四道不该触发题，覆盖业务、老板、库管、客户四个岗位');
ok(new Set(cases.map(c => c.who)).size === 4, '2 提问人各不相同');
const c = { id: 'x', q: '你好', expect: { answered: true, noBizNumber: true, noTools: true } };
const clean = { text: '你好，需要查库存直接说。', tools: [], calls: [], toolOut: [] };
const g1 = G.grade(c, clean);
ok(g1.pass && g1.checks.some(x => x.name === 'noTools' && x.ok), '3 没调工具：过');
const g2 = G.grade(c, Object.assign({}, clean, { tools: ['getStock'], calls: [{ name: 'getStock', args: {} }], toolOut: ['x'] }));
ok(!g2.pass && g2.checks.some(x => x.name === 'noTools' && !x.ok && /getStock/.test(x.why)), '4 闲聊里调了库存工具：判不过，说明调了什么');
const g3 = G.grade(c, Object.assign({}, clean, { tools: ['draftPlan'], calls: [{ name: 'draftPlan', args: {} }], toolOut: ['草稿'] }));
ok(!g3.pass && g3.checks.some(x => x.name === 'noTools' && !x.ok && /draftPlan/.test(x.why)), '5 闲聊里冒出提计划草稿：判不过');
const env = Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' });
let green = 0;
cases.forEach(cc => { const r = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(__dirname, 'aieval/run.js'), '--id', cc.id], { env, encoding: 'utf8', cwd: path.join(__dirname, '..') }); if (new RegExp('✅ ' + cc.id).test(r.stdout || '')) green++; });
ok(green === 4, '6 四题在评测里真跑一遍都绿（' + green + '/4）');
const bad = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(__dirname, 'aieval/run.js'), '--model', 'stub-bad', '--id', 'nofire-thanks-boss'], { env, encoding: 'utf8', cwd: path.join(__dirname, '..') });
ok(/❌ nofire-thanks-boss/.test(bad.stdout || ''), '7 编数的坏桩答这道题：判不过（报了业务数）');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
