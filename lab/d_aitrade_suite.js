// 2026-10-04 待办 T10（返修八）
// 演练 · AI 贸易专项接入总演练（手册 04 §1 / F07）：包装 lab/aitrade/run.js，失败必须让 runall 非 0。
// 判据三条同时满足才过：子进程退出码 0、末行形如「AI贸易专项：通过 N、失败 0；退出码 0」、N>0（防空跑）。
// 只看 stdout 含「通过」不算（04 §1 原文）。反证：末行与退出码不一致、失败数非 0、空跑，三种假绿都要被判不过。
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

function judge(status, stdout) {
  const last = String(stdout || '').trim().split('\n').pop();
  const m = /^AI贸易专项：通过 (\d+)、失败 (\d+)；退出码 (\d+)$/.exec(last);
  if (status !== 0 || !m) return false;
  return Number(m[1]) > 0 && Number(m[2]) === 0 && Number(m[3]) === 0;
}
function runCode(code) { const o = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8' }); return judge(o.status, o.stdout); }

// 判据自检（假绿三种 + 真绿一种）
ok(runCode("console.log('AI贸易专项：通过 5、失败 0；退出码 0')") === true, '自检：通过 5、失败 0、退出码 0 → 判过');
ok(runCode("console.log('AI贸易专项：通过 5、失败 1；退出码 1'); process.exit(1)") === false, '自检：有失败 → 判不过');
ok(runCode("console.log('AI贸易专项：通过 5、失败 0；退出码 0'); process.exit(3)") === false, '自检：末行说过但退出码非 0 → 判不过');
ok(runCode("console.log('AI贸易专项：通过 0、失败 0；退出码 0')") === false, '自检：一条都没跑 → 判不过');
ok(runCode("console.log('全部通过')") === false, '自检：只含「通过」二字、没有标准末行 → 判不过');

const o = spawnSync(process.execPath, [path.join(__dirname, 'aitrade', 'run.js')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
console.log(String(o.stdout || '').trim().split('\n').pop());
ok(judge(o.status, o.stdout), 'lab/aitrade/run.js 全过（退出码 ' + o.status + '）');
console.log(bad ? '失败 ' + bad : '全部通过');
process.exit(bad ? 1 : 0);
