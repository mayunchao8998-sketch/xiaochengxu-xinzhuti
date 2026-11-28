// d2722 · 问088 L248：回答开头句式重复率，千篇一律的开场白出预警。
// 反证：删掉 aieval/tools/opening.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const O = require('./aieval/tools/opening'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
ok(O.head('  好的，我来帮您查一下。') === '好的我来帮您', '1 开头去掉空白和标点取前 6 字');
const same = Array.from({ length: 10 }, (_, i) => '好的，我来帮您查第' + i + '项');
let a = O.assess(same);
ok(a.alarm && a.topN === 10 && /^开头句式重复预警：最常见开头「好的我来帮您」10\/10（100%），线 50%$/.test(O.line(a)), '2 十条同一开场白：预警，行原文');
const varied = ['毛利 2.460 万元', '库存共 120.000 吨', '这个您看不了', '今天出库 35.000 吨', '价差 103 元每吨', '对账差 0.000 万元', '本周回款 8.000 万元', '客户额度已用 60%', '查不到该单号记录', '采购价按入库价算'];
a = O.assess(varied);
ok(!a.alarm && a.rate <= 0.2 && /^开头句式重复率在线内/.test(O.line(a)), '3 十条各有开头：不预警');
const half = same.slice(0, 5).concat(varied.slice(0, 5));
ok(O.assess(half).alarm, '4 正好一半同开头算超线');
const nine = O.assess(same.slice(0, 9));
ok(!nine.enough && !nine.alarm && /不足 10 条/.test(O.line(nine)), '5 只有 9 条不判');
ok(O.assess(['', '', '', '', '', '', '', '', '', '', '']).n === 0, '6 空回答不进统计');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'op-'));
fs.writeFileSync(path.join(d, 'results.jsonl'), same.map(t => JSON.stringify({ id: 'x', text: t })).join('\n') + '\n');
const run = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/opening.js'), d], { encoding: 'utf8' });
ok(run.status === 1 && /开头句式重复预警/.test(run.stdout), '7 命令行读结果目录，预警退出码 1');
fs.writeFileSync(path.join(d, 'results.jsonl'), varied.map(t => JSON.stringify({ id: 'x', text: t })).join('\n') + '\n');
ok(cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/opening.js'), d], { encoding: 'utf8' }).status === 0, '8 各有开头时退出码 0');
fs.rmSync(d, { recursive: true, force: true });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
