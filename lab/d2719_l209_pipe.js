// d2719 · 问088 L209：管道问题（429、超时）按早中晚分开统计。
// 反证：退回 run.js 与删 tools/pipe.js 后重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const PB = require('./aieval/tools/pipe'), fs = require('fs'), path = require('path'), cp = require('child_process');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const at = (h) => Date.UTC(2026, 9, 18, h - 8, 30);   // 北京时间 h 点半
ok(PB.bucketOf(at(5)) === '早' && PB.bucketOf(at(11)) === '早' && PB.bucketOf(at(12)) === '中' && PB.bucketOf(at(17)) === '中', '1 早 05～12、中 12～18 的边界');
ok(PB.bucketOf(at(18)) === '晚' && PB.bucketOf(at(23)) === '晚' && PB.bucketOf(at(2)) === '晚' && PB.bucketOf(at(4)) === '晚', '2 晚 18 点到次日 05 点（含零点后）');
const rows = [{ at: at(9), pipe: false }, { at: at(10), pipe: true }, { at: at(14), pipe: true }, { at: at(15), pipe: true }, { at: at(22), pipe: false }, { pipe: true }];
const s = PB.summarize(rows);
ok(s['早'].n === 2 && s['早'].pipe === 1 && s['中'].n === 2 && s['中'].pipe === 2 && s['晚'].n === 1 && s['晚'].pipe === 0, '3 逐档计数；没有时间戳的行不进任何档');
ok(PB.line(s) === '管道问题按时段（北京时间）：早 1/2，中 2/2，晚 0/1', '4 汇总行原文');
ok(/全部为零/.test(PB.line(PB.summarize([{ at: at(9), pipe: false }]))), '5 全零时写明');
ok(PB.line(PB.summarize([])) === '管道问题按时段：无时间戳', '6 无数据不编');
const res = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(__dirname, 'aieval/run.js'), '--id', 'stock-all'], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', cwd: path.join(__dirname, '..') });
const out = (res.stdout || '') + (res.stderr || '');
ok(/管道问题按时段（北京时间）：[早中晚] 0\/\d+/.test(out), '7 run.js 控制台带时段行');
const dir = (out.match(/结果：(.+)/) || [])[1]; let sum = {}; try { sum = JSON.parse(fs.readFileSync(path.join(dir, 'summary.json'), 'utf8')); } catch (e) { }
ok(sum.pipeByPeriod && ['早', '中', '晚'].every(b => sum.pipeByPeriod[b]), '8 summary.json 带 pipeByPeriod');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
