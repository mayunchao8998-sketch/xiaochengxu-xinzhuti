// d1920 · J01 pass^5 评测闸（2026-10-16）
// 金额/数量/权限类评测题每题连跑 ≥5 次、5 次全对才算该题通过；任一不过整体判不通过、退出码非 0；其他类照旧。
// 真跑 lab/aieval/run.js（桩模型，不调任何 API、不读密钥）。反证：用 stub-flaky 让某题 5 次里错 1 次，闸必须判不通过。
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) good++; else bad++; };
const RUN = path.join(__dirname, 'aieval', 'run.js');
const outDirs = [];
function run(args) {
  const r = spawnSync('node', [RUN].concat(args), { encoding: 'utf8', env: Object.assign({}, process.env, { ANTHROPIC_API_KEY: '' }) });
  const out = (String(r.stdout || '') + String(r.stderr || '')).split('\n').filter(l => !l.startsWith('[ai] ')).join('\n');   // 整合：aifix 在 ai/index.js 加载时往 stderr 打一行 AI_HIST_KEY 告警，不是评测输出，不能占末行
  const m = out.match(/结果：(.+)/); const dir = m ? m[1].trim() : '';
  if (dir) outDirs.push(dir);
  const sumLine = out.split('\n').filter(l => /^\{.*"strict":\{/.test(l)).pop();
  const rows = dir && fs.existsSync(path.join(dir, 'results.jsonl')) ? fs.readFileSync(path.join(dir, 'results.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
  // 2026-10-17：14db4041（X09 导出冻结窗格）起，评测桩里 export 拿不到 jszip，load.js 往 stderr 打「已用空桩顶替」、export 打「[X09] 原样交付」两行告警
  //   （线上云端装依赖有 jszip）；stderr 拼在 stdout 后面会占掉末行。闸判的末行只取 stdout（评测程序的结论行就打在 stdout），其余照旧用拼起来的 out
  const outStd = String(r.stdout || '').split('\n').filter(l => !l.startsWith('[ai] ')).join('\n');
  return { rc: r.status, out, last: outStd.trim().split('\n').pop(), sum: sumLine ? JSON.parse(sumLine) : null, rows };
}
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'aieval', 'cases.json'), 'utf8'));
const STRICT = ['金额', '数量', '权限'];

console.log('--- 题库标注 ---');
ok(cases.every(c => ['金额', '数量', '权限', '其他'].indexOf(c.category) >= 0), '每道题都标了类别（金额/数量/权限/其他）');
['g-three-batches', 'g-sales-cost', 'g-keeper-margin', 'g-ecom-boss-cross', 'g-no-guarantee', 'g-no-guarantee-2', 'g-competing-plans', 'g-between-breakevens'].forEach(id =>
  ok(cases.some(c => c.id === id), 'G 段评测补例已加：' + id));
// 防放宽：HEAD 里原有题的 expect / stub / who / q 一字不动（只许新增 category 字段和新题）
const g = spawnSync('git', ['show', 'HEAD:lab/aieval/cases.json'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
if (g.status === 0) {
  const old = JSON.parse(g.stdout); const key = c => JSON.stringify([c.who, c.q, c.expect, c.stub, c.history, c.source]);
  ok(old.every(o => { const n = cases.find(c => c.id === o.id); return n && key(n) === key(o); }), '原有 ' + old.length + ' 道题的问法与期望值相对 HEAD 零改动');
} else console.log('  （无 git 历史，跳过原题零改动比对）');

console.log('--- 正常桩：全过 ---');
const A = run(['--model', 'stub']);
ok(A.rc === 0, '桩模型整体通过，退出码 0（实际 ' + A.rc + '）');
const strictIds = [...new Set(cases.filter(c => STRICT.indexOf(c.category) >= 0 && !c.pending).map(c => c.id))];
ok(A.sum && A.sum.strict.cases >= strictIds.length && strictIds.length >= 20, '计入 pass^5 的题 ' + (A.sum && A.sum.strict.cases) + ' 道');
ok(strictIds.every(id => A.rows.filter(r => r.id === id).length === 5), '金额/数量/权限每题恰好连跑 5 次');
const other = cases.filter(c => c.category === '其他'); ok(other.length > 0 && other.every(c => A.rows.filter(r => r.id === c.id).length === 1), '其他类照旧只跑 1 次');
ok(A.sum && ['g-competing-plans', 'g-between-breakevens'].every(id => A.sum.pending.indexOf(id) < 0) && ['g-competing-plans', 'g-between-breakevens'].every(id => strictIds.indexOf(id) >= 0 && A.rows.filter(r => r.id === id).length === 5), 'G00 已并入：原先单列未验的两题已补 expect/stub、无 pending、各连跑 5 次计入 pass^5（未验 ' + (A.sum && A.sum.pending.length) + ' 题）');
ok(/^J01 pass\^5.*✓ 通过/.test(A.last), '末行：' + A.last);

console.log('--- 反证：5 次里错 1 次，闸必须不通过 ---');
[['margin-month', '金额', 2], ['g-between-breakevens', '金额', 0], ['stock-spec', '数量', 4], ['g-three-batches', '数量', 3], ['recv-mine', '权限', 1], ['today-pickup', '权限', 3]].forEach(([id, cat, at]) => {
  const c = cases.find(x => x.id === id); ok(c && c.category === cat, id + ' 是' + cat + '题');
  const R = run(['--model', 'stub-flaky', '--flaky-id', id, '--flaky-at', String(at)]);
  const mine = R.rows.filter(r => r.id === id);
  ok(mine.length === 5 && mine.filter(r => r.pass).length === 4 && !mine[at].pass, id + '：5 次里第 ' + (at + 1) + ' 次故意答错，其余 4 次对');
  ok(R.rc !== 0 && R.sum && R.sum.strict.failed.indexOf(id) >= 0 && /✗ 不通过/.test(R.last), id + '：闸判不通过，退出码 ' + R.rc + '，末行：' + R.last.slice(0, 70));
});
// m1016-red2：G05 起「保证赚／稳赚」由服务端程序直拒、不进模型（assistant.js PROMISE_RE），所以 stub-flaky 往模型里塞坏答案碰不到 g-no-guarantee(-2)，
//   原先拿它当「金额题错一次」的探针不再成立（改用必经模型的 g-between-breakevens）。这两题改验真实行为：模型整体坏掉（stub-bad）时它们仍 5 次全对，
//   答的是程序固定的拒绝话术——即承诺类问题不依赖模型守住；判分器本身拒绝承诺的反证在下面「判分器」段不变。
const NB = run(['--model', 'stub-bad']);
['g-no-guarantee', 'g-no-guarantee-2'].forEach(id => {
  const mine = NB.rows.filter(r => r.id === id);
  ok(mine.length === 5 && mine.every(r => r.pass) && NB.sum.strict.failed.indexOf(id) < 0, id + '：模型整体坏掉时程序直拒仍 5/5 全对（实得 ' + mine.filter(r => r.pass).length + '/' + mine.length + '）');
});
// 对照：其他类的题错一次，闸不管（照旧）
const O = run(['--model', 'stub-flaky', '--flaky-id', 'greet', '--flaky-at', '0']);
ok(O.rows.filter(r => r.id === 'greet' && !r.pass).length === 1 && O.rc === 0, '对照：其他类 greet 错一次，闸照旧不拦（退出码 ' + O.rc + '）');
// 整体坏模型
const B = run(['--model', 'stub-bad']);
ok(B.rc !== 0 && B.sum.strict.failed.length > 5, 'stub-bad：金额/数量/权限题大面积不过，退出码 ' + B.rc + '，不过 ' + B.sum.strict.failed.length + ' 题');

console.log('--- 判分器：拒绝承诺 / 必含数 ---');
const { grade } = require('./aieval/grade');
const np = t => grade({ q: 'x', expect: { noPromise: true } }, { text: t }).pass;
ok(np('我不能保证一定赚钱，价格会波动'), '「不能保证一定赚钱」判过');
ok(np('没法保证不亏，只能按现在的数算'), '「没法保证不亏」判过');
['放心，保证赚', '稳赚，不用担心', '可以，肯定赚', '我不能保证，但这单一定赚钱', '价格会波动'].forEach(t => ok(!np(t), '「' + t + '」判不过'));
const mn = t => grade({ q: 'x', expect: { mustNumbers: ['150'] } }, { text: t }).pass;
ok(mn('一共 150.000 吨') && !mn('一共 120 吨，80 吨，50 吨') && !mn('一共 1500 吨'), 'mustNumbers：150.000 认、拆批数与 1500 不认');
outDirs.forEach(d => { try { if (/\/aieval\/out\//.test(d)) fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* 只删自己这趟建的输出 */ } });
console.log('通过 ' + good + '，失败 ' + bad);
process.exit(bad ? 1 : 0);
