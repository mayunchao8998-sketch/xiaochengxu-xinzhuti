// d2716 · 问088 L222：单题成功率 p 外推 pass^k，少跑真调用；金额／数量／权限类不外推，临界题补跑。
// 反证：删掉 lab/aieval/tools/extrap.js 重跑必须全红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), cp = require('child_process'), fs = require('fs'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const E = require('./aieval/tools/extrap');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rows = [];
const add = (id, arr) => arr.forEach((p, i) => rows.push({ id: id + (i ? '@r' + (i + 1) : ''), pass: p }));
add('good', [true, true]); add('bad', [false, false]); add('edge', [true, false]); add('once', [true]);
add('money-ok', [true, true]); add('money-full', [true, true, true, true, true]); add('money-bad', [true, true, true, true, false]);
const strict = id => /^money/.test(id);
const a = Object.fromEntries(E.assess(rows, 5, strict).map(x => [x.id, x]));
ok(a.good.status === '外推过' && a.good.est === 1, '1 两次全对、非金额类：外推过（p̂^5＝1）');
ok(a.bad.status === '外推不过' && a.bad.est === 0, '2 两次全错：外推不过');
ok(a.edge.status === '临界补跑' && Math.abs(a.edge.est - 0.03125) < 1e-9, '3 一对一错是临界：不下结论，补跑（外推值 p^5＝0.031 仅供参考）');
ok(a.once.status === '补跑', '4 只跑了一次：补跑，不外推');
ok(a['money-ok'].status === '必须真连跑', '5 金额类哪怕两次全对也不外推：必须真连跑');
ok(a['money-full'].status === '真跑过' && a['money-bad'].status === '真跑不过', '6 金额类跑满 5 次才按真结果判（5 次全对过、有一次错不过）');
const s = E.summarize(rows, 5, strict);
ok(s.need.sort().join() === 'edge,money-ok,once', '7 还要补跑的：edge、money-ok、once：' + s.need.join());
ok(s.saved === (5 - 2) + (5 - 2), '8 省的真调用数＝外推过/不过的题各少跑 k-n 次（good、bad 共 6 次）：' + s.saved);
// 管道错不进统计
const sp = E.assess([{ id: 'p', pass: true, pipe: true }, { id: 'p@r2', pass: true }], 5, null);
ok(sp[0].n === 1 && sp[0].status === '补跑', '9 管道错的行不算次数');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2716-'));
fs.writeFileSync(path.join(tmp, 'r.json'), JSON.stringify({ rows: [{ id: 'zz', pass: false }, { id: 'zz@r2', pass: false }] }));
const res = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/extrap.js'), '--k', '5', path.join(tmp, 'r.json')], { encoding: 'utf8' });
ok(res.status === 1 && /外推不过 1 题/.test(res.stdout), '10 命令行：外推不过时退出码 1，末行给汇总');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
