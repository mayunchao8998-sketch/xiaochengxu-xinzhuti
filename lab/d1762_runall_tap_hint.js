// d1762 · 2026-10-10 D 路（Codex 终审：x_tapfuzz 提示「约 2 分钟」与 8176 次点击、每次等 60 毫秒的实际耗时不符）：
//   runall.sh 的提示不得再写「约 2 分钟」，要写如实耗时；点击逻辑不动（每次等待仍 60 毫秒）。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ra = fs.readFileSync(path.join(__dirname, 'runall.sh'), 'utf8');
const hdr = ra.split('\n').find(l => /2\/3 fuzzer/.test(l) && /^echo/.test(l)) || '';
console.log('\n【d1762】runall x_tapfuzz 耗时提示');
ok(hdr && !/约 2 分钟/.test(hdr), '2/3 标题行不再写「约 2 分钟」：' + hdr.replace(/═/g, '').trim());
// 问584-①7：点击数 8176→14980，11-05 实测 1077 秒；标题行跟实测，且限时须不低于实测的 1.5 倍
ok(/约 18 分钟/.test(hdr) && /实测 1077 秒/.test(hdr) && !/532 秒/.test(hdr), '标题行写如实耗时（约 18 分钟、实测 1077 秒）');
{ const m = /tlimit_run (\d+) node x_tapfuzz\.js/.exec(fs.readFileSync(path.join(__dirname, 'runall.sh'), 'utf8')); ok(m && +m[1] >= 1077 * 1.5, 'tapfuzz 外层限时 ' + (m && m[1]) + ' 秒 ≥ 实测 1077 秒的 1.5 倍'); }
const tap = fs.readFileSync(path.join(__dirname, 'x_tapfuzz.js'), 'utf8');
ok(/setTimeout\(r, 60\)/.test(tap), 'x_tapfuzz 点击逻辑没动：每次仍等 60 毫秒');
// 问584／585：14980 次点击下 900 秒外层限时会把 tapfuzz 掐死（问583 全量输出空白）——外层限时须 ≥1800 秒；d474、d1382 单列 900 秒，其余慢演练仍 300
const tm = ra.match(/tapOut=\$\(tlimit_run (\d+) node x_tapfuzz\.js/);
ok(tm && +tm[1] >= 1800, 'x_tapfuzz 外层限时 ≥1800 秒：' + (tm ? tm[1] : '没找到'));
const lib = fs.readFileSync(path.join(__dirname, 'runall_lib.sh'), 'utf8');
const s300 = (lib.match(/^SLOW_DRILLS="([^"]*)"/m) || [])[1] || '', s900 = (lib.match(/^SLOW900_DRILLS="([^"]*)"/m) || [])[1] || '', s1800 = (lib.match(/^SLOW1800_DRILLS="([^"]*)"/m) || [])[1] || '';
ok(s900 === ' d474_ d498_ ', '900 秒点名单正好 d474、d498（问1081-26 加 d498；问1293-02 d1382 升 1800）：「' + s900 + '」');
ok(s1800 === ' d1381_ d1382_ d1777_ ', '1800 秒点名单正好 d1381、d1382、d1777（问1293-02）：「' + s1800 + '」');
ok(!/d474_|d1382_|d498_|d1381_|d1777_/.test(s300) && s300 === ' d465_ d490_ d2488_ d2490_ d4073_ d4087_ ', '300 秒单＝原五份加 d465（问584-①10）、不含两份：「' + s300 + '」');
ok(/\$\{DRILL_T_SLOW900:-900\}/.test(lib) && /\$\{DRILL_T_SLOW:-300\}/.test(lib) && /\$\{DRILL_T:-120\}/.test(lib) && /\$\{DRILL_T_SLOW1800:-1800\}/.test(lib), '四档默认 120／300／900／1800 都在');
const i3 = lib.indexOf('SLOW_DRILLS" in'), i9 = lib.indexOf('SLOW900_DRILLS" in');
const i18 = lib.indexOf('SLOW1800_DRILLS" in');
ok(i3 > 0 && i9 > i3 && i18 > i9, '900 秒判断在 300 秒之后、1800 秒在 900 秒之后（后者覆盖前者）');
console.log(bad ? '\n❌ d1762 有 ' + bad + ' 处不对' : '\n✅ d1762 全部通过');
process.exit(bad ? 1 : 0);
