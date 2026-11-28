// d501 · 2026-10-03 代码：A2-6 库龄按北京日序（审核 V1-1 剩余 A2 六条第 6 条，改动清单 205）
// 口径：profit daysBetween、inventory daysBetween、add 荐批 ageOf、utils/price.js holdDaysOf（五份云函数镜像）都用 shared/bjday.js 的 bjDayNo：今天北京日序 − 入库日北京日序，
//       认不出的日期、未来日期按 0；和手机时区无关（原来 profit/add 用本地零点、inventory 用 Date.now − 本地零点向下取整）。
// 做法：从三页真本里抠出这段函数原文，放进 vm 跑（Date 换成固定时刻），在上海（UTC+8）、UTC、UTC−8、UTC+12、纽约五个时区的子进程里各跑一遍，结果必须一样且等于北京日差。
// 一  北京 0:30（UTC 前一天 16:30）、北京 23:59、跨年、当天、未来、格式不对、不存在的日子、空、月末、闰日、北京午夜前一毫秒
// 二  三页都 require utils/bjday.js、price.js holdDaysOf 引 ./bjday.js；add/logic.js 由 pgmod 生成（preflight【四十九】核）
// 反证：同一段取 ec3d46a 的旧算法跑——UTC、UTC−8、纽约时区必须红
// 用法：node lab/d501_a26_bjday_age.js
const path = require('path'), fs = require('fs'), vm = require('vm'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const BJ = require(path.join(MP, 'utils/bjday.js'));
const FILES = { profit: 'miniprogram/pages/profit/index.js', inventory: 'miniprogram/pages/inventory/index.js', add: 'miniprogram/pages/add/index.js', price: 'cloudfunctions/api/price.js' };
// price：utils/price.js holdDaysOf（五份云函数镜像逐字一致由 preflight【十二】核，这里按 api 那份的路径编译源码跑）

// 从源码抠函数：profit/inventory 抠 function daysBetween(…){…}，add 抠 const ageOf = ds => {…};
function cut(src, key) {
  if (key === 'price') { const i = src.indexOf('function holdDaysOf('); if (i < 0) throw new Error('price 找不到 holdDaysOf'); return src.slice(i, src.indexOf('\n}\n', i) + 3); }
  const head = key === 'add' ? 'const ageOf = ' : 'function daysBetween(';
  const i = src.indexOf(head);
  if (i < 0) throw new Error(key + ' 找不到 ' + head);
  let j = src.indexOf('{', i), dep = 0;
  for (; j < src.length; j++) { if (src[j] === '{') dep++; else if (src[j] === '}') { dep--; if (dep === 0) break; } }
  return src.slice(i, j + 1) + (key === 'add' ? ';' : '');
}
// price：整份源码按 cloudfunctions/api/price.js 路径编译（相对 require 照真），Date.now 固定；一单入库 1 吨，库龄＝holdDaysOf 回的那个规格的天数
function runPrice(src, fix, ymd) {
  const Module = require('module'), f = path.join(ROOT, FILES.price);
  const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  const RN = Date.now; Date.now = function () { return fix; };
  try { m._compile(src, f); const o = m.exports.holdDaysOf([{ mode: 'in', date: ymd, items: [{ spec: 'Φ20×9m', weight: 1 }] }]); const v = Object.keys(o).map(function (k) { return o[k]; }); return v.length ? v[0] : 0; }
  finally { Date.now = RN; }
}
function runCase(code, key, fix, ymd) {
  const RD = Date;
  class FD extends RD { constructor() { if (arguments.length) super(...arguments); else super(fix); } static now() { return fix; } }
  const ctx = { Date: FD, Math: Math, Number: Number, String: String, RegExp: RegExp,
    require: function (id) { if (/utils\/bjday\.js$/.test(id)) return BJ; throw new Error('require ' + id); },
    bjDayNo: BJ.bjDayNo, BJ: BJ, out: null, arg: ymd };
  vm.runInNewContext(code + '\nout = ' + (key === 'add' ? 'ageOf' : 'daysBetween') + '(arg);', ctx);
  return ctx.out;
}
const CASES = [
  // [说明, 当前时刻（UTC ISO）, 入库日, 期望]
  ['北京 10-04 00:30（UTC 10-03 16:30）入库 10-01', '2026-10-03T16:30:00Z', '2026-10-01', 3],
  ['北京 10-04 23:59 入库 10-01', '2026-10-04T15:59:00Z', '2026-10-01', 3],
  ['北京 10-04 07:30（纽约还是 10-03）入库 10-01', '2026-10-03T23:30:00Z', '2026-10-01', 3],
  ['跨年：北京 2027-01-01 00:10 入库 2026-12-31', '2026-12-31T16:10:00Z', '2026-12-31', 1],
  ['当天入库', '2026-10-03T16:30:00Z', '2026-10-04', 0],
  ['未来日期按 0', '2026-10-03T16:30:00Z', '2026-10-06', 0],
  ['格式不对按 0', '2026-10-03T16:30:00Z', '2026-9-3', 0],
  ['不存在的日子按 0', '2026-10-03T16:30:00Z', '2026-02-30', 0],
  ['空按 0', '2026-10-03T16:30:00Z', '', 0],
  ['月末：北京 11-01 00:05 入库 10-31', '2026-10-31T16:05:00Z', '2026-10-31', 1],
  ['闰日：北京 2028-03-01 00:00 入库 2028-02-28', '2028-02-29T16:00:00Z', '2028-02-28', 2],
  ['闰日入库：北京 2028-03-01 入库 2028-02-29', '2028-02-29T16:00:00Z', '2028-02-29', 1],
  ['北京午夜前一毫秒：10-03 23:59:59.999 入库 10-01', '2026-10-03T15:59:59.999Z', '2026-10-01', 2]
];

if (process.env.D501_CHILD) {
  // 子进程：按 D501_SRC（json：{key: 源码}）跑全部用例，打印 json 结果
  const srcs = JSON.parse(fs.readFileSync(process.env.D501_SRC, 'utf8'));
  const res = {};
  Object.keys(srcs).forEach(function (k) {
    const code = k === 'price' ? srcs[k] : cut(srcs[k], k);
    res[k] = CASES.map(function (c) { try { return k === 'price' ? runPrice(code, Date.parse(c[1]), c[2]) : runCase(code, k, Date.parse(c[1]), c[2]); } catch (e) { return 'ERR ' + e.message; } });
  });
  process.stdout.write(JSON.stringify(res));
  process.exit(0);
}

let fail = 0, n = 0;
function ok(id, c, m) { n++; if (c) console.log('✅', id, m); else { fail++; console.log('❌', id, m); } }
const TZS = ['Asia/Shanghai', 'UTC', 'Etc/GMT+8', 'Etc/GMT-12', 'America/New_York'];   // Etc/GMT+8＝UTC−8，Etc/GMT-12＝UTC+12（任务书 A2-6）
const TMP = path.join(__dirname, '_tmp');
try { fs.mkdirSync(TMP); } catch (e) {}
function runAll(srcs, tag) {
  const f = path.join(TMP, 'd501_' + tag + '_' + process.pid + '.json');
  fs.writeFileSync(f, JSON.stringify(srcs));
  const out = {};
  TZS.forEach(function (tz) {
    const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { TZ: tz, D501_CHILD: '1', D501_SRC: f }), encoding: 'utf8', timeout: 120000 });
    out[tz] = r.status === 0 ? JSON.parse(r.stdout) : null;
  });
  try { fs.unlinkSync(f); } catch (e) {}
  return out;
}
const cur = {};
Object.keys(FILES).forEach(function (k) { cur[k] = fs.readFileSync(path.join(ROOT, FILES[k]), 'utf8'); });

// 一
const R = runAll(cur, 'cur');
Object.keys(FILES).forEach(function (k) {
  CASES.forEach(function (c, i) {
    const got = TZS.map(function (tz) { return R[tz] ? R[tz][k][i] : 'null'; });
    ok(k + '-' + (i + 1), got.every(function (v) { return v === c[3]; }), k + ' ' + c[0] + ' → ' + c[3] + ' 天（' + TZS.join('／') + '：' + got.join('／') + '）');
  });
});
// 二
Object.keys(FILES).forEach(function (k) {
  if (k === 'price') { ok('r-price', /require\('\.\/bjday\.js'\)/.test(cur.price) && /bjDayNo\(Date\.now\(\)\)/.test(cut(cur.price, 'price')) && !/getUTC|Date\.UTC/.test(cut(cur.price, 'price')), 'price.js holdDaysOf 引 ./bjday.js 的 bjDayNo，不再手写 +8 小时'); return; }
  ok('r-' + k, /require\('\.\.\/\.\.\/utils\/bjday\.js'\)/.test(cur[k]) && !/getFullYear\(\)|getDate\(\)/.test(cut(cur[k], k)), k + ' 引 utils/bjday.js，库龄段不碰本地时区取值');
});
const logic = fs.readFileSync(path.join(MP, 'pages/add-tool/logic.js'), 'utf8');
ok('r-logic', cut(logic, 'add') === cut(cur.add, 'add'), 'add/logic.js 的 ageOf 与 index.js 一致（pgmod 已重生成）');

// 反证：旧算法（本改动之前的提交）在 UTC／纽约必须错
// 旧算法固定取 ec3d46a（清单 204 提交，三页库龄还是本地时区算法），不随以后的提交漂移
const base = process.env.D501_BASE || 'ec3d46a';
const old = {};
let gitOk = !!base;
Object.keys(FILES).forEach(function (k) {
  const r = cp.spawnSync('git', ['show', base + ':' + FILES[k]], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0) gitOk = false; else old[k] = r.stdout;
});
if (!gitOk) console.log('（非 git 目录或取不到旧版，反证跳过）');
else {
  const O = runAll(old, 'old');
  Object.keys(FILES).forEach(function (k, idx) {
    if (k === 'price') {
      // 旧 holdDaysOf 已手写 +8 小时（时区对），差在不存在的日子：2026-02-30 按 Date.UTC 进位算成 3 月 2 日
      const i8 = CASES.map(function (c) { return c[0]; }).indexOf('不存在的日子按 0');
      ok('N4', TZS.every(function (tz) { return O[tz] && O[tz].price[i8] !== 0; }), '反证：price 旧 holdDaysOf（' + base.slice(0, 12) + '）把 2026-02-30 算成非 0 天（必须红：' + TZS.map(function (tz) { return O[tz] ? O[tz].price[i8] : 'null'; }).join('／') + '）');
      return;
    }
    const bad = ['UTC', 'Etc/GMT+8', 'America/New_York'].some(function (tz) {
      return O[tz] && CASES.some(function (c, i) { return O[tz][k][i] !== c[3]; });
    });
    ok('N' + (idx + 1), bad && /getFullYear|split\('-'\)/.test(cut(old[k], k)), '反证：' + k + ' 旧算法（' + base.slice(0, 12) + '）在 UTC／UTC−8／纽约时区算错（必须红）');
  });
}
console.log(fail ? '❌ d501 有 ' + fail + ' 处不对' : '全过 ' + n);
process.exit(fail ? 1 : 0);
