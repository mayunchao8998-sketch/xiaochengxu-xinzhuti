// d8043 · 问1196-01 H18：报告核数汇总句（p162 qReportCheck）不再调混元改写，程序句直接作答。
// 做法：源码钉点＋端到端 d4058 正反各跑一次（正向全过；Q162_UNDO=digit 把混元改写调用加回，d4058 必红）。末行「共 N 项，通过 M，失败 K」。
const fs = require('fs'), path = require('path'), cp = require('child_process');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/p162.js'), 'utf8');
const pin = s => /const sum = prog, source = 'program';\s*if \(ctx\) ctx\.noModel = true;/.test(s) && !/await ask\(/.test(s) && /function checkSum\(/.test(s);
ok(pin(SRC), '1 钉点：汇总句 = 程序句、source 恒为 program、noModel 退还、无 ask 调用；checkSum 探针保留');
ok(!pin(SRC.replace("const sum = prog, source = 'program';", "const sum = prog, source = 'program'; await ask(ctx, {});")), '2 反证：加回 ask 钉点变红');
ok(!pin(SRC.replace('if (ctx) ctx.noModel = true;', '')), '3 反证：去掉 noModel 钉点变红');
const run = env => cp.spawnSync('perl', ['-e', 'alarm 280; exec @ARGV', 'node', path.join(__dirname, 'd4058_q162_02_reportcheck_e2e.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }, env), encoding: 'utf8' });
const a = run({}), b = run({ Q162_UNDO: 'digit' });
ok(a.status === 0 && /全部通过/.test(a.stdout), '4 端到端 d4058：模型 0 次、汇总句 = 程序句，全过');
ok(b.status !== 0 && /❌ 2 /.test(b.stdout), '5 反证：把混元改写加回 → d4058 第 2 项变红');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
