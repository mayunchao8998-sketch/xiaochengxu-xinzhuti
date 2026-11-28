// d1761 · 2026-10-10 D 路（Codex 终审：d490 变异抽样 3 次退出 143 是终止信号，不是断言结果）：
//   ① d490 被 SIGTERM 终止：不无声被杀，打印「收到 SIGTERM…不算通过」，退出码 124（不是 143）；
//   ② D490_ONLY 点名的反证一个都不存在：开跑前退出码 2；
//   ③ 反证轮：子进程自带超时、外部信号只重跑一次且原文记下、每条反证把被拒的 ❌ 断言原文打出来。
const fs = require('fs'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const D490 = path.join(__dirname, 'd490_unit_cost_server.js');
console.log('\n【d1761】d490 终止信号与变异轮输出');
const r2 = cp.spawnSync(process.execPath, [D490], { env: Object.assign({}, process.env, { D490_ONLY: 'NOPE' }), encoding: 'utf8', timeout: 60000 });
ok(r2.status === 2 && /D490_ONLY 点名的反证都不存在：NOPE/.test(r2.stdout), 'D490_ONLY=NOPE：退出码 ' + r2.status + '，' + String(r2.stdout).trim().slice(0, 60));
// SIGTERM：起一个完整 d490，几秒后发 SIGTERM（用 shell 起并等，拿真实退出码）
const sh = 'node "' + D490 + '" > "$OUT" 2>&1 & p=$!; sleep 6; kill -TERM $p; wait $p; echo $?';
const out = require('./_tmpclean.js').track(path.join(require('os').tmpdir(), 'd1761-' + process.pid + '.out'));
const r = cp.spawnSync('bash', ['-c', sh], { env: Object.assign({}, process.env, { OUT: out }), encoding: 'utf8', timeout: 120000 });
const txt = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : ''; try { fs.unlinkSync(out); } catch (e) {}
ok(String(r.stdout).trim() === '124', 'SIGTERM 终止 d490：退出码 ' + String(r.stdout).trim() + '（要 124，不是靠被 kill 的 143）');
ok(/收到 SIGTERM.*没跑完，不算通过/.test(txt) && !/d490 全部通过/.test(txt), '被终止时打出「收到 SIGTERM…没跑完，不算通过」且没有「全部通过」');
const src = fs.readFileSync(D490, 'utf8');
ok(/D490_MUT_TIMEOUT_MS/.test(src) && /cp\.spawn\(process\.execPath, \[__filename\]/.test(src) && !/cp\.spawnSync\(process\.execPath, \[__filename\]/.test(src), '反证子进程异步跑、自带超时（D490_MUT_TIMEOUT_MS）');
ok(/↳ 被拒：/.test(src) && /process\.exit\(timeouts \? 124/.test(src), '每条反证打出被拒断言原文；超时 / 外部终止的收口退出码 124');
console.log(bad ? '\n❌ d1761 有 ' + bad + ' 处不对' : '\n✅ d1761 全部通过');
process.exit(bad ? 1 : 0);
