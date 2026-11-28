// d445 · 2026-09-27 U14（第十一轮落实单；Codex X20）：H4 影子对比 tools/h4_shadow.js
// 桩库 + 临时目录：结果存 <root>/YYYYMMDD/，当天跑第二次不覆盖（另起 -2）；有效日.csv 只追加；
// 退出 0 计有效日、退出 3（有差异待签认）不计、退出 2（读不全 / 两遍不一致）不计且写触发 H5；有效日计 N/7 从当天往前连续数、缺跑的日子列出；
// 只读、源码无写库调用、不设密钥退出 1
const path = require('path'), fs = require('fs'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const db = require('wx-server-sdk').database();
const H4 = require('../tools/h4_shadow.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__missing = []; S.__throwNth = null;
  S.orders = [{ _id: 'RK-1', code: 'RK-1', mode: 'in', ticketNo: 'SFN001', date: '2026-09-20', photos: ['cloud://env/p.jpg'], items: [{ spec: 'Φ14×9000', pieces: 10, weight: 20 }], plate: '晋M12345', driverPhone: '10000000009' }];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.diff_cases = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 4800000 }];
}
const sheet = w => ({ file: 't.xlsx', sha256: 'aa', mtime: '', unreadable: [], prepaid: 4800000, out_rows: [],
  in_rows: [{ row: 2, ticket: 'SFN001', date: '2026-09-20', spec: 'Φ14×9000', pieces: 10, weight: w === undefined ? 20 : w }] });
const logOf = root => fs.readFileSync(path.join(root, '有效日.csv'), 'utf8');
(async () => {
  console.log('\n【d445】U14 H4 影子对比');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'd445-'));
  seed();
  const before = JSON.stringify(S);
  const a = await H4.run(db, { day: '20260920', root: root, e6: { sheet: sheet() } });
  ok(JSON.stringify(S) === before, '★ 445-1 跑完桩库一条没变（只读）');
  const d1 = fs.readdirSync(path.join(root, '20260920')).sort();
  ok(a.exit === 0 && a.valid && d1.join(' ') === 'h4-客户存货.csv h4-差异清单.csv h4-当日结论.txt h4-汇总.txt', '★ 445-2 对齐：退出 0、计有效日，结果落 <root>/20260920/ 四个文件（' + d1.join(' ') + '）');
  ok(/有效日计,1\/7/.test(a.text) && /交审核：H4 第 20260920 天  跑完、读数全、差异 0（有效日计 1\/7）/.test(a.text) && !/H5/.test(a.text), '★ 445-3 当日结论：有效日计 1/7、交审核一行，不触发 H5');
  const log1 = logOf(root);
  ok(log1.charCodeAt(0) === 0xFEFF && /^﻿日期,有效日,退出码,说明,写入文件,登记时刻\n20260920,是,0,/.test(log1), '445-4 有效日.csv 带 BOM 表头、登记一行');
  const f1 = fs.readFileSync(path.join(root, '20260920', 'h4-汇总.txt'), 'utf8');
  // 当天再跑一次：不覆盖，另起 -2
  const b = await H4.run(db, { day: '20260920', root: root, e6: { sheet: sheet() } });
  const d2 = fs.readdirSync(path.join(root, '20260920'));
  ok(d2.length === 8 && d2.indexOf('h4-汇总-2.txt') >= 0 && d2.indexOf('h4-当日结论-2.txt') >= 0 && fs.readFileSync(path.join(root, '20260920', 'h4-汇总.txt'), 'utf8') === f1, '★ 445-5 当天第二次跑不覆盖：原文件原样，新结果另起 -2（' + d2.length + ' 个文件）');
  const log2 = logOf(root);
  ok(log2.indexOf(log1) === 0 && log2.split('\n').filter(Boolean).length === 3 && b.tally.n === 1, '★ 445-6 有效日.csv 只追加（前文不动、多一行；同一天跑两次仍算 1 天）');
  // 第二天有差异：退出 3 不计
  const c = await H4.run(db, { day: '20260921', root: root, e6: { sheet: sheet(19) } });
  ok(c.exit === 3 && !c.valid && /20260921,否,3,有差异待签认（\d+ 条），签认后另跑/.test(logOf(root)) && /有效日计,0\/7/.test(c.text) && /差异 \d+ 条待签认（有效日计 0\/7）/.test(c.text) && !/H5/.test(c.text), '★ 445-7 有差异：退出 3、当天不计有效日（签认后另跑），连续数断成 0/7');
  // 第三天读不全：退出 2、触发 H5
  S.__throwOn = { orders: 'timeout (d445)' };
  const d = await H4.run(db, { day: '20260922', root: root, e6: { sheet: sheet() } });
  S.__throwOn = null;
  ok(d.exit === 2 && !d.valid && /20260922,否,2,没跑完或读不全：没读出来 2 条，触发 H5/.test(logOf(root)) && /H5,当天不算有效日，按 H5 处理/.test(d.text) && /作废重跑（有效日计 0\/7）/.test(d.text), '★ 445-8 读不全：退出 2、不计有效日、写触发 H5');
  // 两遍之间有人写：作废
  const e = await H4.run(db, { day: '20260923', root: root, e6: { sheet: sheet(), between: async () => { S.orders[0].items[0].weight = 20.1; } } });
  ok(e.exit === 2 && /两遍读数不一致（orders）/.test(logOf(root)), '★ 445-9 两遍读数不一致：退出 2、不计（不拿不同时刻硬凑）');
  // scan 本身抛错：照样登记当天
  seed();
  const f = await H4.run({ collection: () => { throw new Error('网络断了'); }, command: {} }, { day: '20260924', root: root, e6: { sheet: sheet() } });
  ok(f.exit === 2 && /20260924,否,2,没跑完或读不全：网络断了，触发 H5/.test(logOf(root)), '445-10 取数中途抛错：当天照样登记、不计、触发 H5');
  // 连续有效日与缺跑
  seed();
  for (const dd of ['20260925', '20260926']) await H4.run(db, { day: dd, root: root, e6: { sheet: sheet() } });
  const g = await H4.run(db, { day: '20260927', root: root, e6: { sheet: sheet() } });
  ok(g.tally.n === 3 && /有效日计,3\/7/.test(g.text) && /最近 7 天缺跑,无/.test(g.text), '★ 445-11 连续三天有效：有效日计 3/7；前 6 天都跑过，缺跑无');
  const h = await H4.run(db, { day: '20261001', root: root, e6: { sheet: sheet() } });
  ok(h.tally.n === 1 && /最近 7 天缺跑,20260928 20260929 20260930/.test(h.text), '★ 445-12 中间断三天：连续数从 1 起，缺跑日期列出（' + h.tally.miss.join(' ') + '）');
  const t7 = H4.tally(['0925', '0926', '0927', '0928', '0929', '0930', '1001', '1002'].map(x => ({ day: '2026' + x, valid: true })), '20261002');
  ok(t7.n === 7 && !t7.miss.length, '445-13 连续八天有效：封顶 7/7');
  ok(H4.tally([{ day: '20260930', valid: true }, { day: '20261001', valid: true }], '20261001').n === 2 && H4.tally([{ day: '20260930', valid: true }], '20261001').n === 0, '445-14 当天没有效就是 0（不往前借）；跨月连续照算');
  // putNew
  const pd = fs.mkdtempSync(path.join(os.tmpdir(), 'd445p-'));
  const n1 = H4.putNew(pd, 'x.txt', 'A'), n2 = H4.putNew(pd, 'x.txt', 'B'), n3 = H4.putNew(pd, 'x.txt', 'C');
  ok(n1 === 'x.txt' && n2 === 'x-2.txt' && n3 === 'x-3.txt' && fs.readFileSync(path.join(pd, 'x.txt'), 'utf8') === 'A', '★ 445-15 同名写入依次 -2、-3，首份不被覆盖');
  const all = fs.readdirSync(root).filter(x => /^\d{8}$/.test(x)).map(dd => fs.readdirSync(path.join(root, dd)).map(f => fs.readFileSync(path.join(root, dd, f), 'utf8')).join('')).join('') + logOf(root);
  ok(!/晋M12345|10000000009|cloud:\/\//.test(all), '445-16 落盘文件不出车牌、电话、照片链接');
  // 源码只读、不设密钥退出 1
  const src = fs.readFileSync(path.join(__dirname, '../tools/h4_shadow.js'), 'utf8').replace(/\/\/[^\n]*/g, '');
  ok(!/\.(add|update|set|remove|delete)\s*\(/.test(src) && !/wx-server-sdk/.test(src) && !/writeFileSync\([^)]*\)(?![^\n]*flag: 'wx')/.test(src.replace(/writeFileSync\(path\.join\(dir, f\), text, \{ flag: 'wx' \}\)/, '')), '★ 445-17 源码没有写库调用；写文件只有 wx（不覆盖）和 appendFileSync（只追加）');
  const env = Object.assign({}, process.env); delete env.TENCENTCLOUD_SECRETID; delete env.TENCENTCLOUD_SECRETKEY; delete env.SCAN_TEST_SDK;
  const x = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/h4_shadow.js'), '--env', 'x', '--xlsx', '/nonexistent.xlsx', '--root', path.join(pd, 'r')], { env: env, encoding: 'utf8' });
  ok(x.status === 1 && /用法/.test(x.stderr) && !fs.existsSync(path.join(pd, 'r')), '445-18 不设密钥：打用法、退出码 1、不建目录（' + x.status + '）');
  const y = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/h4_shadow.js'), '--env', 'x', '--xlsx', 'a.xlsx', '--day', '2026-09-27'], { env: env, encoding: 'utf8' });
  ok(y.status === 1 && /用法/.test(y.stderr), '445-19 日期格式不对：打用法、退出码 1');
  fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(pd, { recursive: true, force: true });
  console.log(bad ? '❌ d445 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d445 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
