// d3136 · 问088 L212：口径变更先列受影响题与守则条（命令行脚本 aieval/tools/impact.js，只读）。反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
L.mutate({
  no_rules: ['lab/aieval/tools/impact.js', "sys.split('\\n').forEach((ln, i) => { if (hit(ln, words))", "sys.split('\\n').forEach((ln, i) => { if (false)"],
  no_shots: ['lab/aieval/tools/impact.js', "if (hit(JSON.stringify(s), words)) out.shots", "if (false) out.shots"],
  heldout: ['lab/aieval/tools/impact.js', "const arr = JSON.parse(fs.readFileSync(path.join(here, 'cases.json'), 'utf8'));", "const arr = JSON.parse(fs.readFileSync(path.join(here, 'cases.json'), 'utf8')).concat(JSON.parse(fs.readFileSync(path.join(here, 'heldout', 'cases.json'), 'utf8')));"]
});
require('./load');
const I = require('./aieval/tools/impact'), cp = require('child_process');
const r = I.scan(['保本']);
L.ok(r.cases.indexOf('g-between-breakevens') >= 0 && r.cases.length >= 3, '1 保本口径：列出受影响评测题（含 g-between-breakevens）');
L.ok(r.rules.some(x => /保本价/.test(x) && /boss/.test(x)), '2 保本口径：列出受影响守则句并标出岗位');
L.ok(I.scan(['毛利']).shots.length > 0, '3 毛利口径：列出受影响示范条');
const none = I.scan(['这个词肯定没有人用过_zzq']);
L.ok(none.cases.length === 0 && none.rules.length === 0 && none.shots.length === 0, '4 查无此词时三栏全空，不乱报');
const hold = JSON.parse(L.fs.readFileSync(L.path.join(L.ROOT, 'lab/aieval/heldout/cases.json'), 'utf8')).map(c => c.id);
L.ok(hold.length > 0 && !I.scan(['保本', '毛利', '库存', '价']).cases.some(id => hold.indexOf(id) >= 0), '5 只扫开发集，不碰留出卷');
const text = I.report(['保本']);
L.ok(/^受影响评测题（开发集）\d+ 道：/.test(text) && /\n受影响守则句 \d+ 条：/.test(text) && /\n受影响示范条 \d+ 条：/.test(text), '6 报告三行：题、守则句、示范条');
const cli = cp.spawnSync('node', [L.path.join(L.ROOT, 'lab/aieval/tools/impact.js')], { encoding: 'utf8' });
L.ok(cli.status === 2 && /用法/.test(cli.stdout), '7 命令行不给词时给用法并退出码 2');
const before = cp.execSync('git status --short', { cwd: L.ROOT, encoding: 'utf8' });
I.report(['保本']);
L.ok(cp.execSync('git status --short', { cwd: L.ROOT, encoding: 'utf8' }) === before, '8 只读：运行前后仓库状态一致');
L.done(__filename, { no_rules: 1, no_shots: 1, heldout: 1 });
