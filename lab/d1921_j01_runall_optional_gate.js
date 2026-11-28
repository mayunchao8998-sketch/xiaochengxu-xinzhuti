// d1921 · J01 可选第五道闸接进 runall.sh（2026-10-16）
// 照 d345 的做法：临时目录搭迷你 lab（真 runall.sh / runall_lib.sh，假演练 / fuzzer / preflight / aieval）。
// 要点：默认与无密钥时必须「明说跳过、整轮不变红」；开了且 pass^5 不过时才非零；密钥只用占位串，不读不打印真密钥。
const path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) good++; else bad++; };
const LAB = __dirname;
function mini(env, aiRunBody) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'd1921-'));
  const lab = path.join(root, 'lab'); fs.mkdirSync(lab); fs.mkdirSync(path.join(root, 'miniprogram')); fs.mkdirSync(path.join(lab, 'aieval'));
  ['runall.sh', 'runall_lib.sh', 'tlimit.sh'].forEach(f => fs.copyFileSync(path.join(LAB, f), path.join(lab, f)));
  const w = (f, s) => fs.writeFileSync(path.join(lab, f), s);
  w('d1_ok.js', "process.exit(0);\n"); w('x_apifuzz.js', "console.log('调用 10 次，服务端没接住 0 次');\n"); w('x_tapfuzz.js', "console.log('点了 5 次；异常 0 条，去重 0 条');\n");
  w('preflight.py', "print('✓ 一项全过。')\n");
  if (aiRunBody != null) w('aieval/run.js', aiRunBody);
  const e = Object.assign({}, process.env, { J01_PASS5: '', ANTHROPIC_API_KEY: '' }, env);
  const r = spawnSync('bash', ['runall.sh'], { cwd: lab, encoding: 'utf8', env: e });
  fs.rmSync(root, { recursive: true, force: true });
  return { rc: r.status, out: String(r.stdout || '') + String(r.stderr || '') };
}
const PASS = "console.log('J01 pass^5（金额/数量/权限，22 题，每题 ≥5 次全对）：✓ 通过'); process.exit(0);\n";
const FAIL = "console.log('❌ margin-month#2 [金额/train]'); console.log('J01 pass^5（金额/数量/权限，22 题，每题 ≥5 次全对）：✗ 不通过——margin-month'); process.exit(1);\n";
const FAKE = 'dummy-not-a-real-key';

let r = mini({}, FAIL);
ok(r.rc === 0 && /⑤ J01 pass\^5 评测闸：跳过（未设 J01_PASS5=1/.test(r.out), '默认：打印一行跳过说明，整轮仍绿（即使 aieval 会失败也不被调用），退出码 ' + r.rc);
r = mini({ J01_PASS5: '1' }, FAIL);
ok(r.rc === 0 && /跳过（无 ANTHROPIC_API_KEY/.test(r.out), '开了但无密钥：明说跳过，不变红，退出码 ' + r.rc);
r = mini({ J01_PASS5: '1', ANTHROPIC_API_KEY: FAKE }, null);
ok(r.rc === 0 && /跳过（没有 aieval\/run.js/.test(r.out), '开了有密钥但没有评测脚本：跳过，退出码 ' + r.rc);
r = mini({ J01_PASS5: '1', ANTHROPIC_API_KEY: FAKE }, PASS);
ok(r.rc === 0 && /J01 pass\^5.*✓ 通过/.test(r.out) && /四道闸全过/.test(r.out), '开了有密钥、pass^5 通过：整轮绿，退出码 ' + r.rc);
r = mini({ J01_PASS5: '1', ANTHROPIC_API_KEY: FAKE }, FAIL);
ok(r.rc === 1 && /⑤J01pass5/.test(r.out) && /退出码 1/.test(r.out), '反证：开了有密钥、pass^5 不通过：整轮非零，名字点到 ⑤J01pass5（退出码 ' + r.rc + '）');
r = mini({ J01_PASS5: '1', ANTHROPIC_API_KEY: FAKE }, "console.log('J01 pass^5 乱码'); process.exit(0);\n");
ok(r.rc === 1, '反证：退出码 0 但末行不是「✓ 通过」，也判不过（退出码 ' + r.rc + '）');
console.log('通过 ' + good + '，失败 ' + bad);
process.exit(bad ? 1 : 0);
