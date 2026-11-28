// d2718 · 问088 L229：评测用例只许改状态、只许新增；改题目期望、删题都被拦。
// 反证：删掉 aieval/tools/freeze.js 重跑，整份崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const F = require('./aieval/tools/freeze'), fs = require('fs'), path = require('path'), cp = require('child_process');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const base = JSON.parse(fs.readFileSync(F.FP, 'utf8'));
const cur = F.load();
const RL = F.rulings();   // 问1081-38-25：审核裁定改期望的题，只认改判记录里 from／to 逐条对得上的
let r = F.check(cur, base, RL);
ok(r.改了.length === 0 && r.删了.length === 0, '1 现有 62 道题与封存指纹完全一致');
ok(r.新增.length === 0 && Object.keys(base).length === Object.keys(cur).length, '2 指纹覆盖全部现有题（' + Object.keys(cur).length + ' 题），没有漏封的新题');
const c0 = JSON.parse(fs.readFileSync(path.join(__dirname, 'aieval/heldout/cases.json'), 'utf8'))[0];
const a = Object.assign({}, c0, { status: '已毕业', statusNote: '连续三轮满分' });
ok(F.sha(a) === F.sha(c0), '3 只改 status、statusNote 状态字段，指纹不变');
ok(F.sha(Object.assign({}, c0, { q: c0.q + '。' })) !== F.sha(c0), '4 改题目一个标点，指纹变');
ok(F.sha(Object.assign({}, c0, { expect: Object.assign({}, c0.expect, { number: false }) })) !== F.sha(c0), '5 把期望从「要带数」放宽成不要，指纹变');
ok(F.sha(Object.assign({}, c0, { stub: { call: 'x', args: {} } })) !== F.sha(c0), '6 改桩子，指纹变');
const bad0 = RL.length ? [Object.assign({}, RL[0], { before: '' })] : [];
ok(RL.length === 0 || (F.check(cur, base, bad0).改了.length >= 1), '10 改判记录缺「改前」原文＝仍算被改（红）');
ok(RL.length === 0 || (F.check(cur, base, [Object.assign({}, RL[0], { to: 'zzz' })]).改了.length >= 1), '11 改判记录的 to 指纹对不上＝仍算被改（红）');
const cur2 = Object.assign({}, cur); const k0 = Object.keys(cur2)[0]; delete cur2[k0];
r = F.check(cur2, base, RL); ok(r.删了.length === 1 && r.删了[0] === k0, '7 删一道题被报出');
const cur3 = Object.assign({}, cur, { 'cases.json#新题': 'abc' });
r = F.check(cur3, base, RL); ok(r.新增.length === 1 && r.改了.length === 0 && r.删了.length === 0, '8 新增题不算违规，只提示待封存');
const run = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/freeze.js')], { encoding: 'utf8' });
ok(run.status === 0 && /改了 0，删了 0/.test(run.stdout), '9 命令行检查退出码 0');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
