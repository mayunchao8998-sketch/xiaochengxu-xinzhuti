// d2725 · 问088 L255：同一问题多种说法，回答里的关键数集合必须相同。
// 反证：删掉 aieval/tools/paraphrase.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const P = require('./aieval/tools/paraphrase'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const m = (id, q, text) => ({ id, q, text });
let r = P.compare([m('a', 'Φ18 这周毛利多少', '毛利 2.460 万元，毛利率 7.193%。'), m('b', '十八的螺纹钢本周赚了多少', '本周毛利 24600 元，也就是 2.46 万元，毛利率 7.193%。')]);
ok(r.ok && r.keys === 2, '1 两种说法：2.46 万＝24600 元，毛利率相同：一致');
r = P.compare([m('a', '这周毛利多少', '毛利 2.460 万元，毛利率 7.193%。'), m('b', '这周赚了多少', '毛利 3.100 万元，毛利率 7.193%。')]);
ok(!r.ok && r.diffs.length === 2, '2 一个说法给了 3.1 万：不一致，两题各缺对方的数');
r = P.compare([m('a', '这周毛利多少', '毛利 2.460 万元，毛利率 7.193%。'), m('b', '这周赚多少', '毛利 2.460 万元。')]);
ok(!r.ok && /b 缺 7\.193/.test(r.diffs.join()), '3 一个说法漏了毛利率：判不一致，指出缺哪个数');
r = P.compare([m('a', '18 的库存', '库存 18 号规格共 120.5 吨。'), m('b', '库存多少', '库存共 120.5 吨。')]);
ok(r.ok, '4 问句自带的数（18）不算关键数，不因此判不一致');
r = P.compare([m('a', '多少', '共 1 个，0 个异常，120.5 吨。'), m('b', '多少', '120.5 吨。')]);
ok(r.ok, '5 0 和 1 不算关键数');
const res = P.run([{ 组: '毛利', 题: ['a', 'x'] }], { a: m('a', '', '2 吨') });
ok(res[0].ok === false && /不足 2 道/.test(res[0].why) && /^改写一致性「毛利」：可比的题不足 2 道/.test(P.line(res[0])), '6 题目缺了不假装一致');
ok(Array.isArray(JSON.parse(fs.readFileSync(P.GROUPS, 'utf8'))), '7 分组文件存在且是合法 JSON');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-')); fs.mkdirSync(path.join(d, 'transcripts'));
const put = (id, q, text) => fs.writeFileSync(path.join(d, 'transcripts', id + '-0.json'), JSON.stringify({ case: { id, q }, run: { text } }));
put('a', '这周毛利多少', '毛利 2.460 万元。'); put('b', '这周赚多少', '毛利 24600 元。'); put('c', '这周赚了几个', '毛利 3.000 万元。');
const orig = fs.readFileSync(P.GROUPS, 'utf8');
fs.writeFileSync(P.GROUPS, JSON.stringify([{ 组: '甲', 题: ['a', 'b'] }]));
let o = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/paraphrase.js'), d], { encoding: 'utf8' });
const st1 = o.status;
fs.writeFileSync(P.GROUPS, JSON.stringify([{ 组: '乙', 题: ['a', 'c'] }]));
o = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/paraphrase.js'), d], { encoding: 'utf8' });
fs.writeFileSync(P.GROUPS, orig);
ok(st1 === 0 && o.status === 1 && /不一致/.test(o.stdout), '8 命令行：一致组退出码 0，不一致组退出码 1');
fs.rmSync(d, { recursive: true, force: true });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
