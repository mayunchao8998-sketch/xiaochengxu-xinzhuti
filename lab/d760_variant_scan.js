// d760 · 2026-10-04 R11-R5-d54：tools/variant_scan.js 异字形只读盘点演练。
// 全部 FAKE 种子（虚构的公司名、经理名、规格），不读真数据。断言：各类异字形都分进同一组、正常的不误报、只读（导出目录字节不变）、退出码。
// 用法：node lab/d760_variant_scan.js
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const VS = require('../tools/variant_scan.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd760-'));
const O = (customerName, spec, extra) => Object.assign({ customerName, items: [{ spec, weight: 1 }] }, extra || {});
const orders = [
  O('FAKE_甲乙贸易有限公司', 'Φ12×9000', { salesManager: '丙丁', orgUnit: '贸易分公司' }),
  O('FAKE_甲乙贸易有限公司', 'Φ12×9000', { salesManager: '丙丁', orgUnit: '贸易分公司' }),
  O('FAKE_甲乙贸易有限公司', 'Φ12×9000', { salesManager: '丙丁', orgUnit: '贸易分公司' }),
  // 空格（半角、全角）
  O('FAKE_甲乙 贸易有限公司', 'Φ12×9000', { salesManager: '丙 丁', orgUnit: '贸易 分公司' }),
  O('FAKE_甲乙　贸易有限公司', 'Φ12×9000'),
  // 全角半角：括号、字母数字
  O('戊己（北京）有限公司', 'HRB400E Φ16×9000'), O('戊己(北京)有限公司', 'HRB400E Φ16×9000'), O('戊己【北京】有限公司', 'HRB400E Φ16×9000'),
  O('ＡＢＣ商贸', 'ＨＲＢ４００Ｅ Φ18×9000'), O('ABC商贸', 'HRB400E Φ18×9000'),
  // Φ φ ф ∅ 与 x × *
  O('庚辛商贸', 'φ20x9000'), O('庚辛商贸', 'ф20*9000'), O('庚辛商贸', 'Φ20×9000'), O('庚辛商贸', '∅20X9000'),
  // 繁简
  O('壬癸鋼鐵貿易公司', 'Φ25×9000', { salesManager: '子丑', orgUnit: '電商分公司' }), O('壬癸钢铁贸易公司', 'Φ25×9000', { salesManager: '子丑', orgUnit: '电商分公司' }),
  // 同音近形（内置：己已巳）
  O('FAKE_寅卯己业公司', 'Φ28×9000'), O('FAKE_寅卯已业公司', 'Φ28×9000'),
  // 正常、各不相同：不应误报
  O('辰巳商贸', 'Φ32×9000', { salesManager: 'FAKE_午未', orgUnit: '租赁分公司' }), O('申酉商贸', 'Φ36×9000', { salesManager: 'FAKE_戌亥', orgUnit: '集采分公司' }),
  // 英文名里的 x、* 不许按乘号归并
  O('Max Trading', 'Φ40×9000'), O('Ma Trading', 'Φ40×9000'), O('Ma*Trading', 'Φ40×9000'),
  // 非四类字段不扫
  { note: '备注 a x b', remark: 'a×b' }
];
fs.writeFileSync(path.join(dir, 'orders.json'), JSON.stringify(orders));
fs.writeFileSync(path.join(dir, 'wrap.json'), JSON.stringify({ plans: [{ customerName: 'FAKE_甲乙贸易有限公司', items: [{ spec: 'Φ12×9000' }] }] }));
const snap = () => fs.readdirSync(dir).sort().map(f => f + ':' + crypto.createHash('sha1').update(fs.readFileSync(path.join(dir, f))).digest('hex')).join('|');
const before = snap();

const vals = [];
(function walk(v, f) { if (Array.isArray(v)) v.forEach(x => walk(x, f)); else if (v && typeof v === 'object') Object.keys(v).forEach(k => { if (typeof v[k] === 'string') vals.push({ field: k, value: v[k] }); else walk(v[k], k); }); })([orders]);
const rep = VS.scan(vals);
const grp = (cat, any) => rep.groups.find(g => g.category === cat && g.variants.some(v => v.raw === any));
const raws = g => g ? g.variants.map(v => v.raw) : [];
const has = (g, list) => !!g && list.every(x => raws(g).indexOf(x) >= 0);

console.log('\n══ 分组 ══');
ok(has(grp('customer', 'FAKE_甲乙 贸易有限公司'), ['FAKE_甲乙贸易有限公司', 'FAKE_甲乙 贸易有限公司', 'FAKE_甲乙　贸易有限公司']), '空格（半角、全角）并入同一组');
ok(has(grp('manager', '丙 丁'), ['丙丁', '丙 丁']), '业务经理名空格并组');
ok(has(grp('unit', '贸易 分公司'), ['贸易分公司', '贸易 分公司']), '单位名空格并组');
ok(has(grp('customer', '戊己(北京)有限公司'), ['戊己（北京）有限公司', '戊己(北京)有限公司', '戊己【北京】有限公司']), '括号全半角、方括号并组');
ok(has(grp('customer', 'ＡＢＣ商贸'), ['ＡＢＣ商贸', 'ABC商贸']), '字母全角半角并组');
ok(has(grp('spec', 'ＨＲＢ４００Ｅ Φ18×9000'), ['ＨＲＢ４００Ｅ Φ18×9000', 'HRB400E Φ18×9000']), '规格全角半角并组');
ok(has(grp('spec', 'φ20x9000'), ['φ20x9000', 'ф20*9000', 'Φ20×9000', '∅20X9000']), '规格 Φ φ ф ∅ 与 x × * X 并组');
ok(has(grp('customer', '壬癸鋼鐵貿易公司'), ['壬癸鋼鐵貿易公司', '壬癸钢铁贸易公司']), '客户名繁简并组');
ok(has(grp('unit', '電商分公司'), ['電商分公司', '电商分公司']), '单位名繁简并组');
ok(has(grp('customer', 'FAKE_寅卯己业公司'), ['FAKE_寅卯己业公司', 'FAKE_寅卯已业公司']), '同音近形（己/已）并组');
const g1 = grp('customer', 'FAKE_甲乙贸易有限公司');
ok(g1 && g1.variants[0].raw === 'FAKE_甲乙贸易有限公司' && g1.variants[0].count === 3, '组内按出现次数排序，最常见的排第一（3 次）');
ok(g1 && g1.variants.find(v => v.raw === 'FAKE_甲乙 贸易有限公司').reasons.indexOf('空格') >= 0, '差异原因写明「空格」');
ok(grp('spec', 'φ20x9000').variants.find(v => v.raw === 'ф20*9000').reasons.join().indexOf('Φ类') >= 0, '差异原因写明「Φ类」');

console.log('\n══ 不误报 ══');
const flat = rep.groups.map(g => raws(g)).reduce((a, b) => a.concat(b), []);
['辰巳商贸', '申酉商贸', 'FAKE_午未', 'FAKE_戌亥', '租赁分公司', '集采分公司', 'Φ32×9000', 'Φ36×9000'].forEach(x => ok(flat.indexOf(x) < 0, '正常值「' + x + '」不在任何异字形组'));
ok(flat.indexOf('Max Trading') < 0 && flat.indexOf('Ma Trading') < 0 && flat.indexOf('Ma*Trading') < 0, '英文名里的 x、* 不按乘号归并（客户名不套规格规则）');
ok(!rep.groups.some(g => g.variants.some(v => /a.?b/.test(v.raw))), '非四类字段（备注）不扫');
ok(rep.groups.filter(g => g.category === 'customer').length === 5, '客户名恰好 5 组（FAKE_甲乙、戊己、ABC、壬癸、FAKE_寅卯）');

console.log('\n══ 命令行 ══');
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'd760w-')), cwd2 = fs.mkdtempSync(path.join(os.tmpdir(), 'd760x-'));   // cwd 当 TMPDIR，cwd2 当进程工作目录
const run = (args, wd) => cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'variant_scan.js')].concat(args), { encoding: 'utf8', cwd: wd || cwd2, env: Object.assign({}, process.env, { TMPDIR: cwd }) });   // TMPDIR 指到测试目录，看默认报告落哪
const mode = f => (fs.statSync(f).mode & 0o777).toString(8);
let r = run([dir]);
ok(r.status === 3 && /摘要/.test(r.stdout), '有异字形组：退出码 3，stdout 出摘要');
ok(!/FAKE_甲乙|戊己|壬癸|FAKE_寅卯|ABC|丙丁/.test(r.stdout), 'stdout 摘要里没有任何原串（客户名、经理名）');
const dflt = fs.readdirSync(cwd).filter(f => /^variant_scan_report-.*\.txt$/.test(f));
ok(dflt.length === 1 && mode(path.join(cwd, dflt[0])) === '600', '缺省把报告写进系统临时目录（os.tmpdir()），权限 600');
ok(fs.readdirSync(cwd2).length === 0, '默认报告不写进当前目录（工作目录里什么都没有）');
ok(dflt.length === 1 && /FAKE_甲乙/.test(fs.readFileSync(path.join(cwd, dflt[0]), 'utf8')), '完整报告在文件里（含原串）');
const out = path.join(os.tmpdir(), 'd760-report-' + process.pid + '.txt');
r = run([dir, '--out', out]); ok(r.status === 3 && fs.existsSync(out) && mode(out) === '600', '--out 写文件，权限 600');
r = run([dir, '--out', out]); ok(r.status === 1 && /已存在/.test(r.stderr), '报告文件已存在不覆盖（退出码 1）');
r = run([dir, '--out', out, '--force']); ok(r.status === 3 && mode(out) === '600', '--force 才覆盖，覆盖后权限仍 600');
r = run([dir, '--out', path.join(dir, 'x.txt')]); ok(r.status === 1 && /导出目录/.test(r.stderr), '报告不许写进导出目录');
const lnk = path.join(cwd2, 'lnk'); fs.symlinkSync(dir, lnk);
r = run([dir, '--out', path.join(lnk, 'y.txt')]); ok(r.status === 1 && /导出目录/.test(r.stderr) && !fs.existsSync(path.join(dir, 'y.txt')), '经符号链接指进导出目录：同样拒绝（realpath）');
r = run([lnk, '--out', path.join(dir, 'z.txt')]); ok(r.status === 1 && /导出目录/.test(r.stderr), '导出目录给的是符号链接、报告写真实路径：拒绝');
const upper = dir.replace(/d760-[A-Za-z0-9]+$/, m => m.toUpperCase());
if (upper !== dir && fs.existsSync(upper)) { r = run([dir, '--out', path.join(upper, 'w.txt')]); ok(r.status === 1 && /导出目录/.test(r.stderr) && !fs.existsSync(path.join(dir, 'w.txt')), '大小写不同的路径写进导出目录：拒绝（小写比较）'); }
else ok(true, '（本文件系统大小写敏感，跳过大小写用例）');
// 返修四：--out 是指向导出文件的符号链接 / 硬链接，不得覆盖源文件
const srcFile = path.join(dir, fs.readdirSync(dir).filter(f => /\.json$/.test(f)).sort()[0]), srcBytes = fs.readFileSync(srcFile);
const outd = fs.mkdtempSync(path.join(os.tmpdir(), 'd760o-'));
fs.symlinkSync(srcFile, path.join(outd, 'sl.txt'));
r = run([dir, '--out', path.join(outd, 'sl.txt'), '--force']); ok(r.status === 1 && Buffer.compare(fs.readFileSync(srcFile), srcBytes) === 0, '--out 是指向导出文件的符号链接（加 --force 也一样）：拒绝，源文件字节不变');
r = run([dir, '--out', path.join(outd, 'sl.txt')]); ok(r.status === 1 && Buffer.compare(fs.readFileSync(srcFile), srcBytes) === 0, '  不加 --force：同样拒绝');
const other = path.join(outd, 'other.txt'); fs.writeFileSync(other, 'KEEP'); fs.symlinkSync(other, path.join(outd, 'sl2.txt'));
r = run([dir, '--out', path.join(outd, 'sl2.txt'), '--force']); ok(r.status === 1 && /符号链接|导出目录/.test(r.stderr) && fs.readFileSync(other, 'utf8') === 'KEEP', '--out 是指向导出目录外某文件的符号链接：拒绝，目标内容不变');
fs.symlinkSync(path.join(outd, 'nonexist.txt'), path.join(outd, 'dangling.txt'));
r = run([dir, '--out', path.join(outd, 'dangling.txt'), '--force']); ok(r.status === 1 && !fs.existsSync(path.join(outd, 'nonexist.txt')), '--out 是悬空符号链接：拒绝，不顺着链接新建文件');
fs.linkSync(other, path.join(outd, 'hard.txt'));
r = run([dir, '--out', path.join(outd, 'hard.txt'), '--force']); ok(r.status === 1 && /硬链接/.test(r.stderr) && fs.readFileSync(other, 'utf8') === 'KEEP', '--out 是硬链接（链接数 > 1）：拒绝，共享 inode 内容不变');
fs.rmSync(outd, { recursive: true, force: true });
const arr = fs.mkdtempSync(path.join(os.tmpdir(), 'd760a-'));
fs.writeFileSync(path.join(arr, 'a.json'), JSON.stringify([{ customer: ['FAKE_阿 贸易', 'FAKE_阿贸易'] }]));
r = run([arr]); ok(r.status === 3, '数组里的字符串元素也扫（customer:[...] 两个异写并成一组，退出码 3）');
fs.rmSync(arr, { recursive: true, force: true });
ok(/^variant_scan_report-\*/m.test(fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8')), '.gitignore 有 variant_scan_report-*');
const jout = path.join(os.tmpdir(), 'd760-json-' + process.pid + '.json');
r = run([dir, '--json', '--out', jout]); let j; try { j = JSON.parse(fs.readFileSync(jout, 'utf8')); } catch (e) {}
ok(r.status === 3 && !!j && j.groups.length === rep.groups.length && mode(jout) === '600' && !/FAKE_甲乙/.test(r.stdout), '--json 同样写文件、权限 600、stdout 只摘要');
const clean = fs.mkdtempSync(path.join(os.tmpdir(), 'd760c-'));
fs.writeFileSync(path.join(clean, 'a.json'), JSON.stringify([O('辰巳商贸', 'Φ32×9000'), O('申酉商贸', 'Φ36×9000')]));
r = run([clean]); ok(r.status === 0 && /异字形组 0 组/.test(r.stdout), '干净数据：退出码 0');
r = run([path.join(os.tmpdir(), 'd760-不存在')]); ok(r.status === 1, '目录不存在：退出码 1');
const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'd760e-')); r = run([empty]); ok(r.status === 1 && /没有 .json/.test(r.stderr), '空目录：退出码 1，不当通过');
fs.writeFileSync(path.join(empty, 'broken.json'), '{"customerName":"FAKE_SECRET_NAME" "x"'); r = run([empty]);
ok(r.status === 1 && /读不了/.test(r.stderr) && /字符位置/.test(r.stderr) && r.stderr.indexOf('FAKE_SECRET_NAME') < 0 && r.stderr.indexOf('broken.json') < 0 && /file-[0-9a-f]{16}/.test(r.stderr), '坏 JSON：退出码 1，只报文件名的哈希和字符位置，不带原文片段、不带真实文件名');
ok(snap() === before, '只读：导出目录文件字节不变');

[dir, clean, empty, cwd, cwd2].forEach(d => fs.rmSync(d, { recursive: true, force: true })); [out, jout].forEach(f => { try { fs.unlinkSync(f); } catch (e) {} });
console.log('\n' + (bad ? '❌ d760 有 ' + bad + ' 处不对' : '✅ d760 异字形盘点工具全部通过'));
process.exit(bad ? 1 : 0);
