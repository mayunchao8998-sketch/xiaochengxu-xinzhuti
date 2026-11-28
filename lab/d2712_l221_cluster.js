// d2712 · 问088 L221：同一场景的多种问法按场景聚类算标准误（改写题不当独立样本）。
// 反证：退回聚类之前的 paired.js 重跑必须变红。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), cp = require('child_process'), fs = require('fs'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const P = require('./aieval/tools/paired');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const row = (id, pass) => ({ id, pass });
// 场景 s1 有 4 种问法，全部从错变对；场景 s2、s3 各 1 题没变。4 个改写题挤在一起，不该当 4 个独立证据
const ids = ['s1-1', 's1-2', 's1-3', 's1-4', 's2-1', 's3-1'];
const before = ids.map(i => row(i, i.startsWith('s1') ? false : true));
const after = ids.map(i => row(i, true));
const r = P.compare(before, after);
const c = P.cluster(r);
ok(P.defaultScene('s1-3') === 's1' && P.defaultScene('profit-v2') === 'profit' && P.defaultScene('ry03') === 'ry', '1 缺省场景名：去掉末尾序号／v序号');
ok(c.scenes === 3, '2 6 题聚成 3 个场景：' + c.scenes);
ok(c.se > r.se, '3 聚类标准误大于把改写题当独立样本的标准误：' + c.se.toFixed(3) + ' > ' + r.se.toFixed(3));
ok(c.lo < r.lo && c.hi > r.hi, '4 聚类后区间更宽，不虚报把握');
const c2 = P.cluster(r, id => 'all');
ok(c2.scenes === 1 && c2.se === 0, '5 自定义场景函数可用；一个场景时标准误无法估计（0），不据此宣称显著');
const same = P.cluster(P.compare(before, before));
ok(same.se === 0 && same.lo === 0, '6 无变化时区间收在 0');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2712-'));
const wr = (f, rows) => fs.writeFileSync(path.join(tmp, f), rows.map(x => JSON.stringify(x)).join('\n') + '\n');
wr('a.jsonl', before); wr('b.jsonl', after);
const res = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/paired.js'), path.join(tmp, 'a.jsonl'), path.join(tmp, 'b.jsonl')], { encoding: 'utf8' });
ok(/按场景聚类：3 个场景/.test(res.stdout) && /不当独立样本/.test(res.stdout), '7 命令行输出聚类行');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
