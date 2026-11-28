// d488 · V1-1 共享函数契约（2026-10-02 审核派活第一批第 3 件）：北京日序、规格键、金额到分
// 正本 shared/{bjday,speckey,cents}.js；镜像由 tools/gen_shared.py 生成到前端 + 五个云函数，preflight【七十六】比 SHA。
// 本演练：①～③ 三个函数的契约（异常输入、跨日、月末、闰年、UTC−8 / +8 / +12 三个进程时区各跑一遍、金额逐行到分、分批成本累计分配总分守恒）；
//         ④ 18 份镜像逐份 require，同一组输入输出和正本一模一样；生成脚本 --check 过。
// 反证：M1 日序改用本地时区切日 → UTC−8、UTC+12 两遍都红；M2 分批成本逐批各自四舍五入 → 守恒红；
//       M3 规格键漏掉西里尔 х → 红；M4 金额认不出时当 0 → 红；
//       M5 去掉 1e12 分上限、M6 一行金额不核安全整数、M7 逗号不核千分位（b67f132 审查员补的三处）→ 各自红；
//       M8 取整换回 toPrecision(12)（10-02 审核 E4：'12.344999999999' 进成 1235）→ 红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D488_MUT || '';
const TZS = [['Etc/GMT+8', 'UTC−8', 480], ['Asia/Shanghai', 'UTC+8', -480], ['Etc/GMT-12', 'UTC+12', -720]];
if (!process.env.D488_CHILD) {
  let FAIL = 0;
  const run = (mut, tz) => { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D488_CHILD: '1', D488_MUT: mut, TZ: tz }), encoding: 'utf8' }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
  for (const [tz, tag] of TZS) {
    console.log('\n════ 进程时区 ' + tag + '（TZ=' + tz + '）════');
    const b = run('', tz); process.stdout.write(b.out); if (b.code !== 0) FAIL++;
  }
  console.log('\n══ 反证 ══');
  for (const [m, tz, tag] of [['M1', 'Etc/GMT+8', '日序改用本地时区切日（UTC−8）'], ['M1', 'Etc/GMT-12', '日序改用本地时区切日（UTC+12）'],
    ['M2', 'Asia/Shanghai', '分批成本逐批各自四舍五入'], ['M3', 'Asia/Shanghai', '规格键漏掉西里尔 х'], ['M4', 'Asia/Shanghai', '金额认不出时当 0'],
    ['M5', 'Asia/Shanghai', '去掉 1e12 分上限'], ['M6', 'Asia/Shanghai', '一行金额不核安全整数'], ['M7', 'Asia/Shanghai', '逗号不核千分位、全部去掉'],
    ['M8', 'Asia/Shanghai', '取整换回 toPrecision(12)']]) {
    const r = run(m, tz); const red = (r.out.match(/❌/g) || []).length; const miss = /RESULT id=0/.test(r.out);
    console.log((red > 0 && !miss ? '  ✅ ' : '  ❌ ') + m + ' ' + tag + '：' + (miss ? '没找到要改的那行' : red + ' 条红'));
    if (!(red > 0) || miss) FAIL++;
  }
  console.log(FAIL ? '\n❌ d488 有 ' + FAIL + ' 处不对' : '\n✅ d488 全过');
  process.exit(FAIL ? 1 : 0);
}

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const SH = n => path.join(ROOT, 'shared', n);
const tmp = [];
process.on('exit', () => tmp.forEach(f => { try { fs.unlinkSync(f); } catch (e) {} }));
// 反证：把正本拷一份 .d488- 改一处再 require，退出时删
function load(name, a, b) {
  if (!a) return require(SH(name));
  const s = fs.readFileSync(SH(name), 'utf8');
  console.log('RESULT id=' + (s.indexOf(a) >= 0 ? 1 : 0));
  const f = path.join(__dirname, '.d488-' + name); fs.writeFileSync(f, s.rg(a, b)); tmp.push(f);
  return require(f);
}
const D = MUT === 'M1' ? load('bjday.js', 'return isFinite(ms) ? Math.floor((ms + BJ) / DAY) : NaN;', 'return isFinite(ms) ? Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / DAY) : NaN;') : load('bjday.js');
const K = MUT === 'M3' ? load('speckey.js', ".replace(/[×xXхХ*]/g, '×')", ".replace(/[×xX*]/g, '×')") : load('speckey.js');
const C = MUT === 'M2' ? load('cents.js', 'return (s * (mulDiv(at, before + take, W) - mulDiv(at, before, W))) || 0;', 'return (s * mulDiv(at, take, W)) || 0;')
  : MUT === 'M4' ? load('cents.js', 'function toCents(x) { const s = dec(x); if (!s) return null;', 'function toCents(x) { const s = dec(x); if (!s) return 0;')
  : MUT === 'M5' ? load('cents.js', 'const MAXC = 1e12;', 'const MAXC = Infinity;')
  : MUT === 'M6' ? load('cents.js', '  return isInt(r) ? r : null;\n', '  return r;\n')
  : MUT === 'M7' ? load('cents.js', "if (!/^[+-]?\\d{1,3}(,\\d{3})+(\\.\\d*)?$/.test(s)) return ''; ", '')
  : MUT === 'M8' ? load('cents.js', 'function roundAt(s, k) {\n', 'function roundAt(s, k) {\n  if (1) { const v = Number(s); return Math.round(Number((Math.abs(v) * Math.pow(10, k)).toPrecision(12))) * (v < 0 ? -1 : 1) || 0; }\n') : load('cents.js');

const tz = TZS.find(t => t[0] === process.env.TZ);
ok(!!tz && new Date(Date.UTC(2026, 9, 2)).getTimezoneOffset() === tz[2], '进程时区真的生效（getTimezoneOffset = ' + new Date(Date.UTC(2026, 9, 2)).getTimezoneOffset() + '）');

console.log('\n══ ① 北京日序 ══');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cases1 = [
  ['2026-10-01T15:59:59.999Z', '2026-10-01', '跨日前一毫秒（北京 23:59:59.999）'], ['2026-10-01T16:00:00Z', '2026-10-02', '跨日（北京 00:00）'],
  ['2026-01-31T16:00:00Z', '2026-02-01', '月末跨月'], ['2026-02-28T16:00:00Z', '2026-03-01', '平年二月末'], ['2028-02-28T16:00:00Z', '2028-02-29', '闰年 2 月 29 日'],
  ['2026-12-31T16:00:00Z', '2027-01-01', '年末跨年'], ['2026-10-02T00:30:00+08:00', '2026-10-02', '带 +08:00'], ['2026-10-01T20:00:00-08:00', '2026-10-02', '带 −08:00（UTC 次日 04:00）'],
  ['2026-10-02T12:00:00+12:00', '2026-10-02', '带 +12:00'], ['2026-10-02', '2026-10-02', '已是业务日期原样回'], ['2026-10-02 08:00:00+0800', '2026-10-02', '空格分隔 + 无冒号时区'],
];
for (const [i, w, m] of cases1) ok(D.bjDay(i) === w, m + '：' + i + ' → ' + D.bjDay(i));
ok(D.bjDay(new Date('2026-10-01T16:00:00Z')) === '2026-10-02' && D.bjDay(Date.parse('2026-10-01T15:59:59Z')) === '2026-10-01', 'Date 对象、毫秒数同口径');
const now = Date.now();
ok(D.bjDay(now) === new Date(now + 8 * 3600000).toISOString().slice(0, 10), '当前时刻按 UTC+8 切日，和进程时区无关');
const bad1 = [null, undefined, NaN, Infinity, '', true, {}, 'abc', '2026-02-30', '2026-13-01', '2026-10-02 08:00', '2026-10-02T08:00:00', '20261002', 1e20];
ok(bad1.every(x => D.bjDay(x) === '' && D.bjMonth(x) === '' && isNaN(D.bjDayNo(x))), '异常输入（null、NaN、空串、布尔、对象、不存在的日子、不带时区的时间串、超界数）一律回空 / NaN，不当今天');
ok(D.bjDayNo('2026-10-02') - D.bjDayNo('2026-10-01') === 1 && D.bjDayNo('2026-03-01') - D.bjDayNo('2026-02-28') === 1 && D.bjDayNo('2028-03-01') - D.bjDayNo('2028-02-28') === 2, '日序相邻差 1，闰年二月多一天');
ok(['1970-01-01', '2026-02-28', '2028-02-29', '2026-12-31'].every(d => D.dayOfNo(D.bjDayNo(d)) === d) && D.bjDayNo('1970-01-01') === 0, '日序 ↔ 日期往返一致，1970-01-01 = 0');
ok(D.addDays('2026-01-31', 1) === '2026-02-01' && D.addDays('2026-03-01', -1) === '2026-02-28' && D.addDays('2028-03-01', -1) === '2028-02-29' && D.addDays('2026-12-31', 1) === '2027-01-01' && D.addDays('2026-10-02', 30) === '2026-11-01',
  'addDays 跨月、跨年、闰年');
ok(D.addDays('2026-02-30', 1) === '' && D.addDays('2026-10-01', 1.5) === '' && D.addDays('2026-10-01', NaN) === '' && D.addDays(null, 1) === '', 'addDays 参数不对回空');
ok(D.bjMonth('2026-10-31T16:00:00Z') === '2026-11' && D.bjMonth('2026-10-31T15:59:59Z') === '2026-10', '月份按北京切（月末最后一刻 / 次月第一刻）');
ok(D.ymdOk('2028-02-29') && !D.ymdOk('2026-02-29') && !D.ymdOk('2026-1-1') && !D.ymdOk(20261001), 'ymdOk 只认真实存在的 YYYY-MM-DD');

console.log('\n══ ② 规格键 ══');
const v32 = ['Φ32×12000', 'Ф32х12000', 'φ32x12000mm', 'Φ３２×１２０００', ' Φ32 * 12000 ', 'Φ32Х12000', 'Φ32×12米', '⌀32X12000MM'];
ok(v32.every(s => K.specKey(s) === 'Φ32×12000'), '希腊 / 西里尔 Φ、x/X/х/Х/*、全角、空白、mm、短显示「12米」全归一到 Φ32×12000');
ok(K.specKey('盘螺Φ8') === '盘螺Φ8' && K.specKey('盘螺φ8') === '盘螺Φ8', '盘螺无定尺不动');
ok([null, undefined, {}, [], true].every(x => K.specKey(x) === '') && !K.sameSpec('', '') && !K.sameSpec(null, null), '异常输入回空；两边都空不算同一规格');
const SP = require(path.join(ROOT, 'miniprogram/utils/specs.js'));
const corpus = SP.SPEC_NAMES.concat(SP.SPEC_NAMES.map(s => s.replace('Φ', 'Ф').replace('×', 'х')), SP.SPEC_NAMES.map(s => ' ' + s.toLowerCase() + 'mm '));
ok(corpus.every(s => K.specKey(s) === SP.normSpec(s)), '不带「米」的 ' + corpus.length + ' 个串，键和现行 normSpec 完全一致（换上去不改匹配结果）');
ok(corpus.concat(v32).every(s => K.specKey(K.specKey(s)) === K.specKey(s)), '幂等');
ok(SP.SPEC_NAMES.every(s => K.sameSpec(s, SP.specShort(s))), '短显示串（×9米）和原串是同一规格');

console.log('\n══ ③ 金额到分 ══');
ok(C.toCents(1.005) === 101 && C.toCents(2.675) === 268 && C.toCents(0.015) === 2 && C.toCents(-0.005) === -1 && C.toCents('1,234.56') === 123456 && C.toCents('0') === 0 && Object.is(C.toCents(-0.001), 0),
  '四舍五入远离零，浮点尾巴（1.005、2.675）不吃亏，千分位串可读，−0 归 0');
ok([null, undefined, '', ' ', 'abc', '1.2.3', NaN, Infinity, -Infinity, true, {}, []].every(x => C.toCents(x) === null && C.toMilli(x) === null), '认不出回 null，不当 0');
const PR = require(path.join(ROOT, 'miniprogram/utils/price.js'));
// BigInt 精确四舍五入远离零（十进制串 s，保留 k 位小数），独立于正本的写法，用来判谁对
const exactAt = (s, k) => { const sg = s[0] === '-', t = s.replace(/^[+-]/, ''), d = t.indexOf('.'), ip = d < 0 ? t : t.slice(0, d), fp = d < 0 ? '' : t.slice(d + 1);
  const sc = BigInt(10) ** BigInt(fp.length), q = (BigInt(ip + fp || '0') * BigInt(2) * (BigInt(10) ** BigInt(k)) + sc) / (BigInt(2) * sc), n = Number(q); return n === 0 ? 0 : (sg ? -n : n); };
// 和现行 price.r2 比：一致，或不一致时 toCents 等于精确值（r2 的 toPrecision(12) 在 1e8 元以上会误进，10-02 E4 起正本不跟它错）
const vsR2 = (gen, tag) => { let same = 0, r2bad = 0, wrong = ''; for (let i = 0; i < 20000; i++) { const v = gen(i); if (v === null) continue; const c = C.toCents(v), r = Math.round(PR.r2(v) * 100);
    if (c === r) same++; else if (c === exactAt(String(v), 2)) r2bad++; else { wrong = v + ' 得 ' + c + '，r2 ' + r + '，精确 ' + exactAt(String(v), 2); break; } }
  ok(!wrong, tag + '：' + same + ' 个和 price.r2 一致，' + r2bad + ' 个 r2 误进、toCents 等于精确值' + (wrong ? '；错：' + wrong : '')); return r2bad; };
const nb1 = vsR2(i => Number(((Math.random() - 0.3) * 1e6).toFixed(3 + (i % 3))), '和现行 price.r2 比两万个随机值');
ok(nb1 === 0, '百万元以内两万个随机值和 r2 一个不差（日常金额换上去不变）');
// b67f132 审查员补：量级扩到 1e0～1e9 元（上限内）再比两万个；r2 对认不出的输入得 0、toCents 得 null 是有意分歧（调用方换上去时显式处理 null）
vsR2(i => { const v = Number(((Math.random() - 0.3) * Math.pow(10, i % 10)).toFixed(2 + (i % 3))); return Math.abs(v) * 100 >= 1e12 ? null : v; }, '量级 1 元～10 亿元再比两万个');
// 10-02 审核 E4：按十进制串逐位四舍五入，长小数不再被 toPrecision(12) 先进一位；长小数照收不拒
ok(C.toCents('12.344999999999') === 1234 && C.toCents(12.344999999999) === 1234 && C.toCents('0.004999999999999') === 0 && C.toCents('-0.004999999999999') === 0
  && C.toMilli('12.3444999999999') === 12344 && C.toMilli('0.0004999999999999') === 0 && C.toCents('12.345') === 1235 && C.toCents('0.00500000000000000001') === 1,
  '长小数：12.344999999999 → 1234 分（原来 1235）、0.004999999999999 → 0 分（原来 1），toMilli 同；12.345、0.005000…01 照进');
ok(C.toCents('1e2') === null && C.toCents(1e2) === 10000 && C.toCents('1E2') === null && C.toCents(1e-7) === null && C.toCents(1e21) === null && C.toCents(123456789.125) === 12345678913,
  '科学计数法：串 \'1e2\' 回 null、数字 1e2 是 100 得 10000；String 出来带 e 的数字（1e-7、1e21）回 null');
let exact = true;
for (let i = 0; i < 20000; i++) {
  const ip = String(Math.floor(Math.random() * Math.pow(10, 1 + (i % 9)))), fl = 3 + (i % 15);
  let fp = ''; for (let k = 0; k < fl; k++) fp += Math.floor(Math.random() * 10);
  if (i % 4 === 0) fp = fp.slice(0, 2) + (i % 8 ? '4' : '5') + '9'.repeat(Math.max(0, fl - 3));
  const sg = i % 5 === 0 ? '-' : '', s = sg + ip + '.' + fp;
  const ref = k => exactAt(s, k);
  if (C.toCents(s) !== ref(2) || C.toMilli(s) !== ref(3)) { exact = false; console.log('    不一致：' + s + ' 得 ' + C.toCents(s) + '/' + C.toMilli(s) + ' 应 ' + ref(2) + '/' + ref(3)); break; }
}
ok(exact, '两万个随机长小数串（3～17 位小数，四分之一造成 …4999 / …5999 边界），toCents / toMilli 和 BigInt 精确四舍五入逐个一致');
ok([null, undefined, NaN, 'abc', ''].every(x => PR.r2(x) === 0 && C.toCents(x) === null), '有意分歧：null、undefined、NaN、\'abc\'、空串，r2 得 0、toCents 得 null（不当 0，换调用点时调用方显式处理）');
ok(C.toCents(12345678901.23) === null && C.toCents(-12345678901.23) === null && C.toCents(1e10) === null && C.toCents(9999999999.99) === 999999999999 && C.toMilli(1e9) === null && C.toMilli(999999999.999) === 999999999999,
  '大额：结果 ≥ 1e12 分 / 毫吨回 null（12345678901.23 元原来得 1234567890120，丢个位），上限内最后一个值照常');
ok(C.toCents('1,2') === null && C.toCents('12,34') === null && C.toCents(',123') === null && C.toCents('1,23,456') === null && C.toCents('1234,567') === null && C.toCents('1,234,567.8') === 123456780 && C.toCents('-1,234.5') === -123450 && C.toCents('999,999') === 99999900,
  '逗号只认标准千分位：\'1,2\' 这类回 null（原来读成 12），1,234,567.8 照读');
ok(C.lineCents(1.234, 3456.78) === 426567 && C.lineCents(-1.234, 3456.78) === -426567 && C.lineCents('33.333', '3333.33') === 11110989 && C.lineCents(0, 9999) === 0, '一行金额：毫吨 × 分 / 1000，这一行到分');
ok(C.lineCents(null, 1) === null && C.lineCents(1, '') === null && C.lineCents(1e6, 1) === null, '一行金额输入不对 / 超上限回 null');
ok(C.lineCents(94000, 1e11) === null && C.lineCents(94000, 9999999999.99) === null && C.lineCents(90000, 1e8) === 9e14 && [[94000, 9999999999.99], [93999.999, 9.9e9]].every(([t, p]) => { const r = C.lineCents(t, p); return r === null || Number.isSafeInteger(r); }),
  '一行金额超 2^53 回 null（94000 吨 × 1e11 元原来得 9.4e17），不悄悄丢精度');
const rows = [[1.234, 3456.78], [2.5, 3333.33], [0.777, 4100.05]];
const lc = rows.map(r => C.lineCents(r[0], r[1]));
ok(C.sumCents(lc) === lc[0] + lc[1] + lc[2] && Number.isSafeInteger(C.sumCents(lc)) && C.sumCents([1, 1.5]) === null && C.sumCents(null) === null, '合计是逐行到分之后加整数分，有非整数回 null');
ok(eq(C.allocCents(100, [1, 1, 1]), [33, 34, 33]), '100 分按 1:1:1 累计分配 = 33/34/33（逐批各自四舍五入会是 33×3 = 99，丢 1 分）');
let cons = true, near = true;
for (let i = 0; i < 3000; i++) {
  const total = Math.round((Math.random() - 0.2) * 1e9), n = 1 + (i % 9), ws = [];
  for (let k = 0; k < n; k++) ws.push(Math.floor(Math.random() * 40000) + (k === 0 ? 1 : 0));
  const a = C.allocCents(total, ws), W = ws.reduce((x, y) => x + y, 0);
  if (!a || a.reduce((x, y) => x + y, 0) !== total) { cons = false; console.log('    不守恒：' + total + ' ' + ws); break; }
  let cum = 0, ccum = 0;
  for (let k = 0; k < n; k++) { cum += ws[k]; ccum += a[k]; if (Math.abs(ccum - total * cum / W) > 0.5 + 1e-6) { near = false; break; } }
}
ok(cons, '三千组随机分批：各批之和恰好等于总分（含负数总额）');
ok(near, '任一前缀的累计分数和按比例的精确值相差不超过半分');
{ const Cc = 12345679, W = 31007; let before = 0, sum = 0; for (const t of [1000, 7, 15000, 3, 14997]) { sum += C.cumCents(Cc, W, before, t); before += t; }
  ok(before === W && sum === Cc, 'FIFO 一批货分五次出库，每次按累计取，五次成本之和 = 这批总成本'); }
ok(C.cumCents(100, 10, 6, 5) === null && C.cumCents(100, 0, 0, 0) === null && C.cumCents(1.5, 10, 0, 1) === null && C.cumCents(100, 10, -1, 1) === null && C.allocCents(100, [0, 0]) === null && C.allocCents(100, [1, -1]) === null && C.allocCents(100, []) === null,
  '分配参数不对（超量、W=0、非整数、负数、全 0、空）回 null');
{ const big = C.allocCents(1e12, [9.4e7 - 1, 1]); ok(!!big && big[0] + big[1] === 1e12 && C.allocCents(1, [9.4e7, 1]) === null, '上限内（9.4 万吨、100 亿元）守恒，超上限回 null 不丢精度'); }
ok(C.yuanOf(426567) === 4265.67 && C.yuanOf(-1) === -0.01 && C.yuanOf(1.5) === null, '分转元');

if (!MUT) {
  console.log('\n══ ④ 镜像 ══');
  const G = cp.spawnSync('python3', [path.join(ROOT, 'tools/gen_shared.py'), '--check'], { encoding: 'utf8' });
  ok(G.status === 0, '生成脚本 --check：' + (G.stdout || G.stderr || '').trim().split('\n').pop());
  const TG = ['miniprogram/utils', 'cloudfunctions/api', 'cloudfunctions/export', 'cloudfunctions/dailyExportMail', 'cloudfunctions/ai', 'cloudfunctions/settle'];
  const IN = [].concat(cases1.map(c => c[0]), bad1.filter(x => x === null || typeof x !== 'object'), v32, ['1.005', -0.005, 2.675, '1,234.56']);
  const sig = (d, k, c) => JSON.stringify([IN.map(x => [d.bjDay(x), d.bjDayNo(x), d.bjMonth(x)]), IN.map(x => k.specKey(x)), IN.map(x => [c.toCents(x), c.toMilli(x)]),
    c.allocCents(100, [1, 1, 1]), c.lineCents(1.234, 3456.78), D.addDays('2028-03-01', -1)]);
  const want = sig(D, K, C); let n = 0, diff = [];
  for (const t of TG) { const m = f => require(path.join(ROOT, t, f)); if (sig(m('bjday.js'), m('speckey.js'), m('cents.js')) === want) n++; else diff.push(t); }
  ok(!diff.length, TG.length * 3 + ' 份镜像同一组输入和正本输出一致' + (diff.length ? '，不一致：' + diff.join('、') : '（' + n + ' 个运行时）'));
}

console.log(FAIL ? '\n❌ d488 有 ' + FAIL + ' 处不对' : '\n✅ d488 子进程全过');
process.exit(FAIL ? 1 : 0);
