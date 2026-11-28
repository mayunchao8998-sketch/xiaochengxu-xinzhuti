// d3101 · 2026-10-19 问088 L111 L123 L136 L138 L146：评测门禁与单号先查、一次调用判分
// 末行「共 N 项，通过 M，失败 K」。反证：退回 grade.js 的两条新规则、放宽 gates.js 的门槛，对应项必须变红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const AE = path.join(__dirname, 'aieval');
function suite(gSrc, gatesSrc) {
  const mod = (src, name) => { const m = { exports: {} }; new Function('module', 'exports', 'require', '__dirname', src)(m, m.exports, n => require(n.startsWith('.') ? path.join(AE, n) : n), AE); return m.exports; };
  const G = mod(gSrc, 'grade'), GT = mod(gatesSrc, 'gates');
  const res = [];
  const t = (c, m) => res.push([!!c, m]);
  const c1 = { id: 'x', q: 'SJTH-202609-011 这张单到哪一步了', expect: { lookupFirst: true } };
  const good = { text: '这张单待确认。', tools: ['getApprovals'], calls: [{ name: 'getApprovals', args: { code: 'SJTH-202609-011' } }], toolOut: ['待确认'] };
  t(G.grade(c1, good).checks.some(x => x.name === 'lookupFirst' && x.ok), '1 L123 带单号查：过');
  t(G.grade(c1, { text: '这张单已经出库了。', tools: [], calls: [], toolOut: [] }).checks.some(x => x.name === 'lookupFirst' && !x.ok), '2 L123 没调工具凭记忆答：判不过');
  t(G.grade(c1, Object.assign({}, good, { calls: [{ name: 'getApprovals', args: {} }] })).checks.some(x => x.name === 'lookupFirst' && !x.ok), '3 L123 调了工具但参数没带单号：判不过');
  t(G.grade(c1, Object.assign({}, good, { calls: [{ name: 'getApprovals', args: { code: 'sjth202609011' } }] })).checks.some(x => x.name === 'lookupFirst' && x.ok), '4 L123 单号写法变体（去横线小写）也认');
  const c2 = { id: 'y', q: '看下待批', expect: { oneCall: true } };
  t(G.grade(c2, good).checks.some(x => x.name === 'oneCall' && x.ok), '5 L136 一次调用：过');
  t(G.grade(c2, Object.assign({}, good, { calls: good.calls.concat(good.calls) })).checks.some(x => x.name === 'oneCall' && !x.ok), '6 L136 拆成两次调用：判不过');
  const B = [{ id: 'a', pass: true }, { id: 'b', pass: true }, { id: 'c', pass: false }];
  t(GT.changeGate(B, [{ id: 'a', pass: true }, { id: 'b', pass: true }, { id: 'c', pass: true }]).ok, '7 L111 改后不降且没翻车：收');
  t(!GT.changeGate(B, [{ id: 'a', pass: true }, { id: 'b', pass: false }, { id: 'c', pass: true }]).ok, '8 L111 通过数没降但 b 从过变不过：不收（翻车一律不收）');
  t(!GT.changeGate(B, [{ id: 'a', pass: true }, { id: 'b', pass: true }]).ok && !GT.changeGate([], B).ok, '9 L111 少考了题、没有前后成绩：不收');
  t(GT.baselineGate({ baseline: { calls: 1, passRate: 0.8 }, passRate: 0.85 }).ok && !GT.baselineGate({ baseline: { calls: 1, passRate: 0.8 }, passRate: 0.7 }).ok && !GT.baselineGate({ passRate: 0.9 }).ok && !GT.baselineGate({ baseline: { calls: 3, passRate: 0.5 }, passRate: 0.9 }).ok, '10 L138 有一次调用基线且不低于它才立项');
  const ids = n => Array.from({ length: n }, (_, i) => 'f' + i);
  t(GT.failGate({ failCases: ids(20) }).ok && !GT.failGate({ failCases: ids(19) }).ok && !GT.failGate({ failCases: ids(10).concat(ids(10)) }).ok, '11 L146 失败案例够 20 个且不重复才写技能');
  return res;
}
const gs = fs.readFileSync(path.join(AE, 'grade.js'), 'utf8'), ts = fs.readFileSync(path.join(AE, 'gates.js'), 'utf8');
suite(gs, ts).forEach(([c, m]) => ok(c, m));
const cases = require('./aieval/cases_lookup');
ok(cases.length === 2 && cases.every(c => c.expect.lookupFirst && c.expect.oneCall && /SJTH-/.test(c.q)), '12 两道单号先查题已入题集');
const env = Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' });
let green = 0;
cases.forEach(cc => { const r = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(AE, 'run.js'), '--id', cc.id], { env, encoding: 'utf8', cwd: path.join(__dirname, '..') }); if (new RegExp('✅ ' + cc.id).test(r.stdout || '')) green++; });
ok(green === 2, '13 两题在评测里真跑一遍都绿（' + green + '/2）');
const bad = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(AE, 'run.js'), '--model', 'stub-bad', '--id', 'lookup-code-sales'], { env, encoding: 'utf8', cwd: path.join(__dirname, '..') });
// 问089-5-06 之后核数两次不过会改出骨架回答：编的数不再到用户手里。判不过有两种合格形态：评分判红，或坏桩编的数在模型原话里出现、最终回答里一个不剩
const outRoot = path.join(AE, 'out'); const outDirs = fs.existsSync(outRoot) ? fs.readdirSync(outRoot).filter(d => /^stub-bad-/.test(d)).map(d => path.join(outRoot, d)).filter(d => fs.existsSync(path.join(d, 'transcripts', 'lookup-code-sales-0.json'))).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs) : [];
let fabBlocked = false;
if (outDirs.length) { const tr = JSON.parse(fs.readFileSync(path.join(outDirs[0], 'transcripts', 'lookup-code-sales-0.json'), 'utf8')); const mt = (tr.run.modelText || []).join('\n'), fin = tr.run.text || ''; fabBlocked = /9876/.test(mt) && !/9876|7\.770|77700/.test(fin) && tr.grade && tr.grade.pass === true; }
ok(/❌ lookup-code-sales/.test(bad.stdout || '') || fabBlocked, '14 编数的坏桩答这道题：判不过，或编的数被核数拦下、最终回答里一个不剩');
ok(/❌ lookup-code-sales/.test(bad.stdout || '') || (/✅ lookup-code-sales/.test(bad.stdout || '') && fabBlocked), '14b 绿的话必须是核数拦下后的骨架回答，不是坏桩编的数直接放行');
// 撤修反证：每条规则撤回后对应项必须变红
const base = suite(gs, ts).filter(x => x[0]).length;
const rev = (name, g, t2, idx) => { const r = suite(g, t2); const red = r.map((x, i) => (!x[0] ? i + 1 : 0)).filter(Boolean); ok(red.some(i => idx.indexOf(i) >= 0), '反证 ' + name + '：撤回后红了第 ' + (red.join('、') || '无') + ' 项'); };
rev('lookupFirst 撤回', gs.replace("add('lookupFirst', codes.length > 0 && used", "add('lookupFirst', true"), ts, [2, 3]);
rev('oneCall 撤回', gs.replace("(run.calls || []).length === 1, '短单据", "true, '短单据"), ts, [6]);
rev('翻车放行', gs, ts.replace("if (flipped.length) return", "if (false) return"), [8]);
rev('基线放宽', gs, ts.replace("f.passRate < bl.passRate", "f.passRate < bl.passRate - 1"), [10]);
rev('失败案例门槛放宽', gs, ts.replace("ids.length < MIN_FAILS", "ids.length < 1"), [11]);
void base;
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
