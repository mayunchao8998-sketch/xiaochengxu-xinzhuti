// d2714 · 问088 L237：金额／权限题报 pass^k，能力题另报 pass@k，两条线分开；pass@k 不抵消 pass^k 的红。
// 反证：退回 passk.js 加 pass@k 之前的版本重跑必须变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), cp = require('child_process'), fs = require('fs'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const PK = require('./aieval/passk');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rows = [];
const push = (id, arr) => arr.forEach((p, i) => rows.push({ id: id + (i ? '@r' + (i + 1) : ''), pass: p }));
push('cap-a', [false, false, true]);   // 能力题：第 3 次才对，pass@3 过，pass^3 不过
push('cap-b', [false, false, false]);  // 一次都没对
push('cap-c', [true, true, true]);
push('cap-short', [true, false]);      // 次数不足
const at = PK.summarizeAt(rows, 3, null);
ok(at.done === 3 && at.passed === 2, '1 三题够次数，两题至少一次对：' + at.passed + '/' + at.done);
ok(/一次都没对——cap-b/.test(at.line) && /未验 1 题/.test(at.line), '2 汇总行点名一次都没对的题，并报未验：' + at.line);
const pw = PK.summarize(rows, 3, null);
ok(!pw.ok && /cap-a\(1\/3\)/.test(pw.line), '3 同一批数据 pass^3 仍判 cap-a 不过（两条线分开，pass@k 不抵消）');
ok(PK.summarizeAt(rows, 3, id => id === 'cap-c').passed === 1, '4 capOf 过滤只留能力题');
// 命令行：用 profit_price 里真实的金额题与非金额题造回放
const idx = PK.caseIndex(); const ids = [...idx.keys()];
const strictId = ids.find(i => PK.isStrictCase(idx.get(i))), capId = ids.find(i => !PK.isStrictCase(idx.get(i)));
ok(!!strictId && !!capId, '5 用例库里既有金额／权限题（' + strictId + '）也有能力题（' + capId + '）');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2714-'));
const rep = []; for (let i = 0; i < 3; i++) { rep.push({ id: strictId + (i ? '@r' + (i + 1) : ''), pass: true }); rep.push({ id: capId + (i ? '@r' + (i + 1) : ''), pass: i === 2 }); }
fs.writeFileSync(path.join(tmp, 'r.json'), JSON.stringify({ rows: rep }));
const res = cp.spawnSync('node', [path.join(__dirname, 'aieval/passk.js'), '--k', '3', path.join(tmp, 'r.json')], { encoding: 'utf8' });
const lines = res.stdout.trim().split('\n');
ok(res.status === 0 && /^pass\^3（金额／数量／权限，1 题）：✓ 通过/.test(lines[lines.length - 2]) && /^pass@3（能力题，1 题）：1\/1/.test(lines[lines.length - 1]), '6 命令行先 pass^k 行、再 pass@k 行，退出码只看 pass^k：' + lines.slice(-2).join(' ｜ '));
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
