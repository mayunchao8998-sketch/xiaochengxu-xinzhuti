// d5420 · 问380 第 5 项：程序批量出题、标准答案程序算（lab/aieval/gen_bulk.js）。只验生成器，不跑真模型。
// 断言：时间词纯函数；同种子两次出卷逐字一致；每个标准数重问 oracle 一致；留出静态检查；题量与维度齐全。
// --bug：把时间词「上月」算错一天 → 区间断言必红；--leak：把一道留出题塞进训练卷 → 静态检查必红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const BUG = process.argv.includes('--bug'), LEAK = process.argv.includes('--leak');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const G = require('./aieval/gen_bulk.js');
const R = (w) => G.resolveRange(w, '2026-09-18');
const fix = BUG ? (r => ({ from: r.from, to: r.to.slice(0, 8) + '30' })) : (r => r);
// 2026-09-18 是周五
ok(JSON.stringify(R('今天')) === '{"from":"2026-09-18","to":"2026-09-18"}', '1 今天');
ok(R('昨天').from === '2026-09-17', '1 昨天');
ok(R('本周').from === '2026-09-14' && R('本周').to === '2026-09-18', '1 本周＝周一到今天');
ok(R('上周').from === '2026-09-07' && R('上周').to === '2026-09-13', '1 上周＝上周一到上周日');
ok(R('本月').from === '2026-09-01', '1 本月');
ok(fix(R('上月')).from === '2026-08-01' && fix(R('上月')).to === '2026-08-31', '1 上月＝8月1日到8月31日');
ok(R('9月1日到9月10日').to === '2026-09-10', '1 明确日期区间');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bulk5420-'));
const run = a => cp.spawnSync('node', [path.join(__dirname, 'aieval/gen_bulk.js'), '--outdir', dir].concat(a), { encoding: 'utf8', timeout: 250000 });
const g1 = run([]); ok(g1.status === 0, '2 出卷成功：' + (g1.stdout || '').trim().split('\n').pop());
const a1 = fs.readFileSync(path.join(dir, 'paperBulk.json'), 'utf8'), h1 = fs.readFileSync(path.join(dir, 'paperBulk.heldout.json'), 'utf8');
const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'bulk5420b-'));
cp.spawnSync('node', [path.join(__dirname, 'aieval/gen_bulk.js'), '--outdir', dir2], { encoding: 'utf8', timeout: 250000 });
ok(a1 === fs.readFileSync(path.join(dir2, 'paperBulk.json'), 'utf8') && h1 === fs.readFileSync(path.join(dir2, 'paperBulk.heldout.json'), 'utf8'), '3 同种子两次出卷逐字一致');
const tr = JSON.parse(a1), he = JSON.parse(h1);
ok(tr.items.length + he.items.length >= 1000, '4 总题量 ≥1000（' + (tr.items.length + he.items.length) + '）');
const grps = new Set(tr.items.concat(he.items).map(i => i.grp));
ok(['批量-库存', '批量-指导价', '批量-出库', '批量-毛利', '批量-口径陷阱', '批量-没数可查'].every(x => grps.has(x)), '5 六个组齐全');
ok(tr.items.concat(he.items).filter(i => i.exp.range).length > 500 && tr.items.concat(he.items).filter(i => i.exp.mustNums).length > 100, '6 带区间、带标准数的题都不少');
if (LEAK) { tr.items.push(he.items[0]); fs.writeFileSync(path.join(dir, 'paperBulk.json'), JSON.stringify(tr)); }
const c = run(['--check']); ok(c.status === 0, '7 留出静态检查：' + (c.stdout || '').trim());
const v = cp.spawnSync('node', [path.join(__dirname, 'aieval/gen_bulk.js'), '--verify'], { encoding: 'utf8', timeout: 280000 });
ok(v.status === 0, '8 复算（盘上卷＝再出一份；标准数重问 oracle；区间复算）：' + (v.stdout || '').trim().split('\n').pop());
ok(!/真调|ANTHROPIC|HUNYUAN|api[_-]?key/i.test(fs.readFileSync(path.join(__dirname, 'aieval/gen_bulk.js'), 'utf8').replace(/真模型|真调/g, '')), '9 生成器不碰 key、不调真模型');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
