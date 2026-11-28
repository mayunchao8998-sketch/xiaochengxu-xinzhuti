// d345 · 2026-09-26 代码：第 81 条（审核 X19，Codex 第九轮二-6「全量回归脚本本身会假绿」）
// 在临时目录里搭一个迷你 lab：真的 runall.sh + runall_lib.sh，假的演练 / 两个 fuzzer / preflight（按场景出好或坏），
// 真跑 runall.sh 看退出码。其中「故意失败的演练」就是反证：runall 必须非零退出
const path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) good++; else bad++; };
const LAB = __dirname;

function mini(sc) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'd345-'));
  const lab = path.join(root, 'lab'); fs.mkdirSync(lab); fs.mkdirSync(path.join(root, 'miniprogram'));
  fs.copyFileSync(path.join(LAB, 'runall.sh'), path.join(lab, 'runall.sh'));
  fs.copyFileSync(path.join(LAB, 'runall_lib.sh'), path.join(lab, 'runall_lib.sh'));
  fs.copyFileSync(path.join(LAB, 'tlimit.sh'), path.join(lab, 'tlimit.sh'));
  const w = (f, s) => fs.writeFileSync(path.join(lab, f), s);
  w('d1_ok.js', "console.log('ok'); process.exit(0);\n");
  w('d2_guest.js', "// guest（让关着那一遍也跑它）\nprocess.exit(" + (sc.offFail ? "process.env.OFF ? 1 : 0" : "0") + ");\n");
  if (sc.drillFail) w('d3_fail.js', "console.log('故意失败'); process.exit(1);\n");
  w('offrun.js', "process.env.OFF = '1'; require('./' + process.argv[2]);\n");
  w('x_apifuzz.js', sc.apiMix ? "console.log('✗ 某动作抛了'); console.log('调用 10 次，服务端没接住 0 次');\n"
    : "console.log('调用 10 次，服务端没接住 " + (sc.api ? 1 : 0) + " 次');" + (sc.api ? "console.log('✗ x'); process.exitCode = 1;" : "") + "\n");
  w('x_tapfuzz.js', "console.log('点了 5 次；异常 " + (sc.tap ? 1 : 0) + " 条，去重 " + (sc.tap ? 1 : 0) + " 条');" + (sc.tap ? "console.log('✗ y'); process.exit(" + (sc.tapRc0 ? 0 : 1) + ");" : "") + "\n");
  w('preflight.py', sc.preIn ? "print('【二】某项没通过 ✗')\nprint('✓ 一项全过。')\n" : sc.preMid ? "print('【一】某项')\nprint('  ✗ 中间这项没过，但 bad 漏加')\nprint('✓ 一项全过。')\n"
    : "import sys\nprint('" + (sc.pre ? "✗ 共 1 条要处理，改完再传。" : "✓ 一项全过。") + "')\nsys.exit(" + (sc.pre && !sc.preRc0 ? 1 : 0) + ")\n");
  const outDir = path.join(root, 'out');
  const r = spawnSync('bash', ['runall.sh'], { cwd: lab, encoding: 'utf8', env: Object.assign({}, process.env, { RUNALL_OUT: outDir }) });
  let table = ''; try { table = fs.readFileSync(path.join(outDir, '结果表.txt'), 'utf8'); } catch (e) {}
  fs.rmSync(root, { recursive: true, force: true });
  return { rc: r.status, out: String(r.stdout || '') + String(r.stderr || ''), table: table };
}

console.log('\n【d345】第 81 条 · runall 聚合四道闸的真实退出码');
let r = mini({});
ok(r.rc === 0 && /演练：通过 3、失败 0/.test(r.out) && /四道闸全过，退出码 0/.test(r.out), '81-1 护栏：全好时退出码 0（' + r.rc + '）');
ok(/d1_ok\.js rc=0 文件=/.test(r.table) && /x_apifuzz rc=0/.test(r.table) && /preflight rc=0/.test(r.table), '问495 结果表每条记「文件 rc」（演练、两个 fuzzer、preflight）');
r = mini({ drillFail: true });
ok(/d3_fail\.js rc=1 文件=/.test(r.table), '问495 失败演练在结果表里 rc=1、有单独输出文件');
ok(r.rc === 1 && /失败 1 ——失败： d3_fail\.js/.test(r.out) && /没过： ①演练/.test(r.out), '81-2 ★ 反证：一条故意失败的演练 → 退出码非零（' + r.rc + '）');
r = mini({ offFail: true });
ok(r.rc === 1 && /d2_guest\.js\(关\)/.test(r.out), '81-3 关着那一遍失败也算：退出码非零（' + r.rc + '）');
r = mini({ api: true });
ok(r.rc === 1 && /②x_apifuzz/.test(r.out), '81-4 x_apifuzz 没接住 1 次：退出码非零（' + r.rc + '）');
r = mini({ tap: true });
ok(r.rc === 1 && /③x_tapfuzz/.test(r.out), '81-5 x_tapfuzz 异常 1 条：退出码非零（' + r.rc + '）');
r = mini({ tap: true, tapRc0: true });
ok(r.rc === 1 && /③x_tapfuzz/.test(r.out), '81-6 x_tapfuzz 退出码是 0、输出有异常：仍按内容判不过（' + r.rc + '）');
r = mini({ pre: true });
ok(r.rc === 1 && /④preflight/.test(r.out), '81-7 preflight 末行不是 ✓：退出码非零（' + r.rc + '）');
r = mini({ pre: true, preRc0: true });
ok(r.rc === 1 && /④preflight/.test(r.out), '81-8 preflight 退出码 0、末行却是 ✗：仍判不过（' + r.rc + '）');
r = mini({ apiMix: true });
ok(r.rc === 1 && /②x_apifuzz/.test(r.out), '81-10 ★ x_apifuzz 一边打 ✗、一边打「没接住 0 次」、退出码 0：仍判不过（' + r.rc + '）（审核 5fi ①）');
r = mini({ preMid: true });
ok(r.rc === 1 && /④preflight/.test(r.out), '81-11 ★ preflight 中间一项 ✗、末行 ✓、退出码 0：仍判不过（' + r.rc + '）（审核 5fi ②）');
r = mini({ preIn: true });
ok(r.rc === 1 && /④preflight/.test(r.out), '81-12 ★ preflight 某行中间有 ✗（不在行首）、末行 ✓、退出码 0：仍判不过（' + r.rc + '）（审核 5fk）');
const T = fs.readFileSync(path.join(LAB, 'x_tapfuzz.js'), 'utf8'), AP = fs.readFileSync(path.join(LAB, 'x_apifuzz.js'), 'utf8');
ok(/process\.exit\(errs\.length \? 1 : 0\)/.test(T) && /process\.exitCode = errs\.length \? 1 : 0/.test(AP), '81-9 两个 fuzzer 自己有问题时非零退出');

console.log('\n' + (bad ? '❌ d345 有 ' + bad + ' 处不对（' + good + ' 过）' : '✅ d345 全部通过（' + good + ' 条）'));
process.exit(bad ? 1 : 0);
