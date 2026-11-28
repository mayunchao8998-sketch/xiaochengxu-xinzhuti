// d2721 · 问088 L216：回答整句照抄示范库判失分，固定话术豁免。
// 反证：删掉 aieval/tools/copycheck.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const C = require('./aieval/tools/copycheck'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const shots = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/guide_shots.json'), 'utf8'));
const set = C.shotSentences(shots);
ok(set.size > 100, '1 从线上示范库 ' + shots.length + ' 条里切出整句 ' + set.size + ' 句（够多）');
const std = shots[0]['标准回答'];
let r = C.check(std, set);
ok(r.fail && r.rate === 1, '2 整段照抄标准回答：抄袭率 100%，判失分');
r = C.check('这周的毛利是 5.100 万元，按先进先出算。\n营收和成本我已经分别列在下面，请您对照看。\n如果还要看分客户的情况，我可以按客户逐个拆开给您。', set);
ok(!r.fail && r.copied === 0, '3 自己组织的话：抄袭率 0，不失分');
const mixed = std.split('\n').slice(0, 1).join('\n') + '\n这一句是我自己写的内容用来凑足三句话。\n这一句也是我自己另外写的不同内容。\n还有这一句同样是自己组织的语言。';
r = C.check(mixed, set);
ok(r.copied >= 1 && r.copied < r.total && !r.fail, '4 只抄了一句、其余自己写：有记录但不到线，不失分');
const refuse = '这个您看不了，请联系负责的同事处理。';
const set2 = new Set(C.split(refuse));
r = C.check(refuse + refuse + refuse, set2);
ok(r.total === 0 && !r.fail, '5 固定拒答话术豁免：不进分子也不进分母');
r = C.check('太短。' + '。', set);
ok(!r.enough && !r.fail, '6 有效句数不足 3 句不判');
const noExempt = C.check('这个您看不了，请联系负责的同事处理。', new Set(C.split('这个您看不了，请联系负责的同事处理。')));
ok(noExempt.total === 0, '7 豁免是看句子里含固定片段，不是整句相等');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-'));
fs.writeFileSync(path.join(d, 'results.jsonl'), [{ id: 'a', n: 0, text: std }, { id: 'b', n: 0, text: '自己写的完全不同的回答内容。第二句也是自己写的别的话。第三句同样原创不相干的叙述。' }].map(x => JSON.stringify(x)).join('\n') + '\n');
const run = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/copycheck.js'), d], { encoding: 'utf8' });
ok(run.status === 1 && /失分 1 条——a#0/.test(run.stdout), '8 命令行读结果目录：只抓出抄的那条，退出码 1');
fs.rmSync(d, { recursive: true, force: true });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
